// La page du moteur Python (python/index.html, outils/python.mjs ; contrats 6.4 point 52) : son bloc de politique et d'empreintes est celui que l'outil écrit d'après
// python/pyodide.json, la politique ne nomme que ce que le moteur sert à faire, et le moteur n'a ni écriture dans Grist, ni sortie, ni de quoi s'ouvrir une porte.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, PAGE, PINS, staleBlock, descriptorOf, policyOf } from '../outils/python.mjs';

const read = path => readFileSync(join(ROOT, path), 'utf8');
const code = path => read(path).replace(/^\s*\/\/.*$/gm, '');
const pins = JSON.parse(read(PINS));
const page = read(PAGE);

test('le bloc de la page est celui de l\'outil, d\'après les empreintes épinglées', () => {
  assert.deepEqual(staleBlock(page, pins), [], 'lancer node outils/python.mjs');
  const descriptor = descriptorOf(pins);
  assert.equal(descriptor.version, pins.version);
  assert.match(pins.version, /^\d+\.\d+\.\d+$/, 'une version précise, jamais une alpha');
  for (const [name, sri] of Object.entries(pins.fichiers)) assert.match(sri, /^sha384-[A-Za-z0-9+/]{64}$/, name);
  for (const needed of ['pyodide.js', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json']) assert.ok(pins.fichiers[needed], needed);
});

test('la politique : tout fermé par défaut ; le réseau seulement vers le dossier exact de Pyodide ; wasm-unsafe-eval et jamais unsafe-eval', () => {
  const policy = policyOf(descriptorOf(pins));
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /connect-src https:\/\/cdn\.jsdelivr\.net\/pyodide\/v[\d.]+\/full\/(?:;|$)/);
  assert.match(policy, /'wasm-unsafe-eval'/);
  assert.doesNotMatch(policy, /'unsafe-eval'|'unsafe-inline'|\*|data:/);
  assert.match(policy, /worker-src blob:(?:;|$)/, 'le travailleur ne vient que d\'un blob fabriqué par le cadre, jamais du réseau');
  assert.match(policy, /base-uri 'none'/);
  assert.match(policy, /form-action 'none'/);
  const scripts = /script-src ([^;]*)/.exec(policy)[1].split(' ');
  assert.deepEqual(scripts.filter(each => each.startsWith('https:')), [`${pins.base}pyodide.js`], 'une seule adresse de script : celle de pyodide.js, au fichier exact');
  assert.ok(page.includes(policy), 'la page porte cette politique');
});

test('le cadre côté page : isolé sans allow-same-origin, et le moteur ne fait que ce qu\'il dit', () => {
  const frame = code('js/console/python-frame.js');
  assert.match(frame, /setAttribute\('sandbox', 'allow-scripts'\)/);
  assert.doesNotMatch(frame, /allow-same-origin|allow-popups|allow-top-navigation/);
  const engine = code('python/engine.js');
  const worker = code('python/worker.js');
  const module = code('python/gfs-module.js');
  for (const name of ['Worker', 'SharedWorker', 'RTCPeerConnection', 'WebTransport', 'EventSource']) assert.ok(worker.includes(`'${name}'`), `${name} retiré avant que Python démarre`);
  for (const text of [engine, worker, module]) assert.doesNotMatch(text, /applyUserActions|sessionStorage|localStorage|parent\.postMessage|top\.|window\.open|document\.cookie/);
  const template = module.slice(module.indexOf('`') + 1, module.lastIndexOf('`'));
  assert.doesNotMatch(template, /`|\$\{/, 'le module gfs est un gabarit JavaScript : ni accent grave ni ${');
  assert.match(engine, /event\.source !== window\.parent/, 'seul le parent est écouté, une fois');
});

test('Python tourne dans un travailleur : une boucle ne gèle que lui, le cadre ne fait que relayer et contrôler les empreintes', () => {
  const engine = code('python/engine.js');
  const worker = code('python/worker.js');
  assert.match(engine, /new Worker\(/, 'le moteur est lancé dans un travailleur (mesuré le 23/12 : sur le fil du cadre, une boucle infinie gèle toute la page de GFS)');
  assert.doesNotMatch(worker, /crypto\.subtle/, 'un travailleur d\'origine opaque n\'est pas un contexte sûr : les empreintes se contrôlent dans le cadre');
  assert.match(engine, /SHA-384/, 'les fichiers de Pyodide se contrôlent à leur empreinte');
  assert.match(engine, /pinned\.fichiers/, 'un fichier que le descripteur ne nomme pas n\'est jamais lu');
  assert.match(worker, /self\.fetch = guardFetch/, 'le fetch du travailleur est enveloppé avant que Pyodide ne charge');
  assert.ok(!existsSync(join(ROOT, 'python/loader.js')), 'plus de chargeur sur le fil du cadre');
});
