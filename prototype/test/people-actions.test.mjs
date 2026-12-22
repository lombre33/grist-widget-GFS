// « Accès d'une personne », lot 2 (22/12 ; contrats 11.7, point 13.q) : les gestes de js/sharing/people-actions.js : la ligne se relit au geste, la question dit ce
// qui s'écrit, rien ne s'écrit sans « oui », un geste refusé ne touche à rien. Les lignes et les droits sont ceux que Grist rend (labo/run-acces-personne-ecriture.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PeopleActions } from '../js/sharing/people-actions.js';
import { askOwners } from '../js/sharing/people-ask.js';
import { lineOf } from '../js/sharing/people-model.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const CAM = 'cam@example.com';
const LEA = 'lea@example.com';
const row = (id, target, who, right, extra = {}) => ({ id, Target: target, Person: who, PersonL: who.toLowerCase(), Right: right, Download: false, End: null, Valid: true,
  Active: true, Author: 'o@x.fr', AuthorOwner: true, ...extra });

// Un décor : les lignes lues, les réponses de la personne (`yes`, `pick`), ce qui s'écrit et ce qui se demande.
function setup({ shares = [], groups = [], yes = true, pick = LEA, me = 'o@x.fr', unreadable = false } = {}) {
  const log = { asked: [], written: [], picked: [] };
  const actions = new PeopleActions({ t, container: null, inertTargets: () => [], identity: () => me,
    ask: async options => { log.asked.push(options); return yes; },
    choose: async (state, options) => { log.picked.push(options); return pick; },
    write: async list => { log.written.push(list); return { ok: true }; },
    rows: async table => (unreadable ? null : (table === 'GFS_Shares' ? shares : groups)) });
  return { actions, log };
}
const owner = { owner: true };
const view = (extra = {}) => ({ person: CAM, given: [], groups: [], ...extra });

test('retirer une ligne : la question dit la ligne et la personne, « oui » écrit un RemoveRecord, rien d\'autre', async () => {
  const shares = [row(7, 'espace:achats', CAM, 'lecture')];
  const { actions, log } = setup({ shares });
  const answer = await actions.run(owner, view(), { kind: 'remove', line: lineOf(shares[0]), label: 'Achats' });
  assert.deepEqual(answer, { ok: true });
  assert.deepEqual(log.written, [[['RemoveRecord', 'GFS_Shares', 7]]]);
  assert.match(log.asked[0].message, /« Achats · Lecture seule »/);
  assert.match(log.asked[0].message, new RegExp(CAM));
  assert.equal(log.asked[0].safeFirst, true, 'le clavier est sur « Annuler »');
});

test('« Annuler » : rien n\'est écrit et le geste rend null', async () => {
  const shares = [row(7, 'espace:achats', CAM, 'lecture')];
  const { actions, log } = setup({ shares, yes: false });
  assert.equal(await actions.run(owner, view(), { kind: 'remove', line: lineOf(shares[0]), label: 'Achats' }), null);
  assert.deepEqual(log.written, []);
});

test('la ligne a changé depuis la lecture (autre personne, ligne partie) : rien n\'est écrit, la phrase le dit', async () => {
  const line = lineOf(row(7, 'espace:achats', CAM, 'lecture'));
  for (const shares of [[row(7, 'espace:achats', LEA, 'lecture')], [], [row(7, 'espace:direction', CAM, 'lecture')]]) {
    const { actions, log } = setup({ shares });
    const answer = await actions.run(owner, view(), { kind: 'remove', line, label: 'Achats' });
    assert.equal(answer.ok, false);
    assert.equal(answer.message, t('people.act.stale'));
    assert.deepEqual(log.written, []);
    assert.deepEqual(log.asked, []);
  }
});

test('une table de GFS qui ne se lit pas : rien n\'est écrit', async () => {
  const { actions, log } = setup({ unreadable: true });
  const answer = await actions.run(owner, view(), { kind: 'remove', line: lineOf(row(7, 'espace:achats', CAM, 'lecture')), label: 'Achats' });
  assert.equal(answer.message, t('manage.unreadable'));
  assert.deepEqual(log.written, []);
});

test('un administrateur d\'espace n\'écrit pas la ligne d\'un autre espace : refusé avant toute question', async () => {
  const shares = [row(7, 'espace:achats', CAM, 'lecture')];
  const { actions, log } = setup({ shares });
  const answer = await actions.run({ owner: false, admin: { kind: 'spaces', keys: ['direction'] } }, view(), { kind: 'remove', line: lineOf(shares[0]), label: 'Achats' });
  assert.equal(answer.message, t('people.act.denied'));
  assert.deepEqual(log.asked, []);
});

