// La base commune des fenêtres : les arrêts de Tab. Un groupe de boutons radio n'en a qu'un (le coché, sinon le premier) : un clavier qui traverse une fenêtre de cinq vignettes ne s'y arrête pas
// cinq fois, il y entre une fois et les flèches choisissent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tabStops, holdBackground, setInert } from '../js/ui/modal.js';

const radio = (name, value, checked = false, form = null) => ({ type: 'radio', name, value, checked, form });
const other = type => ({ type });

test('un groupe de boutons radio n\'a qu\'un arrêt : le coché', () => {
  const [a, b, c] = [radio('amb', 'a'), radio('amb', 'b', true), radio('amb', 'c')];
  const button = other('button');
  assert.deepEqual(tabStops([a, b, c, button]), [b, button]);
});

test('aucun coché : le premier du groupe ; des groupes de noms différents ont chacun le leur', () => {
  const [a, b] = [radio('amb', 'a'), radio('amb', 'b')];
  const [x, y] = [radio('col', 'x'), radio('col', 'y', true)];
  assert.deepEqual(tabStops([a, b, x, y]), [a, y]);
});

test('le reste garde tous ses arrêts, dans l\'ordre ; un radio sans nom est un arrêt à lui seul', () => {
  const [text, button, anonymous, again] = [other('text'), other('button'), radio('', 'z'), radio('', 'w')];
  assert.deepEqual(tabStops([text, anonymous, button, again]), [text, anonymous, button, again]);
  assert.deepEqual(tabStops([]), []);
});

test('deux formulaires gardent chacun leur radio coché', () => {
  const [f1, f2] = [{}, {}];
  const [a, b, c, d] = [radio('amb', 'a', true, f1), radio('amb', 'b', false, f1), radio('amb', 'a', false, f2), radio('amb', 'b', true, f2)];
  assert.deepEqual(tabStops([a, b, c, d]), [a, d]);
});

// Le fond tenu par une fenêtre : l'état « inerte » des cadres des apps est écrit aussi par l'explorateur pendant que la fenêtre est ouverte.
const element = inert => ({ inert });

test('une fenêtre rend le fond à son état d\'avant en se fermant', () => {
  const [explorer, frames] = [element(false), element(false)];
  const release = holdBackground([explorer, frames]);
  assert.deepEqual([explorer.inert, frames.inert], [true, true]);
  release();
  assert.deepEqual([explorer.inert, frames.inert], [false, false]);
});

test('« Réserver » : l\'explorateur rend les cadres actifs pendant que la fenêtre de l\'annuaire est ouverte, ils le restent à sa fermeture', () => {
  const frames = element(true); // l'explorateur est ouvert : les cadres sont inertes
  const release = holdBackground([frames]); // la fenêtre de l'annuaire des lieux s'ouvre depuis l'explorateur
  setInert(frames, false); // « Réserver » ouvre l'app : l'explorateur se ferme, les cadres doivent répondre
  release(); // la fenêtre se ferme
  assert.equal(frames.inert, false);
});

test('hors fenêtre, setInert écrit directement ; une fenêtre ouverte garde le fond inerte tant qu\'elle est là', () => {
  const frames = element(false);
  setInert(frames, true);
  assert.equal(frames.inert, true);
  setInert(frames, false);
  const release = holdBackground([frames]);
  setInert(frames, false);
  assert.equal(frames.inert, true);
  release();
  assert.equal(frames.inert, false);
});

test('deux fenêtres fermées dans le désordre ne laissent pas le fond inerte', () => {
  const frames = element(false);
  const first = holdBackground([frames]);
  const second = holdBackground([frames]);
  first();
  assert.equal(frames.inert, true); // la seconde le tient encore
  second();
  assert.equal(frames.inert, false);
});

test('fermer deux fois la même fenêtre ne défait pas la tenue d\'une autre', () => {
  const frames = element(false);
  const first = holdBackground([frames]);
  const second = holdBackground([frames]);
  first();
  first();
  assert.equal(frames.inert, true);
  second();
  assert.equal(frames.inert, false);
});
