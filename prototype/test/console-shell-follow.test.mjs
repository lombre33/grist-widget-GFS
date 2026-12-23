// Le dossier de la console de fichiers, celui de l'explorateur ou le sien (retour du porteur du 23/12 ; js/console/shell-follow.js, contrats 6.4 point 48).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { followDoor, setFollow } from '../js/console/shell-follow.js';
import { makeDoor, file } from './fake-door.mjs';

const FILES = [file('pp:1', 'Contrat', 'Factures'), file('pp:2', 'Plan', 'Notes/2024')];
const FOLDERS = ['Factures', 'Notes', 'Notes/2024'];

function build(options = {}) {
  const explorer = { cwd: options.cwd || '' };
  const base = makeDoor({ files: FILES, folders: FOLDERS });
  const door = { ...base, cwd: () => explorer.cwd, goTo: path => { explorer.cwd = path; } };
  const place = { follow: options.follow !== false, own: '' };
  return { explorer, door, place, view: followDoor(door, place) };
}

test('allumée : un seul dossier, `cd` déplace l\'explorateur et l\'explorateur déplace la console', () => {
  const { explorer, view } = build();
  view.goTo('Factures');
  assert.equal(explorer.cwd, 'Factures');
  explorer.cwd = 'Notes';
  assert.equal(view.cwd(), 'Notes');
});

test('éteinte : la console garde son dossier, l\'explorateur garde le sien', () => {
  const { explorer, door, place, view } = build({ cwd: 'Notes' });
  setFollow(place, door, false);
  assert.equal(view.cwd(), 'Notes'); // éteindre ne fait rien sauter
  view.goTo('Factures');
  assert.equal(view.cwd(), 'Factures');
  assert.equal(explorer.cwd, 'Notes'); // l'explorateur n'a pas bougé
  explorer.cwd = '';
  assert.equal(view.cwd(), 'Factures'); // et l'explorateur ne déplace pas la console
});

test('rallumer reprend le dossier de l\'explorateur', () => {
  const { explorer, door, place, view } = build({ cwd: 'Notes' });
  setFollow(place, door, false);
  view.goTo('Factures');
  setFollow(place, door, true);
  assert.equal(view.cwd(), 'Notes');
  assert.equal(explorer.cwd, 'Notes');
});

test('un dossier gardé qui n\'existe plus : retour à la racine, sans dossier fantôme', () => {
  const { door, place, view } = build({ cwd: 'Notes' });
  setFollow(place, door, false);
  view.goTo('Disparu');
  assert.equal(view.cwd(), '');
});

test('un dossier qui n\'a que des sous-dossiers existe encore', () => {
  const { door, place, view } = build({ cwd: '' });
  setFollow(place, door, false);
  view.goTo('Notes');
  assert.equal(view.cwd(), 'Notes');
});

test('les autres gestes de la porte sont ceux de l\'explorateur', () => {
  const { door, view } = build();
  assert.equal(view.files, door.files);
  assert.equal(view.moveFile, door.moveFile);
});
