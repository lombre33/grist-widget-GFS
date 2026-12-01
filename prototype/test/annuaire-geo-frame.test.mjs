// Le cadre de carte et son volet (lot 5 du plan des bâtiments ; choix du porteur du 01/12 : « une case dans le réglage de l'annuaire »). Le canal privé entre GFS et le cadre
// isolé (js/annuaire/annuaire-geo-frame.js) : la poignée de main à chaque chargement, ce qui part quand le cadre est prêt, ce que GFS accepte de lui. Le volet (js/annuaire/
// annuaire-geo-map.js) : le cadre n'existe que tant que la carte est montrée, un repère va au lieu, rien d'autre ne sort du cadre que ce que GFS ouvre lui-même. Sans navigateur :
// la page du cadre, Leaflet et les tuiles se mesurent dans le vrai Grist (labo/run-annuaire-plan.mjs, section 11).
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n } from '../js/i18n/i18n.js';

installFakeDocument();

const { GeoFrame, buildGeoFrame } = await import('../js/annuaire/annuaire-geo-frame.js');
const { GeoMap, tokensOf, COPYRIGHT_URL } = await import('../js/annuaire/annuaire-geo-map.js');

const URL_OF_FRAME = 'https://pages.exemple.fr/gfs/carte/index.html';

// Des canaux faux : chaque `channel()` rend deux ports ; `port1.posted` garde ce que GFS envoie au cadre.
function channels() {
  const made = [];
  const channel = () => {
    const port1 = { posted: [], onmessage: null, closed: false, postMessage(message) { this.posted.push(message); }, close() { this.closed = true; } };
    const port2 = { name: `port2-${made.length}` };
    made.push({ port1, port2 });
    return { port1, port2 };
  };
  return { made, channel };
}

// Un cadre de la page : la poignée de main part quand il se charge.
function wire(frame) {
  const sent = [];
  frame.contentWindow = { postMessage: (message, target, transfer) => sent.push({ message, target, transfer }) };
  return sent;
}
const load = frame => frame.listeners.load.forEach(fn => fn());
const fromFrame = (channelSet, at, data) => channelSet.made[at].port1.onmessage({ data });

test('le cadre est isolé : `sandbox` sans rien d\'autre que `allow-scripts` (origine opaque, aucune fenêtre, aucun formulaire), nommé pour les lecteurs d\'écran', () => {
  const frame = buildGeoFrame(globalThis.document, URL_OF_FRAME, 'Carte des lieux');
  assert.equal(frame.attrs.sandbox, 'allow-scripts');
  assert.equal(frame.src, URL_OF_FRAME);
  assert.equal(frame.title, 'Carte des lieux');
  assert.equal(frame.className, 'an-pl-geoframe');
});

test('à chaque chargement du cadre, un canal neuf : le port part dans le message de la poignée de main, adressé à \'*\' (origine opaque)', () => {
  const set = channels();
  const events = [];
  const geo = new GeoFrame({ doc: globalThis.document, url: URL_OF_FRAME, title: 'x', on: event => events.push(event), channel: set.channel });
  const sent = wire(geo.element);
  assert.equal(set.made.length, 0, 'rien ne part avant le chargement du cadre');
  load(geo.element);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].message, { gfs: 'carte' });
  assert.equal(sent[0].target, '*');
  assert.deepEqual(sent[0].transfer, [set.made[0].port2]);
  load(geo.element); // le cadre retiré de la page puis remis se recharge : un autre canal, l'ancien est fermé
  assert.equal(set.made.length, 2);
  assert.equal(set.made[0].port1.closed, true);
  geo.close();
});

test('l\'état à montrer attend que le cadre soit prêt, puis part (recadré) ; ensuite chaque état part tel quel ; un cadre rechargé repart de zéro et se recadre', () => {
  const set = channels();
  const geo = new GeoFrame({ doc: globalThis.document, url: URL_OF_FRAME, title: 'x', on: () => {}, channel: set.channel });
  wire(geo.element);
  load(geo.element);
  geo.post({ type: 'show', points: [1], fit: false });
  assert.deepEqual(set.made[0].port1.posted, [], 'le cadre n\'est pas prêt');
  fromFrame(set, 0, { type: 'ready' });
  assert.deepEqual(set.made[0].port1.posted, [{ type: 'show', points: [1], fit: true }], 'le dernier état part dès que le cadre est prêt, recadré');
  geo.post({ type: 'show', points: [2], fit: false });
  assert.deepEqual(set.made[0].port1.posted.at(-1), { type: 'show', points: [2], fit: false });
  load(geo.element);
  assert.equal(geo.ready, false, 'un cadre rechargé n\'est plus prêt');
  geo.post({ type: 'show', points: [3], fit: false });
  assert.deepEqual(set.made[1].port1.posted, []);
  fromFrame(set, 1, { type: 'ready' });
  assert.deepEqual(set.made[1].port1.posted, [{ type: 'show', points: [3], fit: true }]);
  geo.close();
});

