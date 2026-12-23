// « Accès d'une personne », lot 3 (22/12 ; contrats 11.7, point 13.s) : le geste de js/sharing/transfer-control.js, avec un petit moteur de tables à la place de Grist (les
// colonnes absentes se refusent, un lot s'écrit en entier ou pas du tout, `PersonL` se recalcule) et des fenêtres commandées par l'essai. Ce que Grist en fait (l'auteur, les dossiers de
// « Moi » partagés, les numéros de ligne remis) se mesure dans un vrai Grist : labo/run-acces-personne-reprise.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';

installFakeDocument();

const { TransferControl } = await import('../js/sharing/transfer-control.js');
const { fakeDoc } = await import('./fake-doc.mjs');
const { createI18n } = await import('../js/i18n/i18n.js');

const { t } = createI18n('fr');
const CAM = 'cam@example.com';
const DOM = 'dom@example.com';
const OWNER = 'chef@example.com';

// Les tables d'avant : { table: { colonne: [valeurs] } } ; `id` en tête.
const start = () => ({
  GFS_Shares: cols(['Target', 'Person', 'PersonL', 'Right', 'Download', 'End', 'Author', 'AuthorAccess', 'AuthorOwner', 'Valid', 'Active'], [
    [1, 'espace:achats', CAM, 'lecture'], [2, 'gfs-fichiers:2', CAM, 'ecriture'], [3, 'espace:achats', DOM, 'ecriture'], [4, 'espace:direction', 'zoe@example.com', 'lecture'],
    [5, `dossier:moi:${CAM}//5`, 'sam@example.com', 'lecture']]),
  GFS_Groups: { id: [1], Name: ['Equipe'], People: [`${CAM}\nesp@example.com`], Source: [''], Members: [['L', CAM, 'esp@example.com']], Count: [2] },
  GFS_Filing: { id: [5, 6], User: [CAM, DOM], App: ['', 'gfs-fichiers'], File: ['', '9'], Favorite: [false, false], Folder: ['Budget', ''], Collapsed: [false, false], Value: ['', ''] },
  GFS_Files: { id: [10, 11], FileId: ['7', '8'], GFS_Author: [CAM, 'zoe@example.com'], Author: [CAM, 'zoe@example.com'] },
});
function cols(names, rows) {
  const out = { id: rows.map(row => row[0]) };
  for (const name of names) out[name] = [];
  rows.forEach(([, target, person, right]) => {
    Object.entries({ Target: target, Person: person, PersonL: person.toLowerCase(), Right: right, Download: false, End: null, Author: OWNER, AuthorAccess: 'owners', AuthorOwner: true,
      Valid: true, Active: true }).forEach(([name, value]) => out[name].push(value));
  });
  return out;
}

const targets = [{ table: 'GFS_Files', prefix: 'gfs-fichiers:', id: 'FileId', author: 'GFS_Author', stamped: true, open: '' }];
// Le contrôleur, ses fenêtres commandées : `windows.transfer` reçoit les options de la fenêtre, `windows.list` celles de la liste.
function setup({ doc = fakeDoc(start()), pick = DOM, yes = true, rangement = null } = {}) {
  const log = { picked: [], asked: [], windows: [] };
  const control = new TransferControl({ t, container: null, inertTargets: () => [], locale: () => 'fr', port: doc.port, targets: () => targets, identity: () => OWNER, rangement,
    people: { labeller: () => line => line.target },
    choose: async (state, options) => { log.picked.push(options); return pick; },
    ask: async options => { log.asked.push(options); return yes; },
    write: async actions => { try { await doc.port.doc.applyUserActions(actions); return { ok: true }; } catch (error) { return { ok: false, message: error.message }; } },
    openTransferWindow: async options => { log.windows.push(options); return log.script ? log.script(options) : null; },
    openRepriseWindow: async options => { log.windows.push(options); return log.script ? log.script(options) : null; } });
  return { control, log, doc };
}
const view = { person: CAM, handRules: [] };
const CHOICES = { files: true, given: 'keep' };

