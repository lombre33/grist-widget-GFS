// Le moteur Python de la console de GFS (lot 2, contrats 6.4 point 52) sous FIREFOX, le navigateur du porteur : le cadre isolé `python/index.html` et sa vraie politique de sécurité, Pyodide dans un
// travailleur fabriqué d'un `blob:` (`worker-src blob:`, `import()` d'un module et `importScripts` d'un `blob:` dans un travailleur classique, WebAssembly sous `wasm-unsafe-eval`), un script qui
// écrit, une boucle sans fin qui ne gèle pas la page parente, le cadre retiré. Firefox du cloud ne joint pas jsDelivr (proxy à mot de passe) : les cinq fichiers de départ de Pyodide se lisent
// dans un dossier local (`PYODIDE_MIROIR=<dossier>`, la version de `python/pyodide.json` : `pyodide.js`, `pyodide.asm.mjs`, `pyodide.asm.wasm`, `python_stdlib.zip`, `pyodide-lock.json`), servi avec
// ses en-têtes CORS ; la page du cadre est celle du dépôt, seuls l'adresse du dossier et les empreintes y sont remplacées (la politique est celle que l'outil écrit pour cette adresse).
//   bash installer-firefox.sh ; PYODIDE_MIROIR=/chemin/pyodide node run-python-firefox.mjs
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { findFirefox, serveSite, startFirefox } from '../test/firefox.mjs';
import { PINS, ROOT, descriptorOf, policyOf, sriOf } from '../outils/python.mjs';
import { say, check } from './lab-common.mjs';

const MIRROR = process.env.PYODIDE_MIROIR || '';
const binary = findFirefox();
if (!binary || !MIRROR || !existsSync(`${MIRROR}/pyodide.js`)) {
  say('Pas mesuré : Firefox (labo/installer-firefox.sh) et un dossier PYODIDE_MIROIR avec les cinq fichiers de départ de Pyodide sont nécessaires.');
  process.exit(2);
}
const PORT = 9151;
const TYPES = { js: 'text/javascript', mjs: 'text/javascript', wasm: 'application/wasm', zip: 'application/zip', json: 'application/json' };
const mirror = createServer((request, response) => {
  const name = request.url.split('?')[0].replace(/^\//, '');
  try {
    const body = readFileSync(`${MIRROR}/${name}`);
    response.writeHead(200, { 'Content-Type': TYPES[name.split('.').pop()] || 'text/plain', 'Access-Control-Allow-Origin': '*' });
    response.end(body);
  } catch (error) {
    response.writeHead(404);
    response.end();
  }
}).listen(PORT, '127.0.0.1');

const pins = JSON.parse(readFileSync(`${ROOT}/${PINS}`, 'utf8'));
const base = `http://127.0.0.1:${PORT}/`;
const local = { ...descriptorOf(pins), base, fichiers: Object.fromEntries(Object.keys(pins.fichiers).map(name => [name, sriOf(readFileSync(`${MIRROR}/${name}`))])) };
let html = readFileSync(`${ROOT}/python/index.html`, 'utf8');
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, `<meta http-equiv="Content-Security-Policy" content="${policyOf(local)}">`);
html = html.replace(/(<script type="application\/json" id="python-lib">)[\s\S]*?(<\/script>)/, `$1${JSON.stringify(local)}$2`);
html = html.replace(/(src|href)="([a-z-]+\.(?:js|css))\?v=[^"]*"/g, '$1="/python/$2"');

const PARENT = `<!doctype html><meta charset="utf-8"><body><script>
window.log = []; window.beat = 0; setInterval(() => { window.beat++; }, 100);
window.boot = () => { const frame = document.createElement('iframe'); frame.setAttribute('sandbox', 'allow-scripts'); frame.src = '/pyframe/index.html'; window.frameEl = frame;
  const channel = new MessageChannel(); window.port = channel.port1;
  channel.port1.onmessage = event => window.log.push(JSON.stringify(event.data).slice(0, 200));
  frame.addEventListener('load', () => frame.contentWindow.postMessage({ gfs: 'python' }, '*', [channel.port2]), { once: true }); document.body.append(frame); };
window.run = code => window.port.postMessage({ type: 'run', req: 1, code, schema: '[]', lang: 'fr' });
</script></body>`;
const site = await serveSite(ROOT, { '/parent.html': PARENT, '/pyframe/index.html': html });
const firefox = await startFirefox(binary);
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  const { page } = firefox;
  await page.goto(`${site.url}/parent.html`);
  await page.run(() => window.boot());
  await page.until(() => window.log.some(line => /"ready"|"fail"/.test(line)), [], 60000);
  check('Pyodide démarre sous Firefox dans son travailleur (script, cœur, prêt)', await page.run(() => window.log.some(line => /"ready"/.test(line))), await page.run(() => window.log));
  await page.run(() => { window.log.length = 0; window.run('print("bonjour de Firefox")\n6*7'); });
  await page.until(() => window.log.some(line => /"done"/.test(line)), [], 20000);
  const said = await page.run(() => window.log.join('|'));
  check('un script écrit et rend sa dernière valeur', /bonjour de Firefox/.test(said) && /"stream":"stdout","text":"42"/.test(said) && /"ok":true/.test(said), said);
  await page.run(() => { window.log.length = 0; window.run('while True:\n    pass'); });
  await delay(2500);
  const first = await page.run(() => window.beat);
  await delay(1000);
  const second = await page.run(() => window.beat);
  check('pendant une boucle sans fin, la page parente répond (le battement continue)', second > first + 5, [first, second]);
  await page.run(() => window.frameEl.remove());
  await delay(1500);
  const after = await page.run(() => window.beat);
  await delay(500);
  check('retirer le cadre rend toute la page (le battement continue)', (await page.run(() => window.beat)) > after, after);
} finally {
  await firefox.close();
  await site.close();
  mirror.close();
}
process.exit(0);