test('ce que GFS accepte du cadre : un repère à numéro entier, la mention d\'OpenStreetMap, Échap, la panne ; tout le reste est ignoré', () => {
  const set = channels();
  const events = [];
  const geo = new GeoFrame({ doc: globalThis.document, url: URL_OF_FRAME, title: 'x', on: event => events.push(event), channel: set.channel });
  wire(geo.element);
  load(geo.element);
  fromFrame(set, 0, { type: 'ready' });
  for (const bad of [null, undefined, 'pick', 42, [], {}, { type: 'pick' }, { type: 'pick', id: '3' }, { type: 'pick', id: 2.5 }, { type: 'pick', id: -1 }, { type: 'pick', id: 0 },
    { type: 'link' }, { type: 'link', which: 'https://exemple.fr' }, { type: 'inconnu' }]) fromFrame(set, 0, bad);
  assert.deepEqual(events, [{ type: 'ready' }], 'rien d\'autre que « prêt »');
  fromFrame(set, 0, { type: 'pick', id: 7 });
  fromFrame(set, 0, { type: 'link', which: 'copyright' });
  fromFrame(set, 0, { type: 'escape' });
  fromFrame(set, 0, { type: 'fail' });
  assert.deepEqual(events.slice(1), [{ type: 'pick', id: 7 }, { type: 'link' }, { type: 'escape' }, { type: 'fail', reason: 'library' }]);
  geo.close();
});

test('un cadre qui ne répond pas est dit en panne au bout de vingt secondes ; « prêt » arrête l\'attente ; fermé, il ne dit plus rien', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const set = channels();
    const events = [];
    const geo = new GeoFrame({ doc: globalThis.document, url: URL_OF_FRAME, title: 'x', on: event => events.push(event), channel: set.channel });
    wire(geo.element);
    mock.timers.tick(19999);
    assert.deepEqual(events, []);
    mock.timers.tick(1);
    assert.deepEqual(events, [{ type: 'fail', reason: 'frame' }]);
    load(geo.element);
    fromFrame(set, 0, { type: 'ready' });
    mock.timers.tick(60000);
    assert.deepEqual(events, [{ type: 'fail', reason: 'frame' }, { type: 'ready' }], 'prêt : plus d\'attente');
    geo.close();
    assert.equal(set.made[0].port1.onmessage, null, 'fermé, le port n\'écoute plus');
    assert.equal(set.made[0].port1.closed, true);
    assert.equal(events.length, 2, 'fermé, il ne dit plus rien');
  } finally { mock.timers.reset(); }
});

// ---------- le volet ----------

const { t } = createI18n('fr');
const POINTS = [{ id: 2, name: 'Bâtiment A', lat: 45.75, lng: 4.85, n: 2, dim: false, here: true }, { id: 5, name: 'Bâtiment B', lat: 45.76, lng: 4.86, n: 1, dim: false, here: false }];

function volet(extra = {}) {
  const set = channels();
  const opened = [];
  const gone = [];
  const view = new GeoMap({ doc: globalThis.document, url: URL_OF_FRAME, channel: set.channel, open: address => opened.push(address), ...extra });
  const frameOf = () => view.element.children[0].children[0];
  const start = (points = POINTS) => {
    view.show({ t, points, go: id => gone.push(id) });
    const frame = frameOf();
    if (!frame.contentWindow) wire(frame);
    return frame;
  };
  return { set, opened, gone, view, start, frameOf };
}

test('la carte ne crée son cadre qu\'au premier affichage, une seule fois ; retirée, elle ferme son cadre et le suivant est un cadre neuf', () => {
  const { view, start, frameOf, set } = volet();
  assert.equal(view.element.children[0].children.length, 1, 'avant « Carte », rien d\'autre que la note : aucun cadre');
  const frame = start();
  assert.equal(frame.tag, 'iframe');
  assert.equal(frame.src, URL_OF_FRAME);
  assert.equal(frame.title, 'Carte des lieux');
  assert.equal(view.element.children[0].children[0], frame, 'le cadre passe avant la note : la note se voit par-dessus');
  load(frame);
  fromFrame(set, 0, { type: 'ready' });
  view.show({ t, points: POINTS, go: () => {} });
  assert.equal(frameOf(), frame, 'un nouvel affichage garde le même cadre');
  view.release();
  assert.equal(set.made[0].port1.closed, true, 'retirée : le canal du cadre est fermé');
  assert.equal(view.status, 'loading');
  view.show({ t, points: POINTS, go: () => {} });
  assert.notEqual(frameOf(), frame, 'le prochain affichage refait un cadre neuf');
  view.release();
});

