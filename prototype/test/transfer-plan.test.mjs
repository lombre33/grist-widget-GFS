// « Accès d'une personne », lot 3 (22/12 ; contrats 11.7, point 13.s) : le plan de « Tout transférer à… » et de « Retirer tous ses accès… », et le retour en
// arrière. Du code pur ; ce que Grist en fait se mesure dans un vrai Grist (labo/run-acces-personne-reprise.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { planTransfer } from '../js/sharing/transfer-plan.js';
import { Ops } from '../js/sharing/transfer-ops.js';
import { planUndo, readReprises, repriseRecord, reprisesToDrop } from '../js/sharing/transfer-undo.js';

const CAM = 'cam@example.com';
const DOM = 'dom@example.com';
const row = (id, target, person, right, extra = {}) => ({ id, Target: target, Person: person, PersonL: person.toLowerCase(), Right: right, Download: false, End: null,
  Author: 'chef@example.com', AuthorAccess: 'owners', AuthorOwner: true, Valid: true, Active: true, ...extra });
const nonOwner = { Author: CAM, AuthorAccess: 'editors', AuthorOwner: false };
const shares = [
  row(1, 'espace:achats', CAM, 'lecture'),
  row(2, 'espace:direction', '#Equipe', 'ecriture'),
  row(3, 'gfs-fichiers:2', CAM, 'lecture', { Author: 'alex@example.com', AuthorOwner: false, AuthorAccess: 'editors' }),
  row(4, 'espace:achats', DOM, 'ecriture'),
  row(5, '*', CAM, 'admin'),
  row(6, 'espace:direction', CAM, 'aucun'),
  row(7, `dossier:moi:${CAM}/Budget`, 'sam@example.com', 'lecture', nonOwner),
  row(8, `dossier:moi:${CAM}//5`, 'zoe@example.com', 'ecriture', nonOwner),
  row(9, 'gfs-fichiers:7', 'zoe@example.com', 'lecture', nonOwner),
  row(10, 'espace:achats', 'sam@example.com', 'lecture', nonOwner),
  row(11, 'gfs-fichiers:3', 'sam@example.com', 'lecture', { Author: 'chef@example.com' }),
  row(12, `dossier:moi:${CAM}//2`, 'lea@example.com', 'lecture'),
];
const groupRows = [{ id: 1, Name: 'Equipe', People: `${CAM}\nesp@example.com`, Source: '', Members: ['L', CAM, 'esp@example.com'], Count: 2 },
  { id: 2, Name: 'Référents', People: '', Source: 'Equipes', Members: ['L', CAM], Count: 1 },
  { id: 3, Name: 'Postes', People: '', Source: 'poste:Personnes', SourceEmail: 'Email', SourceGroup: 'Poste', Node: '3', Members: ['L', CAM], Count: 1 }];
const filing = [
  { id: 1, User: CAM, App: 'gfs-fichiers', File: '7', Favorite: false, Folder: 'Budget', Value: '' },
  { id: 2, User: CAM, App: '', File: '', Favorite: false, Folder: 'Budget', Value: '' },
  { id: 5, User: CAM, App: '', File: '', Favorite: false, Folder: 'Archives', Value: '' },
  { id: 6, User: CAM, App: 'gfs-suivi', File: 'l1', Favorite: false, Folder: 'Reçu', Value: '[]' },
  { id: 7, User: DOM, App: '', File: '', Favorite: false, Folder: 'Archives', Value: '' },
  { id: 8, User: DOM, App: 'gfs-fichiers', File: '9', Favorite: true, Folder: '', Value: '' },
  { id: 9, User: '@reprise', App: 'gfs', File: '2026-12-22T10:00:00Z', Value: '{}' },
];
const targets = [{ table: 'GFS_Files', prefix: 'gfs-fichiers:', id: 'FileId', author: 'GFS_Author', stamped: true, open: '' }];
const tables = { GFS_Files: { id: [10, 11, 12, 13], FileId: ['7', '8', '9', '3'], GFS_Author: [CAM, 'zoe@example.com', DOM, CAM], Author: [CAM, 'zoe@example.com', DOM, 'Camille'] } };
const input = { from: CAM, to: DOM, operator: 'chef@example.com', shares, groupRows, filing, targets, tables, options: { files: true, given: 'keep' } };
const act = (plan, kind, table) => plan.actions.filter(action => action[0] === kind && action[1] === table);

