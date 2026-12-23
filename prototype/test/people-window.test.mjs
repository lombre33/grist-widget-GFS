// L'onglet « Personnes » dessiné (js/sharing/people-window.js, js/sharing/manage-window.js `manageBody` ; 22/12) : ce qu'il dit de chaque accès et d'où il vient, ce
// qu'il laisse dire à qui ne lit pas tout, la phrase de ce que GFS ne voit pas. Un DOM (le texte et les attributs seulement) ; la fenêtre à la souris se mesure sous
// Firefox (test/personnes-firefox.mjs) et dans un vrai Grist (labo/run-acces-personne-lecture.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';

installFakeDocument();

const { peopleTab } = await import('../js/sharing/people-window.js');
const { manageBody } = await import('../js/sharing/manage-window.js');
const { accessOf } = await import('../js/sharing/people-model.js');
const { groupsOf } = await import('../js/sharing/sharing-model.js');
const { createI18n } = await import('../js/i18n/i18n.js');

const { t } = createI18n('fr');
const CAM = 'cam@example.com';
const share = (id, target, who, right, extra = {}) => ({ id, Target: target, Person: who, PersonL: who.toLowerCase(), Right: right, Valid: true, Active: true, Author: 'o@x.fr',
  AuthorOwner: true, ...extra });
const walk = (node, list = []) => { if (typeof node === 'string') return list; list.push(node); node.children.forEach(child => walk(child, list)); return list; };
const find = (root, fk) => walk(root).find(node => node.dataset && node.dataset.fk === fk);
const texts = root => walk(root).filter(node => node.tag === 'small' || node.tag === 'b' || node.tag === 'p').map(node => node.textContent);

const groups = groupsOf([{ id: 1, Name: 'Equipe', People: CAM, Count: 1, Source: '', Members: ['L', CAM] }, { id: 3, Name: 'PUI', Source: 'org:Personnes', Node: '0:PUI', Count: 5,
  Members: ['L', CAM] }, { id: 2, Name: 'Référents RH', Source: 'Equipes', Count: 2, Members: ['L', CAM] }]);
const spaceRows = [{ id: 1, Key: 'direction', Name: 'Direction', Sees: ['L', CAM] }];
const shares = [share(1, 'espace:direction', '#Equipe', 'ecriture'), share(2, 'gfs-fichiers:2', CAM, 'lecture', { Author: 'alex@example.com', AuthorOwner: false, End: 1798000000 }),
  share(3, 'espace:direction', 'zoe@example.com', 'lecture', { Author: CAM, AuthorOwner: false })];
const owner = { owner: true, active: true, spaceRows, shareRows: shares, groups };
const ctx = (extra = {}) => {
  const calls = [];
  const base = { t, locale: 'fr', state: owner, person: CAM, view: accessOf({ person: CAM, shares, groups, membersKnown: true, spaces: spaceRows,
    names: { file: () => 'Contrat.pdf', folder: () => '' }, created: [{ key: 'gfs-fichiers:9', space: '', folder: 'Perso' }], raw: { resources: [{ id: 1, tableId: 'Salaires' }],
      rules: [{ resource: 1, aclFormula: `user.Email == "${CAM}"`, memo: '' }] } }), givenOpen: false, howOpen: new Set(), calls, say: text => calls.push(['say', text]), act: act => calls.push(['act', act.kind]), toggleHow: key => calls.push(['how', key]),
  choosePerson: () => calls.push('choose'), toggleGiven: () => calls.push('given'), openDirectory: group => calls.push(['dir', group.org.table]) };
  return { ...base, ...extra };
};

test('sans personne choisie : la phrase, et un bouton « Choisir une personne… » qui ouvre le choix', () => {
  const view = ctx({ person: null, view: null });
  const node = peopleTab(view);
  const button = find(node, 'people-choose');
  assert.equal(button.textContent, t('people.choose'));
  button.listeners.click[0]();
  assert.deepEqual(view.calls, ['choose']);
  assert.ok(texts(node).includes(t('people.lead')));
});

