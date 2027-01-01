// Les personnes d'une structure, dans sa fiche (module Annuaire, retour du porteur du 22/12 : « le bouton "Voir les personnes" n'a pas de sens, les afficher par défaut »). Du code pur sur un
// faux document : une ligne par personne de la structure et de celles qui sont dessous (le nombre de la fiche), rangées par nom, LIMITE au plus ; une structure sans personne garde sa phrase ;
// le bouton « Voir les personnes » n'existe plus. L'aspect (700 × 400, clair, sombre), la souris et les flèches se mesurent sous Firefox (test/annuaire-node-people-firefox.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n } from '../js/i18n/i18n.js';

installFakeDocument();

const { buildTree, findNode } = await import('../js/annuaire/annuaire-model.js');
const { nodeFiche } = await import('../js/annuaire/annuaire-panes.js');
const { nodePeople, NODE_PEOPLE } = await import('../js/annuaire/annuaire-node-people.js');
const { LIST_SHOWN } = await import('../js/ui/modal.js');

const t = createI18n('fr').t;
const levels = [{ label: 'Pôle', path: ['Pole'] }, { label: 'Direction', path: ['Direction'] }];
const person = (row, name, pole, direction = '') => ({ row, name, title: `Poste de ${name}`, avatar: 0, initials: name.slice(0, 2).toUpperCase(), lead: false, levels: [pole, direction],
  values: {} });
const everyone = [person(1, 'Zoé Martin', 'Numérique'), person(2, 'Alice Durand', 'Numérique', 'Réseaux'), person(3, 'Bob Petit', 'Numérique', 'Réseaux'), person(4, 'Chloé Roux', 'Ressources'),
  person(5, 'Éric Aubert', '')];
const tree = buildTree(everyone, levels, 'Annuaire');

const all = node => {
  const found = [];
  const walk = each => { if (typeof each === 'string') return; found.push(each); (each.children || []).forEach(walk); };
  walk(node);
  return found;
};
const rowsOf = list => all(list).filter(node => node.tag === 'button');
const text = node => node.textContent;

test('une structure : une ligne par personne, celles des structures dessous comprises, par nom', () => {
  const node = findNode(tree, tree.ch.find(each => each.name === 'Numérique').id);
  const list = nodePeople(node, { t });
  assert.equal(list.className, NODE_PEOPLE.slice(1));
  assert.equal(node.count, 3);
  assert.deepEqual(rowsOf(list).map(row => row.dataset.row), ['2', '3', '1'], 'Alice Durand, Bob Petit puis Zoé Martin : par nom, la direction Réseaux comprise');
  assert.deepEqual(rowsOf(list).map(row => row.dataset.act), ['person', 'person', 'person'], 'un clic ouvre la fiche de la personne');
  assert.equal(list.getAttribute('aria-label'), t('an.count', { n: 3 }), 'le groupe se lit par son nombre');
  assert.equal(list.getAttribute('role'), 'group');
});

test('la racine : toutes les personnes de l\'annuaire, y compris celles qui n\'ont aucun niveau', () => {
  const list = nodePeople(tree, { t });
  assert.equal(rowsOf(list).length, 5);
  assert.ok(rowsOf(list).some(row => row.dataset.row === '5'), 'Éric Aubert, sans pôle, est rangé à la racine');
});

test('un seul arrêt de Tab : la première ligne ; les autres se prennent aux flèches', () => {
  const list = nodePeople(tree, { t });
  assert.deepEqual(rowsOf(list).map(row => row.getAttribute('tabindex')), ['0', '-1', '-1', '-1', '-1']);
});

test('l\'info-bulle d\'une ligne dit le chemin de la personne (la pastille du niveau n\'est pas dessinée dans le volet)', () => {
  const list = nodePeople(tree, { t });
  const alice = rowsOf(list).find(row => row.dataset.row === '2');
  assert.equal(alice.title, 'Numérique › Réseaux');
  assert.equal(rowsOf(list).find(row => row.dataset.row === '5').title, '', 'sans niveau : pas de chemin');
});

test('une fiche masquée (« Ma présence ») reste grisée dans la liste, et le dit', () => {
  const list = nodePeople(tree, { t, masked: new Set([3]) });
  const rows = rowsOf(list);
  assert.match(rows.find(row => row.dataset.row === '3').className, /is-masked/);
  assert.doesNotMatch(rows.find(row => row.dataset.row === '2').className, /is-masked/);
});

