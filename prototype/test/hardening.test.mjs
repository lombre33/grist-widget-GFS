// Les protections de l'audit du 25/11 dans le plan du partage (js/sharing/hardening.js, contrats 11.7 point 14) : un document neuf les reçoit avec le reste ; un document déjà
// partagé les rattrape à « Mettre à jour le partage » (la question le dit, rien d'autre ne change) ; un second passage ne trouve plus rien. Ce que les règles font dans Grist se
// mesure dans un vrai Grist (labo hors dépôt de l'audit, documenté dans les contrats 11.7, point 14).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSharing, targetsOf, shareRules, fileRules, filesTarget } from '../js/sharing/sharing-model.js';
import { hardeningPlan, validCreateFormula, trashRules, frozenIdRules, hiddenListsColumns, hiddenListsRules, receivedRules, deniedFormula, HIDDEN_LISTS }
  from '../js/sharing/hardening.js';
import { dupRule, dupIdRules, dupColumn, duplicatesStep } from '../js/sharing/duplicates.js';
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
  const plain = rule => (/newRec\.AuthorAccess == user\.Access/.test(rule.aclFormula || '') ? { ...rule, aclFormula: rule.aclFormula.replace(' and newRec.Valid', '') } : rule);
  const denies = rule => rule.permissionsText === '-C' && /newRec\.GFS_Dup/.test(rule.aclFormula || '');
  return { ...done, tables: done.tables.filter(row => row.tableId !== 'GFS_Trash'), columns: done.columns.filter(column => column.colId !== 'GFS_Dup'),
    resources: done.resources.filter(row => !gone.includes(row.id)), rules: done.rules.filter(rule => !gone.includes(rule.resource) && !denies(rule)).map(plain) };
}

