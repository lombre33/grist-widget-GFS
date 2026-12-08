// La liste d'import (js/files/import-queue.js) : les fichiers déposés partent un par un, dans l'ordre, chacun passe par ses états, ceux qui sont refusés d'avance y
// entrent déjà en échec, et la liste se renouvelle quand elle est finie. Le travail de chaque fichier est une doublure (`run`) : ce que GFS fait d'un PDF est à
// test/kept-files.test.mjs (`receive`), et ce que la liste montre à labo/run-depot-fichier.mjs (un vrai Grist, la vraie souris).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ImportQueue } from '../js/files/import-queue.js';

const file = name => ({ name });
const planned = (...names) => names.map(name => ({ file: file(name), entry: { label: 'PDF' } }));
const states = queue => queue.items.map(item => `${item.name}:${item.state}`);

// Un travail qui se termine quand le test le décide : `release(name, result)`.
function gates() {
  const waiting = new Map();
  const seen = [];
  const run = (item, batch) => new Promise(resolve => {
    seen.push({ name: item.name, folder: item.folder, more: batch.more, batch });
    waiting.set(item.name, resolve);
  });
  const release = async (name, result = { state: 'done', how: 'added', name }) => {
    waiting.get(name)(result);
    await new Promise(resolve => setImmediate(resolve));
  };
  return { run, release, seen };
}

test('les fichiers partent un par un dans l\'ordre du dépôt : un seul « envoi » à la fois, les autres attendent', async () => {
  const { run, release, seen } = gates();
  const queue = new ImportQueue({ run });
  queue.add(planned('a.pdf', 'b.pdf', 'c.pdf'), 'Archives');
  assert.deepEqual(states(queue), ['a.pdf:sending', 'b.pdf:waiting', 'c.pdf:waiting']);
  assert.equal(queue.busy, true);
  await release('a.pdf');
  assert.deepEqual(states(queue), ['a.pdf:done', 'b.pdf:sending', 'c.pdf:waiting']);
  await release('b.pdf');
  await release('c.pdf');
  assert.deepEqual(states(queue), ['a.pdf:done', 'b.pdf:done', 'c.pdf:done']);
  assert.equal(queue.busy, false);
  assert.deepEqual(seen.map(each => [each.name, each.folder, each.more]), [['a.pdf', 'Archives', true], ['b.pdf', 'Archives', true], ['c.pdf', 'Archives', false]],
    'chacun sait s\'il en reste après lui : la fenêtre du nom pris offre « Faire pareil pour les suivants » seulement alors');
});

test('le lot partage son objet `batch` (la réponse retenue y reste) ; un nouveau lot repart d\'un objet vide', async () => {
  const { run, release, seen } = gates();
  const queue = new ImportQueue({ run });
  queue.add(planned('a.pdf', 'b.pdf'), '');
  seen[0].batch.choice = 'both';
  await release('a.pdf');
  assert.equal(seen[1].batch.choice, 'both');
  await release('b.pdf');
  queue.add(planned('c.pdf'), '');
  assert.equal(seen[2].batch.choice, undefined, 'le lot précédent est fini : sa réponse ne vaut plus');
  await release('c.pdf');
});

test('un fichier refusé d\'avance (dossier, format inconnu) entre dans la liste en échec, avec sa phrase, sans être travaillé ; les autres partent', async () => {
  const { run, release, seen } = gates();
  const queue = new ImportQueue({ run });
  queue.add([{ file: file('Photos'), reason: 'est un dossier' }, ...planned('a.pdf'), { file: file('x.zip'), reason: 'format inconnu' }], '');
  assert.deepEqual(states(queue), ['Photos:failed', 'a.pdf:sending', 'x.zip:failed']);
  assert.deepEqual(queue.items.map(item => item.text), ['est un dossier', '', 'format inconnu']);
  await release('a.pdf');
  assert.deepEqual(seen.map(each => each.name), ['a.pdf']);
  assert.equal(queue.busy, false);
});

test('tout est refusé d\'avance : la liste le dit, rien ne tourne', () => {
  const queue = new ImportQueue({ run: async () => { throw new Error('ne devrait pas tourner'); } });
  queue.add([{ file: file('x.zip'), reason: 'format inconnu' }], '');
  assert.deepEqual(states(queue), ['x.zip:failed']);
  assert.equal(queue.busy, false);
});

test('un dépôt pendant l\'envoi s\'ajoute à la suite ; une fois la liste finie, un nouveau dépôt la renouvelle', async () => {
  const { run, release } = gates();
  const queue = new ImportQueue({ run });
  queue.add(planned('a.pdf'), 'Un');
  queue.add(planned('b.pdf'), 'Deux');
  assert.deepEqual(states(queue), ['a.pdf:sending', 'b.pdf:waiting']);
  assert.deepEqual(queue.items.map(item => item.folder), ['Un', 'Deux'], 'chaque fichier garde son dossier');
  await release('a.pdf');
  await release('b.pdf');
  queue.add(planned('c.pdf'), '');
  assert.deepEqual(states(queue), ['c.pdf:sending'], 'les fichiers finis du dépôt précédent ne restent pas');
  await release('c.pdf');
});