test('retirer une administration : la question dit ce que la personne avait donné et qui cesse de valoir, et si c\'est la sienne', async () => {
  const shares = [row(7, 'espace:direction', CAM, 'admin')];
  const given = [{ target: 'espace:direction', kind: 'space', space: 'direction', authorOwner: false }, { target: 'dossier:direction/Budget', kind: 'folder', space: 'direction', authorOwner: false }];
  const { actions, log } = setup({ shares });
  await actions.run(owner, view({ given }), { kind: 'remove', line: lineOf(shares[0]), label: 'Direction' });
  assert.match(log.asked[0].message, /2 partages\) cesse de valoir/);
  assert.doesNotMatch(log.asked[0].message, /propre administration/);
  const me = setup({ shares, me: CAM.toUpperCase() });
  await me.actions.run(owner, view({ given }), { kind: 'remove', line: lineOf(shares[0]), label: 'Direction' });
  assert.match(me.log.asked[0].message, /propre administration/);
});

test('remplacer : on choisit la personne (sans proposer celle qu\'on remplace), la question le dit, la ligne passe à l\'autre', async () => {
  const shares = [row(7, 'espace:achats', CAM, 'lecture')];
  const { actions, log } = setup({ shares });
  const answer = await actions.run(owner, view(), { kind: 'replace', line: lineOf(shares[0]), label: 'Achats' });
  assert.deepEqual(answer, { ok: true });
  assert.deepEqual(log.picked[0].skip, [CAM]);
  assert.match(log.asked[0].title, new RegExp(`Remplacer ${CAM} par ${LEA}`));
  assert.deepEqual(log.written, [[['UpdateRecord', 'GFS_Shares', 7, { Person: LEA }]]]);
});

test('remplacer par quelqu\'un qui a déjà une ligne : les deux se fondent, la question le dit', async () => {
  const shares = [row(7, 'espace:achats', CAM, 'ecriture'), row(8, 'espace:achats', LEA, 'lecture')];
  const { actions, log } = setup({ shares });
  await actions.run(owner, view(), { kind: 'replace', line: lineOf(shares[0]), label: 'Achats' });
  assert.match(log.asked[0].message, /garde le droit le plus fort \(Écriture\)/);
  assert.deepEqual(log.written[0].map(action => action[0]), ['UpdateRecord', 'RemoveRecord']);
});

test('remplacer : renoncer au choix de la personne ne demande rien et n\'écrit rien ; une exception contradictoire est refusée', async () => {
  const shares = [row(7, 'espace:achats', CAM, 'lecture')];
  const none = setup({ shares, pick: null });
  assert.equal(await none.actions.run(owner, view(), { kind: 'replace', line: lineOf(shares[0]), label: 'Achats' }), null);
  assert.deepEqual(none.log.asked, []);
  const conflict = setup({ shares: [...shares, row(8, 'espace:achats', LEA, 'aucun')] });
  const answer = await conflict.actions.run(owner, view(), { kind: 'replace', line: lineOf(shares[0]), label: 'Achats' });
  assert.equal(answer.ok, false);
  assert.match(answer.message, /exception ou un accès que cette ligne contredit/);
  assert.deepEqual(conflict.log.written, []);
});

test('retirer du groupe : un propriétaire, un groupe tapé : la liste se réécrit ; la question dit combien d\'accès le groupe ouvre', async () => {
  const groups = [{ id: 3, Name: 'Equipe', People: `ana@x.fr\n${CAM}`, Count: 2 }];
  const { actions, log } = setup({ groups });
  const answer = await actions.run(owner, view(), { kind: 'group-remove', group: { id: 3, name: 'Equipe', origin: 'typed', opens: 4 } });
  assert.deepEqual(answer, { ok: true });
  assert.deepEqual(log.written, [[['UpdateRecord', 'GFS_Groups', 3, { People: 'ana@x.fr' }]]]);
  assert.match(log.asked[0].message, /perd 4 accès que le groupe ouvre/);
});

test('retirer du groupe : refusé à qui n\'est pas propriétaire, et pour un groupe lu d\'une table ou de l\'organigramme ; la liste a changé : refusé', async () => {
  const group = { id: 3, name: 'Equipe', origin: 'typed', opens: 1 };
  const groups = [{ id: 3, Name: 'Equipe', People: CAM }];
  const guest = setup({ groups });
  assert.equal((await guest.actions.run({ owner: false, admin: { kind: 'document' } }, view(), { kind: 'group-remove', group })).message, t('people.act.owners'));
  for (const origin of ['table', 'org']) {
    const table = setup({ groups });
    assert.equal((await table.actions.run(owner, view(), { kind: 'group-remove', group: { ...group, origin } })).message, t('people.act.table'));
    assert.deepEqual(table.log.written, []);
  }
  const moved = setup({ groups: [{ id: 3, Name: 'Equipe', People: 'ana@x.fr' }] });
  assert.equal((await moved.actions.run(owner, view(), { kind: 'group-remove', group })).message, t('people.act.stale'));
});

