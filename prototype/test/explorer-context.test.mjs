// Le clic droit dans le vide de la liste (js/explorer/explorer-context.js) et les articles du menu « Nouveau » qu'il ouvre (js/explorer/explorer-menus.js, `newItems`), en code
// pur : ce qui compte pour du vide, où le menu s'ouvre, et le contenu du menu, le même que celui du bouton. Le menu sous le vrai pointeur, à la vraie souris, se mesure dans
// le labo (labo/run-nouveau-clic-droit.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankPoint } from '../js/explorer/explorer-context.js';
import { newItems } from '../js/explorer/explorer-menus.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
// La zone de la liste : à (10, 20), 400 × 300 de contenu (la barre de défilement, plus large, est en dehors).
const scroll = { getBoundingClientRect: () => ({ left: 10, top: 20 }), clientWidth: 400, clientHeight: 300 };
// Une cible qui sait dire dans lequel des sélecteurs demandés elle se trouve (`inside` : les sélecteurs simples qu'elle ou un parent porte).
const target = (...inside) => ({ closest: selector => (selector.split(',').map(part => part.trim()).some(part => inside.includes(part)) ? {} : null) });
const click = (on, x = 100, y = 100) => ({ target: on, clientX: x, clientY: y });

test('le clic droit dans le vide (sous les lignes, entre les vignettes, une liste vide) rend le point du pointeur', () => {
  assert.deepEqual(blankPoint(click(target()), scroll), { x: 100, y: 100 });
  assert.deepEqual(blankPoint(click(target(), 10, 20), scroll), { x: 10, y: 20 }, 'le coin de la zone en fait partie');
  assert.deepEqual(blankPoint(click(target(), 409, 319), scroll), { x: 409, y: 319 }, 'et son dernier point');
});

test('sur une ligne, un titre de colonne, un bouton, un lien, un champ : rien (la ligne garde son menu, le reste celui du navigateur)', () => {
  for (const what of ['[data-key]', '[data-sort]', 'button', 'a', 'input', 'label', 'select', 'textarea']) {
    assert.equal(blankPoint(click(target(what)), scroll), null, what);
  }
});

test('hors de la zone (la barre de défilement, un point que le navigateur ne donne pas) : rien, le menu du navigateur reste', () => {
  assert.equal(blankPoint(click(target(), 410, 100), scroll), null, 'la barre de défilement est à droite du contenu');
  assert.equal(blankPoint(click(target(), 100, 320), scroll), null, 'en dessous du contenu');
  assert.equal(blankPoint(click(target(), 9, 100), scroll), null);
  assert.equal(blankPoint(click(target(), 100, 19), scroll), null);
  assert.equal(blankPoint({ target: target(), clientX: undefined, clientY: undefined }, scroll), null);
  assert.equal(blankPoint({ target: target(), clientX: NaN, clientY: 50 }, scroll), null);
  assert.equal(blankPoint({ target: null, clientX: 100, clientY: 100 }, scroll), null);
  assert.equal(blankPoint({ target: {}, clientX: 100, clientY: 100 }, scroll), null, 'une cible sans `closest` (un nœud de texte) n\'est pas du vide');
});

// Le contexte d'un menu « Nouveau » de poche : les gestes se notent dans `calls`.
function context(extra = {}) {
  const calls = [];
  const opts = {
    newTypes: () => [{ label: 'Document', icon: 'doc', family: 'doc', app: 'publipostage' }, { label: 'Formulaire', icon: 'form', family: 'form', greyed: true, hint: 'Ouvrez Form+' }],
    importTypes: () => [{ label: 'Word', icon: 'doc', greyed: false }, { label: 'Excel', icon: 'grid', greyed: true, hint: 'bientôt', reason: 'Excel n\'est pas encore lu.' }],
    onNew: entry => calls.push(['new', entry.label]), onImport: entry => calls.push(['import', entry.label]), onTemplates: () => calls.push(['templates']), ...extra,
  };
  return { calls, x: { t, opts, newFolder: () => calls.push(['folder']) } };
}

test('« Nouveau » : un dossier, un trait, un article par type, un trait, « Depuis un modèle… », « Importer » avec son sous-menu ; chaque clic appelle son geste', () => {
  const { x, calls } = context();
  const items = newItems(x);
  assert.deepEqual(items.map(item => (item === '-' ? '-' : item.label)), [t('ex.newFolder'), '-', 'Document', 'Formulaire', '-', t('ex.templates'), t('ex.import')]);
  for (const at of [0, 2, 3, 5]) items[at].run();
  items.at(-1).submenu[0].run();
  assert.deepEqual(calls, [['folder'], ['new', 'Document'], ['new', 'Formulaire'], ['templates'], ['import', 'Word']]);
  assert.deepEqual([items[3].greyed, items[3].hint], [true, 'Ouvrez Form+'], 'un type grisé reste là, grisé, avec sa mention');
  const [word, excel] = items.at(-1).submenu;
  assert.deepEqual([word.title, excel.title, excel.greyed], [null, 'Excel n\'est pas encore lu.', true], 'un format grisé dit sa raison en infobulle');
});

test('« Nouveau » sans type de fichier ni format à importer : le dossier et « Depuis un modèle… » seuls, pas de sous-menu', () => {
  const { x } = context({ newTypes: () => [], importTypes: () => [] });
  assert.deepEqual(newItems(x).map(item => (item === '-' ? '-' : item.label)), [t('ex.newFolder'), '-', t('ex.templates')]);
});
