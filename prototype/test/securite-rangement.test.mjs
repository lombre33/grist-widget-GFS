// Le rangement de l'onglet « Bibliothèques » de la fenêtre « Sécurité » (js/apps/security-shelf.js) : ce que les réglages font charger d'abord, les volets, les
// états, la recherche et « En retard », les interrupteurs des fonctions ajoutées. La fenêtre elle-même se mesure dans un vrai Grist (labo/run-dependances.mjs) et
// sous Firefox (test/securite-fenetre-firefox.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { dependencyRows } from '../js/apps/dependencies-model.js';
import { carriedOf } from '../js/apps/dependencies-carried.js';
import { readCatalogue } from '../js/apps/libraries.js';
import { shelfOf, matchesShelf, switchesOf, useState, ownState, servedState, shelfUses, GROUPS } from '../js/apps/security-shelf.js';
import { words } from '../js/ui/search.js';
import { ROOT } from '../outils/bibliotheques.mjs';

const read = path => JSON.parse(readFileSync(join(ROOT, path), 'utf8'));
const catalogue = readCatalogue(read('bibliotheques/catalogue.json'));
const releve = read('bibliotheques/releve.json');
const ADVISORY = { id: 'GHSA-xxxx-xxxx-xxxx', niveau: 'critical', titre: 'avis d\'essai', url: 'https://github.com/advisories/GHSA-xxxx-xxxx-xxxx',
  touche: '<9.0.0', corrigeEn: '9.0.0', cvss: 9.8 };

// Publipostage+ installée avec « Graphiques » ajoutée (ou non) et « Export PDF » à l'usage ; « Lecture de PDF » ajoutée par deux apps (Grist-BI installée ou non).
function modules({ chart = true, bi = false } = {}) {
  const pdf = app => ({ kind: 'ext', app, appInstalled: app === 'publipostage' || bi, checked: app === 'publipostage' || bi,
    extension: { id: `pdf-${app}`, nom: { fr: app === 'bi' ? 'Mots-clés des PDF' : 'Lecture de PDF', en: 'PDF' } }, libraries: [{ id: 'pdfjs', version: '1.0.0' }] });
  return { items: [
    { kind: 'app', id: 'publipostage', ok: true, installed: true, manifest: { nom: { fr: 'Publipostage+', en: 'Mail merge+' }, portees: [] },
      natives: [{ group: { id: 'pdf', nom: { fr: 'Export PDF', en: 'PDF export' } }, mode: 'cdn', inApp: false, libraries: [{ id: 'pdfmake', version: '0.2.7' }] }] },
    { kind: 'ext', app: 'publipostage', appInstalled: true, checked: chart, extension: { id: 'graphique', nom: { fr: 'Graphiques', en: 'Charts' } },
      libraries: [{ id: 'echarts', version: '6.1.0' }] },
    pdf('publipostage'), { kind: 'app', id: 'bi', ok: true, installed: bi, manifest: { nom: { fr: 'Grist-BI', en: 'Grist-BI' } }, natives: [] }, pdf('bi'),
  ], active: 1, total: 3 };
}
const rowsOf = (mods, survey = releve) => dependencyRows({ catalogue, releve: survey, modules: mods, lang: 'fr' });
const shelf = (options = {}, survey = releve, check) => shelfOf({ rows: rowsOf(modules(options), survey), surveyed: Boolean(survey),
  carried: carriedOf({ modules: modules(options), lang: 'fr', rows: rowsOf(modules(options), survey) }), check });
const byId = (groups, key) => Object.values(groups).flat().find(item => item.id === key);
const paquet = (groups, name) => Object.values(groups).flat().find(item => item.row && item.row.paquet === name);

test('les groupes : activées par les réglages, à l\'usage, désactivées, puis ce qui ne sert à aucune app ; chaque ligne nomme sa fonction et son app', () => {
  const groups = shelf();
  assert.deepEqual(Object.keys(groups), [...GROUPS]);
  const chart = paquet(groups, 'echarts');
  assert.deepEqual([chart.group, chart.title, chart.detail, chart.state], ['activated', 'Graphiques', 'echarts 6.1.0 · Publipostage+', 'ok']);
  const pdfmake = paquet(groups, 'pdfmake');
  assert.deepEqual([pdfmake.group, pdfmake.title], ['onuse', 'Export PDF']);
  assert.equal(paquet(shelf({ chart: false }), 'echarts').group, 'off');
  const marked = paquet(groups, 'marked');
  assert.deepEqual([marked.group, marked.title, marked.state], ['none', 'marked', 'idle'], 'sans app, le paquet tient lieu de titre');
  assert.equal(Object.values(groups).flat().filter(item => item.kind === 'served').length, rowsOf(modules()).length, 'aucune bibliothèque ne manque');
});

