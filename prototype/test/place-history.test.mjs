// L'historique des endroits (js/broker/place-history.js ; demande du porteur, 04/12 : des flèches « précédent / suivant », 20 endroits) : la liste et son curseur,
// sans rien de la page. Un endroit est l'enregistrement de la reprise après un rechargement (js/broker/resume-place.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PlaceHistory, HISTORY_LIMIT, samePlace } from '../js/broker/place-history.js';

const WHO = 'essai@example.com';
const folder = (path, view = 'folder') => ({ v: 1, who: WHO, lieu: 'explorateur', view, path });
const file = (id, name = `Fichier ${id}`) => ({ v: 1, who: WHO, lieu: 'fichier', key: `publipostage:${id}`, name, app: 'publipostage', id: String(id), type: 'document' });
const app = () => ({ v: 1, who: WHO, lieu: 'app' });
const keys = history => history.entries.map(item => item.key || `${item.view}:${item.path}`);

test('un endroit nouveau s\'ajoute, le même endroit deux fois de suite ne s\'ajoute pas, et son nom du moment le remplace', () => {
  const history = new PlaceHistory();
  assert.equal(history.note(folder('')), true);
  assert.equal(history.note(folder('')), false);
  assert.equal(history.note(file(1, 'Ancien nom')), true);
  assert.equal(history.note(file(1, 'Nouveau nom')), false);
  assert.deepEqual(keys(history), ['folder:', 'publipostage:1']);
  assert.equal(history.entries[1].name, 'Nouveau nom');
  assert.equal(history.cursor, 1);
});

test('« précédent » et « suivant » : le curseur ne bouge que par moveTo, et la liste garde ce qui est après', () => {
  const history = new PlaceHistory();
  for (const place of [folder(''), folder('A'), file(1)]) history.note(place);
  assert.equal(history.canBack, true);
  assert.equal(history.canForward, false);
  const back = history.peek(-1);
  assert.deepEqual([back.index, back.record.path], [1, 'A']);
  assert.equal(history.cursor, 2, 'peek ne bouge rien');
  history.moveTo(back.index);
  assert.equal(history.canForward, true);
  assert.equal(history.peek(1).record.key, 'publipostage:1');
  assert.equal(history.note(folder('A')), false, 'l\'endroit atteint par une flèche est celui du curseur : rien ne s\'ajoute, rien ne se coupe');
  assert.deepEqual(keys(history), ['folder:', 'folder:A', 'publipostage:1']);
});

test('aller quelque part de nouveau coupe ce qui était après le curseur, comme un navigateur', () => {
  const history = new PlaceHistory();
  for (const place of [folder(''), folder('A'), folder('B'), file(1)]) history.note(place);
  history.moveTo(1);
  assert.equal(history.note(folder('C')), true);
  assert.deepEqual(keys(history), ['folder:', 'folder:A', 'folder:C']);
  assert.equal(history.canForward, false);
  assert.equal(history.cursor, 2);
});

test('20 endroits au plus : le plus ancien sort quand un 21e arrive', () => {
  const history = new PlaceHistory();
  for (let i = 0; i < HISTORY_LIMIT + 5; i++) history.note(folder(`D${i}`));
  assert.equal(history.entries.length, HISTORY_LIMIT);
  assert.equal(history.entries[0].path, 'D5');
  assert.equal(history.entries.at(-1).path, `D${HISTORY_LIMIT + 4}`);
  assert.equal(history.cursor, HISTORY_LIMIT - 1);
});

test('un endroit qui ne se retrouve pas (« Nouveau ») n\'entre pas dans la liste : « précédent » ramène au dernier endroit, « suivant » n\'a rien', () => {
  const history = new PlaceHistory();
  for (const place of [folder(''), file(1)]) history.note(place);
  assert.equal(history.note(app()), true);
  assert.equal(history.entries.length, 2);
  assert.equal(history.canBack, true);
  assert.equal(history.canForward, false);
  assert.equal(history.peek(-1).record.key, 'publipostage:1');
  assert.equal(history.note(app()), false, 'un deuxième « app » de suite ne change rien');
});