test('transférer : les lignes de la personne passent à l\'autre, se fondent avec les siennes, les exceptions restent', () => {
  const plan = planTransfer(input);
  assert.equal(plan.ok, true);
  const change = id => (plan.steps.find(step => step.k === 'set' && step.t === 'GFS_Shares' && step.id === id) || { c: {} }).c;
  assert.deepEqual(change(3).Person, [CAM, DOM]);
  assert.deepEqual(change(5).Person, [CAM, DOM]);
  assert.equal(change(6).Person, undefined, 'une exception ne passe pas');
  assert.equal(change(1).Person, undefined, 'la ligne d\'Achats se fond avec celle de dom');
  assert.deepEqual(change(4), {}, 'la ligne de dom est déjà plus forte (écriture) : rien à y changer');
  assert.deepEqual(act(plan, 'RemoveRecord', 'GFS_Shares'), [['RemoveRecord', 'GFS_Shares', 1]], 'la ligne de la personne, fondue dans celle de dom, part');
  assert.deepEqual(plan.actions.find(action => action[0] === 'BulkUpdateRecord' && action[1] === 'GFS_Shares' && action[3].Person), ['BulkUpdateRecord', 'GFS_Shares', [3, 5], { Person: [DOM, DOM] }]);
  assert.equal(plan.sections.lines.exceptions, 1);
  assert.equal(plan.sections.lines.merged.length, 1);
  assert.equal(plan.sections.lines.moved.length, 2);
});

test('transférer : les groupes saisis changent d\'adresse ; ceux d\'une table ou d\'un poste se listent « à faire ailleurs »', () => {
  const plan = planTransfer(input);
  assert.deepEqual(plan.actions.find(action => action[1] === 'GFS_Groups'), ['UpdateRecord', 'GFS_Groups', 1, { People: `${DOM}\nesp@example.com` }]);
  assert.deepEqual(plan.sections.groups.moved, [{ name: 'Equipe', already: false }]);
  assert.deepEqual(plan.sections.groups.elsewhere.map(item => [item.name, item.origin]), [['Postes', 'poste'], ['Référents', 'table']]);
  const there = planTransfer({ ...input, groupRows: [{ ...groupRows[0], People: `${CAM}\n${DOM}` }] });
  assert.deepEqual(there.actions.find(action => action[1] === 'GFS_Groups')[3], { People: DOM }, 'déjà dans le groupe : elle en sort seulement');
  assert.equal(there.sections.groups.moved[0].already, true);
});

test('transférer : ses fichiers (auteur et auteur affiché), son rangement et ses dossiers de « Moi » suivent ; un dossier déjà là se fond', () => {
  const plan = planTransfer(input);
  const files = plan.actions.filter(action => action[1] === 'GFS_Files');
  const shown = files.find(action => action[3].Author);
  assert.equal(shown[2], 10, 'l\'auteur affiché ne change que s\'il était le sien');
  assert.deepEqual(files.map(action => [action[0], action[2]]), [['UpdateRecord', 10], ['UpdateRecord', 13]]);
  assert.equal(plan.sections.files.count, 2);
  assert.equal(plan.sections.files.filing, 1, 'la ligne de rangement du fichier passe');
  assert.equal(plan.sections.files.folders, 1, 'le dossier « Budget » passe (une ligne d\'état)');
  assert.equal(plan.sections.files.merged, 1, 'le dossier « Archives » existe déjà chez dom : ses partages par numéro iront vers le sien');
  assert.equal(plan.sections.files.otherRows, 1, 'les dossiers suivis de la personne restent');
  const move = plan.actions.filter(action => action[1] === 'GFS_Filing');
  assert.deepEqual(move.find(action => action[0] === 'BulkUpdateRecord'), ['BulkUpdateRecord', 'GFS_Filing', [1, 2], { User: [DOM, DOM] }]);
  assert.deepEqual(move.filter(action => action[0] === 'RemoveRecord'), [['RemoveRecord', 'GFS_Filing', 5]]);
});

