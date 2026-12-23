// Qui administre un dossier d'espace (js/sharing/admins-step.js, contrats 11.7 point 13.t, 23/12) : l'administrateur d'un espace gère aussi les lignes de partage
// des dossiers de son espace. Ici, ce que les formules disent et ce que « Renforcer le partage… » reprend dans un document déjà partagé ; ce que Grist en fait
// (qui lit et écrit quelle ligne) se mesure dans un vrai Grist : labo/run-acces-personne-lecture.mjs et run-acces-personne-ecriture.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSharing, shareColumns, targetsOf as shareTargets, PERSONAL_PREFIX } from '../js/sharing/sharing-model.js';
import { ADMIN_COLUMNS, SPACE_ADMIN_MARK, adminKeysLines } from '../js/sharing/admins-step.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { createI18n } from '../js/i18n/i18n.js';
import { base, withFormulas } from './sharing-fixtures.mjs';

const formulaOf = id => shareColumns().find(column => column.id === id).formula;
const plan = existing => planSharing(existing, filesColumns());

// Un document déjà partagé tel que GFS l'écrit aujourd'hui.
const current = () => withFormulas(base(), plan(base()).actions);
// Le même, avec les deux formules d'avant (la cible d'une ligne n'était comparée qu'à elle-même et à `*`) : ce que lit un document partagé avant le 23/12.
const OLD = { AdminsBase: formulaOf('AdminsBase').split('\n').filter(line => !adminKeysLines(PERSONAL_PREFIX).some(one => line === one)).join('\n')
  .replace('p.Target in keys', 'p.Target in (cible, "*")'),
AdminsTarget: formulaOf('AdminsTarget').split('\n').filter(line => !adminKeysLines(PERSONAL_PREFIX).some(one => line === one) && line !== 'cible = str($Target)').join('\n')
  .replace('p.Target in keys', 'p.Target in (str($Target), "*")') };
const before = (existing = current(), kept = ADMIN_COLUMNS) => {
  const shares = existing.tables.find(row => row.tableId === 'GFS_Shares').id;
  return { ...existing, columns: existing.columns.map(column => (column.parentId === shares && kept.includes(column.colId) ? { ...column, formula: OLD[column.colId] } : column)) };
};

test('les deux formules comptent l\'espace d\'un dossier d\'espace, jamais un dossier de « Moi » ni un autre espace', () => {
  for (const id of ADMIN_COLUMNS) {
    const formula = formulaOf(id);
    assert.ok(formula.includes(SPACE_ADMIN_MARK), `${id} : la marque d'une formule à jour`);
    assert.ok(formula.includes('if cible.startswith("dossier:") and not cible.startswith("dossier:moi:"):'), `${id} : un dossier de « Moi » n'a pas d'espace`);
    assert.ok(formula.includes('keys.append("espace:" + cible[len("dossier:"):].split("/")[0])'), `${id} : l'espace de ce dossier, pas un autre`);
    assert.ok(formula.includes('p.Target in keys'), `${id} : la ligne d'administration est comparée à la cible, à l'espace et à la racine`);
    assert.ok(!formula.includes('p.Target in (cible, "*")') && !formula.includes('p.Target in (str($Target), "*")'), `${id} : l'ancienne comparaison a disparu`);
    assert.ok(formula.indexOf('keys = [cible, "*"]') < formula.indexOf('lookupRecords(Right="admin")'), `${id} : les cibles sont connues avant la boucle`);
  }
  assert.ok(formulaOf('AdminsTarget').indexOf('cible = str($Target)') < formulaOf('AdminsTarget').indexOf('keys = '), 'AdminsTarget nomme `cible` avant de s\'en servir');
  assert.ok(formulaOf('AdminsBase').startsWith('cible = str($Target)'));
});

test('un document partagé avant le 23/12 : « Renforcer le partage… » reprend les deux formules, une fois, et rien d\'autre', () => {
  const old = before();
  const catchUp = plan(old);
  assert.equal(catchUp.ok, true);
  assert.deepEqual(catchUp.hardening, ['admins']);
  assert.equal(catchUp.onlyHardening, true, 'rien d\'autre ne manque : la question dit qu\'on renforce');
  assert.deepEqual(catchUp.actions.map(action => action.slice(0, 3)), [['ModifyColumn', 'GFS_Shares', 'AdminsBase'], ['ModifyColumn', 'GFS_Shares', 'AdminsTarget']]);
  for (const action of catchUp.actions) assert.equal(action[3].formula, formulaOf(action[2]), `${action[2]} : la formule d'arrivée`);
  assert.deepEqual(catchUp.creates, []);
  assert.equal(plan(withFormulas(old, catchUp.actions)).reason, 'already', 'un second passage ne trouve plus rien');
});

test('un document à jour, ou dont on ne lit pas les formules, n\'est pas touché ; un document dont la table des partages a d\'anciens noms non plus', () => {
  assert.equal(plan(current()).reason, 'already');
  const shares = existing => existing.tables.find(row => row.tableId === 'GFS_Shares').id;
  const unread = current();
  unread.columns = unread.columns.map(column => (column.parentId === shares(unread) ? { ...column, formula: undefined } : column));
  assert.equal(plan(unread).reason, 'already', 'GFS ne réécrit pas ce qu\'il n\'a pas lu');
  const french = before();
  french.columns = french.columns.filter(column => !(column.parentId === shares(french) && column.colId === 'AdminsTarget'));
  assert.equal(plan(french).reason, 'already', 'les noms d\'avant passent d\'abord (js/files/gfs-names.js)');
});

test('une table de fichiers ajoutée en même temps : AdminsBase n\'est réécrite qu\'une fois, AdminsTarget reprise avec', () => {
  const app = { id: 'x', fichiers: [{ table: 'X_Files', colonnes: { id: 'id' } }] };
  const old = { ...before(), tables: [...before().tables, { id: 9, tableId: 'X_Files' }], columns: [...before().columns, { parentId: 9, colId: 'Nom' }],
    targets: shareTargets([app]), files: { X_Files: [1] } };
  const next = planSharing(old, filesColumns(), old.targets);
  assert.equal(next.ok, true);
  const modified = next.actions.filter(action => action[0] === 'ModifyColumn' && action[1] === 'GFS_Shares').map(action => action[2]);
  assert.deepEqual(modified.sort(), ['AdminsBase', 'AdminsTarget'], 'chacune une fois');
  assert.ok(next.actions.find(action => action[0] === 'ModifyColumn' && action[2] === 'AdminsBase')[3].formula.includes('X_Files'), 'la formule connaît la nouvelle table');
});

test('la question dit ce qui change, en français et en anglais, sans tutoiement', () => {
  const fr = createI18n('fr').t('rights.ask.sharing.harden.admins');
  assert.match(fr, /administrateur d’un espace/);
  assert.doesNotMatch(fr, /\b(tu|ton|ta|tes)\b/i);
  assert.match(createI18n('en').t('rights.ask.sharing.harden.admins'), /administrator also manages the shares of the folders/);
});
