// Ce qu'un « Télécharger en ZIP » met dans l'archive (demande du porteur du 10/12) : des noms que tous les systèmes acceptent, un dossier désigné qui devient le
// premier dossier du ZIP, les doublons numérotés, les dossiers vides gardés, et ce qui reste dehors (documents d'apps, raccourcis) compté. Du code sans écran.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { safePart, uniqueNames, planDownload } from '../js/files/download-plan.js';

const pdf = (folder, name, extra = {}) => ({ key: `${folder}/${name}`, folder, name, weight: 100, ts: 1_700_000_000, ...extra });
const all = () => true;

test('un nom de fichier sûr : sans signe réservé, sans « .. », sans nom d\'appareil de Windows, plafonné en gardant l\'extension', () => {
  assert.equal(safePart('Facture 2026.pdf'), 'Facture 2026.pdf');
  assert.equal(safePart('a/b\\c:d*e?f"g<h>i|j.pdf'), 'a b c d e f g h i j.pdf');
  assert.equal(safePart('..'), '_');
  assert.equal(safePart('.'), '_');
  assert.equal(safePart('   '), '_');
  assert.equal(safePart('', 'fichier'), 'fichier');
  assert.equal(safePart('Rapport. . '), 'Rapport');
  assert.equal(safePart('con.pdf'), '_con.pdf');
  assert.equal(safePart('NUL'), '_NUL');
  assert.equal(safePart('com1'), '_com1');
  assert.equal(safePart('console.pdf'), 'console.pdf', 'seuls les noms exacts sont réservés');
  assert.equal(safePart('a\u0000b\u001fc.pdf'), 'a b c.pdf');
  const long = `${'x'.repeat(300)}.pdf`;
  assert.equal(safePart(long).length, 150);
  assert.ok(safePart(long).endsWith('.pdf'));
});

test('les noms qui se répètent prennent un numéro, casse et blancs ignorés, comme une copie', () => {
  assert.deepEqual(uniqueNames(['a.pdf', 'b.pdf', 'A.pdf', 'a.pdf']), ['a.pdf', 'b.pdf', 'A (1).pdf', 'a (2).pdf']);
  assert.deepEqual(uniqueNames([]), []);
});

test('un dossier désigné devient le premier dossier du ZIP, avec ses sous-dossiers', () => {
  const files = [pdf('Compta', 'a.pdf'), pdf('Compta/2026', 'b.pdf'), pdf('Compta/2026/Q4', 'c.pdf'), pdf('Autre', 'z.pdf'), pdf('', 'racine.pdf')];
  const plan = planDownload({ roots: [{ folder: 'Compta' }], files, can: all });
  assert.deepEqual(plan.items.map(item => item.path), ['Compta/a.pdf', 'Compta/2026/b.pdf', 'Compta/2026/Q4/c.pdf']);
  assert.equal(plan.size, 300);
  assert.deepEqual(plan.left, { apps: 0, shortcuts: 0 });
  assert.deepEqual(plan.dirs, []);
});

test('un sous-dossier désigné garde son seul nom, pas son chemin', () => {
  const files = [pdf('Compta/2026', 'b.pdf'), pdf('Compta/2026/Q4', 'c.pdf'), pdf('Compta', 'a.pdf')];
  const plan = planDownload({ roots: [{ folder: 'Compta/2026' }], files, can: all });
  assert.deepEqual(plan.items.map(item => item.path), ['2026/b.pdf', '2026/Q4/c.pdf']);
});

test('« Compta » ne prend pas « Compta 2 » : un dossier est un chemin entier', () => {
  const files = [pdf('Compta', 'a.pdf'), pdf('Compta 2', 'b.pdf')];
  assert.deepEqual(planDownload({ roots: [{ folder: 'Compta' }], files, can: all }).items.map(item => item.path), ['Compta/a.pdf']);
});

test('des fichiers choisis à la main sont à plat ; un nom pris reçoit un numéro, même venu d\'un autre dossier', () => {
  const a = pdf('X', 'Facture.pdf');
  const b = pdf('Y', 'Facture.pdf');
  const c = pdf('Y', 'Autre.pdf');
  const plan = planDownload({ roots: [{ file: a }, { file: b }, { file: c }], files: [a, b, c], can: all });
  assert.deepEqual(plan.items.map(item => item.path), ['Facture.pdf', 'Facture (1).pdf', 'Autre.pdf']);
});

