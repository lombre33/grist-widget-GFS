// La barre posée sur une app (js/shell/dock.js, index.html) depuis le 23/12, « une seule barre de modules » : les modules de la barre de l'explorateur, dans le même ordre et avec les mêmes icônes, en
// trois groupes ; l'Atelier PDF, la console et « Réglages » y entrent, « Position de la barre » se range dans les réglages ; le point rouge de la sécurité est le même sur les deux barres (js/shell/risk-mark.js).
// Un DOM de poche remplace celui du navigateur ; la taille de la barre, ses quatre bords, la deuxième rangée d'un bord trop court et la vraie souris se mesurent dans le vrai Grist (labo/run-barre.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDocument } from './fake-dom.mjs';

installFakeDocument();

const { Dock } = await import('../js/shell/dock.js');
const { markRisk, riskOf } = await import('../js/shell/risk-mark.js');
const { buildShell, relabel } = await import('../js/explorer/explorer-view.js');
const { createI18n } = await import('../js/i18n/i18n.js');

const fr = createI18n('fr');
const en = createI18n('en');
const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const markup = page.match(/<div class="floaters"[\s\S]*?<\/div>/)[0];
const written = [...markup.matchAll(/<button ([^>]*)>/g)].map(found => ({ id: found[1].match(/id="floater-([a-z]+)"/)[1], attrs: found[1] }));
const symbol = button => button.elements[0].elements[0].attrs.href;
const dotOf = button => button.elements.find(node => node.className === 'risk-dot');

// La barre de index.html, dans le DOM de poche : ses boutons, leurs attributs `hidden` et `data-sep`, et une place dans la page (`offsetLeft`, `offsetTop`).
function bench() {
  const nodes = written.map(({ id, attrs }) => {
    const node = document.createElement('button');
    Object.assign(node, { id: `floater-${id}`, hidden: /\shidden(\s|$)/.test(attrs), offsetLeft: 0, offsetTop: 0 });
    if (/data-sep=""/.test(attrs)) node.dataset.sep = '';
    return node;
  });
  const root = document.createElement('div');
  root.append(...nodes);
  root.dataset.edge = 'gauche';
  root.querySelector = selector => nodes.find(node => `#${node.id}` === selector) || null;
  root.getBoundingClientRect = () => ({ left: 4, top: 48, width: 34, height: 304 });
  const stage = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 700, height: 400 }) };
  const log = [];
  const resized = [];
  const win = { localStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, ResizeObserver: class { constructor(fn) { resized.push(fn); } observe() {} } };
  const said = name => () => log.push(name);
  const dock = new Dock({ root, stage, win, onFiles: said('files'), onOpened: said('opened'), onApps: said('apps'), onWork: said('work'), onAnnuaire: said('annuaire'),
    onGuide: said('guide'), onAtelier: said('atelier'), onConsole: said('console'), onLt: said('lt'), settings: () => [], onNotKept: said('notKept') });
  const by = Object.fromEntries(nodes.map(node => [node.id.replace('floater-', ''), node]));
  return { dock, root, nodes, by, log, resize: () => resized.forEach(fn => fn()) };
}

test('la page écrit la barre dans l\'ordre de celle de l\'explorateur, en trois groupes puis « Réglages » ; « Position de la barre » n\'y est plus', () => {
  assert.deepEqual(written.map(button => button.id), ['back', 'forward', 'files', 'opened', 'work', 'apps', 'annuaire', 'guide', 'atelier', 'console', 'lt', 'settings']);
  assert.deepEqual(written.filter(button => /data-sep=""/.test(button.attrs)).map(button => button.id), ['forward', 'work', 'console'],
    'un trait après le dernier bouton de chaque groupe : se déplacer, ce document, les modules');
  assert.deepEqual(written.filter(button => /\shidden(\s|$)/.test(button.attrs)).map(button => button.id), ['lt'], '« LanguageTool » n\'y entre que si la personne le veut');
  const settings = written.at(-1).attrs;
  assert.ok(/aria-haspopup="menu"/.test(settings) && /aria-expanded="false"/.test(settings), '« Réglages » ouvre un menu');
  assert.ok(!/floater-place/.test(page), 'le bouton de position a quitté la barre : la ligne « Position de la barre » du menu « Réglages » le remplace');
});

test('les modules communs aux deux barres ont les mêmes icônes, dans le même ordre ; sur une app le nom est l\'info-bulle et le nom accessible', () => {
  const { dock, nodes, by } = bench();
  dock.relabel(fr.t);
  const { refs } = buildShell(fr);
  const rail = refs.rail.elements.filter(node => node.tag === 'button');
  const common = [by.files, by.apps, by.annuaire, by.guide, by.atelier, by.console, by.settings];
  assert.deepEqual(common.map(symbol), rail.map(symbol), 'une icône = une fonction, la même sur les deux barres');
  assert.deepEqual(common.map(button => nodes.indexOf(button)), common.map(button => nodes.indexOf(button)).sort((a, b) => a - b), 'le même ordre que dans l\'explorateur');
  for (const button of nodes) {
    assert.equal(button.elements.filter(node => node.tag === 'svg').length, 1, `${button.id} : une icône seule`);
    assert.ok(button.title && button.title === button.attrs['aria-label'], `${button.id} : son nom est son info-bulle et son nom accessible`);
  }
  assert.deepEqual([by.atelier.title, by.console.title, by.settings.title], [fr.t('at.tip'), fr.t('cs.tip'), fr.t('set.tip')]);
  dock.relabel(en.t);
  assert.deepEqual([by.atelier.title, by.console.title, by.settings.title], [en.t('at.tip'), en.t('cs.tip'), en.t('set.tip')], 'les noms suivent la langue');
});

