// Le cadre fixe de l'explorateur (js/explorer/explorer-view.js, `buildShell`) depuis le 23/12, « une rangée en haut, une ligne en bas » : la barre des modules à gauche, une seule rangée d'en-tête, un
// pied d'une ligne sans case à cocher. Un DOM de poche remplace celui du navigateur (les balises, les classes, les textes) ; les hauteurs (46 et 36 px à 700 × 400), le nombre de lignes de la liste
// et la vraie souris se mesurent dans le vrai Grist : labo/run-explorateur-une-rangee.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';

installFakeDocument();

const { buildShell, relabel, railMenuPlace, crumbs } = await import('../js/explorer/explorer-view.js');
const { paintTypeButton } = await import('../js/explorer/explorer-type-menu.js');
const { createI18n } = await import('../js/i18n/i18n.js');

const fr = createI18n('fr');
const en = createI18n('en');
const classes = node => node.elements.map(child => child.className || child.tag);
const all = (node, test_) => (typeof node === 'string' ? [] : [...(test_(node) ? [node] : []), ...node.children.flatMap(child => all(child, test_))]);
const part = (root, name) => root.elements.find(node => node.className === name);
const symbol = button => button.elements[0].elements[0].attrs.href;

test('la barre des modules est la première chose du cadre : « Fichiers » (où l\'on est), Apps, l\'annuaire, le guide, l\'Atelier PDF, la console, puis « Réglages » en bas ; chacun a son icône et son nom', () => {
  const { root, refs } = buildShell(fr);
  assert.deepEqual(classes(root), ['ex-rail', 'ex-module', 'ex-head', 'ex-notices', 'ex-body', 'ex-foot'], 'la place d\'un module (l\'annuaire) suit la barre : la touche Tab y entre d\'abord');
  assert.ok(refs.module.hidden || 'hidden' in refs.module.attrs, 'vide, elle ne prend rien');
  assert.equal(refs.rail.tag, 'nav');
  assert.equal(refs.rail.attrs['aria-label'], fr.t('ex.rail'));
  const buttons = refs.rail.elements.filter(node => node.tag === 'button');
  assert.deepEqual(buttons, [refs.filesBtn, refs.appsBtn, refs.annuaireBtn, refs.guideBtn, refs.atelierBtn, refs.consoleBtn, refs.settingsBtn]);
  assert.deepEqual(buttons.map(button => button.textContent), ['Fichiers', 'Apps', 'Annuaire', 'Guide', 'Atelier PDF', 'Console', 'Réglages']);
  assert.deepEqual(buttons.map(symbol), ['#i-folder', '#i-modules', '#i-annuaire', '#i-guide', '#i-atelier', '#i-terminal', '#i-sliders'], 'une icône = une fonction : les mêmes qu\'avant');
  assert.ok(buttons.every(button => button.className === 'tb tb-lbl' && button.title), 'le titre dit le nom quand l\'étroit ne garde que l\'icône');
  assert.equal(refs.filesBtn.attrs['aria-current'], 'page');
  assert.deepEqual([refs.settingsBtn.attrs['aria-haspopup'], refs.settingsBtn.attrs['aria-label']], ['menu', fr.t('set.tip')], 'le nom entier de « Réglages » commence par le mot visible');
  assert.ok(fr.t('set.tip').startsWith('Réglages'));
  const spacer = refs.rail.elements.indexOf(refs.rail.elements.find(node => node.className === 'grow'));
  assert.equal(spacer, 6, '« Réglages » est poussé en bas de la barre');
  assert.equal(refs.atelierBtn.dataset.fk, 'atelier');
  assert.equal(refs.consoleBtn.dataset.fk, 'console');
});

test('l\'en-tête tient sur une rangée : précédent / suivant, fil d\'Ariane, « Partout », recherche, filtre de type, cloche, « Nouveau » ; le titre a sa rangée à lui, montrée seulement pendant un choix', () => {
  const { root, refs } = buildShell(fr);
  const [titleRow, navRow] = part(root, 'ex-head').elements;
  assert.deepEqual([titleRow.className, navRow.className], ['ex-title-row', 'ex-nav-row']);
  assert.deepEqual(titleRow.elements, [refs.title], 'plus de barre d\'outils à côté du titre');
  assert.equal(refs.title.textContent, fr.t('ex.title'));
  assert.equal(root.attrs['aria-labelledby'], 'ex-title', 'le titre reste le nom de la région');
  assert.deepEqual(navRow.elements.map(node => node.className), ['tb-group ex-steps', 'crumbs', 'btn sm scope', 'inp-search', 'btn', 'tb tb-bell', 'btn primary']);
  assert.equal(navRow.elements[5], refs.bellBtn);
  assert.equal(navRow.elements[6], refs.newBtn);
  assert.equal(all(root, node => node.className === 'tb-bar').length, 0, 'la barre d\'outils de l\'en-tête n\'existe plus');
});