test('une bibliothèque commune à deux apps n\'est qu\'une ligne, avec les deux fonctions et leurs deux interrupteurs', () => {
  const both = paquet(shelf({ bi: true }), 'pdfjs-dist');
  assert.deepEqual([both.title, both.detail.endsWith('Grist-BI, Publipostage+') || both.detail.endsWith('Publipostage+, Grist-BI')], ['Lecture de PDF, Mots-clés des PDF', true]);
  const switches = switchesOf(both.row);
  assert.deepEqual(switches.map(each => [each.app, each.id, each.on]).sort(), [['bi', 'pdf-bi', true], ['publipostage', 'pdf-publipostage', true]]);
  assert.deepEqual(switchesOf(paquet(shelf(), 'pdfjs-dist').row).map(each => each.app), ['publipostage'], 'une app non installée n\'a pas d\'interrupteur');
});

test('un interrupteur ajoute ou retire une extension d\'une app installée ; une fonction propre à l\'app n\'en a pas', () => {
  assert.deepEqual(switchesOf(paquet(shelf(), 'echarts').row), [{ app: 'publipostage', id: 'graphique', what: 'Graphiques', appName: 'Publipostage+', on: true, mode: 'cdn' }]);
  assert.deepEqual(switchesOf(paquet(shelf({ chart: false }), 'echarts').row).map(each => each.on), [false]);
  assert.deepEqual(switchesOf(paquet(shelf(), 'pdfmake').row), []);
});

test('ce qu\'un usage est devenu : ajoutée, à l\'usage, désactivée, ou d\'une app non installée', () => {
  const rows = rowsOf(modules({ chart: false }));
  const uses = name => rows.find(row => row.paquet === name).uses.map(useState);
  assert.deepEqual(uses('echarts'), ['off']);
  assert.deepEqual(uses('pdfmake'), ['onuse']);
  assert.deepEqual(uses('pdfjs-dist').sort(), ['on', 'ready']);
  assert.deepEqual(shelfUses(rows.find(row => row.paquet === 'pdfjs-dist'), 'activated').map(use => use.app), ['publipostage']);
});

test('l\'état d\'une ligne : la faille l\'emporte, puis rien n\'est chargé, puis non relevée, plus récente, à jour', () => {
  const survey = structuredClone(releve);
  survey.paquets.echarts.avis = [ADVISORY];
  const flawed = shelf({}, survey);
  assert.equal(paquet(flawed, 'echarts').state, 'flaw');
  assert.equal(flawed.activated[0].row.paquet, 'echarts', 'la faille passe devant');
  assert.equal(paquet(shelf({ chart: false }, survey), 'echarts').state, 'flaw', 'désactivée, la faille se dit quand même');
  const row = paquet(shelf(), 'echarts').row;
  assert.equal(servedState(row, 'activated', false), 'unknown');
  assert.equal(servedState({ ...row, releveAncien: true }, 'activated', true), 'unknown');
  assert.equal(servedState({ ...row, updatable: true }, 'activated', true), 'newer');
  assert.equal(servedState({ ...row, updatable: true }, 'off', true), 'idle');
});

test('la recherche prend les mots dans n\'importe quel ordre ; « En retard » ne garde que les failles et les versions à prendre', () => {
  const all = Object.values(shelf()).flat();
  const found = all.filter(item => matchesShelf(item, words('publipostage echarts'), false)).map(item => item.row && item.row.paquet);
  assert.deepEqual(found, ['echarts']);
  assert.deepEqual(all.filter(item => matchesShelf(item, [], true)).map(item => item.late), all.filter(item => item.late).map(() => true));
  assert.ok(all.some(item => item.late), 'le relevé du jour a des versions à prendre');
  assert.ok(all.every(item => item.late === ['flaw', 'newer'].includes(item.state)), 'ce qui ne charge rien n\'est pas « en retard »');
  assert.ok(!matchesShelf(paquet(shelf(), 'echarts'), [], true));
});

test('une bibliothèque déclarée par une app : sa place, et ce que le contrôle en a retrouvé', () => {
  const entry = { version: '1.9.4' };
  assert.equal(ownState(entry, null), 'unknown');
  assert.equal(ownState(entry, { library: { erreur: 'x', avis: [] } }), 'unknown');
  assert.equal(ownState(entry, { library: { avis: [{ id: 'a', niveau: 'high' }] } }), 'flaw');
  assert.equal(ownState(entry, { library: { avis: [], derniere: '2.0.0' } }), 'newer');
  assert.equal(ownState(entry, { library: { avis: [], derniere: '1.9.4' } }), 'ok');
  const portees = [{ id: 'tiptap', nom: 'TipTap', version: '3.31.3', adresse: 'https://esm.sh/', quand: 'demarrage' }];
  const declared = installed => ({ items: [{ kind: 'app', id: 'publipostage', ok: true, installed, natives: [], manifest: { nom: { fr: 'Publipostage+', en: 'x' }, portees } }] });
  for (const [installed, group] of [[true, 'own'], [false, 'none']]) {
    const carried = carriedOf({ modules: declared(installed), lang: 'fr', rows: [] });
    const item = byId(shelfOf({ rows: [], carried, surveyed: true }), 'publipostage|portee|tiptap');
    assert.deepEqual([item.kind, item.group, item.title, item.detail, item.state], ['own', group, 'TipTap', '3.31.3 · Publipostage+', 'unknown']);
  }
});
