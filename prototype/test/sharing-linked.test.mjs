// Les tables liées à un fichier (contrats 2.4 `fichiers[].partage.liees`, 11.19 ; js/sharing/sharing-linked.js) : les événements d'un agenda suivent le partage de leur
// agenda. Les règles se mesurent dans un vrai Grist (labo/run-agendas-liees.mjs, faits vérifiés 231) ; ici, le plan et les règles qu'il écrit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { planSharing, planUnsharing, fileRules, linkedTableRules, targetsOf, isSharingNote, HELPERS } from '../js/sharing/sharing-model.js';
import { linkedColumns, LINKED_LISTS } from '../js/sharing/sharing-linked.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { base, applied } from './sharing-fixtures.mjs';

const CAL = { id: 'calendrier', fichiers: [{ table: 'Calendrier_Agendas', colonnes: { id: 'id', nom: 'Name' },
  partage: { liees: [{ table: 'Calendrier_Events', colonne: 'Agenda' }] } }] };
const AG = { id: 7, tableId: 'Calendrier_Agendas' };
const EV = { id: 8, tableId: 'Calendrier_Events' };
const REF = { parentId: 8, colId: 'Agenda', type: 'Ref:Calendrier_Agendas' };
// Un document qui porte les deux tables ; `events: false` : l'app n'a pas encore créé celle des événements.
const doc = ({ events = true, ref = REF, extra = {} } = {}) => ({ ...base(), tables: [AG, ...(events ? [EV] : [])],
  columns: [{ parentId: 7, colId: 'Name', type: 'Text' }, ...(events ? [{ parentId: 8, colId: 'Title', type: 'Text' }, ...(ref ? [ref] : [])] : [])],
  targets: targetsOf([CAL]), files: { Calendrier_Agendas: [1, 2] }, ...extra });
const rulesOf = (state, tableId) => state.rules.filter(item => (state.resources.find(res => res.id === item.resource) || {}).tableId === tableId);
// Les règles de la table entière (celle de l'auteur écrit par Grist, sur sa seule colonne, vient en plus pour le fichier).
const wholeTable = (state, tableId) => rulesOf(state, tableId).filter(item => (state.resources.find(res => res.id === item.resource) || {}).colIds === '*');

test('les cibles portent les tables liées du manifeste (`partage.liees`) ; sans déclaration, aucune', () => {
  const [, , agendas] = targetsOf([CAL]);
  assert.deepEqual(agendas.linked, [{ table: 'Calendrier_Events', colonne: 'Agenda' }]);
  const [, , plain] = targetsOf([{ id: 'x', fichiers: [{ table: 'X_Fichiers', colonnes: { id: 'id' } }] }]);
  assert.deepEqual(plain.linked, []);
});

test('les colonnes d\'une table liée : les six listes du fichier recopiées par la Référence, sous les mêmes noms que sur le fichier', () => {
  const columns = linkedColumns({ colonne: 'Agenda' });
  assert.deepEqual(columns.map(column => column.id), ['GFS_Readers', 'GFS_Writers', 'GFS_Admins', 'GFS_Denied', 'GFS_Cats', 'GFS_CatsWrite']);
  assert.deepEqual(columns.map(column => column.id), LINKED_LISTS);
  assert.ok(columns.every(column => HELPERS.includes(column.id)), 'chaque nom est celui d\'une colonne d\'aide de la table du fichier');
  assert.equal(columns[0].formula, 'return tuple($Agenda.GFS_Readers or ())');
  assert.ok(columns.every(column => column.isFormula && column.type === 'Any'));
});

test('les règles d\'une table liée : celles du fichier, sans la création « à son nom » ; écrire ou administrer ne sort pas la ligne de son fichier (`newRec`)', () => {
  const [, , agendas] = targetsOf([CAL]);
  const rules = linkedTableRules(agendas);
  assert.deepEqual(rules.map(rule => rule.rights), ['+CRUD', '-CRUD', '+RUD', '+RUD', '+R', '+C', '-CRUD']);
  assert.ok(rules.every(rule => isSharingNote(rule.memo)), 'chaque règle porte la note de GFS : « retirer le partage » les retire avec les autres');
  assert.ok(!rules.some(rule => /GFS_Author|GFS_Folder/.test(rule.formula)), 'la table liée n\'a ni auteur ni dossier');
  const [, , admins, writers, readers, create] = rules;
  for (const rule of [admins, writers]) assert.match(rule.formula, /newRec\.GFS_(Admins|Writers)/, 'la ligne reste dans un fichier où l\'on a le droit');
  assert.doesNotMatch(readers.formula, /newRec/, 'une règle de lecture ne cite que rec');
  assert.doesNotMatch(create.formula, /\brec\.GFS_/, 'à la création, seule la ligne qui naît compte');
  assert.match(create.formula, /newRec\.GFS_Writers/);
  assert.match(create.formula, /newRec\.GFS_Admins/);
  assert.ok(fileRules(agendas).length >= rules.length, 'pas plus de règles que le fichier');
});

