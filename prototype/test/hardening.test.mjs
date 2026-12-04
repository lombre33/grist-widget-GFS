// Les protections de l'audit du 25/11 dans le plan du partage (js/sharing/hardening.js, contrats 11.7 point 14) : un document neuf les reçoit avec le reste ; un document déjà
// partagé les rattrape à « Mettre à jour le partage » (la question le dit, rien d'autre ne change) ; un second passage ne trouve plus rien. Ce que les règles font dans Grist se
// mesure dans un vrai Grist (labo hors dépôt de l'audit, documenté dans les contrats 11.7, point 14).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSharing, targetsOf, shareRules } from '../js/sharing/sharing-model.js';
import { hardeningPlan, validCreateFormula, trashRules, frozenIdRules, hiddenListsColumns, hiddenListsRules, receivedRules, deniedFormula, HIDDEN_LISTS }
  from '../js/sharing/hardening.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { askOptions } from '../js/rights/rights-actions.js';
import { createI18n } from '../js/i18n/i18n.js';
import { base, withFiles, applied } from './sharing-fixtures.mjs';

const plan = existing => planSharing(existing, filesColumns());
const PP = { id: 'publipostage', fichiers: [{ table: 'Publipostage_Modeles', colonnes: { id: 'Jeton' }, exclure: { TypeModele: ['reglages'] } }] };

// Un document partagé avant l'audit : celui qu'un document d'avant écrivait, sans les trois protections.
function before(existing = base()) {
  const done = applied(existing, plan(existing).actions);
  const gone = done.resources.filter(row => (row.tableId === 'GFS_Trash') || (row.tableId === 'GFS_Files' && ['FileId', hiddenListsColumns('en')].includes(row.colIds))).map(row => row.id);
  return { ...done, tables: done.tables.filter(row => row.tableId !== 'GFS_Trash'), resources: done.resources.filter(row => !gone.includes(row.id)),
    rules: done.rules.filter(rule => !gone.includes(rule.resource)).map(rule => (/newRec\.AuthorAccess == user\.Access/.test(rule.aclFormula || '')
      ? { ...rule, aclFormula: rule.aclFormula.replace(' and newRec.Valid', '') } : rule)) };
}

test('un document neuf : la création des lignes de partage exige une ligne valable, l\'identifiant se fige, la corbeille a ses règles', () => {
  const create = shareRules().find(item => /AuthorAccess == user\.Access/.test(item.formula));
  assert.match(create.formula, /newRec\.Valid$/, 'une ligne qui ne vaut rien est refusée à la création (défaut 5)');
  const fresh = plan(base());
  assert.deepEqual(fresh.hardening, ['identifier', 'trash', 'lists']);
  assert.ok(fresh.creates.includes('GFS_Trash'));
  const resources = fresh.actions.filter(action => action[1] === '_grist_ACLResources').map(action => `${action[3].tableId}/${action[3].colIds}`);
  assert.ok(resources.includes('GFS_Files/FileId') && resources.includes('GFS_Trash/*'));
  const table = fresh.actions.findIndex(action => action[0] === 'AddTable' && action[1] === 'GFS_Trash');
  assert.ok(table >= 0 && table < fresh.actions.findIndex(action => action[1] === '_grist_ACLResources'), 'la table avant ses règles');
});

test('un document déjà partagé : les trois protections se rattrapent, rien d\'autre ne change, et un second passage ne trouve rien', () => {
  const old = before();
  const catchUp = plan(old);
  assert.equal(catchUp.ok, true);
  assert.deepEqual(catchUp.hardening, ['valid', 'identifier', 'trash', 'lists']);
  assert.equal(catchUp.onlyHardening, true, 'la question dit qu\'on renforce, pas qu\'un fichier manque');
  assert.deepEqual(catchUp.creates, ['GFS_Trash']);
  assert.deepEqual(catchUp.adds, [], 'aucune colonne ajoutée');
  const kinds = catchUp.actions.map(action => action[0]);
  assert.deepEqual([...new Set(kinds)].sort(), ['AddRecord', 'AddTable', 'UpdateRecord']);
  const update = catchUp.actions.find(action => action[0] === 'UpdateRecord');
  assert.match(update[3].aclFormula, / and newRec\.Valid$/);
  assert.equal(plan(applied(old, catchUp.actions)).reason, 'already');
});

test('la règle de création d\'un document d\'avant l\'anglais (« Valide ») se complète avec ses propres noms ; une règle déjà complète ou d\'une autre sorte est laissée', () => {
  assert.equal(validCreateFormula('x and newRec.AuthorAccess == user.Access', 'Valid'), 'x and newRec.AuthorAccess == user.Access and newRec.Valid');
  assert.equal(validCreateFormula('x and newRec.AuteurAcces == user.Access', 'Valide'), 'x and newRec.AuteurAcces == user.Access and newRec.Valide');
  assert.equal(validCreateFormula('x and newRec.AuthorAccess == user.Access and newRec.Valid', 'Valid'), null);
  assert.equal(validCreateFormula('user.Access in [OWNER]', 'Valid'), null);
});

