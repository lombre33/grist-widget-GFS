// L'annuaire à la place de la liste des fichiers, dans le cadre de l'explorateur (23/12, changement 3 de l'audit de l'interface du 22/12, contrats 6.4 point 49) : la place d'un module dans le
// cadre, où l'annuaire se pose, et sa rangée du haut. Ce qui se voit se mesure dans un vrai Grist : labo/run-annuaire-cadre.mjs et labo/run-un-seul-bleu.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ModuleSlot } from '../js/explorer/explorer-module.js';
import { annuairePlace } from '../js/shell/annuaire-place.js';
import { stateNode } from '../js/annuaire/annuaire-window-state.js';
import { installFakeDocument } from './fake-dom.mjs';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// Un élément de page réduit à ce que la place touche.
function node(name) {
  const attrs = new Map();
  const listeners = new Map();
  const el = { name, dataset: {}, hidden: true, inert: false, children: [], parent: null, classList: { contains: () => false }, attrs,
    setAttribute: (key, value) => attrs.set(key, value), removeAttribute: key => attrs.delete(key),
    append(child) { child.parent = el; el.children.push(child); }, remove() { el.parent.children = el.parent.children.filter(each => each !== el); el.parent = null; } };
  el.ownerDocument = { activeElement: null, listeners, addEventListener: (type, fn) => listeners.set(type, fn), removeEventListener: type => listeners.delete(type) };
  return el;
}

function explorerOf({ open = true } = {}) {
  const root = node('explorateur');
  const slot = node('place');
  const buttons = { files: node('files'), annuaire: node('annuaire') };
  buttons.files.setAttribute('aria-current', 'page');
  let freed = 0;
  const explorer = { root, isOpen: open, slot, buttons, freed: () => freed, module: new ModuleSlot({ root, slot, buttons, onFree: () => { freed += 1; } }) };
  return explorer;
}

test('un module prend la place de la liste : son bouton est enfoncé dans la barre, « Fichiers » ne l’est plus ; la liste revient avec lui', () => {
  const { root, slot, buttons, module, freed } = explorerOf();
  let left = 0;
  const own = node('annuaire');
  module.show({ id: 'annuaire', node: own, onLeave: () => { left += 1; } });
  assert.equal(module.id, 'annuaire');
  assert.equal(root.dataset.module, 'annuaire', 'la feuille de style cache la liste sur ce signe');
  assert.equal(slot.hidden, false);
  assert.deepEqual(slot.children, [own]);
  assert.equal(buttons.annuaire.attrs.get('aria-current'), 'page');
  assert.equal(buttons.files.attrs.has('aria-current'), false);
  assert.equal(module.leave(), true, '« Fichiers » : la personne repart');
  assert.deepEqual([left, freed(), module.id, slot.hidden, slot.children.length, root.dataset.module], [1, 1, null, true, 0, undefined]);
  assert.equal(buttons.files.attrs.get('aria-current'), 'page');
  assert.equal(module.leave(), false, 'rien n’est posé : rien à faire');
  assert.equal(left, 1);
});

test('un module qui se retire de lui-même n’est pas prévenu, et n’en retire pas un autre', () => {
  const { module } = explorerOf();
  let left = 0;
  module.show({ id: 'annuaire', node: node('annuaire'), onLeave: () => { left += 1; } });
  module.hide('autre');
  assert.equal(module.id, 'annuaire');
  module.hide('annuaire');
  assert.deepEqual([module.id, left], [null, 0]);
});

const controllerOf = (explorer, session = null) => {
  const c = { explorer, session, t: key => key, calls: [], showExplorer() { c.calls.push('show'); explorer.isOpen = true; }, hideExplorer() { c.calls.push('hide'); explorer.isOpen = false; explorer.module.leave(); } };
  return c;
};

test('depuis l’explorateur, l’annuaire se pose dans le cadre ; sans app derrière, aucun bouton de retour : la barre est la sortie', () => {
  const explorer = explorerOf();
  const c = controllerOf(explorer);
  const root = node('annuaire');
  let left = 0;
  const place = annuairePlace(c)({ root, onKey() {}, onLeave: () => { left += 1; } });
  assert.deepEqual([place.framed, place.back(), explorer.module.id, c.calls], [true, null, 'annuaire', []]);
  assert.equal(root.ownerDocument.listeners.has('keydown'), true);
  place.unmount();
  assert.deepEqual([explorer.module.id, left, root.ownerDocument.listeners.has('keydown')], [null, 0, false]);
});