test('transférer : les partages d\'un dossier de « Moi » changent d\'adresse ; celui d\'un éditeur passe au nom de qui fait la reprise', () => {
  const plan = planTransfer(input);
  const byPath = plan.steps.find(step => step.t === 'GFS_Shares' && step.id === 7);
  assert.deepEqual(byPath.c.Target, [`dossier:moi:${CAM}/Budget`, `dossier:moi:${DOM}/Budget`]);
  assert.deepEqual(byPath.c.Author, [CAM, 'chef@example.com'], 'un éditeur n\'est plus l\'administrateur du dossier : la ligne passe à qui fait la reprise');
  assert.deepEqual(byPath.c.AuthorAccess, ['editors', 'owners']);
  const byId = plan.steps.find(step => step.t === 'GFS_Shares' && step.id === 8);
  assert.equal(byId.c.Target[1], `dossier:moi:${DOM}//7`, 'le dossier « Archives » existe déjà chez dom : le partage par numéro suit le sien');
  const kept = plan.steps.find(step => step.t === 'GFS_Shares' && step.id === 12);
  assert.equal(kept.c.Target[1], `dossier:moi:${DOM}//2`, 'un dossier qui passe garde son numéro');
  assert.equal(kept.c.Author, undefined, 'écrit par un propriétaire : il vaut encore');
  assert.equal(plan.sections.files.retargeted, 3);
  assert.equal(plan.sections.files.adopted, 2);
});

test('transférer : ce qu\'elle a donné se garde (et le plan compte ce qui ne vaudra plus) ou se retire', () => {
  const keep = planTransfer(input);
  assert.equal(keep.sections.given.count, 2, 'la ligne 9 (son fichier) et la ligne 10 (Achats, sous son administration) ; les dossiers de « Moi » sont à part');
  assert.equal(keep.sections.given.ceasing, 2);
  const drop = planTransfer({ ...input, options: { files: true, given: 'remove' } });
  assert.equal(drop.sections.given.ceasing, 0);
  const gone = drop.actions.find(action => action[0] === 'BulkRemoveRecord' && action[1] === 'GFS_Shares');
  assert.ok(gone && gone[2].includes(9) && gone[2].includes(10));
});

test('sans les fichiers : ni l\'auteur ni le rangement ne bougent', () => {
  const plan = planTransfer({ ...input, options: { files: false, given: 'keep' } });
  assert.equal(plan.actions.some(action => ['GFS_Files', 'GFS_Filing'].includes(action[1])), false);
  assert.equal(plan.sections.files.count, 0);
});

test('retirer tous ses accès : lignes et groupes saisis retirés, rien ne passe à personne, ses fichiers ne bougent pas', () => {
  const plan = planTransfer({ ...input, mode: 'remove', to: '' });
  assert.equal(plan.ok, true);
  assert.equal(plan.actions.some(action => ['GFS_Files', 'GFS_Filing'].includes(action[1])), false);
  assert.deepEqual(plan.actions.find(action => action[1] === 'GFS_Groups'), ['UpdateRecord', 'GFS_Groups', 1, { People: 'esp@example.com' }]);
  assert.equal(plan.sections.lines.removed.length, 3);
  assert.equal(plan.sections.lines.exceptions, 1);
});

test('refus : la même personne, personne, ou rien à écrire', () => {
  assert.equal(planTransfer({ ...input, to: CAM }).reason, 'same');
  assert.equal(planTransfer({ ...input, to: '' }).reason, 'missing');
  assert.equal(planTransfer({ ...input, from: 'nobody@example.com' }).reason, 'none');
});

test('une exception d\'un seul côté est un conflit : la ligne reste', () => {
  const lines = [row(1, 'espace:achats', CAM, 'lecture'), row(2, 'espace:achats', DOM, 'aucun')];
  const plan = planTransfer({ ...input, shares: lines, groupRows: [], filing: [], tables: {}, options: { files: false } });
  assert.equal(plan.ok, false);
  assert.equal(plan.sections.lines.conflicts.length, 1);
});