test('un document neuf : la création des lignes de partage exige une ligne valable, l\'identifiant se fige, la corbeille a ses règles', () => {
  const create = shareRules().find(item => /AuthorAccess == user\.Access/.test(item.formula));
  assert.match(create.formula, /newRec\.Valid$/, 'une ligne qui ne vaut rien est refusée à la création (défaut 5)');
  const fresh = plan(base());
  assert.deepEqual(fresh.hardening, ['identifier', 'trash', 'lists', 'duplicates']);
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
  assert.deepEqual(catchUp.hardening, ['valid', 'identifier', 'trash', 'lists', 'duplicates']);
  assert.equal(catchUp.onlyHardening, true, 'la question dit qu\'on renforce, pas qu\'un fichier manque');
  assert.deepEqual(catchUp.creates, ['GFS_Trash']);
  assert.deepEqual(catchUp.adds, [], 'aucune colonne ajoutée');
  const kinds = catchUp.actions.map(action => action[0]);
  assert.deepEqual([...new Set(kinds)].sort(), ['AddColumn', 'AddRecord', 'AddTable', 'UpdateRecord']);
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
  const frozen = result.actions.filter(action => action[1] === '_grist_ACLResources').map(action => `${action[3].tableId}/${action[3].colIds}`).filter(name => /FileId/.test(name));
  assert.deepEqual(frozen, ['GFS_Files/FileId']);
  const jeton = result.actions.find(action => action[1] === '_grist_ACLResources' && action[3].colIds === 'Jeton');
  const jetonRules = result.actions.filter(action => action[1] === '_grist_ACLRules' && action[3].resource === jeton[2]).map(action => action[3].aclFormula);
  assert.deepEqual(jetonRules, ['user.Access not in [OWNER] and newRec.GFS_Dup'], 'le jeton d\'une app ne se fige pas : il ne s\'écrit pas seulement quand il en ferait un doublon');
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
  assert.ok(!fresh.items.includes(t('rights.ask.sharing.harden.trash')) && fresh.details.text.includes(t('rights.ask.sharing.harden.trash')), 'à l\'activation, les protections sont dans le détail');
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

// Les doublons d'identifiant (défauts 4b et 8, contrats 11.7 point 17) : une colonne de contrôle et la règle de création d'un éditeur qui l'exige fausse.
test('la règle de refus d\'un doublon est la PREMIÈRE de la table des fichiers (mesuré : placée plus loin, elle ne refuse rien) ; la règle de création ne change pas', () => {
  const one = dupRule();
  assert.deepEqual([one.formula, one.rights], ['user.Access not in [OWNER] and newRec.GFS_Dup', '-C']);
  const rules = filesRules();
  assert.deepEqual([rules[0].rights, rules[0].formula], ['-C', one.formula], 'la première : devant les propriétaires, les administrateurs et la création');
  assert.equal(rules.filter(item => /GFS_Dup/.test(item.formula)).length, 1, 'une seule règle la nomme : la création à son nom est restée comme elle était');
  assert.match(rules.find(item => item.rights === '+C').formula, /newRec\.GFS_Author\.lower\(\) == user\.Email\.lower\(\)$/);
  const mirror = fileRules({ ...filesTarget(), set: 'en' }).filter(item => item.rights === '-C');
  assert.equal(mirror.length, 1, 'fileRules la donne ; le résumé de l\'index ne la recopie pas (js/explorer/index-model.js)');
});
// Les règles de la table des PDF, de la première à la dernière, d'après le plan d'un document neuf.
function filesRules() {
  const actions = plan(base()).actions;
  const resource = actions.find(action => action[1] === '_grist_ACLResources' && action[3].tableId === 'GFS_Files' && action[3].colIds === '*')[2];
  return actions.filter(action => action[1] === '_grist_ACLRules' && action[3].resource === resource).map(action => ({ formula: action[3].aclFormula,
    rights: action[3].permissionsText, pos: action[3].rulePos })).sort((a, b) => a.pos - b.pos);
}

test('la colonne de contrôle : vraie quand une autre ligne porte le même identifiant, jamais sur un identifiant vide ; seules les tables qui ont une colonne d\'identifiant l\'ont', () => {
  const column = dupColumn({ table: 'GFS_Files', id: 'FileId' });
  assert.equal(column.formula, 'bool($FileId) and len(GFS_Files.lookupRecords(FileId=$FileId)) > 1');
  assert.deepEqual([column.id, column.type, column.isFormula], ['GFS_Dup', 'Bool', true]);
  assert.deepEqual(dupIdRules().map(item => [item.formula, item.rights]), [['user.Access not in [OWNER] and newRec.GFS_Dup', '-U']]);
  const created = plan(base()).actions.find(action => action[0] === 'AddTable' && action[1] === 'GFS_Files')[2].map(one => one.id);
  assert.ok(created.includes('GFS_Dup'), 'la table des PDF naît avec sa colonne de contrôle');
  const app = plan({ ...withFiles(), tables: [{ id: 7, tableId: 'GFS_Files' }, { id: 8, tableId: 'Publipostage_Modeles' }],
    columns: [{ parentId: 7, colId: 'FileId' }, { parentId: 7, colId: 'Author' }, { parentId: 8, colId: 'Jeton' }], targets: targetsOf([PP]) });
  assert.ok(app.actions.some(action => action[0] === 'AddColumn' && action[1] === 'Publipostage_Modeles' && action[2] === 'GFS_Dup'), 'une table d\'app dont le fichier porte un jeton l\'a aussi');
  const rowIds = plan({ ...withFiles(), tables: [{ id: 7, tableId: 'GFS_Files' }, { id: 8, tableId: 'Autre' }], columns: [{ parentId: 7, colId: 'FileId' }, { parentId: 7, colId: 'Author' }, { parentId: 8, colId: 'Nom' }],
    targets: targetsOf([{ id: 'autre', fichiers: [{ table: 'Autre', colonnes: { id: 'id' } }] }]) });
  assert.ok(!rowIds.actions.some(action => action[1] === 'Autre' && action[2] === 'GFS_Dup'), 'un numéro de ligne est unique par construction : pas de colonne');
});

test('un document déjà partagé : la colonne de contrôle et la règle de refus (en tête) se rattrapent, rien d\'autre ne change, un second passage ne trouve rien', () => {
  const old = before();
  const resource = old.resources.find(row => row.tableId === 'GFS_Files' && row.colIds === '*');
  const first = Math.min(...old.rules.filter(item => item.resource === resource.id).map(item => item.rulePos));
  assert.ok(!old.rules.some(item => /GFS_Dup/.test(item.aclFormula || '')), 'l\'état d\'avant : aucune règle ne nomme la colonne');
  const step = duplicatesStep(old, viewOf(old), { targets: [{ table: 'GFS_Files', id: 'FileId' }], isFiles: () => true });
  assert.deepEqual(step.kinds, ['duplicates']);
  assert.deepEqual(step.actions.map(action => [action[0], action[1], action[2]]), [['AddColumn', 'GFS_Files', 'GFS_Dup']]);
  assert.deepEqual(step.groups.map(group => [group.tableId, group.colIds, group.into, group.before, group.rules.map(item => item.rights)]),
    [['GFS_Files', '*', resource.id, first, ['-C']]], 'la règle s\'ajoute à la table entière ; la table des PDF a déjà son identifiant figé');
  const actions = plan(old).actions;
  const written = actions.filter(action => action[1] === '_grist_ACLRules' && /GFS_Dup/.test(action[3].aclFormula));
  assert.deepEqual(written.map(action => [action[3].resource, action[3].aclFormula, action[3].permissionsText, action[3].rulePos]),
    [[resource.id, 'user.Access not in [OWNER] and newRec.GFS_Dup', '-C', first - 1]], 'devant la première règle de la ressource existante');
  assert.match(written[0][3].memo, /^GFS : Partages · /);
  const columnAt = actions.findIndex(action => action[0] === 'AddColumn' && action[2] === 'GFS_Dup');
  assert.ok(columnAt >= 0 && columnAt < actions.indexOf(written[0]), 'la colonne d\'abord : Grist refuse une règle qui nomme une colonne absente');
  const later = applied(old, plan(old).actions);
  assert.ok(!(plan(later).hardening || []).includes('duplicates'), 'un second passage ne trouve plus rien');
  assert.equal(plan(later).reason, 'already');
});

test('une table dont le plan pose ou repose les règles reçoit la clause avec elles : la question le dit, aucune écriture de plus', () => {
  const none = { ...base(), tables: [], columns: [] };
  assert.deepEqual(duplicatesStep(none, viewOf(none), { targets: [{ table: 'GFS_Files', id: 'FileId' }], isFiles: () => true }),
    { kinds: ['duplicates'], actions: [], groups: [] }, 'une table absente : créée avec sa colonne et sa règle');
  const old = before();
  const reposed = duplicatesStep(old, viewOf(old), { targets: [{ table: 'GFS_Files', id: 'FileId' }], isFiles: () => true, reposed: new Set(['GFS_Files']) });
  assert.deepEqual([reposed.kinds, reposed.actions], [['duplicates'], []]);
  assert.deepEqual(duplicatesStep(old, viewOf(old), { targets: [{ table: 'Annuaires', id: null }], isFiles: () => false }), { kinds: [], actions: [], groups: [] }, 'sans colonne d\'identifiant : rien');
});