test('transférer : la personne choisit, l\'aperçu vient du plan, « Écrire » écrit en UNE fois avec la ligne qui garde l\'état d\'avant', async () => {
  const { control, log, doc } = setup();
  log.script = async window => {
    const plan = window.plan(CHOICES);
    assert.equal(plan.ok, true);
    const answer = await window.commit(plan, CHOICES);
    assert.equal(answer.ok, true);
    assert.equal(answer.kept, true);
    assert.ok(answer.before.from.lines > answer.after.from.lines, 'avant → après est relu : cam n\'a plus de partage direct');
    assert.deepEqual([answer.before.to.files, answer.after.to.files], [0, 1], 'dom reçoit le fichier de cam');
    return true;
  };
  assert.deepEqual(await control.run({ owner: true }, view, 'transfer'), { ok: true });
  assert.equal(log.picked[0].skip[0], CAM, 'celui qu\'on remplace n\'est pas proposé');
  assert.equal(doc.writes.length, 1, 'une seule `applyUserActions`');
  assert.ok(doc.writes[0].some(action => action[0] === 'AddRecord' && action[1] === 'GFS_Filing' && action[3].User === '@reprise'));
  assert.deepEqual(doc.tables.GFS_Files.GFS_Author, [DOM, 'zoe@example.com']);
  assert.ok(!doc.tables.GFS_Shares.PersonL.includes(CAM), 'plus de ligne au nom de cam');
  assert.equal(doc.tables.GFS_Filing.User[0], DOM, 'le dossier de « Moi » est à dom');
});

test('rien n\'est écrit quand la personne renonce, ou quand le document ne se lit pas', async () => {
  const none = setup({ pick: null });
  assert.equal(await none.control.run({ owner: true }, view, 'transfer'), null);
  assert.equal(none.doc.writes.length, 0);
  assert.equal(none.log.windows.length, 0);
  const doc = fakeDoc(start());
  delete doc.tables.GFS_Groups;
  const bad = setup({ doc });
  assert.deepEqual(await bad.control.run({ owner: true }, view, 'transfer'), { ok: false, message: t('transfer.unreadable') });
  assert.equal(doc.writes.length, 0);
});

test('le document a changé depuis l\'aperçu : rien n\'est écrit, l\'aperçu se relit (stale)', async () => {
  const { control, log, doc } = setup();
  log.script = async window => {
    const plan = window.plan(CHOICES);
    doc.tables.GFS_Shares.Right[0] = 'ecriture'; // quelqu'un change la ligne 1 entre l'aperçu et « Écrire »
    doc.tables.GFS_Shares.Person[2] = 'autre@example.com';
    doc.tables.GFS_Shares.PersonL[2] = 'autre@example.com';
    const answer = await window.commit(plan, CHOICES);
    assert.deepEqual(answer, { stale: true });
    assert.notDeepEqual(window.plan(CHOICES).actions, plan.actions, 'le plan relu est autre');
    return null;
  };
  assert.equal(await control.run({ owner: true }, view, 'transfer'), null);
  assert.equal(doc.writes.length, 0);
});

test('« Retirer tous ses accès » : pas de choix de destinataire ; les lignes, ses groupes et sa place dans les groupes partent', async () => {
  const { control, log, doc } = setup();
  log.script = async window => {
    assert.equal(window.ctx.mode, 'remove');
    const plan = window.plan({ files: false, given: 'keep' });
    assert.equal((await window.commit(plan, { files: false, given: 'keep' })).ok, true);
    return true;
  };
  assert.deepEqual(await control.run({ owner: true }, view, 'remove'), { ok: true });
  assert.equal(log.picked.length, 0);
  assert.ok(!doc.tables.GFS_Shares.PersonL.includes(CAM));
  assert.equal(doc.tables.GFS_Groups.People[0], 'esp@example.com');
  assert.deepEqual(doc.tables.GFS_Files.GFS_Author, [CAM, 'zoe@example.com'], 'ses fichiers restent à elle : retirer un accès n\'est pas retirer un auteur');
});