test('ce qui part au cadre : les repères avec leur libellé et leur décompte, les textes de la langue, les couleurs de GFS ; recadré seulement quand les repères changent', () => {
  const { view, start, set } = volet({ doc: Object.assign(Object.create(globalThis.document), { defaultView: { getComputedStyle: () => ({ getPropertyValue: name => (name === '--text' ? ' #1b2430 ' : '') }) },
    documentElement: {} }) });
  const frame = start();
  load(frame);
  fromFrame(set, 0, { type: 'ready' });
  const first = set.made[0].port1.posted.at(-1);
  assert.equal(first.type, 'show');
  assert.equal(first.fit, true);
  assert.deepEqual(first.points[0], { id: 2, name: 'Bâtiment A', n: 2, lat: 45.75, lng: 4.85, dim: false, here: true, label: 'Bâtiment A · 2 personnes' });
  assert.equal(first.points[1].label, 'Bâtiment B · 1 personne');
  assert.deepEqual(first.labels, { map: 'Carte OpenStreetMap des lieux', zoomIn: 'Agrandir', zoomOut: 'Réduire', attribution: '© Contributeurs d’OpenStreetMap',
    tiles: 'Les tuiles OpenStreetMap ne se chargent pas (réseau ou pare-feu ?) : les repères restent à leur place.' });
  assert.deepEqual(first.tokens, { '--text': '#1b2430' }, 'les couleurs lues sur la page, sans les vides');
  view.show({ t, points: POINTS.map(point => ({ ...point, n: 9, dim: true })), go: () => {} });
  assert.equal(set.made[0].port1.posted.at(-1).fit, false, 'un décompte qui bouge ne recadre pas');
  view.show({ t, points: POINTS.slice(0, 1), go: () => {} });
  assert.equal(set.made[0].port1.posted.at(-1).fit, true, 'd\'autres repères : la carte se recadre');
  view.release();
});

test('un repère va au lieu s\'il est de la carte ; la mention ouvre la page d\'OpenStreetMap ; Échap rend le clavier à la page ; la panne se dit, « prêt » efface la note', () => {
  let escaped = 0;
  const { view, start, set, gone, opened } = volet({ escape: () => { escaped += 1; } });
  const frame = start();
  load(frame);
  const note = view.element.children[0].children[1];
  assert.equal(note.textContent, 'Chargement de la carte…');
  assert.ok(!note.hidden);
  fromFrame(set, 0, { type: 'ready' });
  assert.equal(note.hidden, true, 'prête : plus de note');
  fromFrame(set, 0, { type: 'pick', id: 5 });
  fromFrame(set, 0, { type: 'pick', id: 999 });
  assert.deepEqual(gone, [5], 'un repère que la carte ne montre pas ne mène nulle part');
  fromFrame(set, 0, { type: 'link', which: 'copyright' });
  assert.deepEqual(opened, [COPYRIGHT_URL]);
  assert.equal(COPYRIGHT_URL, 'https://www.openstreetmap.org/copyright');
  fromFrame(set, 0, { type: 'escape' });
  assert.equal(escaped, 1, 'Échap dans le cadre : la page reprend le clavier (un cadre focalisé le garde : il faut le rendre à un bouton de la page)');
  fromFrame(set, 0, { type: 'fail' });
  assert.equal(view.status, 'fail');
  assert.equal(note.textContent, 'La carte ne s’est pas chargée. Appuyez de nouveau sur « Carte » pour revenir au plan.');
  assert.ok(!note.hidden);
  view.release();
});

test('tokensOf : les jetons de la charte résolus par la page, sans les vides ; rien quand la page ne sait pas les lire', () => {
  const doc = { defaultView: { getComputedStyle: () => ({ getPropertyValue: name => ({ '--surface': '#fff', '--text': ' rgb(1, 2, 3) ', '--border': '' })[name] || '' }) }, documentElement: {} };
  assert.deepEqual(tokensOf(doc), { '--surface': '#fff', '--text': 'rgb(1, 2, 3)' });
  assert.deepEqual(tokensOf({}), {});
  assert.deepEqual(tokensOf(null), {});
});