test('les règles d\'une table liée suivent le jeu de noms du fichier : celui d\'avant (français) quand le fichier l\'a gardé', () => {
  const [, , agendas] = targetsOf([CAL]);
  const before = { ...agendas, set: 'fr' };
  const rules = linkedTableRules(before);
  assert.ok(rules.some(rule => /GFS_Ecrivains/.test(rule.formula)));
  assert.ok(!rules.some(rule => /GFS_Writers|GFS_Readers/.test(rule.formula)));
  assert.match(rules[2].formula, /newRec\.GFS_Admins/, 'les noms qui n\'ont pas changé restent');
  assert.equal(linkedColumns({ colonne: 'Agenda' }, text => text.replace('GFS_Readers', 'GFS_Lecteurs'))[0].id, 'GFS_Lecteurs');
});

test('activer le partage avec une table liée : ses six colonnes d\'aide et ses règles sont dans la MÊME liasse que celles du fichier, et le plan le dit', () => {
  const plan = planSharing(doc(), filesColumns());
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.linkedTables, ['Calendrier_Events']);
  const copies = plan.actions.filter(([kind, table]) => kind === 'AddColumn' && table === 'Calendrier_Events');
  assert.deepEqual(copies.map(action => action[2]), LINKED_LISTS);
  assert.deepEqual(plan.adds.filter(name => name.startsWith('Calendrier_Events.')), LINKED_LISTS.map(name => `Calendrier_Events.${name}`));
  const next = applied(doc(), plan.actions);
  assert.equal(rulesOf(next, 'Calendrier_Events').length, 7);
  assert.equal(wholeTable(next, 'Calendrier_Agendas').length, 7, 'le fichier garde les siennes');
  const fileHelpers = plan.actions.findIndex(([kind, table, id]) => kind === 'AddColumn' && table === 'Calendrier_Agendas' && id === 'GFS_Readers');
  const linkedHelpers = plan.actions.findIndex(([kind, table, id]) => kind === 'AddColumn' && table === 'Calendrier_Events' && id === 'GFS_Readers');
  assert.ok(fileHelpers >= 0 && fileHelpers < linkedHelpers, 'les colonnes du fichier d\'abord : les formules de la table liée les lisent');
});

test('sans table liée dans le document, ou sans Référence vers le fichier : le plan ne touche à rien d\'autre et ne se plaint pas', () => {
  const none = planSharing(doc({ events: false }), filesColumns());
  assert.equal(none.ok, true);
  assert.equal(none.linkedTables, undefined);
  assert.ok(!none.actions.some(([, table]) => table === 'Calendrier_Events'));
  const text = planSharing(doc({ ref: { parentId: 8, colId: 'Agenda', type: 'Text' } }), filesColumns());
  assert.equal(text.linkedTables, undefined, 'une colonne qui n\'est pas une Référence vers le fichier ne se recopie pas');
  assert.ok(!text.actions.some(([, table]) => table === 'Calendrier_Events'));
});

test('la table liée arrive APRÈS le partage : « Compléter le partage… » ne pose que ses colonnes et ses règles ; ensuite, plus rien à faire', () => {
  const first = planSharing(doc({ events: false }), filesColumns());
  const shared = applied(doc({ events: false }), first.actions);
  const later = { ...shared, tables: [...shared.tables, EV], columns: [...shared.columns, { parentId: 8, colId: 'Title', type: 'Text' }, REF] };
  const plan = planSharing(later, filesColumns());
  assert.equal(plan.ok, true);
  assert.equal(plan.extends, true);
  assert.deepEqual(plan.linkedTables, ['Calendrier_Events']);
  assert.ok(plan.actions.every(([kind, table]) => table === 'Calendrier_Events' || table === '_grist_ACLResources' || table === '_grist_ACLRules' || kind === 'AddColumn' && table === 'Calendrier_Events'),
    'rien de plus que la table liée');
  const done = applied(later, plan.actions);
  assert.equal(planSharing(done, filesColumns()).reason, 'already');
});

