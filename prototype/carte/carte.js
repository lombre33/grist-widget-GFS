// Le cadre de carte de GFS (voir js/annuaire/annuaire-geo-frame.js) : il attend de GFS un port privé, charge Leaflet (le CDN d'abord, avec son empreinte ; la copie de
// GFS quand le CDN ne répond pas ou que le fichier n'est pas celui du catalogue), puis dessine les repères que GFS lui envoie sur un fond OpenStreetMap. Script
// classique : un module de ce cadre isolé demanderait une autorisation d'origine (CORS) à la page qui le sert.
//
// Ce que GFS envoie, par le port :
//   { type: 'show', points: [{ id, label, name, n, bare, lat, lng, dim, here }], fit, labels: { map, zoomIn, zoomOut, attribution, tiles }, tokens: { '--text': '#…' } }
//     `points` : les repères (le cadre les redessine tous ; `bare` : sans décompte de personnes, un lieu seul) ; `fit` : recadrer la carte sur eux (sinon la vue reste) ; `tokens` : les couleurs de GFS (les jetons de
//     sa charte, clairs ou sombres), pour que la carte soit du même thème.
// Ce que le cadre rend :
//   { type: 'ready' }                 Leaflet est chargé ; { type: 'fail', reason: 'library' }  ni le CDN ni la copie n'ont donné Leaflet ;
//   { type: 'pick', id }              un repère est choisi (clic ou Entrée) ;
//   { type: 'link', which: 'copyright' }  la mention « © OpenStreetMap » est cliquée (GFS ouvre la page, le cadre n'ouvre rien : il n'a aucun droit de fenêtre) ;
//   { type: 'escape' }                Échap pressé dans la carte (GFS reprend le clavier : Échap n'est pas vu d'ici) ;
//   { type: 'tile', id, z, x, y }     une tuile du fond de carte est demandée : GFS la charge et la rend { type: 'tile', id, bitmap } (ou { …, failed: true }).
// Rien de ce qui arrive n'est du HTML : les textes entrent par `textContent` et `title`, les nombres sont contrôlés, une couleur doit avoir la forme d'une couleur.
// Ce cadre n'a aucune adresse d'images : un document d'origine opaque n'envoie aucun Referer, et OpenStreetMap en exige un ; les tuiles sont donc chargées par la page de
// GFS (js/annuaire/annuaire-geo-tiles.js), qui les rend ici décodées, et ce cadre les dessine sur des canevas.
(function () {
  'use strict';

  var MAX_POINTS = 500;
  var MAX_TEXT = 200;
  var COLOR_RE = /^(?:#[0-9a-fA-F]{3,8}|(?:rgb|hsl)a?\([0-9 ,.%/a-z-]{1,60}\))$/;
  var TOKENS = ['--surface', '--surface-sunken', '--text', '--text-muted', '--border', '--border-strong', '--accent', '--accent-solid', '--on-accent'];
  var TILE = 256;
  var state = { port: null, status: 'loading', map: null, layer: null, zoom: null, tilesSeen: false, labels: {}, outbox: [], tiles: {}, serial: 0 };
  var nodes = { map: document.getElementById('carte-map'), attribution: document.getElementById('carte-attribution'), note: document.getElementById('carte-note') };
  var lib = readLibrary();

  function readLibrary() {
    try { return JSON.parse(document.getElementById('carte-lib').textContent); } catch (error) { return null; }
  }

  var text = function (value) { return String(value === undefined || value === null ? '' : value).slice(0, MAX_TEXT); };
  var send = function (message) { if (state.port) state.port.postMessage(message); };
  // Une demande de tuile peut partir avant que GFS ait donné le port (Leaflet se charge pendant que la page prépare le canal) : elle attend le port.
  var ask = function (message) { if (state.port) state.port.postMessage(message); else state.outbox.push(message); };

  // Un fichier de Leaflet : l'adresse du CDN avec son empreinte, sinon la copie de GFS avec la sienne. La feuille de style se pose avant celle du cadre (les
  // réglages du cadre l'emportent sur ceux de Leaflet).
  function load(kind, source) {
    return new Promise(function (resolve, reject) {
      var node = document.createElement(kind === 'css' ? 'link' : 'script');
      if (kind === 'css') { node.rel = 'stylesheet'; node.href = source.src; } else node.src = source.src;
      node.integrity = source.integrite;
      node.crossOrigin = 'anonymous';
      node.onload = resolve;
      node.onerror = function () { node.remove(); reject(new Error(source.src)); };
      if (kind === 'css') document.head.insertBefore(node, document.querySelector('link[rel="stylesheet"]')); else document.head.appendChild(node);
    });
  }

  function loadFile(kind, entry) {
    return load(kind, { src: entry.cdn.src, integrite: entry.cdn.integrite }).catch(function () {
      return load(kind, { src: entry.copie.chemin, integrite: entry.copie.integrite });
    });
  }

  function announce(status) {
    state.status = status;
    send(status === 'ready' ? { type: 'ready' } : { type: 'fail', reason: 'library' });
  }

  function start() {
    if (!lib) { announce('fail'); return; }
    Promise.all([loadFile('css', lib.css), loadFile('js', lib.js)]).then(function () {
      if (typeof window.L === 'object' && window.L) { build(); announce('ready'); } else announce('fail');
    }, function () { announce('fail'); });
  }

  // Le fond de carte : une grille de canevas, chacun rempli par la tuile que GFS a chargée (`{ type: 'tile', id, bitmap }`) ; « fait » (`done`) dit à Leaflet qu'elle est
  // là, ou qu'elle ne viendra pas (il le signale, la carte le dit une fois).
  function tileLayer(L) {
    return L.GridLayer.extend({
      createTile: function (coords, done) {
        var canvas = document.createElement('canvas');
        var id = ++state.serial;
        canvas.width = TILE;
        canvas.height = TILE;
        state.tiles[id] = { canvas: canvas, done: done };
        ask({ type: 'tile', id: id, z: coords.z, x: coords.x, y: coords.y });
        return canvas;
      }
    });
  }

  function receiveTile(message) {
    var entry = state.tiles[message.id];
    if (!entry) return;
    delete state.tiles[message.id];
    var ok = !message.failed && typeof ImageBitmap === 'function' && message.bitmap instanceof ImageBitmap;
    if (ok) {
      entry.canvas.getContext('2d').drawImage(message.bitmap, 0, 0, TILE, TILE);
      message.bitmap.close();
      entry.done(null, entry.canvas);
    } else entry.done(new Error('tile'), entry.canvas);
  }

  function build() {
    var L = window.L;
    state.map = L.map(nodes.map, { zoomControl: false, attributionControl: false, minZoom: 1, maxZoom: 19, worldCopyJump: false });
    state.map.setView([20, 0], 2);
    var tiles = new (tileLayer(L))({ tileSize: TILE, maxZoom: 19, minZoom: 1, noWrap: true, bounds: [[-85.0511, -180], [85.0511, 180]] }).addTo(state.map);
    tiles.on('tileload', function () { state.tilesSeen = true; nodes.note.hidden = true; });
    tiles.on('tileerror', function () { if (!state.tilesSeen) nodes.note.hidden = false; });
    state.zoom = L.control.zoom({ position: 'topleft' }).addTo(state.map);
    state.layer = L.layerGroup().addTo(state.map);
    nodes.attribution.addEventListener('click', function () { send({ type: 'link', which: 'copyright' }); });
  }

  // Les repères reçus, contrôlés un à un : un repère qui n'a pas la forme attendue est ignoré.
  function pointsOf(list) {
    if (!Array.isArray(list)) return [];
    return list.slice(0, MAX_POINTS).filter(function (each) {
      return each && Number.isInteger(each.id) && each.id > 0 && Number.isFinite(each.lat) && Math.abs(each.lat) <= 90 && Number.isFinite(each.lng) && Math.abs(each.lng) <= 180;
    }).map(function (each) {
      return { id: each.id, name: text(each.name), label: text(each.label), n: Number.isInteger(each.n) && each.n >= 0 ? each.n : 0, lat: each.lat, lng: each.lng,
        dim: each.dim === true, here: each.here === true, bare: each.bare === true };
    });
  }

  // Un repère : un vrai bouton (focalisable, annoncé avec son libellé), le décompte puis le nom.
  function pin(point) {
    var button = document.createElement('button');
    var count = document.createElement('span');
    var name = document.createElement('span');
    button.type = 'button';
    button.className = 'pin' + (point.dim ? ' is-dim' : '') + (point.here ? ' is-here' : '') + (point.bare ? ' is-bare' : '');
    button.setAttribute('aria-label', point.label || point.name);
    button.title = point.label || point.name;
    count.className = 'pin-n';
    count.textContent = String(point.n);
    name.className = 'pin-name';
    name.textContent = point.name;
    button.append(...(point.bare ? [name] : [count, name]));
    return window.L.marker([point.lat, point.lng], { icon: window.L.divIcon({ html: button, className: 'pin-box', iconSize: [0, 0] }), keyboard: false,
      zIndexOffset: point.here ? 1000 : 0, riseOnHover: true });
  }

  function draw(points, fit) {
    var L = window.L;
    state.layer.clearLayers();
    points.forEach(function (point) { pin(point).on('click', function () { send({ type: 'pick', id: point.id }); }).addTo(state.layer); });
    if (!fit || !points.length) return;
    if (points.length === 1) state.map.setView([points[0].lat, points[0].lng], 16, { animate: false });
    else state.map.fitBounds(L.latLngBounds(points.map(function (point) { return [point.lat, point.lng]; })), { padding: [48, 48], maxZoom: 17, animate: false });
  }

  function applyLabels(labels) {
    var given = labels && typeof labels === 'object' ? labels : {};
    state.labels = { map: text(given.map), zoomIn: text(given.zoomIn), zoomOut: text(given.zoomOut), attribution: text(given.attribution), tiles: text(given.tiles) };
    nodes.map.setAttribute('aria-label', state.labels.map);
    nodes.attribution.textContent = state.labels.attribution;
    nodes.note.textContent = state.labels.tiles;
    [['.leaflet-control-zoom-in', state.labels.zoomIn], ['.leaflet-control-zoom-out', state.labels.zoomOut]].forEach(function (pair) {
      var button = state.zoom.getContainer().querySelector(pair[0]);
      if (button) { button.title = pair[1]; button.setAttribute('aria-label', pair[1]); }
    });
  }

  function applyTokens(tokens) {
    if (!tokens || typeof tokens !== 'object') return;
    TOKENS.forEach(function (name) {
      if (typeof tokens[name] === 'string' && COLOR_RE.test(tokens[name].trim())) document.documentElement.style.setProperty(name, tokens[name].trim());
    });
  }

  function show(message) {
    if (!state.map) return;
    applyTokens(message.tokens);
    applyLabels(message.labels);
    draw(pointsOf(message.points), message.fit === true);
  }

  document.addEventListener('keydown', function (event) { if (event.key === 'Escape') send({ type: 'escape' }); });

  // Seule la page qui contient ce cadre peut lui donner le port ; une fois reçu, plus rien d'autre n'est écouté. Le port est remis à chaque chargement du cadre :
  // le cadre qu'on retire de la page puis qu'on y remet repart de zéro.
  window.addEventListener('message', function onMessage(event) {
    if (event.source !== window.parent || !event.data || event.data.gfs !== 'carte' || !event.ports || !event.ports[0]) return;
    window.removeEventListener('message', onMessage);
    state.port = event.ports[0];
    state.port.onmessage = function (reply) {
      if (!reply.data) return;
      if (reply.data.type === 'show') show(reply.data);
      else if (reply.data.type === 'tile') receiveTile(reply.data);
    };
    state.outbox.splice(0).forEach(function (message) { state.port.postMessage(message); });
    if (state.status !== 'loading') announce(state.status);
  });

  start();
}());
