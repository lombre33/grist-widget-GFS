// L'écran vide (23/12, changement 6 de l'audit de l'interface du 22/12, contrats 6.4 point 54) : une icône, un titre, une phrase, un bouton, la même forme partout, celle du kit.
// Ce qui se voit (la place, les tailles, le geste des boutons) se mesure dans un vrai Grist : labo/run-ecran-vide.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { installFakeDocument } from './fake-dom.mjs';
import { ROOT } from './helpers.mjs';

installFakeDocument();
const { h } = await import('../js/ui/dom.js');
const { emptyState } = await import('../js/ui/empty.js');
const { Components } = await import('../kit/js/composants.js');
const { emptyFacts, emptyAction } = await import('../js/explorer/explorer-empty.js');
const { STRING_TABLES, createI18n } = await import('../js/i18n/i18n.js');

const { t } = createI18n('fr');
const outline = node => (typeof node === 'string' ? '#' : `${node.tag}.${node.className}(${node.className === 'gf-empty-icon' ? '' : node.children.map(outline).join()})`);

test('mêmes nœuds et mêmes classes que l\'écran vide du kit : ses mesures valent pour GFS', () => {
  for (const [title, text, labels] of [['Rien', 'Une phrase.', ['Créer']], ['Rien', '', []]]) {
    const button = () => labels.map(label => h('button', { type: 'button', class: 'btn' }, label))[0] || null;
    const mine = emptyState({ glyph: 'folder', title, text, actions: button() });
    const kit = Components.emptyState({ icon: h('svg'), title, text, action: button() });
    assert.equal(outline(mine), outline(kit));
  }
});

test('plusieurs boutons : une rangée ; aucun : rien, jamais un `null` écrit à l\'écran', () => {
  const two = emptyState({ glyph: 'pdf', title: 'Aucun PDF', actions: [h('button', null, 'a'), null, h('button', null, 'b')] });
  assert.equal(two.children.at(-1).className, 'empty-btns');
  assert.equal(two.children.at(-1).children.length, 2);
  assert.equal(emptyState({ glyph: 'pdf', title: 'Aucun PDF' }).textContent, 'Aucun PDF');
});

const at = (view, extra = {}) => ({ t, state: { view, path: '', q: '', type: 'all', wide: null }, filtering: false, totalFiles: 0, ...extra });

test('chaque vue de l\'explorateur a son titre, sa phrase et, quand un geste en sort, son bouton', () => {
  const shown = Object.fromEntries([['folder'], ['recent'], ['fav'], ['opened'], ['shared'], ['trash']].map(([view]) => [view, emptyFacts(at(view))]));
  for (const [view, facts] of Object.entries(shown)) assert.ok(facts.glyph && facts.title && facts.text, view);
  assert.deepEqual(Object.entries(shown).filter(([, facts]) => facts.action).map(([view, facts]) => [view, facts.action]), [['folder', 'new'], ['recent', 'new'], ['shared', 'receive']]);
  assert.equal(emptyFacts(at('folder', { state: { ...at('folder').state, path: 'Contrats' }, totalFiles: 3 })).title, t('ex.emptyFolder'));
});

test('en lecture, sans accès, pendant un choix : l\'état se dit, sans bouton « Nouveau »', () => {
  assert.deepEqual(emptyFacts(at('folder'), { loading: true }), { glyph: 'clock', title: t('ex.loading') });
  assert.equal(emptyFacts(at('folder'), { restricted: true }).title, t('ex.emptyNoAccess'));
  assert.equal(emptyFacts(at('folder', { choosing: true })).action, undefined);
  assert.equal(emptyFacts(at('folder', { choosing: true, totalFiles: 2 })).action, undefined);
});

test('un bouton qui ne peut pas servir est grisé avec sa raison, et le clic part quand même (le geste la redit)', () => {
  let clicks = 0;
  const button = emptyAction(t, 'receive', { receive: () => { clicks += 1; } }, { receive: 'Lecture seule' });
  assert.deepEqual([button.attrs['aria-disabled'], button.attrs.title], ['true', 'Lecture seule']);
  button.listeners.click[0]();
  assert.equal(clicks, 1);
  assert.equal(emptyAction(t, 'receive', {}), null, 'sans geste, pas de bouton');
});

test('un titre d\'écran vide est court et sans point ; aucun ne décrit un chemin de menus à suivre à la main', () => {
  const titles = ['ex.emptyAll', 'ex.emptyFolder', 'ex.emptyFav', 'ex.emptyOpened', 'ex.emptySearch', 'ex.emptyNoAccess', 'ex.choose.empty', 'rx.empty', 'trash.emptyList', 'pj.none', 'pj.emptyColumn',
    'an.none.title', 'an.org.none', 'an.list.none', 'an.list.empty', 'an.list.nobody', 'gd.none.title', 'gd.empty.title', 'at.empty.title', 'tp.empty', 'tp.none', 'gp.empty', 'gp.none', 'orgpick.empty'];
  for (const [language, table] of Object.entries(STRING_TABLES)) {
    for (const key of titles) {
      assert.ok(table[key] && !/[.:]$/.test(table[key]) && table[key].length <= 62, `${language} ${key} : ${table[key]}`);
      if (table[`${key}.text`]) assert.ok(!/ > /.test(table[`${key}.text`]), `${language} ${key}.text`);
    }
  }
});

test('les anciennes formes ne reviennent pas : une seule feuille mesure l\'écran vide, celle du kit', () => {
  const css = readdirSync(join(ROOT, 'css')).filter(name => name.endsWith('.css')).map(name => [name, readFileSync(join(ROOT, 'css', name), 'utf8')]);
  const strays = css.flatMap(([name, text]) => [...text.matchAll(/\.(?:an-state-(?:ic|title)|gd-state-(?:ic|title)|at-empty h3|op-empty)\b/g)].map(found => `${name} ${found[0]}`));
  assert.deepEqual(strays, []);
  assert.match(readFileSync(join(ROOT, 'index.html'), 'utf8'), /href="kit\/css\/composants\.css[^"]*">\n<link rel="stylesheet" href="css\/gfs\.css/, 'avant les feuilles de GFS, qui la complètent');
});