test('la corbeille : une table d\'avant l\'anglais n\'en reçoit pas une seconde, une table qui porte les règles d\'un autre auteur est laissée, une table qui a déjà les règles aussi', () => {
  const old = before();
  const french = { ...old, tables: [...old.tables, { id: 31, tableId: 'GFS_Corbeille' }] };
  assert.ok(!hardeningPlan(french, viewOf(french), { shared: true }).kinds.includes('trash'));
  const withTable = { ...old, tables: [...old.tables, { id: 32, tableId: 'GFS_Trash' }] };
  const created = plan(withTable);
  assert.ok(created.hardening.includes('trash') && !created.creates.includes('GFS_Trash'), 'la table est là : seules ses règles se posent');
  const foreign = { ...withTable, resources: [...withTable.resources, { id: 90, tableId: 'GFS_Trash', colIds: '*' }],
    rules: [...withTable.rules, { id: 91, resource: 90, aclFormula: '', permissionsText: '-D', memo: 'écrite à la main' }] };
  assert.ok(!plan(foreign).hardening.includes('trash'), 'GFS n\'y touche pas');
});

test('l\'identifiant ne se fige que sur la table des PDF de GFS : une app tient ses jetons', () => {
  const existing = { ...withFiles(), tables: [{ id: 7, tableId: 'GFS_Files' }, { id: 8, tableId: 'Publipostage_Modeles' }],
    columns: [{ parentId: 7, colId: 'FileId' }, { parentId: 7, colId: 'Author' }, { parentId: 8, colId: 'Jeton' }], targets: targetsOf([PP]) };
  const result = plan(existing);
  const frozen = result.actions.filter(action => action[1] === '_grist_ACLResources').map(action => `${action[3].tableId}/${action[3].colIds}`).filter(name => /FileId|Jeton/.test(name));
  assert.deepEqual(frozen, ['GFS_Files/FileId']);
  assert.deepEqual(frozenIdRules().map(item => [item.formula, item.rights]), [['user.Access not in [OWNER]', '-U']]);
});

test('les règles de la corbeille : les propriétaires font tout, chacun lit et vide la sienne, un éditeur n\'y met qu\'à son nom, le reste est refusé', () => {
  assert.deepEqual(trashRules().map(item => item.rights), ['+CRUD', '+RD', '+C', '-CRUD']);
  const [, own, create] = trashRules();
  assert.match(own.formula, /rec\.DeletedBy\.lower\(\) == user\.Email\.lower\(\)/);
  assert.match(create.formula, /user\.Access in \[EDITOR\].*newRec\.DeletedBy\.lower\(\) == user\.Email\.lower\(\)/);
  assert.ok(trashRules().every(item => /^GFS : Partages · /.test(item.memo)), 'retirer le partage les retire avec les autres');
});

test('la question dit ce qui est ajouté : un partage déjà là qui ne manque que de protections se « renforce », un neuf les liste', () => {
  const { t } = createI18n('fr');
  const only = askOptions(t, 'sharing', plan(before()));
  assert.equal(only.title, t('rights.ask.sharing.harden.title'));
  assert.equal(only.confirmLabel, t('rights.ask.sharing.harden.confirm'));
  for (const kind of ['valid', 'identifier', 'trash', 'lists']) assert.ok(only.items.includes(t(`rights.ask.sharing.harden.${kind}`)), kind);
  const fresh = askOptions(t, 'sharing', plan(base()));
  assert.equal(fresh.title, t('rights.ask.sharing.title'));
  assert.ok(fresh.items.includes(t('rights.ask.sharing.harden.trash')));
});

// Les listes d'adresses (défaut 3, choix du porteur du 04/12) : cachées aux non-propriétaires, une règle de colonnes par table de fichiers ; ce que l'explorateur lit pour
// griser les gestes reste lisible.
test('les listes d\'adresses : lecteurs, refusés, dossier privé et calcul sont cachés aux non-propriétaires ; qui écrit ou administre reste lisible', () => {
  assert.deepEqual(hiddenListsRules().map(item => [item.formula, item.rights]), [['user.Access not in [OWNER]', '-R']]);
  for (const kept of ['GFS_Writers', 'GFS_Admins', 'GFS_CatsWrite', 'GFS_Author', 'GFS_Direct', 'GFS_Seen']) assert.ok(!HIDDEN_LISTS.includes(kept), `${kept} reste lisible`);
  for (const hidden of ['GFS_Readers', 'GFS_Denied', 'GFS_Folder', 'GFS_Calc']) assert.ok(HIDDEN_LISTS.includes(hidden), `${hidden} est caché`);
  assert.equal(hiddenListsColumns('fr'), 'GFS_Lecteurs,GFS_Refus,GFS_Dossier,GFS_Ids,GFS_Calc,GFS_Cats', 'une table qui garde ses noms d\'avant : ses colonnes, pas des colonnes absentes');
  const resources = plan(base()).actions.filter(action => action[1] === '_grist_ACLResources').map(action => `${action[3].tableId}/${action[3].colIds}`);
  assert.ok(resources.includes(`GFS_Files/${hiddenListsColumns('en')}`));
});