test('revenir en arrière : tout revient comme avant (lignes remises avec leur auteur et leur numéro), la ligne de reprise s\'efface', async () => {
  const doc = fakeDoc(start());
  const before = JSON.parse(JSON.stringify(doc.tables));
  const { control, log } = setup({ doc });
  log.script = async window => {
    const plan = window.plan(CHOICES);
    await window.commit(plan, CHOICES);
    assert.notDeepEqual(doc.tables.GFS_Shares, before.GFS_Shares);
    const back = await window.undo();
    assert.equal(back.ok, true);
    assert.ok(back.restored > 0);
    assert.equal(back.skipped, 0);
    return true;
  };
  await control.run({ owner: true }, view, 'transfer');
  assert.deepEqual(doc.tables, before, 'le document est exactement celui d\'avant (même colonnes, mêmes numéros), sans la ligne de reprise');
});

test('retour partiel : ce qui a changé depuis la reprise reste tel qu\'on l\'a laissé, et le dit', async () => {
  const doc = fakeDoc(start());
  const { control, log } = setup({ doc });
  log.script = async window => { await window.commit(window.plan(CHOICES), CHOICES); return true; };
  await control.run({ owner: true }, view, 'transfer');
  const [saved] = await control.reprises();
  doc.tables.GFS_Files.GFS_Author[0] = 'autre@example.com'; // un fichier a changé de main depuis
  const answer = await control.undo(saved);
  assert.equal(answer.ok, true);
  assert.equal(answer.skipped >= 1, true);
  assert.match(log.asked[0].message, /comme avant/);
  assert.equal(doc.tables.GFS_Files.GFS_Author[0], 'autre@example.com');
  assert.deepEqual(await control.reprises(), [], 'la reprise est défaite : sa ligne s\'efface');
});

test('annuler la question du retour : rien ne s\'écrit', async () => {
  const doc = fakeDoc(start());
  const { control, log } = setup({ doc });
  log.script = async window => { await window.commit(window.plan(CHOICES), CHOICES); return true; };
  await control.run({ owner: true }, view, 'transfer');
  const writes = doc.writes.length;
  const again = setup({ doc, yes: false });
  const [saved] = await again.control.reprises();
  assert.equal(await again.control.undo(saved), null);
  assert.equal(doc.writes.length, writes);
});

test('dix reprises au plus : la onzième retire la plus ancienne, dans la même écriture', async () => {
  const doc = fakeDoc(start());
  const { control, log } = setup({ doc });
  const old = Array.from({ length: 10 }, (_, i) => ({ User: '@reprise', App: 'gfs', File: `2026-12-0${i % 9 + 1}T10:00:0${i}Z`, Value: JSON.stringify({ v: 1, at: `2026-12-0${i % 9 + 1}T10:00:0${i}Z`, from: 'a', to: 'b',
    mode: 'transfer', total: 1, steps: [] }) }));
  old.forEach(record => { doc.tables.GFS_Filing.id.push(Math.max(...doc.tables.GFS_Filing.id) + 1); for (const column of Object.keys(doc.tables.GFS_Filing)) if (column !== 'id') doc.tables.GFS_Filing[column].push(record[column] ?? ''); });
  log.script = async window => { await window.commit(window.plan(CHOICES), CHOICES); return true; };
  await control.run({ owner: true }, view, 'transfer');
  const kept = await control.reprises();
  assert.equal(kept.length, 10, 'dix en tout');
  assert.ok(doc.writes[0].some(action => action[0] === 'RemoveRecord' && action[1] === 'GFS_Filing'), 'la plus ancienne part avec l\'écriture');
});