test('remplacer dans un groupe : à la même place ; déjà membre : elle sort seulement', async () => {
  const groups = [{ id: 3, Name: 'Equipe', People: `ana@x.fr\n${CAM}\n${LEA}` }];
  const replaced = setup({ groups, pick: 'bob@x.fr' });
  await replaced.actions.run(owner, view(), { kind: 'group-replace', group: { id: 3, name: 'Equipe', origin: 'typed', opens: 2 } });
  assert.deepEqual(replaced.log.written, [[['UpdateRecord', 'GFS_Groups', 3, { People: `ana@x.fr\nbob@x.fr\n${LEA}` }]]]);
  assert.match(replaced.log.asked[0].message, /bob@x.fr entre dans « Equipe »/);
  const twice = setup({ groups, pick: LEA });
  await twice.actions.run(owner, view(), { kind: 'group-replace', group: { id: 3, name: 'Equipe', origin: 'typed', opens: 2 } });
  assert.match(twice.log.asked[0].message, /est déjà dans « Equipe »/);
  assert.deepEqual(twice.log.written, [[['UpdateRecord', 'GFS_Groups', 3, { People: `ana@x.fr\n${LEA}` }]]]);
});

test('l\'exception : un administrateur d\'espace l\'écrit sur son espace ; la question dit qu\'elle se défait en la retirant', async () => {
  const guest = { owner: false, admin: { kind: 'spaces', keys: ['direction'] } };
  const { actions, log } = setup({ shares: [] });
  const answer = await actions.run(guest, view(), { kind: 'exception', space: { key: 'direction', name: 'Direction' } });
  assert.deepEqual(answer, { ok: true });
  assert.deepEqual(log.written, [[['AddRecord', 'GFS_Shares', null, { Target: 'espace:direction', Person: CAM, Right: 'aucun', Download: false, End: null }]]]);
  assert.match(log.asked[0].message, /se défait en la retirant/);
  const other = setup({ shares: [] });
  assert.equal((await other.actions.run(guest, view(), { kind: 'exception', space: { key: 'achats', name: 'Achats' } })).message, t('people.act.denied'));
  assert.deepEqual(other.log.written, []);
});

test('l\'exception relit l\'espace : une ligne directe d\'à présent part avec, une exception déjà là refuse', async () => {
  const direct = setup({ shares: [row(7, 'espace:direction', CAM, 'lecture')] });
  await direct.actions.run(owner, view(), { kind: 'exception', space: { key: 'direction', name: 'Direction' } });
  assert.deepEqual(direct.log.written[0].map(action => action[0]), ['RemoveRecord', 'AddRecord']);
  assert.match(direct.log.asked[0].message, /ligne directe « Lecture seule »/);
  const twice = setup({ shares: [row(9, 'espace:direction', CAM, 'aucun')] });
  const answer = await twice.actions.run(owner, view(), { kind: 'exception', space: { key: 'direction', name: 'Direction' } });
  assert.equal(answer.ok, false);
  assert.deepEqual(twice.log.written, []);
});

test('retirer l\'exception : la ligne « aucun » part', async () => {
  const { actions, log } = setup({ shares: [row(9, 'espace:direction', CAM, 'aucun')] });
  const answer = await actions.run(owner, view(), { kind: 'exception-remove', space: { key: 'direction', name: 'Direction' } });
  assert.deepEqual(answer, { ok: true });
  assert.deepEqual(log.written, [[['RemoveRecord', 'GFS_Shares', 9]]]);
});

test('un geste inconnu ne fait rien', async () => {
  const { actions, log } = setup();
  assert.equal((await actions.run(owner, view(), { kind: 'autre' })).ok, false);
  assert.deepEqual(log.written, []);
});

test('« Demander à un propriétaire… » : un message prêt pour les propriétaires connus (ceux qui ont écrit en propriétaire), sans rien envoyer', () => {
  const rows = [row(1, 'espace:direction', '#Equipe', 'ecriture', { Author: 'chef@example.com' }), row(2, 'espace:direction', 'x@example.com', 'lecture', { Author: 'adj@example.com',
    AuthorOwner: false })];
  const plan = askOwners({ t, rows, person: CAM, what: t('people.ask.space', { name: 'Direction' }) });
  assert.deepEqual(plan.owners, ['chef@example.com']);
  assert.match(plan.href, /^mailto:chef@example\.com\?subject=/);
  assert.match(decodeURIComponent(plan.href), new RegExp(`retirer ${CAM} du groupe qui ouvre l’espace « Direction »`));
  const nobody = askOwners({ t, rows: [], person: CAM, what: 'x' });
  assert.match(nobody.href, /^mailto:\?subject=/, 'sans propriétaire connu : un message sans destinataire, jamais une impasse');
});