test('un propriétaire : la personne, ses groupes comptés avec leur origine, ses espaces et d\'où ils viennent, ce qu\'on lui a donné, ce qu\'elle a créé et donné', () => {
  const view = ctx();
  const node = peopleTab(view);
  assert.equal(find(node, 'people-person').elements[1].textContent, CAM);
  const all = texts(node).join(' | ');
  assert.match(walk(node).map(item => item.textContent).join(' | '), /Groupes \(3\)/);
  assert.match(all, /Saisi dans/);
  assert.match(all, /Lu dans la table « Equipes »/);
  assert.match(all, /Lu dans l’organigramme de « Personnes »/);
  assert.match(all, /Se change dans la table « Equipes » : .* n’y écrit pas\./);
  assert.match(all, /Écriture · par le groupe « Equipe »/);
  assert.match(all, /Lecture seule · de alex@example\.com · jusqu’au/);
  assert.match(all, /Contrat\.pdf/);
  assert.match(all, /1 fichier/);
  assert.match(all, /1 partage/);
  assert.match(all, /« Salaires »/);
  assert.match(all, /Son accès au document dans Grist/);
  const where = find(node, 'people-where-PUI');
  where.listeners.click[0]();
  assert.deepEqual(view.calls, [['dir', 'Personnes']]);
  assert.equal(find(node, 'people-where-Equipe'), undefined);
});

test('ce que la personne a donné se déplie : les lignes avec le nom de ce qu\'elles ouvrent', () => {
  const closed = peopleTab(ctx());
  assert.equal(find(closed, 'people-given-3'), undefined);
  const toggle = find(closed, 'people-given-toggle');
  assert.equal(toggle.attrs['aria-expanded'], 'false');
  const open = peopleTab(ctx({ givenOpen: true }));
  assert.equal(find(open, 'people-given-3').elements[1].elements[0].textContent, 'Direction');
  assert.equal(find(open, 'people-given-toggle').attrs['aria-expanded'], 'true');
});

test('un administrateur d\'espace : sa phrase dit ses espaces, les groupes disent qui seul les lit, un espace par un groupe qu\'on ne nomme pas dit ses candidats', () => {
  const guest = { owner: false, active: true, admin: { kind: 'spaces', keys: ['direction'] }, spaceRows, shareRows: shares.slice(0, 1), groups: [] };
  const view = accessOf({ person: CAM, shares: shares.slice(0, 1), groups: [], membersKnown: false, spaces: spaceRows, scope: guest.admin });
  const node = peopleTab(ctx({ state: guest, view }));
  const all = texts(node).join(' | ');
  assert.match(all, /Vous administrez « Direction »/);
  assert.match(all, new RegExp(t('people.groups.hidden')));
  assert.match(all, /par un groupe de l’espace \(Equipe\)/);
  assert.match(all, /Ses groupes et leurs membres, ses espaces dont vous n’êtes pas administrateur/);
  assert.doesNotMatch(all, /règles d’accès écrites à la main/);
  // Il ne lit que les lignes posées sur ses espaces : « rien reçu, rien donné » serait faux, la fenêtre dit qu'elle ne le lit pas.
  assert.match(all, new RegExp(t('people.received.hidden')));
  assert.match(all, new RegExp(t('people.given.hidden')));
  assert.doesNotMatch(all, new RegExp(t('people.received.none')));
  assert.doesNotMatch(all, new RegExp(t('people.given.none')));
  assert.doesNotMatch(all, new RegExp(t('people.groups.none')));
  assert.match(walk(node).map(item => item.textContent).join(' | '), /Espaces \(1\)/);
});

test('la fenêtre : un propriétaire a ses onglets dont « Personnes » ; un administrateur n\'a que cet onglet ; un éditeur sans rôle ne lit que à qui s\'adresser', () => {
  const tabs = body => walk(body).filter(node => node.attrs && node.attrs.role === 'tab').map(node => node.dataset.tab || node.textContent);
  const ownerBody = manageBody(ctx({ tab: 'people' }));
  assert.ok(tabs(ownerBody).some(label => /Personnes|people/.test(label)));
  const adminBody = manageBody(ctx({ state: { owner: false, active: true, admin: { kind: 'document' }, spaceRows, shareRows: shares, groups: [] }, tab: 'options', view: null, person: null }));
  assert.deepEqual(tabs(adminBody), []);
  assert.ok(find(adminBody, 'people-choose'));
  const plain = manageBody(ctx({ state: { owner: false, admin: null } }));
  assert.match(texts(plain).join(' '), new RegExp(t('manage.other').slice(0, 20)));
});

