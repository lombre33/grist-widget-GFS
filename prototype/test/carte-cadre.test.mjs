// Le cadre de carte de GFS (carte/index.html, carte/carte.js, carte/carte.css ; lot 5 du plan des bâtiments, choix du porteur du 01/12 : « une case dans le réglage de
// l'annuaire »). Sa page est écrite par outils/carte.mjs d'après le catalogue : la politique de sécurité ne nomme que Leaflet (le fichier et sa feuille, à leur adresse exacte)
// (aucune image : les tuiles d'OpenStreetMap sont chargées par GFS, qui les lui rend), les empreintes sont celles du catalogue, les copies de GFS sont là. Son script est joué sur une doublure de page avec un Leaflet de
// doublure : ce qu'il accepte (la poignée de main, les repères, les couleurs), ce qu'il envoie, le secours quand le CDN ne répond pas. Ce que Leaflet et le navigateur
// font vraiment (les tuiles, la politique de contenu, Échap, la souris) se mesure dans le vrai Grist (labo/run-annuaire-plan.mjs, section 11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { ROOT, PAGE, descriptorOf, policyOf, applyBlock, staleBlock, blockOf } from '../outils/carte.mjs';
import { readSideFiles, staleSideItems } from '../outils/versions.mjs';

const html = readFileSync(join(ROOT, PAGE), 'utf8');
const catalogue = JSON.parse(readFileSync(join(ROOT, 'bibliotheques/catalogue.json'), 'utf8'));
const script = readFileSync(join(ROOT, 'carte/carte.js'), 'utf8');
const sri = bytes => `sha384-${createHash('sha384').update(bytes).digest('base64')}`;
const entry = id => catalogue.bibliotheques.find(each => each.id === id);

test('la page du cadre est celle que le catalogue décide (sinon : node outils/carte.mjs) ; le bloc se réécrit sans rien changer d\'autre', () => {
  assert.deepEqual(staleBlock(html, catalogue), []);
  assert.equal(applyBlock(html, catalogue), html, 'réécrit, le bloc est le même : l\'outil est stable');
  const changed = structuredClone(catalogue);
  changed.bibliotheques.find(each => each.id === 'leaflet').cdn.integrite = `sha384-${'A'.repeat(64)}`;
  assert.match(staleBlock(html, changed).join(), /bloc de carte n'est pas celui du catalogue/);
  assert.throws(() => applyBlock('<html></html>', catalogue), /marques/);
  assert.throws(() => descriptorOf({ bibliotheques: [] }), /absent du catalogue/);
});

test('sa politique de sécurité : tout fermé, sauf le script et la feuille de Leaflet à leur adresse exacte, et rien en ligne ; aucune image, aucune adresse d\'OpenStreetMap', () => {
  const meta = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/);
  assert.ok(meta, 'la page porte sa politique');
  const policy = Object.fromEntries(meta[1].split(';').map(part => part.trim().split(/\s+/)).map(([name, ...values]) => [name, values]));
  assert.deepEqual(Object.keys(policy), ['default-src', 'script-src', 'style-src', 'base-uri', 'form-action']);
  assert.deepEqual(policy['default-src'], ["'none'"]);
  assert.deepEqual(policy['script-src'], ["'self'", entry('leaflet').cdn.src]);
  assert.deepEqual(policy['style-src'], ["'self'", entry('leaflet-css').cdn.src]);
  assert.equal(policy['img-src'], undefined, 'aucune image : default-src \'none\' les ferme, les tuiles arrivent décodées par le canal');
  assert.ok(!/openstreetmap/i.test(meta[1]), 'la politique du cadre ne nomme pas OpenStreetMap : GFS charge les tuiles');
  assert.deepEqual([policy['base-uri'], policy['form-action']], [["'none'"], ["'none'"]]);
  assert.ok(!/unsafe-|\*|data:|blob:/.test(meta[1]), 'ni inline, ni eval, ni joker');
  assert.equal(meta[1], policyOf(descriptorOf(catalogue)));
  assert.ok(!/<meta name="referrer"/.test(html), 'aucun Referer à régler : le cadre (origine opaque) n\'en envoie aucun, il ne demande aucune image');
});

