// La page du moteur Python de la console (python/index.html ; lot 2 de la console, 23/12) : l'outil en écrit le bloc que décide python/pyodide.json, pour que
// l'adresse de Pyodide et les empreintes de ses fichiers ne soient écrites qu'une fois :
//   - la politique de sécurité du contenu de ce cadre : `pyodide.js` à son adresse exacte, `blob:` et 'wasm-unsafe-eval', et la seule connexion que Pyodide demande,
//     le dossier de sa version sur le CDN ;
//   - le descripteur que lit loader.js : l'adresse du dossier, l'empreinte de chaque fichier épinglé, les paquets que le moteur charge.
// Le résultat est commité : aucune étape de construction pour servir. À lancer après une montée de version de Pyodide (`--empreintes` relit le CDN et réécrit les
// empreintes de python/pyodide.json, une version à la fois, jamais une alpha).
//
//   node outils/python.mjs                  réécrit le bloc de python/index.html
//   node outils/python.mjs --verifier       dit si la page est à jour, sans rien écrire (code de sortie 1 sinon)
//   node outils/python.mjs --verifier-cdn   compare les empreintes de python/pyodide.json à ce que le CDN sert vraiment (réseau)
//   node outils/python.mjs --empreintes     lit chaque fichier épinglé sur le CDN et réécrit ses empreintes dans python/pyodide.json (réseau)

import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PAGE = 'python/index.html';
export const PINS = 'python/pyodide.json';
const BEGIN = '<!-- python:debut -->';
const END = '<!-- python:fin -->';
const VERSION_RE = /^\d+\.\d+\.\d+$/;
const SRI_RE = /^sha384-[A-Za-z0-9+/]{64}$/;
const FILES = ['pyodide.js', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'python_stdlib.zip', 'pyodide-lock.json'];

// Le descripteur que le travailleur (python/worker.js) reçoit, d'après les épingles : { version, base, fichiers, paquets }. Une version exacte (jamais une alpha), une adresse qui porte cette version et
// une empreinte sha384 pour chaque fichier de départ, sinon l'outil refuse.
export function descriptorOf(pins) {
  if (!VERSION_RE.test(pins.version || '')) throw new Error(`${PINS} : « version » : une version exacte attendue (jamais une alpha)`);
  const base = `https://cdn.jsdelivr.net/pyodide/v${pins.version}/full/`;
  if (pins.base !== base) throw new Error(`${PINS} : « base » doit être ${base}`);
  for (const name of FILES) {
    if (!SRI_RE.test((pins.fichiers || {})[name] || '')) throw new Error(`${PINS} : « ${name} » : une empreinte sha384 attendue`);
  }
  if (Object.keys(pins.fichiers).length !== FILES.length) throw new Error(`${PINS} : « fichiers » ne porte que ${FILES.join(', ')}`);
  if (!Array.isArray(pins.paquets) || pins.paquets.some(name => !/^[a-z0-9_-]+$/.test(name))) throw new Error(`${PINS} : « paquets » : une liste de noms`);
  return { version: pins.version, base, fichiers: Object.fromEntries(FILES.map(name => [name, pins.fichiers[name]])), paquets: pins.paquets };
}

// La politique de sécurité du contenu du cadre : rien d'ouvert que ce qu'il sert à faire (voir l'en-tête de la page).
export function policyOf(descriptor) {
  return ["default-src 'none'", `script-src 'self' blob: 'wasm-unsafe-eval' ${descriptor.base}pyodide.js`, "worker-src blob:", `connect-src ${descriptor.base}`, "base-uri 'none'",
    "form-action 'none'"].join('; ');
}

export function blockOf(pins) {
  const descriptor = descriptorOf(pins);
  return [BEGIN, `<meta http-equiv="Content-Security-Policy" content="${policyOf(descriptor)}">`,
    `<script type="application/json" id="python-lib">${JSON.stringify(descriptor)}</script>`, END].join('\n');
}

const BLOCK_RE = new RegExp(`${BEGIN}[\\s\\S]*?${END}`);

export function applyBlock(html, pins) {
  if (!BLOCK_RE.test(html)) throw new Error(`${PAGE} : les marques « python:debut » et « python:fin » manquent`);
  return html.replace(BLOCK_RE, () => blockOf(pins));
}

export function staleBlock(html, pins) {
  const found = (html.match(BLOCK_RE) || [''])[0];
  return found === blockOf(pins) ? [] : [`${PAGE} : le bloc du moteur Python n'est pas celui de ${PINS} (node outils/python.mjs)`];
}

export const sriOf = bytes => `sha384-${createHash('sha384').update(bytes).digest('base64')}`;

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

const readPins = (root = ROOT) => JSON.parse(readFileSync(join(root, PINS), 'utf8'));

async function main(argv) {
  const path = join(ROOT, PAGE);
  const html = readFileSync(path, 'utf8');
  const pins = readPins();
  if (argv.includes('--empreintes') || argv.includes('--verifier-cdn')) {
    const descriptor = descriptorOf(pins);
    const fresh = {};
    for (const name of FILES) fresh[name] = sriOf(await fetchBytes(descriptor.base + name));
    const wrong = FILES.filter(name => fresh[name] !== pins.fichiers[name]);
    if (argv.includes('--empreintes')) {
      writeFileSync(join(ROOT, PINS), `${JSON.stringify({ ...pins, fichiers: fresh }, null, 2)}\n`);
      process.stdout.write(wrong.length ? `empreintes réécrites : ${wrong.join(', ')}\n` : 'les empreintes étaient déjà celles du CDN\n');
      return;
    }
    wrong.forEach(name => process.stderr.write(`le CDN ne sert pas ${name} comme l'épingle le dit\n`));
    process.stdout.write(wrong.length ? `${wrong.length} fichier(s) différent(s)\n` : 'le CDN sert les fichiers épinglés\n');
    process.exitCode = wrong.length ? 1 : 0;
    return;
  }
  if (argv.includes('--verifier')) {
    const stale = staleBlock(html, pins);
    stale.forEach(item => process.stderr.write(`périmé : ${item}\n`));
    process.stdout.write(stale.length ? `${stale.length} périmé(s)\n` : 'la page du moteur Python est à jour\n');
    process.exitCode = stale.length ? 1 : 0;
    return;
  }
  const next = applyBlock(html, pins);
  if (next === html) { process.stdout.write('la page du moteur Python était déjà à jour\n'); return; }
  writeFileSync(path, next);
  process.stdout.write('la page du moteur Python est mise à jour\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