test('trop de lignes pour garder l\'état d\'avant : la reprise s\'écrit, sans retour en arrière, et le compte rendu le dit', async () => {
  const doc = fakeDoc(start());
  const n = 4100;
  doc.tables.GFS_Files = { id: Array.from({ length: n }, (_, i) => 100 + i), FileId: Array.from({ length: n }, (_, i) => String(100 + i)), GFS_Author: Array.from({ length: n }, () => CAM),
    Author: Array.from({ length: n }, () => CAM) };
  const { control, log } = setup({ doc });
  log.script = async window => {
    const plan = window.plan(CHOICES);
    assert.ok(plan.steps.length > window.maxSteps);
    const answer = await window.commit(plan, CHOICES);
    assert.equal(answer.ok, true);
    assert.equal(answer.kept, false);
    return true;
  };
  await control.run({ owner: true }, view, 'transfer');
  assert.equal(doc.tables.GFS_Filing.User.includes('@reprise'), false);
  assert.equal(doc.tables.GFS_Files.GFS_Author.every(value => value === DOM), true);
});

test('le rangement n\'a pas sa colonne : elle est demandée à l\'écriture (jamais avant l\'aperçu) ; refusée, la reprise s\'écrit sans retour', async () => {
  const noValue = () => { const doc = fakeDoc(start()); delete doc.tables.GFS_Filing.Value; return doc; };
  const accepted = noValue();
  const ok = setup({ doc: accepted, rangement: { writeChoices: async () => { accepted.tables.GFS_Filing.Value = accepted.tables.GFS_Filing.id.map(() => ''); } } });
  ok.log.script = async window => {
    assert.equal(accepted.tables.GFS_Filing.Value, undefined, 'rien n\'est demandé avant « Écrire »');
    window.plan(CHOICES);
    const answer = await window.commit(window.plan(CHOICES), CHOICES);
    assert.equal(answer.kept, true);
    return true;
  };
  await ok.control.run({ owner: true }, view, 'transfer');
  const declined = noValue();
  const no = setup({ doc: declined, rangement: { writeChoices: async () => { throw new Error('refusé'); } } });
  no.log.script = async window => {
    const answer = await window.commit(window.plan(CHOICES), CHOICES);
    assert.equal(answer.ok, true);
    assert.equal(answer.kept, false);
    return true;
  };
  await no.control.run({ owner: true }, view, 'transfer');
  assert.deepEqual(declined.tables.GFS_Files.GFS_Author, [DOM, 'zoe@example.com']);
});

test('un lot que Grist refuse : rien n\'est écrit, le message remonte et la fenêtre reste', async () => {
  const doc = fakeDoc(start());
  const before = JSON.parse(JSON.stringify(doc.tables));
  const { control, log } = setup({ doc });
  log.script = async window => {
    const plan = window.plan(CHOICES);
    doc.port.doc.applyUserActions = async () => { throw new Error('Grist refuse ce lot'); };
    const answer = await window.commit(plan, CHOICES);
    assert.deepEqual(answer, { ok: false, message: 'Grist refuse ce lot' });
    return null;
  };
  assert.equal(await control.run({ owner: true }, view, 'transfer'), null);
  assert.deepEqual(doc.tables, before);
});

test('la liste des dernières reprises : les lit, « Annuler cette reprise » passe par la question puis se relit', async () => {
  const doc = fakeDoc(start());
  const { control, log } = setup({ doc });
  log.script = async window => { await window.commit(window.plan(CHOICES), CHOICES); return true; };
  await control.run({ owner: true }, view, 'transfer');
  log.script = async window => {
    assert.equal(window.items.length, 1);
    assert.equal(window.items[0].from, CAM);
    assert.match(window.when(window.items[0].at), /\d/);
    const answer = await window.undo(window.items[0]);
    assert.equal(answer.ok, true);
    assert.equal((await window.reload()).length, 0);
    return true;
  };
  assert.deepEqual(await control.list(), { ok: true });
});
