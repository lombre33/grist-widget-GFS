// Le travailleur du moteur Python de GFS (console, lot 2, contrats 6.4 point 52). Pyodide y tourne, pas dans le fil du cadre : un script qui boucle n'a ainsi que
// son propre fil à geler (mesuré le 23/12, Chromium : une boucle infinie dans le fil du cadre gelait toute la page de GFS, « Arrêter » compris), et se coupe en
// détruisant le cadre. Ce fichier ne contient que la FONCTION du travailleur : `engine.js` en fait le texte d'un `blob:` (`toString`) et la lance dans un
// `Worker` ; le travailleur reprend la politique du cadre qui l'a créé (aucune connexion hors du dossier exact de Pyodide sur le CDN).
//
// Le cadre → le travailleur : { type: 'init', descriptor, gfs (le texte du module Python `gfs`) } · { type: 'run', req, code, schema, lang } · { type: 'data', id, ok,
//   json | error } (la réponse à une lecture). Le travailleur → le cadre : { type: 'status', phase } ('script', 'core', 'ready') · { type: 'fail', reason: 'library',
//   which } · { type: 'out', req, stream, text } · { type: 'read', id, table } · { type: 'done', req, ok, error, changes } (voir python/engine.js).
//
// Chaque fichier de Pyodide que le descripteur épingle a son empreinte sha384, contrôlée par le CADRE (un travailleur d'origine opaque n'a pas `crypto.subtle`) :
// il demande le fichier au cadre `{ type: 'file', id, name }`, qui le lit, le compare à son empreinte et le rend `{ type: 'file', id, ok, buffer | error }`.
// `pyodide.js` et `pyodide.asm.mjs` sont lancés depuis un `blob:` ; `python_stdlib.zip`, `pyodide.asm.wasm` et `pyodide-lock.json` passent par le `fetch` que ce
// fichier enveloppe (les octets sont comparés AVANT d'être rendus à Pyodide : un fichier autre ne démarre rien) ; les roues des paquets (pandas…) sont contrôlées
// par Pyodide avec le `sha256` de `pyodide-lock.json`, lui-même contrôlé. Une empreinte qui ne correspond pas fait échouer le chargement avec `which` : le nom du fichier.
window.GFS_WORKER = function () {
  'use strict';

  var realFetch = self.fetch.bind(self);

  // Ce qu'un script n'a pas à avoir, retiré AVANT que Python démarre, sans pouvoir être remis : d'autres travailleurs, et ce que la politique du cadre ne couvre pas
  // (WebRTC peut ouvrir une connexion sans passer par `connect-src`, mesuré le 23/12 ; Pyodide n'en a besoin d'aucun).
  ['Worker', 'SharedWorker', 'EventSource', 'WebTransport', 'RTCPeerConnection', 'webkitRTCPeerConnection', 'mozRTCPeerConnection', 'RTCDataChannel', 'RTCSessionDescription',
    'RTCIceCandidate'].forEach(function (name) {
    try { Object.defineProperty(self, name, { value: undefined, writable: false, configurable: false }); } catch (error) { /* déjà figé */ }
  });

  var state = { py: null, ready: null, reads: new Map(), files: new Map(), serial: 0, running: false, descriptor: null, failed: false };

  function send(message) { self.postMessage(message); }

  function failure(which, why) {
    var error = new Error('python : ' + which + (why ? ' (' + why + ')' : ''));
    error.which = which;
    return error;
  }

  // Le fichier du descripteur qu'une adresse désigne, ou ''.
  function nameOf(descriptor, url) {
    var text = String(url && url.url ? url.url : url);
    if (text.indexOf(descriptor.base) !== 0) return '';
    var name = text.slice(descriptor.base.length).replace(/[?#].*$/, '');
    return Object.prototype.hasOwnProperty.call(descriptor.fichiers, name) ? name : '';
  }

  var TYPES = { wasm: 'application/wasm', json: 'application/json', zip: 'application/zip' };

  // Un fichier épinglé : le cadre le lit et le contrôle (le travailleur d'une origine opaque n'est pas un contexte sûr : pas de `crypto.subtle`, mesuré le
  // 23/12), puis le rend, octets transférés. Rend ses octets, ou lève l'erreur du fichier.
  // Pyodide ne rend pas toujours l'échec d'un fichier (un `.wasm` refusé laisse son chargement en suspens, mesuré le 23/12) : le refus est dit tout de suite, une fois.
  function fetchChecked(name) {
    return new Promise(function (resolve, reject) {
      var id = ++state.serial;
      state.files.set(id, { resolve: resolve, reject: reject, name: name });
      send({ type: 'file', id: id, name: name });
    }).catch(function (error) {
      if (!state.failed) { state.failed = true; send({ type: 'fail', reason: 'library', which: String(error.which || name), detail: String(error.message).slice(0, 120) }); }
      throw error;
    });
  }

  // Le `fetch` du travailleur, enveloppé : un fichier que le descripteur épingle ne sort que contrôlé. Les autres adresses (les roues) passent telles quelles.
  function guardFetch(descriptor) {
    return function (input, init) {
      var name = nameOf(descriptor, input);
      if (!name) return realFetch(input, init);
      var type = TYPES[name.slice(name.lastIndexOf('.') + 1)] || 'text/javascript';
      return fetchChecked(name).then(function (buffer) { return new Response(buffer, { status: 200, headers: { 'Content-Type': type } }); });
    };
  }

  async function load(descriptor) {
    send({ type: 'status', phase: 'script' });
    var script = await fetchChecked('pyodide.js');
    var scriptUrl = URL.createObjectURL(new Blob([script], { type: 'text/javascript' }));
    try { self.importScripts(scriptUrl); } finally { URL.revokeObjectURL(scriptUrl); }
    self.fetch = guardFetch(descriptor);
    send({ type: 'status', phase: 'core' });
    var core = await fetchChecked('pyodide.asm.mjs');
    var coreUrl = URL.createObjectURL(new Blob([core], { type: 'text/javascript' }));
    var created;
    try { created = (await import(coreUrl)).default; } finally { URL.revokeObjectURL(coreUrl); }
    return self.loadPyodide({ indexURL: descriptor.base, createPyodideModule: created, fullStdLib: false });
  }

  async function start(descriptor, source) {
    var py = await load(descriptor);
    py.runPython('import sys, types');
    py.globals.set('_gfs_src', source);
    py.runPython('mod = types.ModuleType("gfs")\nexec(_gfs_src, mod.__dict__)\nsys.modules["gfs"] = mod\ndel mod, _gfs_src');
    state.py = py;
    send({ type: 'status', phase: 'ready' });
    return py;
  }

  // La trace d'une erreur de Python : les images du script (`<script>`) restent, celles du moteur de Pyodide et du module `gfs` s'en vont, la phrase de l'erreur
  // reste en entier.
  function trace(message) {
    var keep = false;
    var kept = [];
    String(message || '').replace(/\s+$/, '').split('\n').forEach(function (line) {
      var frame = /^ {2}File "([^"]*)"/.exec(line);
      if (frame) { keep = frame[1] === '<script>'; if (keep) kept.push(line); return; }
      if (/^\s/.test(line)) { if (keep) kept.push(line); return; }
      kept.push(line);
    });
    return kept.join('\n').slice(0, 4000);
  }

  // Le script lit une table : la demande part à GFS (par le cadre), la réponse (un texte JSON, ou un refus) revient par `receive`.
  self.gfsBridge = {
    read: function (table) {
      return new Promise(function (resolve, reject) {
        var id = ++state.serial;
        state.reads.set(id, { resolve: resolve, reject: reject });
        send({ type: 'read', id: id, table: String(table) });
      });
    },
  };

  // Le texte d'une ligne qui sort d'un script : jamais plus de 2 000 caractères d'un coup, jamais plus de 200 000 en tout.
  function outputter(req) {
    var total = 0;
    return function (stream) {
      return function (line) {
        var text = String(line).slice(0, 2000);
        total += text.length;
        if (total <= 200000) send({ type: 'out', req: req, stream: stream, text: text });
        else if (total - text.length <= 200000) send({ type: 'out', req: req, stream: 'stderr', text: '…' });
      };
    };
  }

  async function run(message) {
    var req = message.req;
    if (state.running) { send({ type: 'done', req: req, ok: false, error: 'busy', changes: '[]' }); return; }
    if (state.failed) { send({ type: 'done', req: req, ok: false, error: 'library', changes: '[]' }); return; }
    state.running = true;
    var py;
    try {
      py = await state.ready;
    } catch (error) {
      state.running = false;
      send({ type: 'done', req: req, ok: false, error: 'library', changes: '[]' });
      return;
    }
    var out = outputter(req);
    py.setStdout({ batched: out('stdout') });
    py.setStderr({ batched: out('stderr') });
    var ok = true;
    var error = '';
    var changes = '[]';
    try {
      if (/gfs|pandas/.test(message.code)) await py.loadPackage(state.descriptor.paquets, { messageCallback: function () {}, errorCallback: function () {} });
      py.globals.set('_gfs_code', message.code);
      py.globals.set('_gfs_schema', message.schema);
      py.globals.set('_gfs_lang', message.lang);
      await py.runPythonAsync([
        'import gfs, sys',
        'gfs._begin(_gfs_schema, _gfs_lang)',
        'from pyodide.code import eval_code_async',
        'async def _gfs_run():',
        '    result = await eval_code_async(_gfs_code, globals={"__name__": "__main__"}, filename="<script>")',
        '    if result is not None:',
        '        print(repr(result))',
      ].join('\n'));
      await py.globals.get('_gfs_run')();
      changes = py.runPython('gfs._finish()');
    } catch (failed) {
      ok = false;
      error = trace(failed && failed.message);
      try { py.runPython('gfs._finish()'); } catch (ignored) { /* rien à rendre */ }
    }
    state.running = false;
    send({ type: 'done', req: req, ok: ok, error: error, changes: ok ? changes : '[]' });
  }

  self.addEventListener('message', function (event) {
    var message = event.data;
    if (!message || typeof message !== 'object') return;
    if (message.type === 'init' && !state.descriptor) {
      state.descriptor = message.descriptor;
      state.ready = start(message.descriptor, String(message.gfs));
      state.ready.then(function () { send({ type: 'ready' }); }, function (error) {
        if (!state.failed) send({ type: 'fail', reason: 'library', which: String((error && (error.which || error.message)) || '').slice(0, 80), detail: String(error && error.message).slice(0, 120) });
        state.failed = true;
      });
    } else if (message.type === 'run' && typeof message.code === 'string') {
      run(message);
    } else if (message.type === 'file' && state.files.has(message.id)) {
      var asked = state.files.get(message.id);
      state.files.delete(message.id);
      if (message.ok) asked.resolve(message.buffer); else asked.reject(failure(asked.name, message.error));
    } else if (message.type === 'data' && state.reads.has(message.id)) {
      var waiting = state.reads.get(message.id);
      state.reads.delete(message.id);
      if (message.ok) waiting.resolve(String(message.json)); else waiting.reject(new Error(String(message.error || 'refused')));
    }
  });
};