test('une table liée qui porte déjà des règles d\'un autre auteur est laissée, dite, et le partage du fichier se pose quand même', () => {
  const state = doc();
  state.resources.push({ id: 5, tableId: 'Calendrier_Events', colIds: '*' });
  state.rules.push({ id: 9, resource: 5, aclFormula: 'user.Access in [OWNER]', permissionsText: '+CRUD', rulePos: 1, memo: 'règle faite à la main' });
  const plan = planSharing(state, filesColumns());
  assert.equal(plan.ok, true);
  assert.ok(plan.skipped.includes('Calendrier_Events'));
  assert.equal(plan.linkedTables, undefined);
  assert.ok(!plan.actions.some(([kind, table]) => kind === 'AddColumn' && table === 'Calendrier_Events'));
});

test('retirer le partage retire aussi les règles de la table liée (leur note) ; les colonnes d\'aide restent', () => {
  const plan = planSharing(doc(), filesColumns());
  const shared = applied(doc(), plan.actions);
  const off = planUnsharing(shared);
  assert.equal(off.ok, true);
  const gone = applied(shared, off.actions);
  assert.equal(rulesOf(gone, 'Calendrier_Events').length, 0);
  assert.equal(rulesOf(gone, 'Calendrier_Agendas').length, 0);
  assert.ok(gone.columns.some(col => col.parentId === 8 && col.colId === 'GFS_Readers'), 'rien d\'une donnée ne s\'efface');
});

// ---- Les versions d'un fichier (contrats 11.19 point 9, 23/12) : liées par une CLÉ de texte (Publipostage+ les range par son jeton) et lues et écrites de ceux qui
// écrivent le fichier seulement (`acces: 'ecriture'`). Mesuré dans un vrai Grist : labo/run-versions-partage.mjs, faits vérifiés 373.
const PP = { id: 'publipostage', fichiers: [{ table: 'Publipostage_Modeles', colonnes: { id: 'id', nom: 'Nom' },
  partage: { liees: [{ table: 'Publipostage_Versions', colonne: 'Jeton', fichier: 'Jeton', acces: 'ecriture' }] } }] };
const MO = { id: 21, tableId: 'Publipostage_Modeles' };
const VE = { id: 22, tableId: 'Publipostage_Versions' };
const docPP = ({ versions = true, fileKey = true } = {}) => ({ ...base(), tables: [MO, ...(versions ? [VE] : [])],
  columns: [{ parentId: 21, colId: 'Nom', type: 'Text' }, ...(fileKey ? [{ parentId: 21, colId: 'Jeton', type: 'Text' }] : []),
    ...(versions ? [{ parentId: 22, colId: 'Jeton', type: 'Text' }, { parentId: 22, colId: 'Data', type: 'Text' }] : [])],
  targets: targetsOf([PP]), files: { Publipostage_Modeles: [1, 2] } });

test('une table liée par une CLÉ : les cibles gardent `fichier` et `acces`, les colonnes d\'aide cherchent la ligne du fichier par la clé (une clé vide ne rattache rien)', () => {
  const [, , models] = targetsOf([PP]);
  assert.deepEqual(models.linked, [{ table: 'Publipostage_Versions', colonne: 'Jeton', fichier: 'Jeton', acces: 'ecriture' }]);
  const columns = linkedColumns(models.linked[0], text => text, 'Publipostage_Modeles');
  assert.deepEqual(columns.map(column => column.id), LINKED_LISTS);
  assert.equal(columns[0].formula, 'return tuple(($Jeton and Publipostage_Modeles.lookupOne(Jeton=$Jeton).GFS_Readers) or ())');
  assert.equal(columns[2].formula, 'return tuple(($Jeton and Publipostage_Modeles.lookupOne(Jeton=$Jeton).GFS_Admins) or ())');
  const [, , plain] = targetsOf([CAL]);
  assert.deepEqual(plain.linked, [{ table: 'Calendrier_Events', colonne: 'Agenda' }], 'une table liée par Référence ne gagne ni `fichier` ni `acces`');
});