test('la personne pas encore lue : une phrase d\'attente, puis celle d\'une lecture qui échoue ', () => {
  const waiting = peopleTab(ctx({ view: null }));
  assert.ok(texts(waiting).join(' ').includes(t('people.reading', { address: CAM })));
  const failed = peopleTab(ctx({ view: null, unreadable: true }));
  assert.ok(texts(failed).join(' ').includes(t('people.unreadable', { address: CAM })));
});

// ---------- lot 2 : les gestes de chaque ligne ----------
const greyed = node => node.attrs['aria-disabled'] === 'true';
const press = node => node.listeners.click[0]({ preventDefault() {} });

test('lot 2, un propriétaire : un groupe tapé se retire et se remplace ; un groupe de table est grisé avec sa raison ; celui de l\'organigramme ouvre l\'annuaire', () => {
  const view = ctx();
  const node = peopleTab(view);
  const remove = find(node, 'people-group-Equipe-remove');
  const replace = find(node, 'people-group-Equipe-replace');
  assert.equal(greyed(remove) || greyed(replace), false);
  press(remove);
  press(replace);
  assert.deepEqual(view.calls.filter(call => Array.isArray(call)).map(call => call.join(':')), ['act:group-remove', 'act:group-replace']);
  const table = find(node, 'people-group-Référents RH-remove');
  assert.equal(greyed(table), true, 'un groupe lu d\'une table ne se change pas ici : grisé, jamais masqué');
  assert.equal(table.attrs.title, t('people.group.why.table', { table: 'Equipes' }));
  press(table);
  assert.deepEqual(view.calls.at(-1), ['say', t('people.group.why.table', { table: 'Equipes' })]);
  assert.equal(find(node, 'people-group-Référents RH-replace'), undefined, 'rien à remplacer dans une table');
  press(find(node, 'people-where-PUI'));
  assert.deepEqual(view.calls.at(-1), ['dir', 'Personnes']);
  assert.equal(find(node, 'people-group-PUI-remove'), undefined);
});

test('lot 2 : le groupe d\'un poste est lu comme tel : « Retirer du groupe » grisé, avec la raison « le poste se change sur la fiche », rien à remplacer ici', () => {
  const posts = groupsOf([{ id: 4, Name: 'Direction RH', Source: 'poste:Personnes', SourceEmail: 'Email', SourceGroup: 'Poste', Node: '3,5', Count: 1, Members: ['L', CAM] }]);
  const view = accessOf({ person: CAM, shares, groups: posts, membersKnown: true, spaces: spaceRows });
  assert.equal(view.groups[0].origin, 'poste');
  assert.equal(view.groups[0].source, 'Personnes');
  const calls = ctx({ view, state: { ...owner, groups: posts } });
  const node = peopleTab(calls);
  const remove = find(node, 'people-group-Direction RH-remove');
  assert.equal(greyed(remove), true);
  assert.equal(remove.attrs.title, t('people.group.why.poste', { table: 'Personnes' }));
  assert.equal(find(node, 'people-group-Direction RH-replace'), undefined);
  assert.match(texts(node).join(' | '), /Suit un poste de « Personnes »/);
  press(remove);
  assert.deepEqual(calls.calls.at(-1), ['say', t('people.group.why.poste', { table: 'Personnes' })]);
});

test('lot 2 : un accès par un groupe se retire de trois façons ; « Comment retirer ? » déplie le panneau, le groupe, l\'exception et « Laisser » y sont', () => {
  const closed = ctx();
  const node = peopleTab(closed);
  assert.equal(find(node, 'people-space-direction-how-panel'), undefined);
  const how = find(node, 'people-space-direction-how');
  assert.equal(how.attrs['aria-expanded'], 'false');
  press(how);
  assert.deepEqual(closed.calls.at(-1), ['how', 'direction']);
  const open = ctx({ howOpen: new Set(['direction']) });
  const panel = peopleTab(open);
  assert.ok(find(panel, 'people-space-direction-how-panel'));
  assert.match(texts(panel).join(' | '), /Cet accès vient du groupe « Equipe »/);
  press(find(panel, 'people-space-direction-group-Equipe'));
  press(find(panel, 'people-space-direction-how-exception'));
  assert.deepEqual(open.calls.filter(call => Array.isArray(call) && call[0] === 'act').map(call => call[1]), ['group-remove', 'exception']);
  assert.ok(find(panel, 'people-space-direction-how-keep'));
});

