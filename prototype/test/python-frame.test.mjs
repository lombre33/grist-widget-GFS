// Le moteur Python vu de la page (js/console/python-frame.js ; lot 2, contrats 6.4 point 52) : le cadre isolé, le canal privé, ce que GFS demande et ce qu'il
// accepte en retour (rien n'est pris tel quel), la lecture d'une table par GFS, la sortie bornée, l'arrêt par la destruction du cadre. Le cadre est joué sur une
// doublure ; ce que Pyodide fait vraiment se mesure dans un vrai navigateur (labo/run-python-moteur.mjs, labo/run-console-python.mjs).
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { PythonFrame, PythonError, buildFrame, FRAME_PAGE, OUTPUT_MAX } from '../js/console/python-frame.js';

function page() {
  const log = { frame: null, handshake: null, posted: [] };
  const doc = { createElement() {
    const attrs = {};
    log.frame = { attrs, className: '', tabIndex: 0, src: '', removed: false, listeners: {}, setAttribute(name, value) { attrs[name] = value; },
      addEventListener(type, fn) { this.listeners[type] = fn; }, remove() { this.removed = true; },
      contentWindow: { postMessage(message, target, ports) { log.handshake = { message, target, port: ports[0] }; } } };
    return log.frame;
  } };
  return { doc, log };
}

const started = [];
after(() => { for (const one of started) { one.frame.close(); one.engine.close(); } }); // un port ouvert garde Node en vie

function plainChannel() {
  const make = () => ({ onmessage: null, other: null, postMessage(data) { setTimeout(() => this.other.onmessage && this.other.onmessage({ data }), 0); }, close() {} });
  const port1 = make();
  const port2 = make();
  port1.other = port2;
  port2.other = port1;
  return { port1, port2 };
}

// Le moteur joué : reçoit le port du cadre, répond à `script(message, send)`.
function start(script, options = {}) {
  const { doc, log } = page();
  const frame = new PythonFrame({ doc, url: 'http://x/python/index.html', timeout: options.timeout || 10000, channel: plainChannel });
  log.frame.listeners.load();
  const engine = log.handshake.port;
  engine.onmessage = event => { log.posted.push(event.data); script(event.data, reply => engine.postMessage(reply)); };
  started.push({ frame, engine });
  return { frame, engine, log };
}
const tick = (ms = 5) => new Promise(resolve => setTimeout(resolve, ms));

test('le cadre : isolé (sandbox sans allow-same-origin), caché, sans tabulation ; le port est remis avec le seul mot « python », à la cible opaque', () => {
  const { log } = start(() => {});
  assert.equal(log.frame.attrs.sandbox, 'allow-scripts');
  assert.equal(log.frame.attrs['aria-hidden'], 'true');
  assert.equal(log.frame.tabIndex, -1);
  assert.deepEqual(log.handshake.message, { gfs: 'python' });
  assert.equal(log.handshake.target, '*');
  assert.equal(FRAME_PAGE, '../../python/index.html');
  assert.ok(buildFrame({ createElement: () => ({ setAttribute() {}, addEventListener() {} }) }, 'u'));
});

test('un script ne part qu\'une fois Pyodide prêt ; la sortie, la lecture d\'une table et la fin sont relayées et contrôlées', async () => {
  const lines = [];
  const { frame, engine, log } = start((message, send) => {
    if (message.type !== 'run') return;
    send({ type: 'out', req: message.req, stream: 'stdout', text: 'bonjour' });
    send({ type: 'out', req: message.req, stream: 'autre', text: 'x'.repeat(5000) });
    send({ type: 'out', req: message.req + 1, stream: 'stdout', text: 'd\'un autre script' });
    send({ type: 'read', id: 7, table: 'Personnes' });
  });
  const phases = [];
  frame.onStatus(phase => phases.push(phase));
  const run = frame.run({ code: 'print(1)', schema: '[]', lang: 'fr', onOutput: line => lines.push(line), read: async table => `{"ids":[],"cols":{},"t":"${table}"}` });
  await tick();
  assert.equal(log.posted.length, 0, 'rien ne part avant « prêt »');
  engine.postMessage({ type: 'status', phase: 'script' });
  engine.postMessage({ type: 'status', phase: 'inconnue' });
  engine.postMessage({ type: 'status', phase: 'core' });
  engine.postMessage({ type: 'ready' });
  await tick(30);
  assert.deepEqual(phases, ['script', 'core']);
  assert.deepEqual(log.posted[0], { type: 'run', req: 1, code: 'print(1)', schema: '[]', lang: 'fr' });
  assert.deepEqual(lines.map(line => [line.stream, line.text.length]), [['stdout', 7], ['stdout', 2000]]);
  assert.deepEqual(log.posted[1], { type: 'data', id: 7, ok: true, json: '{"ids":[],"cols":{},"t":"Personnes"}' });
  engine.postMessage({ type: 'done', req: 1, ok: true, error: '', changes: '[{"kind":"delete","table":"T","ids":[1]}]' });
  assert.deepEqual(await run, { ok: true, error: '', changes: '[{"kind":"delete","table":"T","ids":[1]}]' });
  assert.equal(frame.busy, false);
});

