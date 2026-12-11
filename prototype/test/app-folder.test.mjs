// Le dossier d'un fichier que son app range elle-même (js/sharing/app-folder.js, contrats 11.7 point 13.n.b) : la formule de `GFS_Folder` lit la table de l'app avant
// `GFS_Filing`, seulement quand cette table est là avec ses quatre colonnes ; un document déjà partagé reprend la formule à « Renforcer le partage… ». Ce que Grist en fait
// (le fichier suit le dossier lié ou partagé) se mesure dans un vrai Grist : labo/run-remise-en-ordre.mjs (l’ouverture) et le banc k20 des deux comptes (hors dépôt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSharing, targetsOf, helperColumns, appTargets } from '../js/sharing/sharing-model.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { rewriteFormula } from '../js/files/gfs-names.js';
import { appFolderPlan } from '../js/sharing/sharing-model.js';
import { createI18n } from '../js/i18n/i18n.js';
import { base, withFormulas } from './sharing-fixtures.mjs';

const RANGE = { table: 'Publipostage_PreferencesModeles', utilisateur: 'Utilisateur', fichier: 'ModeleId', dossier: 'Dossier', epingle: 'Epingle', ecriture: { dossiers: 0 } };
const PP = { id: 'publipostage', fichiers: [{ table: 'Publipostage_Modeles', colonnes: { id: 'id' }, exclure: { TypeModele: ['reglages'] }, rangement: RANGE }] };
const LOOKUP = 'Publipostage_PreferencesModeles.lookupRecords(ModeleId=k)';
const FILING_COLUMNS = ['Utilisateur', 'ModeleId', 'Dossier', 'Epingle'];

// Un document avec la table des modèles de l'app et, si `filing` est donné, sa table de rangement avec ces colonnes.
const doc = filing => ({ ...base(), tables: [{ id: 7, tableId: 'Publipostage_Modeles' }, ...(filing ? [{ id: 8, tableId: RANGE.table }] : [])],
  columns: [{ parentId: 7, colId: 'Nom' }, ...(filing || []).map(colId => ({ parentId: 8, colId }))], targets: targetsOf([PP]), files: { Publipostage_Modeles: [1, 2] } });
const planOf = existing => planSharing(existing, filesColumns());
const folderOf = plan => plan.actions.find(action => action[0] === 'AddColumn' && action[1] === 'Publipostage_Modeles' && action[2] === 'GFS_Folder')[3].formula;

test('le manifeste d\'une app qui laisse GFS écrire son rangement le donne à la cible ; sans `ecriture`, ou avec un nom qui n\'est pas un identifiant, rien', () => {
  const [target] = appTargets([PP]);
  assert.deepEqual({ ...target.filing }, { table: RANGE.table, user: 'Utilisateur', file: 'ModeleId', folder: 'Dossier', pinned: 'Epingle' });
  assert.deepEqual(target.exclude, [['TypeModele', ['reglages']]]);
  const read = { ...PP, fichiers: [{ ...PP.fichiers[0], rangement: { ...RANGE, ecriture: undefined } }] };
  assert.equal(appTargets([read])[0].filing, null, 'une app qui tient son rangement seule : GFS ne l\'écrit pas, la formule ne le lit pas');
  const odd = { ...PP, fichiers: [{ ...PP.fichiers[0], rangement: { ...RANGE, dossier: 'Dossier") or ("' } }] };
  assert.equal(appTargets([odd])[0].filing, null, 'aucun texte libre n\'entre dans une formule');
});

test('table de rangement de l\'app là avec ses quatre colonnes : la formule de GFS_Folder la lit d\'abord (première ligne de l\'auteur), puis GFS_Filing', () => {
  const formula = folderOf(planOf(doc(FILING_COLUMNS)));
  assert.ok(formula.includes(LOOKUP), 'la table de l\'app est lue');
  assert.match(formula, /if fid\.isdigit\(\) else \[\]\) \+ \[fid\]/, 'un identifiant entier se cherche en nombre puis en texte');
  assert.ok(formula.indexOf(LOOKUP) < formula.indexOf('GFS_Filing.lookupRecords(App="publipostage"'), 'la table de l\'app passe devant celle de GFS (appFirst)');
  assert.match(formula, /else:\n {4}for r in GFS_Filing\.lookupRecords\(App="publipostage", File=str\(\$id\)\):/, 'GFS_Filing ne sert que pour un fichier que l\'app n\'a pas rangé');
});

test('table de l\'app absente, ou à qui une colonne manque : la formule reste celle d\'avant (une formule qui nomme une table absente ne se recalcule jamais)', () => {
  for (const have of [null, FILING_COLUMNS.slice(0, 3), FILING_COLUMNS.slice(1)]) {
    const formula = folderOf(planOf(doc(have)));
    assert.ok(!formula.includes('Publipostage_PreferencesModeles'), `colonnes : ${have}`);
    assert.match(formula, /^author = str\(\$GFS_Author\)\.strip\(\)\.lower\(\)\nout = ""\nif author:\n {2}for r in GFS_Filing\.lookupRecords\(App="publipostage", File=str\(\$id\)\):/);
  }
});