test('le descripteur : l\'empreinte du CDN et celle de la copie sont celles du catalogue, et la copie de GFS est bien là, octet pour octet', () => {
  const descriptor = JSON.parse(html.match(/<script type="application\/json" id="carte-lib">(.*?)<\/script>/)[1]);
  for (const [kind, id] of [['js', 'leaflet'], ['css', 'leaflet-css']]) {
    const one = entry(id);
    assert.equal(descriptor[kind].cdn.src, one.cdn.src);
    assert.equal(descriptor[kind].cdn.integrite, one.cdn.integrite);
    assert.equal(descriptor[kind].copie.chemin, `../${one.vendorise.chemin}`);
    const bytes = readFileSync(join(ROOT, 'carte', descriptor[kind].copie.chemin));
    assert.equal(sri(bytes), descriptor[kind].copie.integrite, `la copie de ${id} a l'empreinte du catalogue`);
    assert.equal(descriptor[kind].copie.integrite, descriptor[kind].cdn.integrite, 'le CDN sert le même fichier octet pour octet');
  }
  assert.deepEqual(Object.keys(descriptor), ['js', 'css'], 'le descripteur ne porte plus d\'adresse de tuiles');
  assert.equal(blockOf(catalogue).split('\n').length, 4);
});

test('la page n\'a rien d\'extérieur ni d\'en ligne : un seul script (le sien), une seule feuille (la sienne), aucun cadre ni formulaire ; ses fichiers portent leur ?v=', () => {
  const body = html.slice(html.indexOf('</head>'));
  assert.deepEqual([...html.matchAll(/<script\b[^>]*\bsrc="([^"]*)"/g)].map(match => match[1].replace(/\?v=[0-9a-f]+$/, '')), ['carte.js']);
  assert.deepEqual([...html.matchAll(/<link\b[^>]*\bhref="([^"]*)"/g)].map(match => match[1].replace(/\?v=[0-9a-f]+$/, '')), ['carte.css']);
  assert.ok(!/<(?:iframe|form|style|object|embed|base)\b/i.test(html), 'aucun cadre, formulaire, style en ligne ni objet');
  assert.ok(!/\son[a-z]+=/i.test(html), 'aucun gestionnaire en ligne');
  assert.ok(body.includes('id="carte-attribution"'), 'la mention exigée par OpenStreetMap est dans la page');
  assert.deepEqual(staleSideItems(html, readSideFiles('carte')), [], 'carte.js et carte.css portent leur ?v= (sinon : node outils/versions.mjs)');
  assert.match(html, /carte\.css\?v=[0-9a-f]{10}/);
  assert.match(html, /carte\.js\?v=[0-9a-f]{10}/);
  assert.match(readFileSync(join(ROOT, 'carte/carte.css'), 'utf8'), /#carte-note\[hidden\] \{ display: none; \}/, 'la note masquée l\'est vraiment (sinon son display l\'emporte)');
  assert.match(readFileSync(join(ROOT, 'carte/carte.css'), 'utf8'), /#carte-note \{[^}]*pointer-events: none;/, 'la note des tuiles n\'intercepte pas la souris : un repère dessous reste cliquable (mesuré : une note au-dessus d\'un repère bloquait le clic)');
  assert.match(staleSideItems(html, { 'carte.css': Buffer.from('autre'), 'carte.js': readFileSync(join(ROOT, 'carte/carte.js')) }).join(), /carte\.css : \?v=[0-9a-f]{10} au lieu de/);
});

// ---------- le script du cadre, joué sur une doublure ----------

const descriptor = JSON.parse(html.match(/<script type="application\/json" id="carte-lib">(.*?)<\/script>/)[1]);
const tick = () => new Promise(resolve => setImmediate(resolve));
const plain = value => JSON.parse(JSON.stringify(value)); // les objets du cadre joué viennent d'un autre contexte : deepEqual les compare par leur contenu

function page({ cdn = true, copy = true } = {}) {
  const log = { nodes: [], posted: [], views: [], markers: [], properties: {}, tiles: {}, drawn: [], keydown: null, message: null };
  const element = () => ({ attrs: {}, listeners: {}, hidden: false, textContent: '', children: [], setAttribute(name, value) { this.attrs[name] = value; },
    addEventListener(type, fn) { this.listeners[type] = fn; }, append(...nodes) { this.children.push(...nodes); }, remove() {}, set innerHTML(value) { throw new Error(`innerHTML : ${value}`); } });
  const nodes = { 'carte-map': element(), 'carte-attribution': element(), 'carte-note': element() };
  const buttons = { '.leaflet-control-zoom-in': element(), '.leaflet-control-zoom-out': element() };
  const L = {
    map() { return { setView(center, zoom, options) { log.views.push(['setView', center, zoom, options]); return this; },
      fitBounds(bounds, options) { log.views.push(['fitBounds', bounds, options]); return this; } }; },
    GridLayer: { extend(proto) { return function (options) { const layer = { ...proto, options, addTo() { log.layer = layer; return layer; }, on(name, fn) { log.tiles[name] = fn; return layer; } }; return layer; }; } },
    control: { zoom() { return { addTo() { return this; }, getContainer() { return { querySelector: selector => buttons[selector] }; } }; } },
    layerGroup() { return { addTo() { return this; }, clearLayers() { log.markers.length = 0; } }; },
    marker(latlng, options) { const marker = { latlng, options, handlers: {}, on(type, fn) { this.handlers[type] = fn; return this; }, addTo() { log.markers.push(this); return this; } }; return marker; },
    divIcon(options) { return options; },
    latLngBounds(points) { return points; },
  };
  const head = { insertBefore(node) { this.add(node); }, appendChild(node) { this.add(node); },
    add(node) {
      log.nodes.push(node);
      const fromCdn = String(node.src || node.href).startsWith('https://cdn.jsdelivr.net/');
      const ok = fromCdn ? cdn : copy;
      queueMicrotask(() => { if (ok) { if (node.src) context.window.L = L; node.onload(); } else node.onerror(); });
    } };
  const documentFake = { getElementById: id => (id === 'carte-lib' ? { textContent: JSON.stringify(descriptor) } : nodes[id]), head, querySelector: () => ({}),
    createElement: tag => ({ ...element(), tag, getContext: () => ({ drawImage: (...args) => log.drawn.push(args) }) }), documentElement: { style: { setProperty(name, value) { log.properties[name] = value; } } },
    addEventListener(type, fn) { if (type === 'keydown') log.keydown = fn; } };
  const parent = { name: 'GFS' };
  const windowFake = { parent, L: undefined, addEventListener(type, fn) { if (type === 'message') log.message = fn; }, removeEventListener() { log.message = null; } };
  class ImageBitmap { close() { this.closed = true; } }
  const context = vm.createContext({ document: documentFake, window: windowFake, Promise, JSON, Number, Array, Object, Error, String, Math, queueMicrotask, ImageBitmap });
  vm.runInContext(script, context);
  const port = { posted: log.posted, onmessage: null, postMessage(message) { this.posted.push(message); } };
  return { log, nodes, buttons, parent, port, ImageBitmap,
    handshake: (source = parent) => log.message && log.message({ source, data: { gfs: 'carte' }, ports: [port] }),
    send: data => port.onmessage({ data }) };
}
const POINT = { id: 4, name: 'Bâtiment A', label: 'Bâtiment A · 2 personnes', n: 2, lat: 45.75, lng: 4.85, dim: false, here: true };

test('le cadre charge Leaflet par le CDN avec son empreinte ; prêt, il le dit à GFS, que la poignée de main vienne avant ou après le chargement', async () => {
  const early = page();
  early.handshake();
  await tick();
  assert.deepEqual(plain(early.log.posted), [{ type: 'ready' }]);
  const late = page();
  await tick();
  assert.deepEqual(plain(late.log.posted), [], 'sans port, rien ne part');
  late.handshake();
  assert.deepEqual(plain(late.log.posted), [{ type: 'ready' }]);
  const [css, js] = early.log.nodes;
  assert.equal(css.href, descriptor.css.cdn.src);
  assert.equal(css.integrity, descriptor.css.cdn.integrite);
  assert.equal(js.src, descriptor.js.cdn.src);
  assert.equal(js.integrity, descriptor.js.cdn.integrite);
  assert.equal(js.crossOrigin, 'anonymous');
  assert.equal(early.log.layer.options.tileSize, 256);
});

test('quand le CDN ne répond pas ou que l\'empreinte ne va pas, la copie de GFS prend le relais ; sans la copie non plus, le cadre dit la panne', async () => {
  const fallback = page({ cdn: false });
  fallback.handshake();
  await tick();
  assert.deepEqual(plain(fallback.log.posted), [{ type: 'ready' }]);
  const copies = fallback.log.nodes.filter(node => !String(node.src || node.href).startsWith('https://cdn.jsdelivr.net/'));
  assert.deepEqual(plain(copies.map(node => node.src || node.href)), [descriptor.css.copie.chemin, descriptor.js.copie.chemin]);
  assert.deepEqual(plain(copies.map(node => node.integrity)), [descriptor.css.copie.integrite, descriptor.js.copie.integrite], 'la copie aussi est contrôlée');
  const dead = page({ cdn: false, copy: false });
  dead.handshake();
  await tick();
  assert.deepEqual(plain(dead.log.posted), [{ type: 'fail', reason: 'library' }]);
});

test('seule la page qui contient le cadre lui donne le port, une seule fois', async () => {
  const stranger = page();
  stranger.handshake({ name: 'une autre fenêtre' });
  await tick();
  assert.deepEqual(plain(stranger.log.posted), [], 'un message d\'ailleurs est ignoré');
  assert.equal(stranger.port.onmessage, null);
  const once = page();
  once.handshake();
  assert.equal(once.log.message, null, 'le port reçu, plus rien d\'autre n\'est écouté');
});

test('les repères reçus sont contrôlés un à un : un numéro, deux positions justes ; un nom n\'est jamais du HTML ; un recadrage seulement quand GFS le demande', async () => {
  const frame = page();
  frame.handshake();
  await tick();
  const hostile = { ...POINT, id: 9, name: '<img src=x onerror=alert(1)>', label: '<b>x</b>' };
  frame.send({ type: 'show', fit: true, points: [POINT, hostile, { ...POINT, id: '5' }, { ...POINT, id: 6, lat: NaN }, { ...POINT, id: 7, lat: 91 }, { ...POINT, id: 8, lng: -181 },
    { ...POINT, id: -1 }, { ...POINT, id: 2.5 }, null, 'x', 42], labels: {}, tokens: {} });
  assert.deepEqual(plain(frame.log.markers.map(marker => marker.latlng)), [[45.75, 4.85], [45.75, 4.85]], 'seuls les repères bien formés sont posés');
  const button = frame.log.markers[1].options.icon.html;
  assert.equal(button.children[1].textContent, '<img src=x onerror=alert(1)>', 'le nom entre comme du texte : un innerHTML aurait levé');
  assert.equal(button.attrs['aria-label'], '<b>x</b>');
  assert.deepEqual(plain(frame.log.views.at(-1).slice(0, 1)), ['fitBounds']);
  assert.equal(frame.log.views.at(-1)[2].maxZoom, 17);
  frame.send({ type: 'show', fit: false, points: [POINT], labels: {}, tokens: {} });
  assert.equal(frame.log.markers.length, 1, 'la carte est redessinée : un repère');
  assert.equal(frame.log.views.length, 1 + 1, 'sans demande, la vue ne bouge pas');
  frame.send({ type: 'show', fit: true, points: [POINT], labels: {}, tokens: {} });
  assert.deepEqual(plain(frame.log.views.at(-1)), ['setView', [45.75, 4.85], 16, { animate: false }], 'un seul repère : la carte se centre dessus');
  frame.send({ type: 'show', fit: true, points: 'pas une liste', labels: {}, tokens: {} });
  assert.equal(frame.log.markers.length, 0);
  frame.send({ type: 'inconnu' });
  frame.send(null);
});

test('les textes et les couleurs : du texte seulement, des couleurs qui ont la forme d\'une couleur et dont le nom est un jeton connu', async () => {
  const frame = page();
  frame.handshake();
  await tick();
  frame.send({ type: 'show', fit: false, points: [], labels: { map: 'Carte', zoomIn: 'Agrandir', zoomOut: 'Réduire', attribution: '© OSM', tiles: 'Pas de tuiles' },
    tokens: { '--text': '#1b2430', '--surface': 'rgb(255, 255, 255)', '--border': 'red; background:url(https://exemple.fr/x)', '--accent': 'url(javascript:alert(1))',
      '--inconnu': '#000000', '--on-accent': '  #ffffff  ' } });
  assert.deepEqual(plain(frame.log.properties), { '--text': '#1b2430', '--surface': 'rgb(255, 255, 255)', '--on-accent': '#ffffff' });
  assert.equal(frame.nodes['carte-attribution'].textContent, '© OSM');
  assert.equal(frame.nodes['carte-note'].textContent, 'Pas de tuiles');
  assert.equal(frame.nodes['carte-map'].attrs['aria-label'], 'Carte');
  assert.equal(frame.buttons['.leaflet-control-zoom-in'].title, 'Agrandir');
  assert.equal(frame.buttons['.leaflet-control-zoom-out'].attrs['aria-label'], 'Réduire');
});

test('ce que le cadre dit à GFS : un repère choisi, la mention d\'OpenStreetMap, Échap ; la note des tuiles se montre à la première panne et se masque à la première tuile', async () => {
  const frame = page();
  frame.handshake();
  await tick();
  frame.send({ type: 'show', fit: false, points: [POINT], labels: {}, tokens: {} });
  frame.log.markers[0].handlers.click();
  frame.nodes['carte-attribution'].listeners.click();
  frame.log.keydown({ key: 'Escape' });
  frame.log.keydown({ key: 'Enter' });
  assert.deepEqual(plain(frame.log.posted.slice(1)), [{ type: 'pick', id: 4 }, { type: 'link', which: 'copyright' }, { type: 'escape' }]);
  frame.log.tiles.tileerror();
  assert.equal(frame.nodes['carte-note'].hidden, false, 'les tuiles ne viennent pas : la carte le dit, les repères restent');
  frame.log.tiles.tileload();
  assert.equal(frame.nodes['carte-note'].hidden, true);
  frame.log.tiles.tileerror();
  assert.equal(frame.nodes['carte-note'].hidden, true, 'une tuile en échec parmi des tuiles qui viennent : rien à dire');
});

test('les tuiles : le cadre les demande à GFS par le port (trois nombres, un numéro), les dessine sur des canevas quand elles arrivent, dit l\'échec à Leaflet ; une demande faite avant le port attend le port', async () => {
  const frame = page();
  await tick();
  const early = frame.log.layer.createTile({ z: 3, x: 2, y: 5 }, () => {});
  assert.equal(early.width, 256);
  assert.deepEqual(plain(frame.log.posted), [], 'pas de port : la demande attend');
  frame.handshake();
  assert.deepEqual(plain(frame.log.posted), [{ type: 'tile', id: 1, z: 3, x: 2, y: 5 }, { type: 'ready' }], 'la demande part avec le port, avant « prêt »');
  const done = [];
  const tile = frame.log.layer.createTile({ z: 3, x: 3, y: 5 }, (error, canvas) => done.push([error && error.message, canvas]));
  assert.equal(plain(frame.log.posted.at(-1)).id, 2);
  const bitmap = new frame.ImageBitmap();
  frame.send({ type: 'tile', id: 2, bitmap });
  assert.equal(frame.log.drawn.length, 1, 'l\'image est dessinée sur son canevas');
  assert.deepEqual(frame.log.drawn[0].slice(1), [0, 0, 256, 256]);
  assert.equal(bitmap.closed, true, 'l\'image décodée est libérée une fois dessinée');
  assert.deepEqual([done[0][0], done[0][1] === tile], [null, true], 'Leaflet est averti : la tuile est là');
  const lost = [];
  frame.log.layer.createTile({ z: 3, x: 4, y: 5 }, error => lost.push(error && error.message));
  frame.send({ type: 'tile', id: 3, failed: true });
  assert.deepEqual(lost, ['tile'], 'une tuile qui ne vient pas : Leaflet la dit en échec');
  frame.send({ type: 'tile', id: 99, bitmap: new frame.ImageBitmap() });
  frame.send({ type: 'tile', id: 2, bitmap: new frame.ImageBitmap() });
  assert.equal(frame.log.drawn.length, 1, 'un numéro inconnu, ou déjà rendu, ne dessine rien');
  const fake = [];
  frame.log.layer.createTile({ z: 3, x: 5, y: 5 }, error => fake.push(error && error.message));
  frame.send({ type: 'tile', id: 4, bitmap: { close() {}, tricheur: true } });
  assert.deepEqual(fake, ['tile'], 'ce qui n\'est pas une image décodée est refusé');
  assert.equal(frame.log.drawn.length, 1);
});

test('le script ne rouvre pas ce que la politique ferme : ni innerHTML, ni eval, ni window.onmessage, ni stockage, ni requête ; la source du message est contrôlée', () => {
  assert.ok(!/\binnerHTML\b|\beval\s*\(|new Function|(?:window|self|globalThis)\.onmessage|localStorage|sessionStorage|indexedDB|\bfetch\s*\(|XMLHttpRequest|WebSocket|document\.write/.test(script));
  assert.match(script, /event\.source !== window\.parent/);
  assert.match(script, /addEventListener\('message'/);
});
