// Les dossiers en favori dans le volet de gauche (lot 3b de l'étude des favoris ; le porteur a choisi « Favoris avant "Moi" » le 09/12 ; contrats 6.4, point 11) : le bloc
// du haut ne change pas, ses dossiers en favori ouvrent la zone qui défile, « Moi » est dessous. Ce que Grist fait de la page se mesure dans un vrai Grist
// (labo/run-favoris-volet.mjs) ; ici, le modèle, la ligne du volet et ce qu'un clic ouvre.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { treeFavorites, goFavorite, favoriteKey } from '../js/explorer/explorer-tree-favorites.js';
import { treeTarget, targetOf } from '../js/explorer/explorer-newtab.js';
import { treeRows } from '../js/explorer/explorer-model.js';
import { folderId } from '../js/sharing/received-folders.js';
import { ACCEPTED } from '../js/sharing/received-state.js';
import { lostSentence } from '../js/explorer/explorer-lost.js';

installFakeDocument();
const { tree } = await import('../js/explorer/explorer-view.js');

const { t } = createI18n('fr');
const file = (id, folder, extra = {}) => ({ key: `publipostage:${id}`, app: 'publipostage', id: String(id), name: `Modèle ${id}`, type: 'document', folder, pinned: false, ts: 1000 + id,
  weight: 100 * id, pieces: [], search: `modele ${id} ${folder}`.toLowerCase(), ...extra });
const FILES = [file(1, 'Espaces/Achats/Contrats'), file(2, 'Espaces/Achats'), file(3, 'Archives'), file(4, 'Zèbre')];
const ARRIVALS = [{ key: 'a-1', name: 'plan.pdf', ts: 100, weight: 10, by: 'compta@exemple.fr', folder: '', received: { table: 'GFS_Received', folder: 'Chantier', state: ACCEPTED } }];
const CHANTIER = folderId('GFS_Received', 'Chantier');
const PINS = ['Zèbre', 'Archives', 'Espaces/Achats/Contrats', 'Espaces/Perdu', `grp:${CHANTIER}`, `grp:${folderId('GFS_Received', 'Renomme')}`];
const find = (node, test) => (typeof node === 'string' ? [] : [...(test(node) ? [node] : []), ...node.children.flatMap(child => find(child, test))]);
const rowsOf = nodes => nodes.flatMap(node => find(node, item => item.className === 'tr-row'));
const names = nodes => rowsOf(nodes).map(row => find(row, item => item.className === 'lbl')[0].textContent);

const favRows = (pinned = PINS, withLost = true, arrivals = ARRIVALS) => treeFavorites(FILES, pinned, [], withLost, arrivals, 'fr');
const ctx = (extra = {}) => ({ t, locale: 'fr', state: { view: 'folder', path: '', group: null, open: new Set() }, treeRows: treeRows(FILES, new Set(), 'fr', []), favCount: 0,
  favRows: favRows(), ...extra });

test('le modèle : les dossiers en favori par nom (Moi, espaces, reçus), les épingles perdues grisées après le même tri ; rien de grisé ni de reçu pendant un choix', () => {
  assert.deepEqual(favRows().map(row => row.name), ['Archives', 'Chantier', 'Contrats', 'Perdu', 'Renomme', 'Zèbre']);
  assert.deepEqual(favRows().map(favoriteKey), ['dir:Archives', `grp:${CHANTIER}`, 'dir:Espaces/Achats/Contrats', 'lost:Espaces/Perdu',
    `lost:${folderId('GFS_Received', 'Renomme')}`, 'dir:Zèbre']);
  assert.deepEqual(favRows(PINS, false, []).map(row => row.name), ['Archives', 'Contrats', 'Zèbre'], 'choix d\'un fichier par une app : ni grisée ni reçu');
  assert.deepEqual(favRows([]), []);
});

test('le volet : le bloc du haut d\'abord, puis les dossiers en favori, un trait, « Moi » et ses dossiers, puis « Espaces »', () => {
  const nodes = tree(ctx());
  assert.deepEqual(names(nodes.slice(0, 1)), [t('ex.opened'), t('ex.recent'), t('ex.fav'), t('rx.view'), t('trash.view')], 'le bloc du haut ne change pas');
  const after = nodes.slice(1);
  assert.deepEqual(names(after).slice(0, 6), ['Archives', 'Chantier', 'Contrats', 'Perdu', 'Renomme', 'Zèbre']);
  assert.equal(after[6].className, 'tr-sep', 'un trait sépare les favoris de « Moi »');
  assert.deepEqual(names(after).slice(6, 8), [t('ex.me'), 'Archives'], '« Moi » est dessous, avec ses dossiers');
  assert.equal(nodes.filter(node => node.className === 'tr-sep').length, 1, 'le seul trait posé ici : celui du bloc du haut est dans le bloc');
});

