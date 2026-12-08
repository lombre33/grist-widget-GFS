// Les flèches « précédent / suivant » vues de la page (js/shell/place-steps.js ; demande du porteur, 04/12) : le nom, l'icône et l'indice de chaque endroit de la liste,
// les articles du menu du clic droit, l'état grisé, et le clic d'une flèche grisée qui dit pourquoi. Le dessin, le menu ouvert et la souris sont dans le labo
// (« vrai Grist », labo/run-fleches.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placeLook, placeItems, paintStep, bindSteps, followSteps, menuPoint } from '../js/shell/place-steps.js';

const t = (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key);
const appName = id => `App ${id}`;
const FILES = [{ key: 'publipostage:1', name: 'Contrat renommé', app: 'publipostage', icon: 'doc' }];
const ctx = { t, files: FILES, appName };
const place = (path, view = 'folder') => ({ v: 1, who: '', lieu: 'explorateur', view, path });
const file = (key, name, app = 'publipostage') => ({ v: 1, who: '', lieu: 'fichier', key, name, app });

test('un fichier se nomme comme la liste le montre aujourd\'hui, sinon comme il était noté ; l\'app est l\'indice', () => {
  assert.deepEqual(placeLook(file('publipostage:1', 'Ancien nom'), ctx), { label: 'Contrat renommé', icon: 'doc', hint: 'App publipostage' });
  assert.deepEqual(placeLook(file('publipostage:9', 'Disparu'), ctx), { label: 'Disparu', icon: 'doc', hint: 'App publipostage' });
  assert.equal(placeLook(file('publipostage:9', ''), ctx).label, 'ex.untitled');
});

test('un dossier des pièces jointes de Grist : le dernier étage nomme l\'endroit, le chemin entier est au survol', () => {
  assert.deepEqual(placeLook(place('', 'pj'), ctx), { label: 'pj.view', icon: 'paperclip', hint: '' });
  const deep = placeLook(place('Dossiers/Justificatif', 'pj'), ctx);
  assert.equal(deep.label, 'Justificatif');
  assert.equal(deep.icon, 'folder');
  assert.equal(deep.title, 'pj.view › Dossiers › Justificatif');
  assert.equal(placeLook(place('Dossiers', 'pj'), ctx).label, 'Dossiers');
});

test('un dossier, la racine et les vues : leur nom, leur icône ; un dossier profond dit son chemin entier au survol', () => {
  assert.deepEqual(placeLook(place(''), ctx), { label: 'ex.me', icon: 'user', hint: '' });
  assert.deepEqual(placeLook(place('', 'recent'), ctx), { label: 'ex.recent', icon: 'clock', hint: '' });
  assert.deepEqual(placeLook(place('', 'fav'), ctx), { label: 'ex.fav', icon: 'pin', hint: '' });
  assert.deepEqual(placeLook(place('', 'shared'), ctx), { label: 'rx.view', icon: 'users', hint: '' });
  assert.deepEqual(placeLook(place('', 'trash'), ctx), { label: 'trash.view', icon: 'trash', hint: '' });
  const deep = placeLook(place('Formation/Archives 2025'), ctx);
  assert.equal(deep.label, 'Archives 2025');
  assert.equal(deep.icon, 'folder');
  assert.equal(deep.title, 'Formation › Archives 2025');
});

test('le menu : un titre, un article par endroit dans l\'ordre de la liste ; celui où la personne est porte « ici » et ne fait rien', () => {
  const went = [];
  const list = [{ index: 2, record: file('publipostage:1', 'x'), current: true }, { index: 1, record: place('Formation'), current: false },
    { index: 0, record: place(''), current: false }];
  const items = placeItems({ t, list, files: FILES, appName, onGo: index => went.push(index) });
  assert.deepEqual(items[0], { heading: 'pl.list' });
  assert.deepEqual(items.slice(1).map(item => [item.label, item.current]), [['Contrat renommé', 'pl.here'], ['Formation', null], ['ex.me', null]]);
  items[1].run();
  items[2].run();
  items[3].run();
  assert.deepEqual(went, [1, 0], 'l\'endroit où la personne est ne relance rien');
});

