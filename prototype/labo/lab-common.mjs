import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCatalogue } from '../js/apps/libraries.js';
import { servedPluginApi } from './api-evaluee.mjs';
const require = createRequire(import.meta.url);
// Playwright : celui du dossier du labo si on l'y a installé, sinon celui du conteneur du cloud.
const playwright = (() => { try { return require('playwright'); } catch (error) { return require('/opt/node22/lib/node_modules/playwright'); } })();
export const { chromium } = playwright;
// Le navigateur des mesures : Chromium, ou `LAB_BROWSER=firefox` / `webkit` pour refaire une mesure ailleurs (ce que le cloud n'a pas : à faire sur une machine qui les a).
export const engineName = process.env.LAB_BROWSER || 'chromium';
export const engine = playwright[engineName];
export const LAB = dirname(fileURLToPath(import.meta.url));
export const SHOTS = join(LAB, 'shots');
// Sortie des essais : un texte par ligne (l'objet est écrit en JSON).
export const say = (...parts) => process.stdout.write(parts.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ') + '\n');
// Une vérification : une ligne « OK » ou « ÉCHEC », et le code de sortie du script suit.
export const check = (label, ok, detail = '') => { say(ok ? 'OK    ' : 'ÉCHEC ', label, detail === '' ? '' : (typeof detail === 'string' ? detail : JSON.stringify(detail))); if (!ok) process.exitCode = 1; };
// Un CONSTAT dit ce que l'app (ou le module du kit) fait en deçà de ce qu'on attend sans que GFS y puisse rien (à dire par une consigne) : il ne fait pas échouer la passe.
export const constat = (label, ok, detail) => (ok ? say('OK    ', label) : say('CONSTAT', label, detail));

// Le miroir local des CDN (build-mirror.sh) : le conteneur du cloud n'atteint pas esm.sh, cdnjs ni jsDelivr. Absent, rien ne change.
const MIRROR = join(LAB, 'mirror');
const ESM_MAP = existsSync(join(MIRROR, 'esm-map.json')) ? JSON.parse(readFileSync(join(MIRROR, 'esm-map.json'), 'utf8')) : {};
const UMD_BY_URL = [
  [/marked\.min\.js/, 'marked.min.js'], [/pdfmake\.min\.js/, 'pdfmake.min.js'],
  [/vfs_fonts\.min\.js/, 'vfs_fonts.min.js'], [/jszip\.min\.js/, 'jszip.min.js'], [/pdf-lib\.min\.js/, 'pdf-lib.min.js'],
  [/exceljs\.min\.js/, 'exceljs.min.js'], [/docx.*index\.iife\.js/, 'docx.iife.js'], [/qrcode\.min\.js/, 'qrcode.min.js'],
];
// Les bibliothèques d'extensions ne sont plus dans la liste d'une app (la bibliothèque du graphique est à GFS, consigne 005) : à l'adresse du CDN que nomme le
// catalogue de GFS (lu comme GFS le lit), le miroir rend la copie de GFS, les mêmes octets que le CDN (même empreinte, vérifiée par l'outil des bibliothèques).
const LIBRARIES = (() => {
  try { return [...readCatalogue(JSON.parse(readFileSync(join(LAB, '..', 'bibliotheques', 'catalogue.json'), 'utf8'))).entries.values()]; } catch (error) { return []; }
})();
// Les adresses de CDN du catalogue de GFS (un fichier assemblé n'a un CDN que si GFS épingle un commit de son dépôt public : contrats 2.6, point 11). À chacune, le miroir
// rend les octets EXACTS de la copie de GFS, ceux que le CDN sert (même empreinte, vérifiée par l'outil des bibliothèques) : le navigateur y contrôle l'empreinte pour de bon.
const EXACT_ADDRESSES = LIBRARIES.filter(entry => entry.cdn).map(entry => entry.cdn.src);
export function exactMirror(url) {
  const u = new URL(url);
  const library = LIBRARIES.find(entry => entry.cdn && entry.cdn.src === u.origin + u.pathname);
  return library ? join(LAB, '..', library.vendorise.chemin) : null;
}
export function mirrored(url) {
  const u = new URL(url);
  const exact = exactMirror(url);
  if (exact) return exact;
  if (u.hostname === 'esm.sh') {
    const base = u.pathname.split('/').pop();
    if (/^chunk-.*\.js$/.test(base)) return join(MIRROR, 'esm', base);
    const spec = u.pathname.replace(/^\/\*?/, '').replace(/@[0-9][^/]*$/, '');
    const local = ESM_MAP[spec];
    return local ? join(MIRROR, 'esm', local.split('/').pop()) : null;
  }
  if (u.hostname === 'cdn.jsdelivr.net' || u.hostname === 'cdnjs.cloudflare.com') {
    const hit = UMD_BY_URL.find(([re]) => re.test(u.pathname));
    return hit ? join(MIRROR, 'umd', hit[1]) : null;
  }
  return null;
}

// Un petit serveur pour les pages d'essai du navigateur (`essais-navigateur/`, run-essai-croise, run-essai-profond, run-essais-navigateur) : le dossier tel quel, sur un port libre. `defaut` : la page rendue pour « / » ;
// `transformer(nom, octets, port)` change un fichier au passage (l'adresse des cadres, la règle de sécurité).
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
export async function serveFolder(dossier, defaut, transformer = (nom, octets) => octets) {
  const server = createServer(async (req, res) => {
    const nom = new URL(req.url, 'http://x').pathname.replace(/^\/+/, '') || defaut;
    try {
      const octets = transformer(nom, await readFile(join(dossier, nom.replace(/\.\./g, ''))), server.address().port);
      res.writeHead(200, { 'content-type': TYPES[nom.slice(nom.lastIndexOf('.'))] || 'application/octet-stream' }).end(octets);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { server, port: server.address().port };
}

// Le sélecteur de fichier du navigateur (« Nouveau > Importer » : run-importer, run-importer-pp). L'écoute est posée dès le départ (le navigateur n'intercepte le sélecteur qu'une fois l'écoute en
// place : une touche pressée aussitôt irait plus vite que l'attente d'un seul événement). `pickWith` : le clic, puis le fichier donné comme la personne le ferait dans la fenêtre du système (les
// terminaisons que le champ propose et s'il en accepte plusieurs sont rendues) ; `noChooser` : le clic, puis vrai si aucun sélecteur ne s'est ouvert ; `strays` : combien de sélecteurs personne
// n'a demandés (une app qui en ouvrirait un de plus au lieu de prendre le fichier que GFS lui donne).
export function fileChooser(page) {
  const choosers = [];
  let stray = 0;
  const forget = () => { stray += choosers.length; choosers.length = 0; };
  page.on('filechooser', chooser => choosers.push(chooser));
  const next = async () => {
    for (let i = 0; i < 80; i++) {
      if (choosers.length) return choosers.shift();
      await page.waitForTimeout(100);
    }
    throw new Error('aucun sélecteur de fichier ne s\'est ouvert');
  };
  return {
    async pickWith(click, file) {
      forget();
      await click();
      const chooser = await next();
      const accept = await chooser.element().getAttribute('accept');
      const multiple = chooser.isMultiple();
      await chooser.setFiles(file);
      return { accept, multiple };
    },
    async noChooser(click) {
      forget();
      await click();
      await page.waitForTimeout(900);
      return choosers.length === 0;
    },
    strays() { forget(); return stray; },
  };
}

// Un glissement de fichiers venus du système (la personne prend des fichiers dans son gestionnaire de fichiers et les dépose sur la page, Chromium) : le navigateur reçoit les événements de
// glisser à son entrée (`Input.dispatchDragEvent`, `files` : des chemins du disque), comme d'un vrai glissement, sans fabriquer un `File` dans la page. `paths` : les fichiers du disque ;
// `at` : { x, y } en pixels de la page. `hover` entre et survole (la main est rendue avant de relâcher), puis `drop` relâche, ou `cancel` abandonne.
export function fileDrop(page) {
  let session = null;
  const send = async (type, at, paths) => {
    session ||= await page.context().newCDPSession(page);
    await session.send('Input.dispatchDragEvent', { type, x: Math.round(at.x), y: Math.round(at.y), data: { items: [], files: paths, dragOperationsMask: 1 } });
  };
  return {
    async hover(paths, at, { from = at, steps = 5 } = {}) {
      await send('dragEnter', from, paths);
      for (let step = 1; step <= steps; step++) {
        await send('dragOver', { x: from.x + ((at.x - from.x) * step) / steps, y: from.y + ((at.y - from.y) * step) / steps }, paths);
        await page.waitForTimeout(60);
      }
    },
    drop: (paths, at) => send('drop', at, paths),
    cancel: (paths, at) => send('dragCancel', at, paths),
  };
}

// Le centre d'un élément, en pixels de la page (la boîte que Playwright rend est déjà celle de la page, même pour un élément d'un sous-cadre).
export async function centerOf(locator) {
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

// Le menu « Nouveau » de l'explorateur de GFS et son sous-menu « Importer » (run-importer, run-importer-pp) : `frameOf()` rend le cadre de GFS du moment (il change quand GFS repart),
// `word` le nom du sous-menu dans la langue du labo.
export function importMenu(page, frameOf, word) {
  const sub = () => frameOf().locator('.menu-sub');
  const subItem = name => frameOf().locator('.menu-sub .menu-item', { has: frameOf().locator('.menu-label', { hasText: new RegExp(`^${name}$`) }) });
  const newButton = () => frameOf().locator('.btn.primary');
  const parent = () => frameOf().locator('.menu > .menu-item', { hasText: new RegExp(`^${word}`) });
  const openNew = async () => { await newButton().click(); await frameOf().locator('.menu').first().waitFor(); };
  const openImport = async () => { await openNew(); await parent().click(); await sub().waitFor(); };
  // Playwright refuse de cliquer un contrôle grisé (`aria-disabled`) : la vraie souris va à son centre.
  const mouseOn = async locator => { const box = await locator.boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); };
  return { sub, subItem, newButton, parent, openNew, openImport, mouseOn };
}

// Le kit commun (le sous-module prototype/kit, ou le dossier que désigne `KIT_DIR`) servi sous /kit/ à l'adresse de GFS : même origine que la page d'une sonde, et l'en-tête CORS ouvert comme celui de
// GitHub Pages, que demande un cadre d'origine opaque. Une feuille de style est servie `text/css` : une page en mode standard refuse celle qui ne l'est pas.
const KIT_TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
export const serveKit = (page, kit) => page.route('http://127.0.0.1:8911/kit/**', async route => {
  const path = new URL(route.request().url()).pathname.replace(/^\/kit\//, '');
  try {
    const body = await readFile(join(kit, path));
    await route.fulfill({ status: 200, contentType: KIT_TYPES[extname(path)] || 'text/plain', headers: { 'access-control-allow-origin': '*', 'cache-control': 'no-store' }, body });
  } catch { await route.fulfill({ status: 404, body: 'not found' }); }
});

// Les sondes du labo (labo/sondes/) : des apps d'essai que GFS ne connaît pas. Elles entrent dans le catalogue SEULEMENT pour la page du labo qui le demande
// (le fichier publié n'est pas modifié, les autres essais ne les voient pas) : la page reçoit un catalogue.js complété, après les apps du catalogue.
const PROBE_FOLDERS = { a: 'a-self', b: 'b-host', c: 'c-hash', d: 'd-texte', e: 'e-blob', f: 'f-texte-ferme', g: 'g-capacites', h: 'h-courtier', i: 'i-lecture', k: 'q-liens', l: 'l-langue', o: 'o-ouvrir', p: 'p-importer', q: 'q-liens', r: 'r-barre', s: 's-stockage', t: 's-stockage', u: 'u-glisser', v: 'v-personne', w: 'v-personne', x: 'v-personne', m: 'm-ambiance', n: 'n-ambiance-kit', j: 'j-joindre', jk: 'j-joindre', y: 'y-lire-pdf', z: 'z-ranger-pdf', zk: 'z-ranger-pdf', zc: 'z-calendrier', zf: 'zf-composite', zl: 'z-correcteurs', zlk: 'z-correcteurs', zv: 'z-violations', zr: 'zr-reference', zn: 'zr-reference', zq: 'zq-demande-fichier', zw: 'zw-fabrique-fichier', zd: 'zd-demande-ecriture', zo: 'zo-recoit-demande', zp: 'zr-reference', zg: 'zg-redirections', zh: 'zh-autre-app', ze: 'ze-exporte-fichier', zi: 'zi-graphique', zu: 'zu-ouvre-lien' };
// `keys` : seulement ces sondes (leurs lettres), quand l'essai ne veut pas des autres dans la fenêtre des apps ; toutes par défaut.
export function withProbes(text, keys = Object.keys(PROBE_FOLDERS)) {
  const entries = Object.entries(PROBE_FOLDERS).filter(([key]) => keys.includes(key)).map(([key, folder]) => `  Object.freeze({ id: 'sonde-${key}', dossier: 'labo/sondes/${folder}/', manifeste: 'labo/sondes/sonde-${key}.json' }),`);
  return text.replace('\n]);', `\n${entries.join('\n')}\n]);`);
}

// Ce qu'une sonde déclare dans son manifeste pour UN essai (le labo seul, le fichier publié n'est pas touché) : `ouverture` (ce qu'elle sait d'une ouverture : fichier, nouveau, importer, lire, modele),
// `modeles` (où est son catalogue de modèles de départ : un fichier du dossier `modeles/` de GFS, par exemple celui de Publipostage+, dont la sonde ne garde que les types qu'elle ouvre) et `permanente`
// (elle est installée d'office, comme Publipostage+). `id` : celui de la sonde (`sonde-o`). À passer dans `patches`.
export const probeDeclares = (id, { ouverture, modeles, permanente } = {}) => ({
  chemin: `/prototype/labo/sondes/${id}.json`,
  de: '"contrat": 0,',
  vers: `"contrat": 0, ${[ouverture && `"ouverture": ${JSON.stringify(ouverture)}`, modeles && `"modeles": ${JSON.stringify(modeles)}`, permanente && '"permanente": true'].filter(Boolean).join(', ')},`,
});

// Les attributs `sandbox` et `allow` du sous-cadre d'une app : ceux de GFS, ou ceux d'un essai (le labo seul, pour mesurer l'effet d'un drapeau en plus ou en moins ;
// le fichier publié n'est pas modifié).
export function withFrameAttributes(text, { sandbox, allow } = {}) {
  let out = text;
  if (sandbox !== undefined) out = out.replace(/export const SANDBOX = '[^']*';/, `export const SANDBOX = '${sandbox}';`);
  if (allow !== undefined) out = out.replace(/setAttribute\('allow', '[^']*'\)/, `setAttribute('allow', '${allow}')`);
  return out;
}

// Les pages modifiées d'un essai : `add(corps)` les écrit dans un dossier que le serveur du labo sert (shots/, hors du dépôt) et rend l'adresse où le navigateur ira les chercher ;
// elles disparaissent avec le navigateur.
function servePages(browser) {
  const dir = join(SHOTS, 'pages-modifiees');
  mkdirSync(dir, { recursive: true });
  const files = [];
  browser.on('disconnected', () => files.forEach(file => rmSync(file, { force: true })));
  return {
    add(body) {
      const name = `${process.pid}-${files.length}.html`;
      files.push(join(dir, name));
      writeFileSync(files.at(-1), body);
      return `http://127.0.0.1:${process.env.LAB_PAGES_PORT || 8911}/prototype/labo/shots/pages-modifiees/${name}`;
    },
  };
}

// Des fichiers de GFS remplacés pour UN essai (le labo seul, le fichier publié n'est pas touché) : `{ fichier: 'broker/filter.js', de: texte, vers: texte }` pour un module de js/,
// `{ chemin: '/prototype/labo/reel/index.html', de, vers }` pour tout autre fichier du dépôt. Sert à affaiblir une défense pour mesurer celle qui la suit (le contrôle
// de l'identifiant réel que Grist rend, après un jugement volontairement trop large), ou à ouvrir une adresse de test dans la politique d'une page de mesure.
// Une page HTML modifiée n'est pas rendue par `fulfill` : le navigateur la prendrait pour un document d'adresse inconnue et refuserait (accès au réseau local) tous les
// fichiers que son sous-cadre, à origine opaque, demande ensuite à 127.0.0.1. Elle arrive donc par le réseau, que le serveur du labo sert (même origine, sans quoi la politique
// de GFS refuse le sous-cadre), sous l'adresse d'origine (le navigateur ne voit pas le détour).
// `LAB_PAGES_PORT` : le port du serveur du site de GFS quand ce n'est pas celui de grist-static (8911), par exemple PAGE_PORT avec le vrai serveur.
// Plusieurs remplacements d'un même fichier s'appliquent l'un après l'autre (une seule route par fichier : la dernière posée cacherait les autres).
export async function routePatches(browser, page, patches) {
  let pagesServer = null;
  const byPath = new Map();
  for (const patch of patches) {
    const path = patch.chemin || `/prototype/js/${patch.fichier}`;
    byPath.set(path, [...(byPath.get(path) || []), patch]);
  }
  for (const [path, list] of byPath) {
    await page.route(new RegExp(`${path.replace(/\./g, '\\.')}(\\?|$)`), async route => {
      const response = await route.fetch();
      let body = await response.text();
      for (const patch of list) {
        if (!body.includes(patch.de)) throw new Error(`Le labo ne retrouve pas « ${patch.de.slice(0, 40)} » dans ${path}`);
        body = body.replace(patch.de, patch.vers);
      }
      if (!path.endsWith('.html')) return route.fulfill({ response, body });
      pagesServer = pagesServer || servePages(browser);
      return route.continue({ url: pagesServer.add(body) });
    });
  }
}

// Ce que la vraie Publipostage+ demande au monde extérieur, rendu sans réseau (le cloud n'atteint ni esm.sh, ni cdnjs, ni jsDelivr) : le miroir local des CDN et de la copie de GFS de chaque
// bibliothèque d'extension, le script de l'API des widgets, une galerie de widgets vide ; puis, pour les pages du site de GFS, les réglages de départ que l'app ne peut pas se donner seule.
// `port` : celui du site de GFS que l'essai mesure (8911 : grist-static ; PAGE_PORT de lab-pdf.mjs : le vrai serveur). `pluginApi` : faux quand le serveur mesuré donne lui-même son script
// de l'API des widgets (lab-serveur.mjs, `newContext`) : la route du contexte le rend alors. `newsSeen` : voir `newLabPage`.
export async function mirrorCdns(page, { lang = 'fr', port = 8911, pluginApi = true, newsSeen = true } = {}) {
  const origin = `http://127.0.0.1:${port}`;
  // Les morceaux partagés du miroir, à l'adresse de la page (voir plus bas) : le dossier `esm/` du miroir, avec l'en-tête CORS d'un CDN.
  await page.route(`${origin}/__miroir/*`, async route => {
    const file = join(MIRROR, 'esm', new URL(route.request().url()).pathname.split('/').pop());
    if (!existsSync(file)) return route.fallback();
    return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', headers: { 'Access-Control-Allow-Origin': '*' }, body: await readFile(file) });
  });
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, async route => {
    const url = route.request().url();
    try {
      if (/docs\.getgrist\.com\/grist-plugin-api\.js/.test(url)) {
        if (!pluginApi) return route.fallback();
        return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', headers: { 'Access-Control-Allow-Origin': '*' }, body: servedPluginApi(await readFile(join(LAB, 'node_modules/grist-static/dist/grist-plugin-api.js'), 'utf8')) });
      }
      // La galerie de widgets de Grist (gristlabs.github.io) n'est pas joignable d'ici : une galerie vide évite la bannière d'erreur de Grist sur les
      // captures. Cela ne touche en rien le protocole entre Grist et le widget.
      if (/gristlabs\.github\.io\/grist-widget\/manifest\.json/.test(url)) {
        return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '[]' });
      }
      const exact = exactMirror(url);
      if (exact && existsSync(exact)) {
        // Comme jsDelivr : le type JavaScript et l'en-tête CORS (un module à empreinte, dans un sous-cadre à origine opaque, n'est pas contrôlé sans lui).
        return route.fulfill({ status: 200, contentType: 'application/javascript; charset=utf-8', headers: { 'Access-Control-Allow-Origin': '*' }, body: await readFile(exact) });
      }
      const local = mirrored(url);
      if (local && existsSync(local)) {
        // Les morceaux partagés (chunk-*.js) sont importés par adresse relative : servis sous des adresses différentes, le navigateur en chargerait deux
        // copies (deux ProseMirror, qui cassent TipTap). On les rend absolus, vers une seule adresse.
        // Depuis `bd9f53e` (11/11) la politique de la page ne nomme plus tout `esm.sh` mais 92 dossiers de paquets : une adresse `esm.sh/__miroir/` n'en est pas, les morceaux sont donc
        // servis par la page elle-même (`'self'`), à une seule adresse.
        const text = (await readFile(local, 'utf8')).replace(/(["'])\.\/(chunk-[A-Za-z0-9]+\.js)\1/g, `$1${origin}/__miroir/$2$1`);
        return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', headers: { 'Access-Control-Allow-Origin': '*' }, body: text });
      }
      const resp = await route.fetch({ timeout: 30000 });
      return route.fulfill({ response: resp });
    } catch (e) {
      if (process.env.LAB_ROUTES) say('[route-fail]', url.slice(0, 120), String(e.message).split('\n')[0]);
      return route.abort();
    }
  });
  // Le miroir des CDN ne rend pas toujours les octets exacts du CDN (les paquets esm.sh) : l'attribut `integrity` est neutralisé, sauf dans les sondes
  // (labo/sondes/), où l'empreinte est une mesure (à l'adresse du CDN d'ECharts, le miroir rend la copie de GFS : même empreinte que le CDN), sauf pour un
  // script que GFS sert lui-même (`vendor/`, la copie de GFS d'une bibliothèque d'extension) : ses octets sont ceux que le catalogue empreint, le navigateur
  // contrôle donc l'empreinte pour de bon, y compris pour un module dans un sous-cadre à origine opaque, et sauf à une adresse de CDN du catalogue de GFS
  // (`EXACT_ADDRESSES`), dont le miroir rend les octets exacts.
  await page.addInitScript(({ exact, gfs }) => {
    try {
      if (location.pathname.includes('/labo/sondes/')) return;
      const real = Object.getOwnPropertyDescriptor(HTMLScriptElement.prototype, 'integrity');
      const fromGfs = (script) => {
        const src = script.getAttribute('src');
        try {
          const url = new URL(src, location.href);
          return Boolean(src) && (url.origin === gfs || exact.includes(url.origin + url.pathname));
        } catch (e) { return false; }
      };
      Object.defineProperty(HTMLScriptElement.prototype, 'integrity', {
        configurable: true,
        get() { return fromGfs(this) ? real.get.call(this) : ''; },
        set(value) { if (fromGfs(this)) real.set.call(this, value); },
      });
    } catch (e) { /* déjà posé */ }
  }, { exact: EXACT_ADDRESSES, gfs: origin });
  await page.addInitScript(({ l, p }) => { try { if (location.port === p) localStorage.setItem('pp_lang', l); } catch (e) { /* stockage indisponible */ } }, { l: lang, p: String(port) });
  // La fenêtre des nouveautés de Publipostage+ s'ouvre toute seule, une fois par personne (`1f336ac`, la clé `pp_news_seen`) : chaque passe part d'un navigateur neuf, elle s'ouvrirait donc
  // par-dessus ce que la passe mesure. Le labo la dit vue, chez GFS (`gfs.stockage.publipostage.`) et pour l'app seule, avec une version plus récente que toute version de l'app.
  if (newsSeen) {
    await page.addInitScript((p) => {
      try {
        if (location.port !== p) return;
        for (const key of ['gfs.stockage.publipostage.pp_news_seen', 'pp_news_seen']) if (localStorage.getItem(key) === null) localStorage.setItem(key, '9999');
      } catch (e) { /* stockage indisponible : le cadre d'une app chez GFS */ }
    }, String(port));
  }
  // Une app dans son sous-cadre n'a pas de stockage (sans allow-same-origin) : elle suit la langue du navigateur. Le labo la donne à ces cadres seulement.
  await page.addInitScript(({ l, p }) => {
    try {
      if (location.port !== p || !location.pathname.includes('/apps/')) return;
      const languages = l === 'en' ? ['en-GB', 'en'] : ['fr-FR', 'fr'];
      Object.defineProperty(Navigator.prototype, 'languages', { configurable: true, get: () => languages });
      Object.defineProperty(Navigator.prototype, 'language', { configurable: true, get: () => languages[0] });
    } catch (e) { /* déjà posé */ }
  }, { l: lang, p: String(port) });
}

// `newsSeen` : le labo dit la fenêtre des nouveautés de Publipostage+ déjà vue (plus bas) ; faux pour la passe qui la mesure et pour celle qui relit tout le stockage de GFS.
export async function newLabPage(browser, { lang = 'fr', colorScheme = 'light', width = 1280, height = 800, probes = false, frameAttributes = null, patches = [], newsSeen = true, user = null } = {}) {
  // L'interface de Grist reste en anglais (les gestes du labo cherchent ses libellés) ; la langue de GFS passe par l'adresse du widget (lab-setup.mjs).
  // La politique de sécurité du contenu de GFS et des apps est ENFORCÉE (LAB_BYPASS_CSP=1 pour la suspendre : un diagnostic, jamais une mesure).
  const context = await browser.newContext({ viewport: { width, height }, colorScheme, bypassCSP: process.env.LAB_BYPASS_CSP === '1', locale: 'en-US' });
  const page = await context.newPage();
  if (probes) {
    await page.route(/\/prototype\/js\/apps\/catalogue\.js(\?|$)/, async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: withProbes(await response.text(), Array.isArray(probes) ? probes : undefined) });
    });
  }
  if (frameAttributes) {
    await page.route(/\/prototype\/js\/broker\/frames\.js(\?|$)/, async route => {
      const response = await route.fetch();
      await route.fulfill({ response, body: withFrameAttributes(await response.text(), frameAttributes) });
    });
    // `frameSrc` : la source de `frame-src` dans la politique de sécurité de la page de GFS (les adresses où un sous-cadre peut aller), pour la mesurer ; elle remplace la ligne entière.
    if (frameAttributes.frameSrc) {
      await page.route(/\/prototype\/index\.html(\?|$)/, async route => {
        const response = await route.fetch();
        await route.fulfill({ response, body: (await response.text()).replace(/frame-src [^;"]*;/, `frame-src ${frameAttributes.frameSrc};`) });
      });
    }
  }
  await routePatches(browser, page, patches);
  page.on('pageerror', e => { if (process.env.LAB_CONSOLE) say('[pageerror]', e.message.slice(0, 200)); });
  page.on('console', m => { if (process.env.LAB_CONSOLE && (m.type() === 'error' || process.env.LAB_CONSOLE === 'all')) say('[console.' + m.type() + ']', `(${m.location().url.replace(/^http:\/\/127\.0\.0\.1:\d+/, '')}:${m.location().lineNumber})`, m.text().slice(0, 240)); });
  await mirrorCdns(page, { lang, newsSeen });
  // La personne que Grist donne au moteur de données. grist-static (0.1.6) ouvre le document sans compte : la formule `user.Email` y rend None. Le labo ne change que cela : l'argument `user` de
  // `apply_user_actions` (l'objet que les formules lisent), à la frontière du moteur, de la page de Grist à son bac à sable Python. La formule, le moteur et les actions sont ceux de Grist :
  // une colonne à formule déclenchée `user.Email` se remplit pour de bon, avec l'adresse de la personne du moment (`window.__labUser`, changée par `lab.setUser`).
  // `window.__labActions` garde ce que le moteur a reçu (verbe, table et, pour une ligne ajoutée, sa colonne Utilisateur) : ce que GFS écrit se compte ; `window.__labReads`, les tables qu'il a
  // dû rendre : ce que GFS lit se compte aussi (l'explorateur lit chaque table de fichiers une fois à l'ouverture, pas deux).
  await page.addInitScript((initial) => {
    try {
      if (location.port !== '8910') return;
      window.__labUser = initial;
      window.__labActions = [];
      window.__labReads = [];
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (message, ...rest) {
        try {
          if (message && message.type === 'call' && message.name === 'fetch_table' && Array.isArray(message.args)) window.__labReads.push(String(message.args[0]));
          if (message && message.type === 'call' && message.name === 'apply_user_actions' && Array.isArray(message.args)) {
            for (const action of Array.isArray(message.args[0]) ? message.args[0] : []) {
              if (!Array.isArray(action)) continue;
              const record = action[0] === 'AddRecord' ? action[3] : null;
              window.__labActions.push(`${action[0]} ${action[1]}${record && record.User !== undefined ? ` [${record.User}]` : ''}`);
            }
            if (window.__labUser) message = { ...message, args: [message.args[0], { ...(message.args[1] || {}), ...window.__labUser }, ...message.args.slice(2)] };
          }
        } catch (e) { /* le relais ne casse jamais l'appel */ }
        return post.call(this, message, ...rest);
      };
    } catch (e) { /* déjà posé */ }
  }, user);
  return { context, page };
}

// Le contraste de chaque texte d'un cadre (celui de GFS, ou celui d'une app), mesuré sur les couleurs AFFICHÉES : la couleur du texte, posée sur la pile des fonds de ses ancêtres (le canvas fait le mélange, y compris
// pour les `color-mix`). `scope` : le sélecteur des zones à mesurer. Rend { seen (textes mesurés), skipped, gradients, failures (4,5:1, 3:1 pour un grand texte) }.
// `byPoint` : la pile des fonds est celle de tout ce qui est empilé au centre du texte (`elementsFromPoint`), pas celle de ses seuls ancêtres : le fond d'un texte peut être celui d'un autre élément (la cellule d'un
// jour sous son numéro, dans le calendrier). Un texte qu'on ne voit pas à cet endroit (hors du cadre, coupé par un défilement) n'est pas mesuré : `skipped` les compte.
export const contrastAudit = (target, scope, { byPoint = false, strict = false } = {}) => target.evaluate(([selector, byPoint, strict]) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const pixel = layers => {
    ctx.clearRect(0, 0, 1, 1);
    for (const color of layers) { ctx.fillStyle = '#000'; ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); }
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b];
  };
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const failures = [];
  let seen = 0;
  let skipped = 0;
  let gradients = 0;
  for (const root of document.querySelectorAll(selector)) {
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const own = [...el.childNodes].some(node => node.nodeType === 3 && node.textContent.trim()) || (byPoint && el.matches('input, textarea') && el.value.trim() !== '');   // `byPoint` : la valeur d'un champ est un texte aussi
      const style = getComputedStyle(el);
      if (!own || style.visibility === 'hidden' || style.display === 'none' || el.closest('[hidden], .sr-only, [aria-hidden="true"]')) continue;
      const box = el.getBoundingClientRect();
      if (box.width < 2 || box.height < 2) continue;
      let layers = [];
      let stops = null; // les arrêts pleins d'un dégradé qui porte le texte (le bouton plein de Pop) : le texte doit se lire sur chacun
      let behind = false;
      if (byPoint) {
        const stack = document.elementsFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        const at = stack.findIndex(node => el.contains(node));
        if (at === -1) { skipped += 1; continue; }
        for (const node of stack.slice(at).reverse()) {
          const s = getComputedStyle(node);
          if (s.backgroundImage !== 'none') behind = true;
          layers.push(s.backgroundColor);
        }
      } else {
        for (let node = el; node; node = node.parentElement) {
          const s = getComputedStyle(node);
          const solid = (s.backgroundImage.match(/rgba?\([^)]*\)/g) || []).filter(color => !/rgba\(/.test(color) || /,\s*1\)$/.test(color));
          if (s.backgroundImage !== 'none') { if (solid.length && !stops) stops = solid; else behind = true; }
          layers.unshift(s.backgroundColor);
          if (stops || /^rgb\(/.test(s.backgroundColor)) break; // opaque : plus rien derrière
        }
      }
      if (stops) layers = [layers[0]];
      if (behind) gradients += 1;
      const candidates = stops || [null];
      const style_ = style.color;
      const worst = candidates.map(stop => { const stack = ['#fff', ...(stop ? [stop] : layers)]; return ratio(pixel([...stack, style_]), pixel(stack)); }).reduce((a, b) => Math.min(a, b));
      const size = parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const need = strict ? (large ? 4.5 : 7) : (large ? 3 : 4.5); // `strict` : l'accessibilité renforcée (WCAG 1.4.6, niveau AAA : 7:1, et 4,5:1 pour un grand texte)
      const value = worst;
      seen += 1;
      if (value < need) failures.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} « ${(el.value || el.textContent).trim().slice(0, 24)} » ${value.toFixed(2)}:1`);
    }
  }
  return { seen, skipped, gradients, failures };
}, [scope, byPoint, strict]);

// Le contraste du trait de chaque commande (WCAG 1.4.11, contenu non textuel : 3:1) : pour chaque élément de `controls` dans `scope` qui a un trait visible, la couleur du trait contre ce qu'il y a derrière
// l'élément (les fonds de ses parents, jusqu'au premier opaque), mesuré sur les couleurs affichées. Rend { seen, failures }.
export const edgeAudit = (target, scope, controls, minimum = 3) => target.evaluate(([scope, controls, minimum]) => {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const pixel = layers => {
    ctx.clearRect(0, 0, 1, 1);
    for (const color of layers) { ctx.fillStyle = '#000'; ctx.fillStyle = color; ctx.fillRect(0, 0, 1, 1); }
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b];
  };
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
  const behind = el => {
    const layers = [];
    for (let node = el.parentElement; node; node = node.parentElement) {
      const color = getComputedStyle(node).backgroundColor;
      layers.unshift(color);
      if (/^rgb\(/.test(color)) break;
    }
    return ['#fff', ...layers];
  };
  const failures = [];
  let seen = 0;
  for (const root of document.querySelectorAll(scope)) {
    for (const el of root.querySelectorAll(controls)) {
      const style = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      if (style.visibility === 'hidden' || style.display === 'none' || box.width < 2 || box.height < 2 || el.closest('[hidden], [aria-hidden="true"]')) continue;
      const lines = ['Top', 'Right', 'Bottom', 'Left'].filter(side => parseFloat(style[`border${side}Width`]) >= 1 && style[`border${side}Style`] !== 'none' && !/rgba\(.*,\s*0\)$/.test(style[`border${side}Color`]));
      if (!lines.length) continue;
      const back = behind(el);
      const worst = Math.min(...lines.map(side => ratio(pixel([...back, style[`border${side}Color`]]), pixel(back))));
      seen += 1;
      if (worst < minimum) failures.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} « ${(el.value || el.textContent || '').trim().slice(0, 20)} » ${worst.toFixed(2)}:1`);
    }
  }
  return { seen, failures };
}, [scope, controls, minimum]);