test('chaque état dit ce qui s\'est passé : importé, remplacé, copié sous un autre nom, ignoré, échec ; un rangement raté est un avertissement, pas un échec', async () => {
  const results = [
    { state: 'done', how: 'added', name: 'a.pdf' },
    { state: 'done', how: 'replaced', name: 'b.pdf' },
    { state: 'done', how: 'copied', name: 'c (1).pdf', warning: 'pas rangé' },
    { state: 'skipped', text: '' },
    { state: 'failed', text: 'vide' },
  ];
  const queue = new ImportQueue({ run: async () => results.shift() });
  queue.add(planned('a.pdf', 'b.pdf', 'c.pdf', 'd.pdf', 'e.pdf'), '');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(queue.items.map(item => [item.state, item.how, item.finalName, item.text, item.warning]), [
    ['done', 'added', 'a.pdf', '', ''], ['done', 'replaced', 'b.pdf', '', ''], ['done', 'copied', 'c (1).pdf', '', 'pas rangé'],
    ['skipped', undefined, undefined, '', ''], ['failed', undefined, undefined, 'vide', '']]);
});

test('un travail qui plante met son fichier en échec sans arrêter la liste', async t => {
  t.mock.method(console, 'warn', () => {});
  const queue = new ImportQueue({ run: async item => { if (item.name === 'a.pdf') throw new Error('boum'); return { state: 'done', how: 'added', name: item.name }; } });
  queue.add(planned('a.pdf', 'b.pdf'), '');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(states(queue), ['a.pdf:failed', 'b.pdf:done']);
  assert.equal(queue.items[0].text, 'boum');
});

test('annuler les suivants : celui qui part finit, ceux qui attendent sont « annulés » et ne partent pas', async () => {
  const { run, release, seen } = gates();
  const queue = new ImportQueue({ run });
  queue.add(planned('a.pdf', 'b.pdf', 'c.pdf'), '');
  assert.equal(queue.cancelWaiting(), 2);
  assert.deepEqual(states(queue), ['a.pdf:sending', 'b.pdf:skipped', 'c.pdf:skipped']);
  assert.deepEqual(queue.items.slice(1).map(item => item.how), ['cancelled', 'cancelled']);
  await release('a.pdf');
  assert.deepEqual(seen.map(each => each.name), ['a.pdf']);
  assert.equal(queue.busy, false);
  assert.equal(queue.cancelWaiting(), 0);
});

test('fermer la liste : seulement quand tout est fini', async () => {
  const { run, release } = gates();
  const queue = new ImportQueue({ run });
  queue.add(planned('a.pdf'), '');
  queue.clear();
  assert.equal(queue.items.length, 1, 'un fichier part encore : la liste reste');
  await release('a.pdf');
  queue.clear();
  assert.deepEqual(queue.items, []);
});

test('la liste prévient à chaque changement ; celui qui l\'écoute peut cesser ; le fichier lu n\'est plus gardé une fois traité', async () => {
  const { run, release } = gates();
  const queue = new ImportQueue({ run });
  let seen = 0;
  const stop = queue.onChange(() => { seen += 1; });
  queue.add(planned('a.pdf'), '');
  const during = seen;
  assert.ok(during >= 2, 'le dépôt et le départ du premier envoi');
  await release('a.pdf');
  assert.ok(seen > during, 'la fin de l\'envoi');
  stop();
  const after = seen;
  queue.clear();
  assert.equal(seen, after);
  assert.equal(Object.hasOwn(queue.items[0] || {}, 'file'), false, 'la copie rendue ne porte pas le fichier');
});

test('un refus d\'avance garde son bouton, un échec du travail aussi ; le marqueur d\'ancien format et le fichier ne sont jamais montrés', async () => {
  const { run, release } = gates();
  const queue = new ImportQueue({ run });
  const help = { label: 'ex.imp.pickOther', accept: '.pdf' };
  const legacy = { format: 'Word' };
  queue.add([{ file: file('a.csv'), reason: 'format inconnu', help }, { file: file('b.doc'), entry: { label: 'Word' }, legacy }, { file: file('c.pdf'), entry: { label: 'PDF' } }], '');
  assert.deepEqual(queue.items[0], { id: 1, name: 'a.csv', folder: '', state: 'failed', text: 'format inconnu', help });
  assert.equal('legacy' in queue.items[1], false);
  assert.equal('file' in queue.items[1], false);
  const converted = { label: 'ex.imp.pickConverted', accept: '.docx' };
  await release('b.doc', { state: 'failed', text: 'ancien format', help: converted });
  assert.deepEqual(queue.items[1].help, converted);
  await release('c.pdf');
  assert.equal('help' in queue.items[2], false, 'un fichier importé n\'a pas de bouton');
});
