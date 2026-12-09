// La barre d'information de l'explorateur (js/explorer/explorer-view.js, `infoBar`) : ce qu'elle dit d'un fichier choisi, d'un dossier choisi, ou de rien (le rappel du rangement), et son infobulle. Un DOM de poche remplace
// celui du navigateur (le texte et les attributs seulement) ; l'aspect à l'écran, lui, se mesure dans le labo, à la vraie souris.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';

installFakeDocument();

const { infoBar } = await import('../js/explorer/explorer-view.js');
const { createI18n } = await import('../js/i18n/i18n.js');

const { t } = createI18n('fr');
const NOW = new Date('2026-11-09T12:00:00Z');
const file = (extra = {}) => ({ name: 'Convocation', type: 'document', icon: 'doc', app: 'publipostage', ts: 1762000000, by: 'paul@exemple.fr', family: 'doc', weight: 2048, folder: '', ...extra });
const ctx = (extra = {}) => ({
  t, locale: 'fr', now: NOW, state: { view: 'folder' }, personal: true, choosing: false, selected: null, lockOf: () => null, opensIn: () => 'S\'ouvre dans Publipostage+', typeLabel: item => item.type, ...extra,
});
// Les deux lignes de la barre (vides quand elles n'y sont pas), leur attribut `data-fam` et le symbole de la première.
const read = bar => {
  const [l1, l2] = bar.elements;
  return { first: l1 ? l1.textContent : '', second: l2 ? l2.textContent : '', lines: bar.elements.length, fam: bar.attrs['data-fam'],
    symbol: l1 ? l1.elements[0].elements[0].attrs.href : null, title: bar.title };
};

test('rien de choisi : rien d\'écrit dans un dossier à soi ; le rangement commun au document se dit ; la corbeille, le choix d\'un fichier', () => {
  const folder = read(infoBar(ctx()));
  assert.deepEqual([folder.lines, folder.first, folder.second, folder.title], [0, '', '', ''], 'le rangement à la personne seule va de soi : la barre reste vide');
  const shared = read(infoBar(ctx({ personal: false })));
  assert.deepEqual([shared.first, shared.second], [t('ex.hintShared'), t('ex.hintFavShared')], 'GFS ne sait pas qui est la personne : le rangement est commun au document');
  assert.equal(shared.title, `${t('ex.hintShared')}\n${t('ex.hintFavShared')}`, 'l\'infobulle redit les deux lignes, une par ligne');
  const trash = read(infoBar(ctx({ state: { view: 'trash' } })));
  assert.deepEqual([trash.first, trash.lines], [t('trash.hint'), 1], 'la corbeille : sa phrase seule, sans rappel de favori');
  assert.equal(read(infoBar(ctx({ state: { view: 'fav' } }))).first, t('ex.hintSelect'));
  const choosing = read(infoBar(ctx({ choosing: true })));
  assert.deepEqual([choosing.first, choosing.lines], [t('ex.choose.hint'), 1], 'un choix de fichier demandé par une app passe avant le rappel');
  assert.equal(read(infoBar(ctx({ choosing: true, personal: false }))).second, t('ex.hintFavShared'), 'le favori commun se dit aussi pendant un choix');
});

test('un dossier choisi : son nom, le nombre de fichiers et le poids ; le rappel du rangement seulement quand il est commun au document', () => {
  const one = read(infoBar(ctx({ selected: { kind: 'folder', path: 'A/B', name: 'B', count: 3, weight: 2048 } })));
  assert.match(one.first, new RegExp(`^B· ${t('ex.fileCount', { n: 3 })} · 2 Ko$`));
  assert.deepEqual([one.lines, one.second], [1, ''], 'un dossier à soi : une seule ligne');
  assert.equal(one.symbol, '#i-folder');
  assert.equal(read(infoBar(ctx({ personal: false, selected: { kind: 'folder', path: 'A', name: 'A', count: 0, weight: 0 } }))).second, t('ex.hintShared'));
});

test('un fichier choisi : son nom, son type et son poids ; l\'app qui l\'ouvre, la date et l\'auteur de sa dernière modification', () => {
  const one = read(infoBar(ctx({ selected: { kind: 'file', file: file() } })));
  assert.equal(one.first, 'Convocation· document · 2 Ko');
  assert.equal(one.second, `S'ouvre dans Publipostage+ · ${t('ex.modifiedOn', { date: '01/11/2025' })} · ${t('ex.modifiedBy', { by: 'paul@exemple.fr' })}`);
  assert.equal(one.fam, 'doc');
  assert.equal(one.symbol, '#i-doc');
  assert.equal(one.title, `${one.first}\n${one.second}`);
});