test('sans favori : le volet est celui d\'avant, pas de trait de plus', () => {
  const nodes = tree(ctx({ favRows: [] }));
  assert.deepEqual(nodes.map(node => node.className).filter(name => name === 'tr-sep'), []);
  assert.equal(names(nodes.slice(1))[0], t('ex.me'));
});

test('une ligne en favori : la clé, le chemin entier au survol, l\'aspect du dossier ; la ligne grisée : cadenas, phrase entière, aria-disabled', () => {
  const rows = rowsOf(tree(ctx()).slice(1, 7));
  const byKey = key => rows.find(row => row.dataset.fav === key);
  assert.equal(byKey('dir:Espaces/Achats/Contrats').attrs.title.includes('Contrats'), true);
  const lost = byKey('lost:Espaces/Perdu');
  assert.equal(lost.attrs['aria-disabled'], 'true');
  assert.equal(lost.attrs.title, lostSentence(t, favRows().find(row => row.name === 'Perdu')));
  assert.deepEqual(find(lost, node => node.tag === 'use').map(node => node.attrs.href), ['#i-lock'], 'le cadenas, comme dans « Favoris »');
  assert.deepEqual(find(byKey('dir:Archives'), node => node.tag === 'use').map(node => node.attrs.href).includes('#i-lock'), false);
  const received = byKey(`grp:${CHANTIER}`);
  assert.ok(!received.attrs['aria-disabled'], 'un dossier reçu qu\'on reçoit encore n\'est pas grisé');
  assert.equal(received.attrs.title.includes(t('rx.view')), true, 'le chemin dit « Partagés avec moi »');
});

test('la ligne ouverte est marquée : un dossier de « Moi » ou d\'un espace dans le volet, un dossier reçu dans « Partagés avec moi » ; une grisée jamais', () => {
  const current = state => rowsOf(tree(ctx({ state: { open: new Set(), group: null, path: '', ...state } })).slice(1, 7)).filter(row => row.attrs['aria-current'] === 'true')
    .map(row => row.dataset.fav);
  assert.deepEqual(current({ view: 'folder', path: 'Archives' }), ['dir:Archives']);
  assert.deepEqual(current({ view: 'folder', path: 'Espaces/Achats/Contrats' }), ['dir:Espaces/Achats/Contrats']);
  assert.deepEqual(current({ view: 'shared', group: CHANTIER }), [`grp:${CHANTIER}`]);
  assert.deepEqual(current({ view: 'folder', path: 'Espaces/Perdu' }), [], 'une épingle grisée n\'est jamais « ouverte »');
  assert.deepEqual(current({ view: 'fav' }), []);
});

test('un clic : un dossier s\'ouvre, un dossier reçu s\'ouvre dans « Partagés avec moi », une grisée dit sa phrase', () => {
  const seen = [];
  const go = { folder: path => seen.push(['folder', path]), group: id => seen.push(['group', id]), notice: text => seen.push(['notice', text]) };
  goFavorite('dir:Espaces/Achats', 'ignorée', go);
  goFavorite(`grp:${CHANTIER}`, 'ignorée', go);
  goFavorite('lost:Espaces/Perdu', 'La phrase', go);
  goFavorite(`lost:${CHANTIER}`, 'Une autre', go);
  assert.deepEqual(seen, [['folder', 'Espaces/Achats'], ['group', CHANTIER], ['notice', 'La phrase'], ['notice', 'Une autre']]);
});

test('clic molette ou Ctrl+clic : un dossier s\'ouvre dans un autre onglet ; un dossier reçu et une épingle grisée disent pourquoi non', () => {
  assert.deepEqual(treeTarget({ fav: 'dir:Espaces/Achats' }), { place: { view: 'folder', path: 'Espaces/Achats' } });
  assert.deepEqual(treeTarget({ fav: `grp:${CHANTIER}` }), { why: 'received' });
  assert.deepEqual(treeTarget({ fav: 'lost:Espaces/Perdu' }), { why: 'lost' });
  assert.deepEqual(targetOf('lost:Espaces/Perdu', { files: [], view: 'fav' }), { why: 'lost' }, 'la liste de « Favoris » dit la même chose');
  assert.deepEqual(treeTarget({ path: 'Archives' }), { place: { view: 'folder', path: 'Archives' } }, 'les autres lignes ne changent pas');
});