test('la formule des PDF de GFS ne change pas (leur rangement est `GFS_Filing`)', () => {
  const [files] = targetsOf([PP]);
  const formula = helperColumns(files).find(column => column.id === 'GFS_Folder').formula;
  assert.ok(!formula.includes('found'), 'pas de lecture d\'une table d\'app');
});

test('un document déjà partagé dont la table de rangement de l\'app arrive après : « Renforcer le partage » reprend la formule, une fois, et la question le dit', () => {
  const first = withFormulas(doc(null), planOf(doc(null)).actions);
  assert.ok(!folderOf(planOf(doc(null))).includes('Publipostage_PreferencesModeles'));
  const later = { ...first, tables: [...first.tables, { id: 80, tableId: RANGE.table }], columns: [...first.columns, ...FILING_COLUMNS.map(colId => ({ parentId: 80, colId }))] };
  const catchUp = planOf(later);
  assert.equal(catchUp.ok, true);
  assert.ok(catchUp.hardening.includes('appfolder'));
  assert.equal(catchUp.onlyHardening, true, 'rien d\'autre ne manque : la question dit qu\'on renforce');
  const modify = catchUp.actions.filter(action => action[0] === 'ModifyColumn' && action[2] === 'GFS_Folder');
  assert.equal(modify.length, 1);
  assert.equal(modify[0][1], 'Publipostage_Modeles');
  assert.ok(modify[0][3].formula.includes(LOOKUP));
  const again = planOf(withFormulas(later, catchUp.actions));
  assert.equal(again.reason, 'already', 'un second passage ne trouve plus rien');
  const t = createI18n('fr').t;
  assert.match(t('rights.ask.sharing.harden.appfolder'), /table/);
  assert.match(createI18n('en').t('rights.ask.sharing.harden.appfolder'), /own table/);
});

test('la table des PDF et une table d\'app sans rangement à elle ne reçoivent pas de reprise', () => {
  const plain = { id: 'x', fichiers: [{ table: 'X_Files', colonnes: { id: 'id' } }] };
  const existing = { ...base(), tables: [{ id: 9, tableId: 'X_Files' }], columns: [{ parentId: 9, colId: 'Nom' }], targets: targetsOf([plain]), files: { X_Files: [1] } };
  const shared = withFormulas(existing, planOf(existing).actions);
  assert.equal(planOf(shared).reason, 'already');
});

test('la mise à jour des noms de GFS ne touche pas à la colonne de l\'app : la variable de boucle de sa table n\'est ni `r`, ni `p`, ni `l` (mesuré dans un vrai Grist : `r.Utilisateur` devenait `r.User`)', () => {
  const formula = folderOf(planOf(doc(FILING_COLUMNS)));
  assert.match(formula, /for own in Publipostage_PreferencesModeles\.lookupRecords\(ModeleId=k\):\n {6}if str\(own\.Utilisateur or ""\)/, 'la colonne de l\'app, sous un nom que la mise à jour ne connaît pas');
  assert.equal(rewriteFormula(formula), formula, 'rien à reprendre : le nom de colonne de l\'app reste celui du document');
  assert.match(formula, /for r in GFS_Filing\.lookupRecords\(App="publipostage"/, 'la boucle de GFS_Filing garde `r`, que la mise à jour sait reprendre');
});

test('une formule du dossier abîmée (une colonne de l\'app réécrite par la mise à jour des noms) ou d\'avant est reprise ; la bonne, jamais', () => {
  const later = withFormulas(doc(null), planOf(doc(null)).actions);
  const arrived = { ...later, tables: [...later.tables, { id: 80, tableId: RANGE.table }], columns: [...later.columns, ...FILING_COLUMNS.map(colId => ({ parentId: 80, colId }))] };
  const fixed = withFormulas(arrived, appFolderPlan(arrived).actions);
  assert.deepEqual(appFolderPlan(fixed), { ok: false, reason: 'already' }, 'la bonne formule n\'est pas réécrite');
  const damaged = { ...fixed, columns: fixed.columns.map(column => (column.colId === 'GFS_Folder' && /lookupRecords\(ModeleId/.test(column.formula || '')
    ? { ...column, formula: column.formula.replace('own.Utilisateur', 'own.User') } : column)) };
  const plan = appFolderPlan(damaged);
  assert.equal(plan.ok, true, 'une formule qui nomme la table de l\'app mais plus sa colonne est reprise');
  assert.ok(plan.actions[0][3].formula.includes('own.Utilisateur'));
});