test('un fichier choisi et un dossier du même nom ne se marchent pas dessus', () => {
  const f = pdf('', 'Compta');
  const inDir = pdf('Compta', 'a.pdf');
  const plan = planDownload({ roots: [{ file: f }, { folder: 'Compta' }], files: [f, inDir], can: all });
  const tops = plan.items.map(item => item.path.split('/')[0]);
  assert.equal(new Set(tops).size, 2, `deux noms de premier niveau différents : ${tops}`);
});

test('deux dossiers de même nom venus de deux endroits : le second prend un numéro', () => {
  const files = [pdf('A/Photos', 'p.pdf'), pdf('B/Photos', 'q.pdf')];
  const plan = planDownload({ roots: [{ folder: 'A/Photos' }, { folder: 'B/Photos' }], files, can: all });
  assert.deepEqual(plan.items.map(item => item.path), ['Photos/p.pdf', 'Photos (1)/q.pdf']);
});

test('dans un dossier, deux fichiers de même nom prennent un numéro ; un nom qui voudrait sortir du dossier n\'y arrive pas', () => {
  const files = [pdf('D', 'a.pdf'), pdf('D', 'A.pdf'), pdf('D', '../../etc/passwd.pdf'), pdf('D', '..')];
  const plan = planDownload({ roots: [{ folder: 'D' }], files, can: all });
  const paths = plan.items.map(item => item.path);
  assert.deepEqual(paths.slice(0, 2), ['D/a.pdf', 'D/A (1).pdf']);
  for (const path of paths) {
    assert.equal(path.split('/').length, 2, `le « / » d'un nom ne fait pas un dossier de plus : ${path}`);
    assert.ok(!path.split('/').some(part => part === '..' || part === '.'), `jamais « .. » comme dossier : ${path}`);
    assert.ok(!path.startsWith('/'), 'jamais de chemin absolu');
  }
});

test('un dossier sans fichier mais gardé par la personne part comme dossier vide ; un dossier plein n\'en ajoute pas', () => {
  const files = [pdf('Archives', 'a.pdf')];
  const plan = planDownload({ roots: [{ folder: 'Archives' }], files, spare: ['Archives', 'Archives/Vide', 'Archives/Vide/Aussi', 'Ailleurs'], can: all });
  assert.deepEqual(plan.dirs, ['Archives/Vide', 'Archives/Vide/Aussi']);
  const empty = planDownload({ roots: [{ folder: 'Rien' }], files: [], spare: ['Rien'], can: all });
  assert.deepEqual(empty.items, []);
  assert.deepEqual(empty.dirs, ['Rien']);
});

test('ce que GFS ne télécharge pas reste dehors et se compte : documents d\'apps d\'un côté, raccourcis de l\'autre', () => {
  const doc = pdf('D', 'Contrat.docx', { app: 'publipostage' });
  const link = pdf('D', 'Lien.pdf', { shortcut: true });
  const kept = pdf('D', 'Ok.pdf');
  const plan = planDownload({ roots: [{ folder: 'D' }], files: [doc, link, kept], can: file => file === kept });
  assert.deepEqual(plan.items.map(item => item.path), ['D/Ok.pdf']);
  assert.deepEqual(plan.left, { apps: 1, shortcuts: 1 });
  assert.deepEqual([plan.leftFiles.apps, plan.leftFiles.shortcuts], [[doc], [link]], 'les fichiers laissés dehors, pour dire lesquels et offrir de les ouvrir');
  const none = planDownload({ roots: [{ file: doc }], files: [doc], can: () => false });
  assert.deepEqual([none.items.length, none.left.apps], [0, 1]);
});

test('le poids est celui que la liste connaît ; sans poids il vaut 0 ; la date est celle du fichier (en secondes) ou rien', () => {
  const a = pdf('', 'a.pdf', { weight: 2048, ts: 1_700_000_000 });
  const b = pdf('', 'b.pdf', { weight: undefined, ts: undefined });
  const plan = planDownload({ roots: [{ file: a }, { file: b }], files: [a, b], can: all });
  assert.deepEqual(plan.items.map(item => item.size), [2048, 0]);
  assert.equal(plan.items[0].date.getTime(), 1_700_000_000_000);
  assert.equal(plan.items[1].date, null);
  assert.equal(plan.size, 2048);
});