test('`acces: ecriture` : la règle de ceux qui ne font que lire disparaît ; seuls ceux qui écrivent ou administrent le fichier lisent et écrivent ses versions', () => {
  const [, , models] = targetsOf([PP]);
  const rules = linkedTableRules(models, models.linked[0]);
  assert.deepEqual(rules.map(rule => rule.rights), ['+CRUD', '-CRUD', '+RUD', '+RUD', '+C', '-CRUD']);
  assert.ok(!rules.some(rule => /GFS_Readers|GFS_Cats\b/.test(rule.formula)), 'aucune règle ne lit la liste des lecteurs ni les catégories de lecture');
  assert.ok(rules.every(rule => isSharingNote(rule.memo)));
  const reading = linkedTableRules(models, { table: 'Publipostage_Versions', colonne: 'Jeton', fichier: 'Jeton' });
  assert.equal(reading.length, 7, 'sans `acces`, la table liée garde la règle des lecteurs');
});

test('les versions liées par la clé du jeton : le plan pose leurs colonnes d\'aide (formules par la clé) et leurs règles dans la même liasse que celles du fichier', () => {
  const plan = planSharing(docPP(), filesColumns());
  assert.equal(plan.ok, true);
  assert.deepEqual(plan.linkedTables, ['Publipostage_Versions']);
  const copies = plan.actions.filter(([kind, table]) => kind === 'AddColumn' && table === 'Publipostage_Versions');
  assert.deepEqual(copies.map(action => action[2]), LINKED_LISTS);
  assert.match(copies[0][3].formula, /Publipostage_Modeles\.lookupOne\(Jeton=\$Jeton\)\.GFS_Readers/);
  const next = applied(docPP(), plan.actions);
  assert.equal(rulesOf(next, 'Publipostage_Versions').length, 6);
  assert.equal(planSharing(next, filesColumns()).reason, 'already');
});

test('sans la clé sur le fichier, ou sans la table des versions : le plan ne touche pas aux versions', () => {
  const noKey = planSharing(docPP({ fileKey: false }), filesColumns());
  assert.equal(noKey.ok, true);
  assert.equal(noKey.linkedTables, undefined, 'un fichier qui ne porte pas la clé ne se relie pas');
  assert.ok(!noKey.actions.some(([, table]) => table === 'Publipostage_Versions'));
  const none = planSharing(docPP({ versions: false }), filesColumns());
  assert.equal(none.linkedTables, undefined);
});

// ---- L'auteur et l'heure d'une version, écrits par Grist (contrats 11.19 point 10, 23/12) : `estampille: { auteur, date? }`. Mesuré dans un vrai Grist :
// labo/run-versions-partage.mjs (la passe « estampillées »), `historique-modifications/mesures/m8-estampille.mjs`, faits vérifiés 373.
const PPS = { id: 'publipostage', fichiers: [{ ...PP.fichiers[0], partage: { liees: [{ ...PP.fichiers[0].partage.liees[0], estampille: { auteur: 'Author', date: 'Date' } }] } }] };
const STAMPED = [{ parentId: 22, colId: 'Author', type: 'Text', isFormula: false, formula: 'user.Email' },
  { parentId: 22, colId: 'Date', type: 'DateTime:UTC', isFormula: false, formula: 'NOW()' }];
const PLAIN = [{ parentId: 22, colId: 'Author', type: 'Text', isFormula: false, formula: '' }, { parentId: 22, colId: 'Date', type: 'DateTime:UTC', isFormula: false, formula: '' }];
const docStamp = (stamp, manifest = PPS) => { const state = docPP(); return { ...state, columns: [...state.columns, ...stamp], targets: targetsOf([manifest]) }; };
const columnRules = (state, tableId, colIds) => rulesOf(state, tableId).filter(item => (state.resources.find(res => res.id === item.resource) || {}).colIds === colIds);

test('une estampille déclarée : les cibles la gardent (auteur, date) ; le manifeste dit les colonnes, le plan vérifie qu\'elles sont bien écrites par Grist', () => {
  const [, , models] = targetsOf([PPS]);
  assert.deepEqual(models.linked[0].estampille, { auteur: 'Author', date: 'Date' });
  assert.deepEqual(targetsOf([{ ...PPS, fichiers: [{ ...PPS.fichiers[0], partage: { liees: [{ table: 'Publipostage_Versions', colonne: 'Jeton', fichier: 'Jeton',
    estampille: { auteur: 'Author' } }] } }] }])[2].linked[0].estampille, { auteur: 'Author' });
});