test('depuis une app, l’annuaire amène l’explorateur ; en sortir rend l’app, par le bouton comme par Échap', () => {
  const explorer = explorerOf({ open: false });
  const c = controllerOf(explorer, { id: 'app' });
  const open = () => annuairePlace(c)({ root: node('annuaire'), onKey() {}, onLeave() {} });
  let place = open();
  assert.deepEqual(c.calls, ['show']);
  assert.equal(place.back().label, 'ex.close', '« Retour à l’app »');
  place.unmount(); // Échap
  assert.deepEqual(c.calls, ['show', 'hide']);
  place = open();
  place.back().run();
  assert.deepEqual(c.calls, ['show', 'hide', 'show', 'hide']);
  assert.equal(explorer.module.id, null);
});

test('l’explorateur déjà là qu’on remontre (l’arrivée qui finit après le premier clic) garde le module ; aller à un dossier le retire', () => {
  const source = read('js/explorer/explorer.js');
  const body = name => source.split(`\n  ${name} {\n`)[1].split('\n  }')[0];
  assert.doesNotMatch(body('open()'), /module\.leave/, 'mesuré : l’annuaire ouvert dès le premier instant se refermait tout seul');
  assert.match(body('goTo(place, key = null)'), /module\.leave/);
  assert.match(body('close()'), /module\.leave/);
});

test('choisir un filtre remplace le dernier message de la ligne du bas : « Réinitialiser » s’y trouve', () => {
  const body = read('js/annuaire/annuaire-window.js').split('  #refilter(filters) {')[1].split('\n  }')[0];
  assert.match(body, /this\.#note = '';/);
});

test('les textes du retour existent dans les deux langues, et le cadre n’a plus de pied', async () => {
  const { ANNUAIRE_STRINGS } = await import('../js/i18n/i18n-annuaire.js');
  for (const lang of ['fr', 'en']) assert.ok(ANNUAIRE_STRINGS[lang]['an.back'], lang);
  assert.doesNotMatch(read('js/annuaire/annuaire-window-refs.js'), /mod-foot/);
  assert.doesNotMatch(read('js/annuaire/annuaire-window.js'), /mod-foot/);
});

test('« Ajouter » n’est qu’à un endroit, au bout de la rangée du haut : bleu quand on peut, jamais bleu quand il est grisé', async () => {
  const source = read('js/annuaire/annuaire-window.js');
  assert.equal(source.split('addButton(').length - 1, 1, 'une seule fois : ni dans la barre de la liste, ni dans celle de l’organigramme ou du plan');
  assert.match(read('js/annuaire/annuaire-tools.js'), /btn\$\{blocked \? '' : ' primary'\} an-addbtn/);
  assert.match(read('js/annuaire/annuaire-window-refs.js'), /refs\.views, refs\.config, refs\.add\)/);
});

test('les vues sont des icônes seules, la liste cachée ne prend ni clic ni clavier, et une valeur qui ne se dit pas d’elle-même garde son libellé', () => {
  const css = read('css/annuaire.css');
  assert.match(css, /\.an-top \.an-seg-t \{ display: none; \}/);
  assert.match(css, /\.an-pe-col\.is-plain::before \{ content: none; \}/);
  assert.match(read('css/explorer.css'), /\.ex\[data-module\] > :is\(\.ex-head, \.ex-notices, \.ex-body, \.ex-foot\) \{ display: none; \}/);
  assert.match(read('js/explorer/explorer-events.js'), /!x\.module\(\)\.id\) x\.keyboard\(\)\.onDocument/);
});

test('les états de l\'annuaire (en lecture, aucun, erreur) ont la forme commune des écrans vides : sans phrase ni bouton, rien, jamais un `null` que le navigateur écrirait', () => {
  installFakeDocument();
  for (const [state, error, count] of [['loading', '', 2], ['none', '', 4], ['error', 'La table a disparu.', 4]]) {
    const node = stateNode({ state, error }, key => key);
    assert.equal(node.className, 'gf-empty');
    assert.equal(node.children.length, count, state);
    assert.ok(!/null/.test(node.textContent), node.textContent);
  }
});