test('un fichier sans date, sans auteur, sans nom : seules les phrases qui ont de quoi se dire', () => {
  const one = read(infoBar(ctx({ selected: { kind: 'file', file: file({ ts: null, by: '', name: '' }) } })));
  assert.equal(one.first, `${t('ex.untitled')}· document · 2 Ko`);
  assert.equal(one.second, 'S\'ouvre dans Publipostage+');
  assert.equal(read(infoBar(ctx({ selected: { kind: 'file', file: file({ family: 'inconnue' }) } }))).fam, undefined, 'une famille inconnue n\'a pas de couleur');
});

test('un fichier grisé : la raison remplace les faits, le cadenas remplace l\'icône, la couleur de famille s\'efface', () => {
  const one = read(infoBar(ctx({ selected: { kind: 'file', file: file() }, lockOf: () => ({ text: 'Installez Publipostage+ pour l\'ouvrir.' }) })));
  assert.equal(one.second, 'Installez Publipostage+ pour l\'ouvrir.');
  assert.equal(one.symbol, '#i-lock');
  assert.equal(one.fam, undefined);
});

test('à la corbeille : quand le fichier y est allé et par qui, et où il revient', () => {
  const gone = file({ trashed: { ts: 1762000000, by: 'paul@exemple.fr' }, folder: 'Factures' });
  const one = read(infoBar(ctx({ state: { view: 'trash' }, selected: { kind: 'file', file: gone } })));
  assert.equal(one.second, `${t('trash.deletedOn', { date: '01/11/2025' })} · ${t('ex.modifiedBy', { by: 'paul@exemple.fr' })} · ${t('trash.backTo', { folder: 'Factures' })}`);
  const root = read(infoBar(ctx({ state: { view: 'trash' }, selected: { kind: 'file', file: file({ trashed: { ts: 1762000000, by: '' }, by: '' }) } })));
  assert.equal(root.second, t('trash.deletedOn', { date: '01/11/2025' }), 'sans auteur ni dossier : la date seule');
});

test('un raccourci choisi (js/files/shortcuts.js) : son poids est un tiret (sa cible pèse déjà), pas « 0 o » ; « s\'ouvre dans » est celui de son fichier, rien quand on ne le lit plus', () => {
  const link = file({ weight: 0, shortcut: { target: 'publipostage:1', state: 'ok' }, type: 'document' });
  const one = read(infoBar(ctx({ selected: { kind: 'file', file: link } })));
  assert.equal(one.first, 'Convocation· document · —');
  assert.equal(one.second.startsWith('S\'ouvre dans Publipostage+'), true);
  const gone = read(infoBar(ctx({ selected: { kind: 'file', file: file({ weight: 0, shortcut: { target: 'x', state: 'missing' } }) }, lockOf: () => ({ text: 'Plus accessible' }), opensIn: () => '' })));
  assert.equal(gone.second, 'Plus accessible');
});

test('plusieurs lignes choisies : leur nombre et ce qu\'elles pèsent, et sous elles ce que le clavier en fait ; une seule ligne garde sa barre habituelle', () => {
  const many = read(infoBar(ctx({ multi: { count: 3, bytes: 3072 }, selected: null })));
  assert.equal(many.first, `${t('multi.info', { n: 3 })}· 3 Ko`);
  assert.deepEqual([many.lines, many.second], [2, t('multi.hint')]);
  const one = read(infoBar(ctx({ multi: null, selected: { kind: 'file', file: file() } })));
  assert.equal(one.first, 'Convocation· document · 2 Ko');
});

test('plusieurs lignes choisies : la barre porte un bouton « Vider le choix », qui n\'existe pas pour une seule ligne', () => {
  // La doublure de DOM n'a pas de `querySelector` : le bouton se cherche en descendant dans les éléments.
  const find = node => (node.dataset && node.dataset.fk === 'clear-choice' ? node : node.elements.map(find).find(Boolean) || null);
  const clear = find(infoBar(ctx({ multi: { count: 2, bytes: 100 }, selected: null })));
  assert.equal(clear.tag, 'button');
  assert.deepEqual([clear.attrs['aria-label'], clear.attrs.title], [t('multi.clear'), t('multi.clear')]);
  assert.equal(clear.elements.length, 1, 'une icône, pas un caractère');
  assert.equal(find(infoBar(ctx({ multi: null, selected: { kind: 'file', file: file() } }))), null);
});
