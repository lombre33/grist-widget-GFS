// La complétion par Tab et la couleur des fichiers de la console de fichiers (retours du porteur du 23/12 : « auto-complétion des noms de fichiers et de dossiers » ;
// « une légère coloration des fichiers par type, quand on fait un ls » ; js/console/shell-complete.js, `ls` de js/console/shell-commands.js, contrats 6.4 point 48).
// Le terminal est l'étalon : Tab écrit la suite sûre, complète jusqu'où les noms se ressemblent, liste ce qui reste ; un nom à espaces s'écrit entre apostrophes ; la
// casse et les accents ne comptent pas pour chercher, le nom s'écrit tel qu'il est.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeTree } from '../js/console/shell-paths.js';
import { complete } from '../js/console/shell-complete.js';
import { runLine } from '../js/console/shell-commands.js';
import { makeDoor, file } from './fake-door.mjs';

const { createI18n } = await import('../js/i18n/i18n.js');
const { t } = createI18n('fr');

const FILES = [file('pp:1', 'Contrat', ''), file('pp:2', 'Facture mars.pdf', 'Factures'), file('pp:3', 'Facture avril.pdf', 'Factures'),
  file('pp:4', 'Plan', 'Factures/2024'), file('pp:5', 'Notes', 'Notes'), file('pp:6', 'Été 24', 'Notes')];
const FOLDERS = ['Factures', 'Factures/2024', 'Notes', 'Mes documents', 'Vide'];
const tree = makeTree(FILES, FOLDERS, 'fr');
const tab = (line, cwd = '', caret = line.length) => complete(line, caret, { tree, cwd });

test('Tab complète une commande, ou liste celles qui commencent pareil', () => {
  assert.equal(tab('l').line, 'ls ');
  assert.equal(tab('rmd').line, 'rmdir ');
  const many = tab('r');
  assert.equal(many.changed, false);
  assert.deepEqual(many.options, ['rm', 'rmdir', 'redo']);
  assert.equal(tab('zz').changed, false);
});

test('Tab écrit un dossier en entier avec sa barre oblique, un fichier avec une espace', () => {
  assert.equal(tab('cd Fa').line, 'cd Factures/');
  assert.equal(tab('ls Con').line, 'ls Contrat ');
  assert.equal(tab('ls ../Fa', 'Notes').line, 'ls ../Factures/');
  assert.equal(tab('cd /Fa').line, 'cd /Factures/');
  assert.equal(tab('ls Fa', 'Notes').changed, false);
});

test('la casse et les accents ne comptent pas pour chercher ; le nom s\'écrit tel qu\'il est', () => {
  assert.equal(tab('cd fact').line, 'cd Factures/');
  assert.equal(tab('ls Notes/ete').line, "ls 'Notes/Été 24' ");
});

test('un dossier dans un dossier : le chemin déjà tapé se prolonge', () => {
  assert.equal(tab('cd Factures/2').line, 'cd Factures/2024/');
  assert.equal(tab('ls Factures/Facture a').changed, false); // une espace non protégée finit le mot : « a » est un autre mot
  assert.equal(tab('ls Factures/Fac').line, "ls 'Factures/Facture ");
});

test('plusieurs noms : Tab écrit ce qu\'ils partagent, puis les liste quand rien de plus ne s\'écrit', () => {
  const first = tab('ls Factures/Fac');
  assert.equal(first.options.length, 0);
  const again = tab('ls Fa/', '');
  assert.equal(again.changed, false);
  const listed = tab('ls ', 'Factures');
  assert.deepEqual(listed.options, ['2024/', 'Facture avril.pdf', 'Facture mars.pdf']);
  assert.equal(listed.changed, false);
});

test('un nom qui a besoin de guillemets s\'écrit entre apostrophes, ouvertes tant qu\'on est dans un dossier', () => {
  assert.equal(tab('cd Mes').line, "cd 'Mes documents/");
  assert.equal(tab('cd "Mes d').line, 'cd "Mes documents/');
  assert.equal(tab('cd Mes\\ doc').line, "cd 'Mes documents/");
  assert.equal(tab("ls 'Notes/Été").line, "ls 'Notes/Été 24' ");
});

test('les dossiers seuls pour cd, rmdir et mkdir ; les options, les jokers et les commandes sans nom ne se complètent pas', () => {
  assert.equal(tab('cd Con').changed, false);
  assert.equal(tab('rmdir Con').changed, false);
  assert.equal(tab('mkdir No').line, 'mkdir Notes/');
  assert.equal(tab('ls -').changed, false);
  assert.equal(tab('ls Fa*').changed, false);
  assert.equal(tab('pwd Fa').changed, false);
  assert.equal(tab('undo ').changed, false);
});

test('le curseur au milieu de la ligne : ce qui suit reste, le curseur arrive après le nom écrit', () => {
  const result = tab('mv Fa Notes', '', 5);
  assert.equal(result.line, 'mv Factures/ Notes');
  assert.equal(result.caret, 'mv Factures/'.length);
});

test('help complète un nom de commande', () => {
  assert.equal(tab('help mk').line, 'help mkdir ');
});

// ---------- la couleur de `ls` ----------

const COLORED = [file('pp:1', 'Contrat', '', 'pp', 'doc'), file('pp:2', 'Budget', '', 'pp', 'grid'), file('pp:3', 'Sans famille', '', 'pp'),
  file('pp:4', 'Inconnue', '', 'pp', 'zzz')];

test('ls colore le nom de chaque fichier d\'après sa famille, jamais un dossier ni une famille inconnue', async () => {
  const door = makeDoor({ files: COLORED, folders: ['Dossier'] });
  const result = await runLine('ls', { door, t, cwd: '', previous: '' });
  const [line] = result.out;
  assert.equal(line.text, "Dossier/  Budget  Contrat  Inconnue  'Sans famille'");
  const fams = line.runs.filter(run => run.text.trim()).map(run => [run.text, run.fam || null]);
  assert.deepEqual(fams, [['Dossier/', null], ['Budget', 'grid'], ['Contrat', 'doc'], ['Inconnue', null], ["'Sans famille'", null]]);
});

test('ls -l colore aussi le mot du type : la couleur ne dit jamais seule le type', async () => {
  const door = makeDoor({ files: COLORED, folders: [] });
  const result = await runLine('ls -l', { door, t, cwd: '', previous: '' });
  const budget = result.out.find(line => line.text.includes('Budget'));
  assert.equal(budget.text, '-  Budget  ·  type-pp  ·  App pp');
  assert.deepEqual(budget.runs.filter(run => run.fam).map(run => run.text), ['Budget', 'type-pp']);
});