test('« Atelier PDF » et la console font leur geste, comme les autres boutons', () => {
  const { by, log } = bench();
  for (const name of ['files', 'apps', 'annuaire', 'guide', 'atelier', 'console']) by[name].listeners.click.forEach(fn => fn());
  assert.deepEqual(log, ['files', 'apps', 'annuaire', 'guide', 'atelier', 'console']);
});

test('des points de sécurité à régler : un point rouge sur « Réglages », et le nom du bouton dit le nombre ; il part quand il n\'y en a plus', () => {
  const { dock, by } = bench();
  dock.relabel(fr.t);
  assert.equal(dotOf(by.settings), undefined, 'sans point à régler, pas de point rouge');
  dock.setRisk(2);
  assert.equal(dotOf(by.settings).attrs['aria-hidden'], 'true', 'le point est un dessin : le nom du bouton le dit');
  assert.equal(by.settings.title, 'Réglages de Grist Factory Suite (sécurité : 2 points à régler)');
  assert.equal(by.settings.attrs['aria-label'], by.settings.title);
  assert.equal(symbol(by.settings), '#i-sliders', 'l\'icône reste');
  dock.relabel(en.t);
  assert.ok(dotOf(by.settings), 'une autre langue garde le point');
  assert.equal(by.settings.title, 'Grist Factory Suite settings (security: 2 items to deal with)');
  dock.setRisk(1);
  assert.equal(by.settings.elements.filter(node => node.className === 'risk-dot').length, 1, 'un seul point, quel que soit le nombre');
  assert.equal(by.settings.title, 'Grist Factory Suite settings (security: 1 item to deal with)');
  dock.setRisk(0);
  assert.deepEqual([dotOf(by.settings), by.settings.title, riskOf(by.settings)], [undefined, en.t('set.tip'), 0]);
});

test('le même point sur la barre des modules de l\'explorateur : le mot « Réglages » reste, et le point tient quand la langue change', () => {
  const { refs } = buildShell(fr);
  markRisk(refs.settingsBtn, 1, fr.t);
  assert.ok(dotOf(refs.settingsBtn));
  assert.equal(refs.settingsBtn.textContent, 'Réglages');
  assert.equal(refs.settingsBtn.attrs['aria-label'], 'Réglages de Grist Factory Suite (sécurité : 1 point à régler)');
  relabel(refs, en);
  assert.ok(dotOf(refs.settingsBtn), 'les textes réécrits, le point est remis');
  assert.deepEqual([refs.settingsBtn.textContent, refs.settingsBtn.title], ['Settings', 'Grist Factory Suite settings (security: 1 item to deal with)']);
  markRisk(refs.settingsBtn, 0, en.t);
  assert.deepEqual([dotOf(refs.settingsBtn), refs.settingsBtn.attrs['aria-label']], [undefined, en.t('set.tip')]);
});

test('la marque blanche a aussi sa phrase, sans le nom de la suite', () => {
  for (const lang of ['fr', 'en']) {
    const plain = createI18n(lang, { whiteLabel: true });
    assert.ok(!/Grist Factory|GFS/.test(plain.t('set.tipRisk', { n: 3 })), plain.t('set.tipRisk', { n: 3 }));
    assert.ok(plain.t('set.tipRisk', { n: 3 }).startsWith(plain.t('set.tip')));
  }
});

test('sur un bord trop court la barre passe à la rangée : le trait d\'un bouton qui finit sa rangée s\'efface, et revient quand la barre retrouve une seule rangée', () => {
  const { by, nodes, resize } = bench();
  const seps = () => [by.forward, by.work, by.console].map(button => button.dataset.sep);
  resize();
  assert.deepEqual(seps(), ['', '', ''], 'une seule rangée : les trois traits');
  // Dix boutons dans la première rangée, « Réglages » seul dans la deuxième (un panneau de 300 px de haut) : la console finit sa rangée.
  nodes.filter(node => !node.hidden).forEach((node, i) => { node.offsetLeft = i < 10 ? 0 : 30; });
  resize();
  assert.deepEqual(seps(), ['', '', 'end']);
  // « LanguageTool » montré : il suit la console dans la même rangée, le trait revient.
  by.lt.hidden = false;
  nodes.filter(node => !node.hidden).forEach((node, i) => { node.offsetLeft = i < 5 ? 0 : 30; });
  resize();
  assert.deepEqual(seps(), ['', 'end', ''], 'cinq boutons par rangée : « Table de travail » finit la première');
  nodes.forEach(node => { node.offsetLeft = 0; });
  resize();
  assert.deepEqual(seps(), ['', '', '']);
});