test('lot 2 : un partage reçu se retire et se remplace, le geste porte la ligne et le nom de ce qu\'elle ouvre', () => {
  const view = ctx();
  const node = peopleTab(view);
  press(find(node, 'people-received-2-remove'));
  press(find(node, 'people-received-2-replace'));
  assert.deepEqual(view.calls.filter(call => Array.isArray(call)).map(call => call[1]), ['remove', 'replace']);
});

test('lot 2 : un administrateur d\'espace écrit l\'exception ou demande à un propriétaire (un message prêt, rien d\'envoyé) ; ses gestes d\'un autre espace sont grisés', () => {
  const guest = { owner: false, active: true, admin: { kind: 'spaces', keys: ['direction'] }, spaceRows, shareRows: shares.slice(0, 1), groups: [] };
  const view = accessOf({ person: CAM, shares: shares.slice(0, 1), groups: [], membersKnown: false, spaces: spaceRows, scope: guest.admin });
  const calls = ctx({ state: guest, view });
  const node = peopleTab(calls);
  const exception = find(node, 'people-space-direction-exception');
  assert.equal(greyed(exception), false);
  press(exception);
  assert.deepEqual(calls.calls.at(-1), ['act', 'exception']);
  const ask = find(node, 'people-space-direction-ask');
  assert.equal(ask.tag, 'a');
  assert.match(ask.attrs.href, /^mailto:/);
  assert.equal(find(node, 'people-group-Equipe-remove'), undefined, 'il ne lit pas les groupes');
});

test('lot 2 : une exception déjà posée grise « Exception : aucun accès ici » avec sa raison, et « Retirer l\'exception » reste libre', () => {
  const lines = [share(1, 'espace:direction', CAM, 'aucun'), share(2, 'espace:direction', '#Equipe', 'lecture')];
  const guest = { owner: false, active: true, admin: { kind: 'spaces', keys: ['direction'] }, spaceRows, shareRows: lines, groups: [] };
  const view = accessOf({ person: CAM, shares: lines, groups: [], membersKnown: false, spaces: spaceRows, scope: guest.admin });
  const calls = ctx({ state: guest, view });
  const node = peopleTab(calls);
  const exception = find(node, 'people-space-direction-exception');
  assert.ok(exception, 'le geste reste visible (grisé, jamais masqué)');
  assert.equal(greyed(exception), true);
  assert.match(exception.attrs.title, /exception existe déjà/);
  press(exception);
  assert.match(String(calls.calls.at(-1)[1]), /exception existe déjà/, 'un clic dit la raison');
  assert.equal(calls.calls.filter(call => Array.isArray(call) && call[0] === 'act').length, 0, 'rien n\'est demandé');
  assert.equal(greyed(find(node, 'people-space-direction-exception-remove')), false);
});

test('lot 2 : un espace donné par l\'adresse a « Retirer » et « Remplacer par… » ; une exception posée a « Retirer l\'exception » ; les lignes de dossier se retirent sous l\'espace', () => {
  const lines = [share(1, 'espace:achats', CAM, 'lecture'), share(2, 'espace:achats', CAM, 'aucun'), share(3, 'dossier:achats/Budget', CAM, 'lecture'),
    share(4, 'dossier:achats/Budget', '#Equipe', 'lecture')];
  const rows = [{ id: 1, Key: 'achats', Name: 'Achats', Sees: ['L', CAM] }];
  const view = accessOf({ person: CAM, shares: lines, groups, membersKnown: true, spaces: rows });
  const node = peopleTab(ctx({ state: { ...owner, spaceRows: rows, shareRows: lines }, view }));
  assert.ok(find(node, 'people-space-achats-remove'));
  assert.ok(find(node, 'people-space-achats-replace'));
  assert.ok(find(node, 'people-space-achats-exception-remove'));
  assert.ok(find(node, 'people-folder-3-remove'), 'la ligne de dossier à son adresse se retire');
  assert.equal(find(node, 'people-folder-4-remove'), undefined, 'celle d\'un groupe ne se retire pas par ici : elle est au groupe');
  assert.match(texts(node).join(' | '), /Achats \/ Budget/);
});