test('Ops : les changements d\'une même ligne se fondent, un changement vide disparaît, plusieurs lignes partent en un lot', () => {
  const ops = new Ops();
  ops.set('T', { id: 1, A: 'x', B: 1 }, { A: 'y' }).set('T', { id: 1, A: 'x', B: 1 }, { B: 2 }).set('T', { id: 2, A: 'x', B: 1 }, { A: 'x' });
  assert.deepEqual(ops.actions(), [['UpdateRecord', 'T', 1, { A: 'y', B: 2 }]]);
  ops.set('T', { id: 3, A: 'x', B: 1 }, { A: 'y', B: 2 });
  assert.deepEqual(ops.actions(), [['BulkUpdateRecord', 'T', [1, 3], { A: ['y', 'y'], B: [2, 2] }]]);
  ops.del('T', { id: 1, A: 'x', B: 1 }, ['A']);
  assert.equal(ops.actions().some(action => action[0] === 'UpdateRecord' && action[2] === 1), false, 'une ligne retirée n\'est plus à changer');
});

test('retour en arrière : les valeurs reviennent, les lignes retirées se remettent avec leur auteur ; ce qui a changé depuis se liste', () => {
  const plan = planTransfer(input);
  const saved = { steps: plan.steps };
  const after = new Map();
  const current = { GFS_Shares: shares.map(item => ({ ...item })), GFS_Groups: groupRows.map(item => ({ ...item })), GFS_Filing: filing.map(item => ({ ...item })),
    GFS_Files: tables.GFS_Files.id.map((id, i) => ({ id, GFS_Author: tables.GFS_Files.GFS_Author[i], Author: tables.GFS_Files.Author[i] })) };
  // l'état d'après : chaque `set` écrit, chaque `del` retiré
  for (const step of plan.steps) {
    const list = current[step.t];
    if (step.k === 'set') { const target = list.find(item => item.id === step.id); for (const [column, [, next]] of Object.entries(step.c)) target[column] = next; }
    else list.splice(list.findIndex(item => item.id === step.id), 1);
  }
  after.set('x', 1);
  const undo = planUndo(saved, current);
  assert.equal(undo.skipped.length, 0);
  const adds = undo.actions.filter(action => action[0] === 'AddRecord' && action[1] === 'GFS_Shares');
  assert.ok(adds.length >= 1);
  assert.equal(adds[0][3].Author, 'chef@example.com', 'l\'auteur d\'origine se redonne');
  assert.ok(adds[0][3].AuthorAccess);
  assert.ok(adds.every(action => Number.isInteger(action[2])), 'la ligne remise reprend son numéro (un partage de dossier par numéro la retrouve)');
  const taken = planUndo(saved, { ...current, GFS_Shares: [...current.GFS_Shares, { id: adds[0][2], Target: 'x', Person: 'p' }] });
  assert.equal(taken.actions.find(action => action[0] === 'AddRecord' && action[3].Author === 'chef@example.com' && action[3].Target === adds[0][3].Target).at(2), null,
    'numéro pris depuis : Grist en donne un');
  // quelqu'un a changé la personne de la ligne 3 depuis : elle ne revient pas, le reste revient
  current.GFS_Shares.find(item => item.id === 3).Person = 'autre@example.com';
  const partial = planUndo(saved, current);
  assert.deepEqual(partial.skipped.filter(item => item.reason === 'changed').map(item => [item.table, item.id, item.column]), [['GFS_Shares', 3, 'Person']]);
});

test('les reprises gardées : relues, la plus récente d\'abord, dix au plus', () => {
  const rows = Array.from({ length: 12 }, (_, i) => ({ id: 100 + i, ...repriseRecord({ at: `2026-12-22T10:${String(i).padStart(2, '0')}:00Z`, by: 'chef@example.com', from: CAM, to: DOM, mode: 'transfer', total: i,
    steps: [] }) }));
  const list = readReprises([...rows, { id: 1, User: CAM, App: 'x', File: 'y', Value: '' }, { id: 2, User: '@reprise', App: 'gfs', File: 'z', Value: 'pas du JSON' }]);
  assert.equal(list.length, 12);
  assert.equal(list[0].n, 11);
  assert.deepEqual(reprisesToDrop(rows).length, 3, 'une de plus à écrire : il reste dix lignes');
  assert.deepEqual(reprisesToDrop(rows), [102, 101, 100]);
});
