// Le cadre Python de GFS (console, lot 2, contrats 6.4 point 52) : le fil du cadre ne fait que RELAYER. Pyodide et le script de la personne tournent dans un
// travailleur (python/worker.js), pas ici : un script qui boucle gèle son fil, jamais celui du cadre ni celui de la page de GFS (mesuré le 23/12), et le cadre
// détruit par GFS emporte le travailleur avec lui. GFS parle au cadre par un canal privé (`MessageChannel`) remis au chargement ; rien d'autre ne le traverse.
//
// GFS → cadre : { type: 'run', req, code, schema (le texte JSON des tables et colonnes), lang } · { type: 'data', id, ok, json | error } (la réponse à une lecture).
// cadre → GFS : { type: 'status', phase } ('script', 'core', 'ready') · { type: 'fail', reason: 'library', which } (Pyodide ou le travailleur ne vient pas) ·
//   { type: 'out', req, stream, text } (une ligne de `print`, 'stdout' ou 'stderr') · { type: 'read', id, table } (le script lit une table : GFS la lit, seul à
//   parler à Grist) · { type: 'ready' } · { type: 'done', req, ok, error, changes } (`changes` : le texte JSON de ce que le script propose, jamais écrit ici).
// Le moteur n'écrit jamais dans Grist et n'a aucune autre sortie : ce qu'un script propose, GFS le contrôle, le montre et ne l'écrit qu'au clic de la personne.
(function () {
  'use strict';

  var TO_GFS = ['status', 'ready', 'fail', 'out', 'read', 'done'];
  var TO_WORKER = ['run', 'data'];
  var state = { port: null, worker: null, opened: false };

  function send(message) { if (state.port) state.port.postMessage(message); }

  function descriptor() { return JSON.parse(document.getElementById('python-lib').textContent); }

  // L'empreinte « sha384-… » (base64) d'octets, comme l'attribut `integrity`.
  async function integrityOf(buffer) {
    var digest = new Uint8Array(await crypto.subtle.digest('SHA-384', buffer));
    var binary = '';
    for (var i = 0; i < digest.length; i++) binary += String.fromCharCode(digest[i]);
    return 'sha384-' + btoa(binary);
  }

  // Un fichier de Pyodide que le travailleur demande : lu ici (le cadre est un contexte sûr, le travailleur non), comparé à son empreinte, puis rendu au travailleur
  // (octets transférés). Un fichier que le descripteur ne nomme pas n'est jamais lu.
  async function serveFile(message) {
    var pinned = descriptor();
    var name = String(message.name);
    var reply = { type: 'file', id: message.id, ok: false, error: 'inconnu' };
    var transfer = [];
    try {
      if (Object.prototype.hasOwnProperty.call(pinned.fichiers, name)) {
        var response = await fetch(pinned.base + name, { credentials: 'omit' });
        if (!response.ok) throw new Error('HTTP ' + response.status);
        var buffer = await response.arrayBuffer();
        if (await integrityOf(buffer) !== pinned.fichiers[name]) throw new Error('empreinte');
        reply = { type: 'file', id: message.id, ok: true, buffer: buffer };
        transfer = [buffer];
      }
    } catch (error) {
      reply = { type: 'file', id: message.id, ok: false, error: String(error && error.message).slice(0, 80) };
    }
    if (state.worker) state.worker.postMessage(reply, transfer);
  }

  // Le travailleur : sa fonction (python/worker.js) devient le texte d'un `blob:`, que la politique du cadre permet (`script-src blob:`).
  function startWorker() {
    var url;
    try {
      url = URL.createObjectURL(new Blob(['(', window.GFS_WORKER.toString(), ')();'], { type: 'text/javascript' }));
      state.worker = new Worker(url);
    } catch (error) {
      console.warn('GFS : le travailleur Python ne se lance pas', error && error.message);
      send({ type: 'fail', reason: 'library', which: 'worker' });
      return;
    }
    state.worker.onmessage = function (event) {
      var message = event.data;
      if (!state.opened) { state.opened = true; URL.revokeObjectURL(url); }
      if (!message || typeof message !== 'object') return;
      if (message.type === 'file') serveFile(message);
      else if (TO_GFS.indexOf(message.type) >= 0) send(message);
    };
    state.worker.onerror = function (event) {
      console.warn('GFS : le travailleur Python s\'arrête', event && event.message);
      send({ type: 'fail', reason: 'library', which: 'worker' });
    };
    state.worker.postMessage({ type: 'init', descriptor: descriptor(), gfs: window.GFS_PY });
  }

  function receive(message) {
    if (message && typeof message === 'object' && TO_WORKER.indexOf(message.type) >= 0 && state.worker) state.worker.postMessage(message);
  }

  window.addEventListener('message', function onMessage(event) {
    if (event.source !== window.parent || !event.data || event.data.gfs !== 'python' || !event.ports || !event.ports[0] || state.port) return;
    state.port = event.ports[0];
    state.port.onmessage = function (reply) { receive(reply.data); };
    startWorker();
  });
}());