test('lot 2 : un administrateur du document dont le rôle ne couvre pas la ligne voit le geste grisé avec sa raison (jamais masqué)', () => {
  const lines = [share(1, 'espace:achats', CAM, 'lecture')];
  const guestState = { owner: false, active: true, admin: { kind: 'spaces', keys: ['direction'] }, spaceRows, shareRows: lines, groups: [] };
  const view = { ...accessOf({ person: CAM, shares: lines, groups: [], membersKnown: false, spaces: spaceRows }), };
  const node = peopleTab(ctx({ state: guestState, view }));
  const remove = find(node, 'people-space-achats-remove');
  assert.equal(greyed(remove), true);
  assert.equal(remove.attrs.title, t('people.why.denied'));
});

// ---------- 23/12, planches PA-1 et PA-3 de l'audit des quatre modules ----------
const ORDER = root => walk(root).map(node => node.dataset && node.dataset.fk).filter(Boolean);

test('les gestes pour tout reprendre sont sous le nom de la personne, avant ses accès', () => {
  const order = ORDER(peopleTab(ctx()));
  assert.ok(order.indexOf('people-person') < order.indexOf('people-transfer'));
  assert.ok(order.indexOf('people-transfer') < order.indexOf('people-group-Equipe'));
});

test('les sections vides tiennent en une ligne ; une personne sans rien n\'a que cette ligne', () => {
  const empty = accessOf({ person: CAM, shares: [], groups: [], membersKnown: true, spaces: [] });
  const none = peopleTab(ctx({ view: empty, state: { ...owner, shareRows: [], spaceRows: [], groups: [] } }));
  assert.match(find(none, 'people-elsewhere').textContent, /^Rien pour cette personne : aucun groupe, aucun espace, .*aucun partage donné\.$/);
  assert.equal(walk(none).filter(node => node.className === 'sec').length, 1, 'une seule section : ce que GFS ne voit pas');
  const some = accessOf({ person: CAM, shares: [], groups, membersKnown: true, spaces: [] });
  assert.match(find(peopleTab(ctx({ view: some })), 'people-elsewhere').textContent, /^Ailleurs : aucun espace, /);
});

test('l\'annuaire donne le nom et le poste ; sans lui, l\'adresse seule', () => {
  const named = find(peopleTab(ctx({ card: { person: CAM, name: 'Camille Durand', title: 'Directrice' } })), 'people-person');
  assert.match(named.textContent, /Camille Durand/);
  assert.match(named.textContent, /cam@example\.com · Directrice/);
  assert.doesNotMatch(find(peopleTab(ctx()), 'people-person').textContent, /·/);
});

test('le partage pas activé : un seul écran, sans onglet, un seul bouton bleu, la structure et les documents reliés restent à portée', () => {
  const calls = [];
  const off = extra => ({ t, state: { owner: true, active: false, structure: { kind: 'close', label: 'rights.act.close', hint: 'rights.act.close.hint' } }, tab: 'spaces', links: [],
    activate: () => calls.push('activate'), structure: () => calls.push('structure'), go: key => calls.push(['go', key]), say: text => calls.push(['say', text]), ...extra });
  const node = manageBody(off());
  assert.equal(walk(node).filter(item => item.attrs && item.attrs.role === 'tab').length, 0);
  assert.equal(walk(node).filter(item => /\bprimary\b/.test(item.className || '')).length, 1);
  press(find(node, 'manage-activate'));
  press(find(node, 'manage-structure'));
  press(find(node, 'manage-off-other'));
  assert.deepEqual(calls, ['activate', 'structure', ['go', 'other']]);
  const unread = manageBody(off({ state: { owner: true, active: false, structure: null } }));
  assert.equal(greyed(find(unread, 'manage-structure')), true);
  const other = manageBody(off({ tab: 'other' }));
  assert.ok(find(other, 'manage-other-new'), 'relier un document marche sans partage');
  assert.ok(find(other, 'manage-off-back'));
});

test('partage activé : les onglets dans l\'ordre d\'usage, « Options » en dernier', () => {
  const body = manageBody(ctx({ tab: 'people' }));
  const labels = walk(body).filter(node => node.attrs && node.attrs.role === 'tab').map(node => node.textContent);
  assert.deepEqual(labels, ['groups', 'spaces', 'cats', 'people', 'other', 'options'].map(key => t(`manage.tab.${key}`)));
});