test('de retour à l\'endroit d\'avant l\'endroit qui ne se retrouve pas, il n\'est pas noté deux fois de suite', () => {
  const history = new PlaceHistory();
  for (const place of [folder(''), file(1)]) history.note(place);
  history.note(app());
  assert.equal(history.note(file(1)), true);
  assert.deepEqual(keys(history), ['folder:', 'publipostage:1']);
  assert.equal(history.cursor, 1);
});

test('« Nouveau » après un retour en arrière coupe aussi ce qui était après', () => {
  const history = new PlaceHistory();
  for (const place of [folder(''), folder('A'), file(1)]) history.note(place);
  history.moveTo(1);
  history.note(app());
  assert.deepEqual(keys(history), ['folder:', 'folder:A']);
  assert.equal(history.cursor, 2);
});

test('un endroit disparu sort de la liste sans bouger le curseur de ce qu\'il montrait ; un dossier disparu est remplacé par celui du dessus', () => {
  const history = new PlaceHistory();
  for (const place of [folder(''), file(1), folder('A/B'), file(2)]) history.note(place);
  history.remove(1);
  assert.deepEqual(keys(history), ['folder:', 'folder:A/B', 'publipostage:2']);
  assert.equal(history.cursor, 2, 'le curseur est resté sur le dernier fichier');
  history.remove(2 + 1);
  assert.equal(history.entries.length, 3, 'un rang hors liste ne fait rien');
  history.replace(1, folder('A'));
  assert.equal(history.entries[1].path, 'A');
});

test('l\'onglet retient la liste (la personne une seule fois) et la rend à la même personne seulement', () => {
  const history = new PlaceHistory();
  for (const place of [folder(''), folder('A'), file(1)]) history.note(place);
  history.moveTo(1);
  const text = history.serialize(WHO);
  assert.equal(JSON.parse(text).entries.some(item => 'who' in item), false, 'l\'adresse n\'est pas répétée à chaque endroit');
  assert.equal(text.split(WHO).length - 1, 1);
  const other = new PlaceHistory();
  assert.equal(other.restore(text, 'autre@example.com'), false, 'une autre personne ne reçoit pas cette liste');
  assert.equal(other.entries.length, 0);
  assert.equal(other.restore(text, WHO), true);
  assert.deepEqual(keys(other), keys(history));
  assert.equal(other.cursor, 1);
  assert.equal(other.entries[2].who, WHO);
});

test('un texte que GFS n\'a pas écrit est tenu pour absent ; un endroit invalide est ignoré', () => {
  const history = new PlaceHistory();
  for (const bad of [null, '', 'pas du json', '{"v":2}', '{"v":1,"who":"","entries":"non"}', JSON.stringify({ v: 1, who: '', cursor: 0, entries: [] })]) {
    assert.equal(history.restore(bad, ''), false, String(bad));
  }
  const mixed = JSON.stringify({ v: 1, who: '', cursor: 3, entries: [{ v: 1, lieu: 'explorateur', view: 'folder', path: '' }, { v: 1, lieu: 'fichier' }, { v: 1, lieu: 'explorateur', view: 'inconnue', path: '' },
    { v: 1, lieu: 'fichier', key: 'publipostage:9', name: 'Ok' }] });
  assert.equal(history.restore(mixed, ''), true);
  assert.deepEqual(keys(history), ['folder:', 'publipostage:9']);
  assert.ok(history.cursor <= history.entries.length);
});

test('même endroit : le même fichier, ou la même vue et le même dossier', () => {
  assert.equal(samePlace(file(1, 'a'), file(1, 'b')), true);
  assert.equal(samePlace(file(1), file(2)), false);
  assert.equal(samePlace(folder('A'), folder('A')), true);
  assert.equal(samePlace(folder('A'), folder('A', 'recent')), false);
  assert.equal(samePlace(folder(''), file(1)), false);
  assert.equal(samePlace(app(), app()), false);
  assert.equal(samePlace(null, folder('')), false);
});