test('le pied tient sur une ligne : l\'information, le total, liste / vignettes, « Ouvrir », « Fermer » ; la case « + pièces jointes » n\'y est plus (fenêtre « Poids du document »)', () => {
  const { root, refs } = buildShell(fr);
  const foot = part(root, 'ex-foot');
  assert.deepEqual(foot.elements, [refs.info, refs.total, refs.display, refs.openBtn, refs.closeBtn]);
  assert.deepEqual(refs.display.elements, [refs.viewList, refs.viewTiles]);
  assert.deepEqual([refs.display.attrs.role, refs.display.attrs['aria-label']], ['group', fr.t('ex.display')]);
  assert.equal(all(foot, node => node.tag === 'input').length, 0);
  assert.deepEqual([refs.pj, refs.pjInput, refs.pjText], [undefined, undefined, undefined]);
  assert.ok(refs.total.title.includes(fr.t('weight.detailTip')), 'le total dit qu\'un clic ouvre le poids du document');
});

test('la langue change : les noms de la barre des modules suivent, les boutons restent les mêmes nœuds', () => {
  const { refs } = buildShell(fr);
  const before = refs.settingsBtn;
  relabel(refs, en);
  assert.deepEqual([refs.filesBtn, refs.appsBtn, refs.annuaireBtn, refs.guideBtn, refs.atelierBtn, refs.consoleBtn, refs.settingsBtn].map(button => button.textContent),
    ['Files', 'Apps', 'Directory', 'Guide', 'PDF workshop', 'Console', 'Settings']);
  assert.equal(refs.settingsBtn, before);
  assert.equal(refs.rail.attrs['aria-label'], en.t('ex.rail'));
});

test('le menu « Réglages » s\'ouvre à droite de son bouton quand la barre des modules est à gauche, sous lui et calé à droite quand elle est en haut (panneau étroit)', () => {
  assert.deepEqual(railMenuPlace({ offsetWidth: 52, offsetHeight: 400 }), { side: 'right' });
  assert.deepEqual(railMenuPlace({ offsetWidth: 400, offsetHeight: 37 }), { align: 'right' });
});

test('le filtre de type sans filtre : « Tous les types » en entier et « Type » en court (la feuille montre l\'un ou l\'autre selon la largeur) ; avec un filtre, l\'icône et le nom du type', () => {
  const button = buildShell(fr).refs.typeBtn;
  paintTypeButton(button, null, fr.t);
  const [long, short, chevron] = button.elements;
  assert.deepEqual([long.className, long.textContent, short.className, short.textContent, short.attrs['aria-hidden']], ['ty-all', 'Tous les types', 'ty-short', 'Type', 'true']);
  assert.equal(chevron.elements[0].attrs.href, '#i-chev-down');
  paintTypeButton(button, { label: 'Document', icon: 'doc', known: true, family: 'doc' }, fr.t);
  assert.equal(button.textContent, 'Document');
  assert.deepEqual([button.elements[0].className, button.elements[0].attrs['data-fam']], ['tyi', 'doc']);
  assert.equal(all(button, node => node.className === 'ty-short').length, 0);
});

test('le fil d\'Ariane : chaque étage porte son nom entier au survol (sur une seule rangée, un étage du milieu se serre avant le dossier où l\'on est)', () => {
  const nodes = crumbs({ t: fr.t, state: { view: 'folder', path: 'Formation/Archives 2025', q: '', type: 'all' }, filtering: false });
  const named = nodes.filter(node => node.tag === 'button' || node.className === 'here');
  assert.deepEqual(named.map(node => [node.textContent, node.attrs.title]), [['Moi', 'Moi'], ['Formation', 'Formation'], ['Archives 2025', 'Archives 2025']]);
  assert.equal(named[2].className, 'here');
});