// Les fichiers reçus d'un autre document (défaut 7, choix du porteur du 04/12 : « Les propriétaires seulement »).
const RECEIVED = ['FileId', 'Name', 'Type', 'Date', 'Author', 'Content', 'Size', 'Origin'];
const withReceived = (table = 'GFS_Received', columns = RECEIVED, extra = {}) => {
  const old = applied(base(), plan(base()).actions);
  return { ...old, tables: [...old.tables, { id: 60, tableId: table }], columns: [...old.columns, ...columns.map(colId => ({ parentId: 60, colId }))], ...extra };
};
const receivedOf = result => result.actions.filter(action => action[0] === 'AddColumn' && /^GFS_Rec/.test(action[1]));

test('une table reçue reçoit ses deux marques, la colonne des refus et ses règles : les propriétaires seuls avant l\'acceptation, tout le document après', () => {
  const result = plan(withReceived());
  assert.ok(result.hardening.includes('received'));
  assert.deepEqual(receivedOf(result).map(action => action[2]), ['Accepted', 'Refused', 'GFS_Denied'], 'rien d\'autre n\'est ajouté à la table de l\'envoyeur');
  const denied = receivedOf(result).find(action => action[2] === 'GFS_Denied');
  assert.equal(denied[3].isFormula, true);
  assert.ok(result.actions.findIndex(action => action === denied) > result.actions.findIndex(action => action[0] === 'AddTable' && action[1] === 'GFS_Groups'),
    'la colonne des refus lit les partages et les groupes : leurs tables d\'abord');
  const group = result.actions.filter(action => action[1] === '_grist_ACLResources').map(action => action[3]).find(resource => resource.tableId === 'GFS_Received');
  assert.equal(group.colIds, '*');
  assert.deepEqual(receivedRules('Accepted').map(item => item.rights), ['+CRUD', '+R', '-CRUD']);
  assert.match(receivedRules('Accepted')[1].formula, /^user\.Email and rec\.Accepted and user\.Email\.lower\(\) not in rec\.GFS_Denied$/);
  assert.ok(receivedRules('Accepted').every(item => /^GFS : Partages · /.test(item.memo)), 'retirer le partage les retire avec les autres');
});

test('la colonne des refus : ceux à qui « aucun accès » est donné sur tout le document, par adresse ou par groupe, jamais une catégorie', () => {
  const text = deniedFormula();
  assert.match(text, /GFS_Shares\.lookupRecords\(Target="\*"\)/);
  assert.match(text, /p\.Right != "aucun"/);
  assert.match(text, /GFS_Groups\.lookupOne\(NameL=p\.PersonL\[1:\]\)/);
  assert.match(text, /not p\.PersonL\.startswith\("@"\)/);
});

test('une table reçue d\'avant l\'anglais (marques « Accepte », « Refuse ») garde ses noms ; une table qui a déjà ses marques n\'en reçoit pas ; une table qui porte une règle est laissée', () => {
  const french = withReceived('GFS_Recus', ['Identifiant', 'Nom', 'Type', 'Date', 'Auteur', 'Contenu', 'Taille', 'Origine', 'Accepte', 'Refuse']);
  const result = plan(french);
  assert.deepEqual(receivedOf(result).map(action => action[2]), ['GFS_Denied']);
  const rules = result.actions.filter(action => action[1] === '_grist_ACLRules').map(action => action[3].aclFormula);
  assert.ok(rules.some(formula => /rec\.Accepte and/.test(formula)), 'la règle lit la marque de la table');
  const foreign = withReceived('GFS_Received', RECEIVED, {});
  foreign.resources = [...foreign.resources, { id: 80, tableId: 'GFS_Received', colIds: '*' }];
  foreign.rules = [...foreign.rules, { id: 81, resource: 80, aclFormula: '', permissionsText: '-D', memo: 'écrite à la main' }];
  assert.ok(!(plan(foreign).hardening || []).includes('received'), 'une règle qui est déjà là : GFS n\'y touche pas');
  const done = plan(applied(withReceived(), plan(withReceived()).actions));
  assert.ok(done.reason === 'already' || !done.hardening.includes('received'), 'un second passage ne trouve plus rien');
});

test('un partage dont la table est d\'avant l\'anglais n\'a pas de colonne des refus : les tables reçues attendent la mise à jour des noms', () => {
  const old = withReceived();
  const inFrench = { ...old, columns: old.columns.filter(column => !['PersonL', 'Valid', 'Active'].includes(column.colId)) };
  assert.ok(!hardeningPlan(inFrench, viewOf(inFrench), { shared: true }).kinds.includes('received'));
});

// La vue que le plan prend du document (tables, colonnes) : assez pour `hardeningPlan` appelé seul.
function viewOf(existing) {
  const hasTable = name => existing.tables.some(row => row.tableId === name);
  const columnsOf = table => new Set(existing.columns.filter(col => col.parentId === (existing.tables.find(row => row.tableId === table) || {}).id).map(col => col.colId));
  return { hasTable, columnsOf };
}