test('une lecture refusée est dite au script ; une fin en erreur ne rend aucun changement ; un texte de changements trop gros est écarté', async () => {
  const { frame, engine, log } = start((message, send) => { if (message.type === 'run') send({ type: 'read', id: 1, table: 'Nulle' }); });
  engine.postMessage({ type: 'ready' });
  const run = frame.run({ code: 'x', schema: '[]', lang: 'en', read: async () => { throw new Error('Table inconnue : Nulle'); } });
  await tick(30);
  assert.deepEqual(log.posted[1], { type: 'data', id: 1, ok: false, error: 'Table inconnue : Nulle' });
  engine.postMessage({ type: 'done', req: 1, ok: false, error: 'Traceback…\nValueError: oups', changes: '[{"kind":"delete"}]' });
  assert.deepEqual(await run, { ok: false, error: 'Traceback…\nValueError: oups', changes: '[]' });
  const second = frame.run({ code: 'y', schema: '[]', lang: 'en', read: async () => '' });
  await tick(30);
  engine.postMessage({ type: 'done', req: 2, ok: true, error: '', changes: 'x'.repeat(30 * 1000 * 1000 + 1) });
  assert.deepEqual(await second, { ok: true, error: '', changes: '[]' });
});

test('la sortie d\'un script est bornée par la page aussi, et un message qui n\'est pas du moteur n\'est pas écouté', async () => {
  const lines = [];
  const { frame, engine } = start(() => {});
  engine.postMessage({ type: 'ready' });
  frame.run({ code: 'x', schema: '[]', lang: 'fr', onOutput: line => lines.push(line), read: async () => '' }).catch(() => {});
  await tick(30);
  for (let at = 0; at < 200; at += 1) engine.postMessage({ type: 'out', req: 1, stream: 'stdout', text: 'y'.repeat(2000) });
  engine.postMessage({ type: 'out', req: 'x', stream: 'stdout', text: 'non' });
  engine.postMessage('texte');
  engine.postMessage({ type: 'inconnu' });
  engine.postMessage({ type: 'hasOwnProperty' });
  await tick(60);
  assert.ok(lines.length >= 100 && lines.length <= 102, String(lines.length));
  assert.ok(lines.reduce((sum, line) => sum + line.text.length, 0) <= OUTPUT_MAX + 2000);
});

test('un second script pendant le premier est refusé ; arrêter détruit le cadre et rend la main avec « closed »', async () => {
  const { frame, engine, log } = start(() => {});
  engine.postMessage({ type: 'ready' });
  const run = frame.run({ code: 'while True: pass', schema: '[]', lang: 'fr', read: async () => '' });
  await tick(30);
  assert.equal(frame.busy, true);
  await assert.rejects(frame.run({ code: 'x', schema: '[]', lang: 'fr', read: async () => '' }), { kind: 'busy' });
  frame.close();
  await assert.rejects(run, { name: 'PythonError', kind: 'closed' });
  assert.equal(log.frame.removed, true);
  assert.equal(frame.busy, false);
  await assert.rejects(frame.run({ code: 'x', schema: '[]', lang: 'fr', read: async () => '' }), { kind: 'closed' });
});

test('Pyodide qui ne vient pas : « library » avec la cause quand le cadre la donne ; un cadre muet : « frame » au bout du délai', async () => {
  const lib = start((message, send) => send({ type: 'noop' }));
  lib.engine.postMessage({ type: 'fail', reason: 'library', which: 'pyodide.js' });
  await assert.rejects(lib.frame.ready, { kind: 'library', which: 'pyodide.js' });
  await assert.rejects(lib.frame.run({ code: 'x', schema: '[]', lang: 'fr', read: async () => '' }), PythonError);
  const mute = start(() => {}, { timeout: 20 });
  await assert.rejects(mute.frame.ready, { kind: 'frame' });
});
