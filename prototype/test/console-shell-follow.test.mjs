// Le dossier de la console de fichiers : le commutateur à trois positions (retour du porteur du 23/12 ; js/console/shell-follow.js, contrats 6.4 point 50).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { followDoor, setMode, readMode, writeMode, FOLLOW_MODES } from '../js/console/shell-follow.js';
import { makeDoor, file } from './fake-door.mjs';

const FILES = [file('pp:1', 'Contrat', 'Factures'), file('pp:2', 'Plan', 'Notes/2024')];
const FOLDERS = ['Factures', 'Notes', 'Notes/2024'];

function build(options = {}) {
  const explorer = { cwd: options.cwd || '' };
  const base = makeDoor({ files: FILES, folders: FOLDERS });
  const door = { ...base, cwd: () => explorer.cwd, goTo: path => { explorer.cwd = path; } };
  const place = { mode: options.mode || 'console', own: '', seen: null };
  return { explorer, door, place, view: followDoor(door, place) };
}

test('trois positions, et la valeur gardée avant le commutateur (`0`) veut dire désactivé', () => {
  assert.deepEqual(FOLLOW_MODES, ['off', 'console', 'explorer']);
  assert.equal(readMode(null), 'console'); // rien d'écrit : la console suit l'explorateur
  assert.equal(readMode('0'), 'off');
  assert.equal(readMode('explorer'), 'explorer');
  assert.equal(readMode('n\'importe quoi'), 'console');
  assert.equal(writeMode('console'), null);
  assert.equal(writeMode('off'), '0');
  assert.equal(writeMode('explorer'), 'explorer');
});

test('la console suit l\'explorateur : son dossier est celui que l\'explorateur ouvre', () => {
  const { explorer, view } = build({ cwd: 'Factures' });
  assert.equal(view.cwd(), 'Factures');
  explorer.cwd = 'Notes';
  assert.equal(view.cwd(), 'Notes');
});

test('la console suit l\'explorateur : `cd` ne déplace que la console, jusqu\'au prochain dossier ouvert à la souris', () => {
  const { explorer, view } = build({ cwd: 'Notes' });
  assert.equal(view.cwd(), 'Notes');
  view.goTo('Factures');
  assert.equal(view.cwd(), 'Factures');
  assert.equal(explorer.cwd, 'Notes'); // l'explorateur n'a pas bougé
  explorer.cwd = 'Notes/2024';
  assert.equal(view.cwd(), 'Notes/2024'); // l'explorateur a ouvert un autre dossier : la console le prend
});

test('l\'explorateur suit la console : `cd` déplace aussi l\'explorateur, l\'explorateur ne déplace pas la console', () => {
  const { explorer, door, place, view } = build({ cwd: 'Notes' });
  setMode(place, door, 'explorer');
  assert.equal(view.cwd(), 'Notes'); // rien ne saute en changeant de position
  view.goTo('Factures');
  assert.equal(explorer.cwd, 'Factures');
  assert.equal(view.cwd(), 'Factures');
  explorer.cwd = 'Notes';
  assert.equal(view.cwd(), 'Factures'); // la souris dans l'explorateur ne bouge pas la console
});

test('désactivé : chacun garde son dossier', () => {
  const { explorer, door, place, view } = build({ cwd: 'Notes' });
  setMode(place, door, 'off');
  assert.equal(view.cwd(), 'Notes'); // désactiver ne fait rien sauter
  view.goTo('Factures');
  assert.equal(view.cwd(), 'Factures');
  assert.equal(explorer.cwd, 'Notes'); // l'explorateur n'a pas bougé
  explorer.cwd = '';
  assert.equal(view.cwd(), 'Factures'); // et l'explorateur ne déplace pas la console
});

test('passer à « la console suit » reprend le dossier de l\'explorateur', () => {
  const { explorer, door, place, view } = build({ cwd: 'Notes', mode: 'off' });
  place.own = 'Factures';
  assert.equal(view.cwd(), 'Factures');
  setMode(place, door, 'console');
  assert.equal(view.cwd(), 'Notes');
  assert.equal(explorer.cwd, 'Notes');
});

test('passer à « l\'explorateur suit » emmène l\'explorateur dans le dossier de la console', () => {
  const { explorer, door, place, view } = build({ cwd: 'Notes', mode: 'off' });
  place.own = 'Factures';
  setMode(place, door, 'explorer');
  assert.equal(view.cwd(), 'Factures');
  assert.equal(explorer.cwd, 'Factures');
});

test('une position inconnue ne change rien', () => {
  const { door, place } = build();
  setMode(place, door, 'les deux');
  assert.equal(place.mode, 'console');
});

test('un dossier gardé qui n\'existe plus : retour à la racine, sans dossier fantôme', () => {
  const { door, place, view } = build({ cwd: 'Notes' });
  setMode(place, door, 'off');
  view.goTo('Disparu');
  assert.equal(view.cwd(), '');
});

test('un dossier qui n\'a que des sous-dossiers existe encore', () => {
  const { door, place, view } = build({ cwd: '' });
  setMode(place, door, 'off');
  view.goTo('Notes');
  assert.equal(view.cwd(), 'Notes');
});

test('les autres gestes de la porte sont ceux de l\'explorateur', () => {
  const { door, view } = build();
  assert.equal(view.files, door.files);
  assert.equal(view.moveFile, door.moveFile);
});
