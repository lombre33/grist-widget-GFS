// Les protections de l'audit du 25/11 dans le plan du partage (js/sharing/hardening.js, contrats 11.7 point 14) : un document neuf les reçoit avec le reste ; un document déjà
// partagé les rattrape à « Mettre à jour le partage » (la question le dit, rien d'autre ne change) ; un second passage ne trouve plus rien. Ce que les règles font dans Grist se
// mesure dans un vrai Grist (labo hors dépôt de l'audit, documenté dans les contrats 11.7, point 14).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSharing, targetsOf, shareRules } from '../js/sharing/sharing-model.js';
import { hardeningPlan, validCreateFormula, trashRules, frozenIdRules } from '../js/sharing/hardening.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { askOptions } from '../js/rights/rights-actions.js';
import { createI18n } from '../js/i18n/i18n.js';
import { base, withFiles, applied } from './sharing-fixtures.mjs';

const plan = existing => planSharing(existing, filesColumns());
const PP = { id: 'publipostage', fichiers: [{ table: 'Publipostage_Modeles', colonnes: { id: 'Jeton' }, exclure: { TypeModele: ['reglages'] } }] };

// Un document partagé avant l'audit : celui qu'un document d'avant écrivait, sans les trois protections.
function before(existing = base()) {
  const done = applied(existing, plan(existing).actions);
  const gone = done.resources.filter(row => (row.tableId === 'GFS_Trash') || (row.tableId === 'GFS_Files' && row.colIds === 'FileId')).map(row => row.id);
  return { ...done, tables: done.tables.filter(row => row.tableId !== 'GFS_Trash'), resources: done.resources.filter(row => !gone.includes(row.id)),
    rules: done.rules.filter(rule => !gone.includes(rule.resource)).map(rule => (/newRec\.AuthorAccess == user\.Access/.test(rule.aclFormula || '')
      ? { ...rule, aclFormula: rule.aclFormula.replace(' and newRec.Valid', '') } : rule)) };
}

test('un document neuf : la création des lignes de partage exige une ligne valable, l\'identifiant se fige, la corbeille a ses règles', () => {
  const create = shareRules().find(item => /AuthorAccess == user\.Access/.test(item.formula));
  assert.match(create.formula, /newRec\.Valid$/, 'une ligne qui ne vaut rien est refusée à la création (défaut 5)');
  const fresh = plan(base());
  assert.deepEqual(fresh.hardening, ['identifier', 'trash']);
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
  assert.deepEqual(catchUp.hardening, ['valid', 'identifier', 'trash']);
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
  for (const kind of ['valid', 'identifier', 'trash']) assert.ok(only.items.includes(t(`rights.ask.sharing.harden.${kind}`)), kind);
  const fresh = askOptions(t, 'sharing', plan(base()));
  assert.equal(fresh.title, t('rights.ask.sharing.title'));
  assert.ok(fresh.items.includes(t('rights.ask.sharing.harden.trash')));
});

// La vue que le plan prend du document (tables, colonnes) : assez pour `hardeningPlan` appelé seul.
function viewOf(existing) {
  const hasTable = name => existing.tables.some(row => row.tableId === name);
  const columnsOf = table => new Set(existing.columns.filter(col => col.parentId === (existing.tables.find(row => row.tableId === table) || {}).id).map(col => col.colId));
  return { hasTable, columnsOf };
}