test('la colonne d\'auteur est la formule déclenchée `user.Email` : le plan ajoute la garde de l\'auteur (refus à la création) et protège les deux colonnes en modification', () => {
  const plan = planSharing(docStamp(STAMPED), filesColumns());
  assert.equal(plan.ok, true);
  const next = applied(docStamp(STAMPED), plan.actions);
  const whole = wholeTable(next, 'Publipostage_Versions');
  assert.deepEqual(whole.map(item => item.permissionsText), ['+CRUD', '-CRUD', '-C', '+RUD', '+RUD', '+C', '-CRUD']);
  assert.equal(whole[2].aclFormula, 'newRec.Author != user.Email', 'un ajout dont l\'auteur n\'est pas celui qui écrit est refusé ; sans auteur donné, Grist l\'écrit');
  const column = columnRules(next, 'Publipostage_Versions', 'Author,Date');
  assert.deepEqual(column.map(item => [item.aclFormula, item.permissionsText]), [['user.Access not in [OWNER]', '-U']]);
  assert.ok(column.every(item => isSharingNote(item.memo)));
  assert.equal(planSharing(next, filesColumns(), docStamp(STAMPED).targets).reason, 'already');
});

test('la colonne d\'auteur n\'est pas écrite par Grist (une table d\'avant, l\'app écrit son auteur) : ni garde ni protection, l\'app n\'est pas refusée', () => {
  const next = applied(docStamp(PLAIN), planSharing(docStamp(PLAIN), filesColumns()).actions);
  assert.equal(wholeTable(next, 'Publipostage_Versions').length, 6);
  assert.equal(columnRules(next, 'Publipostage_Versions', 'Author,Date').length, 0);
  assert.ok(!rulesOf(next, 'Publipostage_Versions').some(item => /!= user\.Email/.test(item.aclFormula)));
});

test('sans la colonne d\'heure, seule l\'auteur est protégée', () => {
  const state = { ...docStamp(STAMPED), columns: docStamp(STAMPED).columns.filter(col => col.colId !== 'Date') };
  const next = applied(state, planSharing(state, filesColumns()).actions);
  assert.equal(columnRules(next, 'Publipostage_Versions', 'Author').length, 1);
  assert.equal(columnRules(next, 'Publipostage_Versions', 'Author,Date').length, 0);
});

test('la table devient estampillée après la pose (l\'app a rendu sa colonne d\'auteur à Grist) : le plan la complète, sans jeu de règles en double', () => {
  const before = applied(docStamp(PLAIN), planSharing(docStamp(PLAIN), filesColumns()).actions);
  assert.equal(wholeTable(before, 'Publipostage_Versions').length, 6);
  const now = { ...before, columns: before.columns.map(col => (col.parentId === 22 && col.colId === 'Author' ? STAMPED[0] : col)) };
  const plan = planSharing(now, filesColumns(), docStamp(STAMPED).targets);
  assert.equal(plan.ok, true);
  const next = applied(now, plan.actions);
  assert.equal(wholeTable(next, 'Publipostage_Versions').length, 7, 'un seul jeu de règles : les anciennes sont retirées avant d\'être reposées');
  assert.equal(columnRules(next, 'Publipostage_Versions', 'Author,Date').length, 1);
});

test('un changement de mode (lecteurs admis, puis écriture seulement) : la table liée est reposée, jamais en double', () => {
  const reading = { ...PP, fichiers: [{ ...PP.fichiers[0], partage: { liees: [{ table: 'Publipostage_Versions', colonne: 'Jeton', fichier: 'Jeton' }] } }] };
  const first = { ...docPP(), targets: targetsOf([reading]) };
  const before = applied(first, planSharing(first, filesColumns()).actions);
  assert.equal(wholeTable(before, 'Publipostage_Versions').length, 7, 'avec les lecteurs');
  const plan = planSharing(before, filesColumns(), targetsOf([PP]));
  assert.equal(plan.ok, true, 'le manifeste dit désormais « ecriture » : la table n\'est plus à jour');
  const next = applied(before, plan.actions);
  assert.equal(wholeTable(next, 'Publipostage_Versions').length, 6);
  assert.ok(!rulesOf(next, 'Publipostage_Versions').some(item => /ceux à qui le fichier est partagé le lisent/.test(item.memo)));
  assert.equal(planSharing(next, filesColumns(), targetsOf([PP])).reason, 'already');
});