test('une flèche grisée reste là : `data-empty` et `aria-disabled` disent l\'état', () => {
  const button = { dataset: {}, attrs: {}, setAttribute(name, value) { this.attrs[name] = value; } };
  paintStep(button, false);
  assert.deepEqual([button.dataset.empty, button.attrs['aria-disabled']], ['true', 'true']);
  paintStep(button, true);
  assert.deepEqual([button.dataset.empty, button.attrs['aria-disabled']], ['false', 'false']);
});

function fakeButton() {
  const handlers = {};
  return { addEventListener: (type, handler) => { handlers[type] = handler; }, click: () => handlers.click(), handlers };
}

test('le clic d\'une flèche qui peut aller y va ; grisée, il dit pourquoi et ne va nulle part', () => {
  const calls = [];
  const notices = [];
  const moves = { canBack: false, canForward: true, list: () => [], back: () => { calls.push('back'); return Promise.resolve(true); }, forward: () => { calls.push('forward'); return Promise.resolve(true); },
    goTo: () => Promise.resolve(true) };
  const back = fakeButton();
  const forward = fakeButton();
  bindSteps({ back, forward, moves, t, files: () => FILES, appName, notice: text => notices.push(text), host: null });
  back.click();
  forward.click();
  assert.deepEqual(calls, ['forward']);
  assert.deepEqual(notices, ['pl.noBack']);
  moves.canBack = true;
  moves.canForward = false;
  back.click();
  forward.click();
  assert.deepEqual(calls, ['forward', 'back']);
  assert.deepEqual(notices, ['pl.noBack', 'pl.noForward']);
  assert.ok(back.handlers.contextmenu && forward.handlers.contextmenu, 'le clic droit montre la liste');
});

test('le clic droit sans aucun endroit dit qu\'il n\'y a rien, sans ouvrir de menu', () => {
  const notices = [];
  const moves = { canBack: false, canForward: false, list: () => [] };
  const back = fakeButton();
  bindSteps({ back, forward: fakeButton(), moves, t, files: () => [], appName, notice: text => notices.push(text), host: null });
  let prevented = 0;
  back.handlers.contextmenu({ preventDefault: () => prevented++, currentTarget: {} });
  assert.equal(prevented, 1);
  assert.deepEqual(notices, ['pl.noBack']);
});

test('les flèches suivent l\'historique : dessinées tout de suite, puis à chaque changement ; on peut se désabonner', () => {
  let listener = null;
  const moves = { canBack: false, canForward: false, onChange: fn => { listener = fn; return () => { listener = null; }; } };
  const painted = [];
  const stop = followSteps(moves, [(back, forward) => painted.push(['barre', back, forward]), (back, forward) => painted.push(['explorateur', back, forward])]);
  assert.deepEqual(painted, [['barre', false, false], ['explorateur', false, false]]);
  moves.canBack = true;
  listener();
  assert.deepEqual(painted.slice(2), [['barre', true, false], ['explorateur', true, false]]);
  stop();
  assert.equal(listener, null);
});

test('le menu de la barre posée sur un bord s\'ouvre à côté du bouton, jamais dessus ; ailleurs, sous le pointeur (ou sous le bouton au clavier)', () => {
  const rect = { left: 4, right: 32, top: 60, bottom: 88 };
  assert.deepEqual(menuPoint({ clientX: 10, clientY: 70 }, rect, 'right'), { x: 32, y: 60 });
  assert.deepEqual(menuPoint({ clientX: 10, clientY: 70 }, rect, 'left'), { x: 4, y: 60 });
  assert.deepEqual(menuPoint({ clientX: 10, clientY: 70 }, rect, 'below'), { x: 4, y: 88 });
  assert.deepEqual(menuPoint({ clientX: 10, clientY: 70 }, rect, 'above'), { x: 4, y: 60 });
  assert.deepEqual(menuPoint({ clientX: 120, clientY: 50 }, rect, null), { x: 120, y: 50 });
  assert.deepEqual(menuPoint({ clientX: 0, clientY: 0 }, rect, null), { x: 4, y: 88 });
});