test('une structure sans personne garde sa phrase, la racine vide la sienne', () => {
  const empty = buildTree([], levels, 'Annuaire', [['Pôle vide', '']]);
  const node = empty.ch[0];
  assert.equal(node.count, 0);
  const list = nodePeople(node, { t });
  assert.equal(rowsOf(list).length, 0);
  assert.equal(text(list), t('an.list.nobody'));
  assert.equal(text(nodePeople(empty, { t })), t('an.list.empty'), 'la racine d\'un annuaire sans personne : « la table ne contient encore personne »');
});

test('une grosse structure reste légère : LIST_SHOWN lignes, et la phrase dit combien il y en a', () => {
  const crowd = Array.from({ length: LIST_SHOWN + 48 }, (_, i) => person(i + 1, `Personne ${String(i).padStart(4, '0')}`, 'Numérique'));
  const big = buildTree(crowd, levels, 'Annuaire');
  const node = big.ch[0];
  assert.equal(node.count, LIST_SHOWN + 48);
  const list = nodePeople(node, { t });
  assert.equal(rowsOf(list).length, LIST_SHOWN);
  assert.equal(text(list.children.at(-1)), t('work.more', { n: LIST_SHOWN, total: LIST_SHOWN + 48 }));
  assert.equal(rowsOf(nodePeople(big.ch[0], { t })).length, LIST_SHOWN, 'au-delà du plafond, jamais plus de lignes');
});

test('la fiche d\'une structure : son nombre, puis la liste ; plus de bouton « Voir les personnes »', () => {
  const node = tree.ch.find(each => each.name === 'Numérique');
  const people = nodePeople(node, { t });
  const card = nodeFiche(node, { t, levels }, people);
  assert.ok(all(card).includes(people), 'la liste est dans la fiche');
  assert.equal(all(card).filter(each => each.dataset && each.dataset.act === 'node-list').length, 0);
  assert.equal(text(card).includes('Voir les personnes'), false);
  assert.equal(all(nodeFiche(node, { t, levels })).includes(people), false, 'sans liste donnée, la fiche n\'en invente pas');
});

test('le geste « node-list » et ses phrases n\'existent plus', () => {
  for (const file of ['js/annuaire/annuaire-actions.js', 'js/annuaire/annuaire-window.js', 'js/annuaire/annuaire-panes.js', 'js/annuaire/annuaire-kind.js', 'js/i18n/i18n-annuaire.js', 'js/i18n/i18n-annuaire-items.js']) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /node-list|listNode|an\.seePeople|an\.it\.seePeople/, `${file} garde un reste du bouton « Voir les personnes »`);
  }
});

test('le volet de droite suit la largeur du cadre : 190 à 230 px, puis 230 à 360 px (26 % du cadre) au-delà de 780 px, pour la liste, l\'organigramme, le plan et la carte des lieux', () => {
  const css = readFileSync(new URL('../css/annuaire.css', import.meta.url), 'utf8');
  const plan = readFileSync(new URL('../css/annuaire-plan.css', import.meta.url), 'utf8');
  assert.match(css, /\.an-body \{ --an-side: minmax\(190px, 230px\); \}/);
  assert.match(css, /@container an \(min-width: 781px\) \{ \.an-body \{ --an-side: minmax\(230px, clamp\(230px, 26cqi, 360px\)\); \} \}/);
  assert.match(css, /\.an-body\[data-side="true"\] \{ grid-template-columns: minmax\(150px, 176px\) minmax\(0, 1fr\) var\(--an-side\); \}/, 'la liste avec sa hiérarchie');
  assert.match(css, /\.an-body\[data-view="org"\]\[data-side="true"\] \{ grid-template-columns: minmax\(0, 1fr\) var\(--an-side\); \}/, 'l\'organigramme');
  assert.match(plan, /\.an-body\[data-view="plan"\]\[data-side="true"\] \{ grid-template-columns: minmax\(0, 1fr\) var\(--an-side\); \}/, 'le plan');
  assert.match(plan, /\.an-body\[data-view="map"\]\[data-side="true"\] \{ grid-template-columns: minmax\(0, 1fr\) var\(--an-side\); \}/, 'la carte des lieux');
  assert.doesNotMatch(css + plan, /data-side="true"\][^{]*\{ grid-template-columns: [^}]*minmax\(190px, 230px\)/, 'aucune colonne de fiche ne garde sa mesure en dur');
});

