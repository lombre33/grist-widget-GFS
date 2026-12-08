// Des fichiers RÉELS contre ce que GFS annonce : ce que GFS décide de chaque fichier (son code : `importersOf`, `legacyOf`, `legacyRefusal`, le vrai manifeste de Publipostage+) et ce que
// les vrais lecteurs de Publipostage+ (la copie à la référence de GFS, `prototype/apps/publipostage`) en font dans un vrai Chromium, avec les bibliothèques que GFS porte
// (`prototype/vendor`). Né du relevé du 08/12 : un `.doc` glissé tombait sur « format inconnu » parce que la liste des extensions de GFS avait été recopiée à la main, jamais comparée à
// celle que l'app lit vraiment ; nos essais vérifiaient le refus de fichiers faits main. Ici : les fichiers viennent de LibreOffice et de python-docx / openpyxl / python-pptx
// (`formats-reels/`, `fabriquer-les-sources.py`, `fabriquer-les-modeles.sh`) ; les copies renommées (macros `.docm`…, un `.ppt` simulé) sont dites telles, dans le détail de chaque ligne.
// Aucun Grist, aucun Docker : seul Chromium (`node run-formats-reels.mjs`, une minute). Chaque ligne doit tomber dans un de ces cas, sinon l'essai échoue :
//   l'app lit le fichier        → GFS l'accepte (sinon : un TROU de GFS, le défaut du 08/12) ;
//   l'app le refuse « ancien »  → GFS donne sa phrase d'ancien format, avec le bouton ; un ancien nom sur un contenu moderne passe ;
//   personne ne le lit          → GFS dit « format inconnu » (et ne promet donc rien) ;
//   chaque extension que GFS déclare est lue par l'app : une liste plus large que l'app ferait échouer l'import après un « Importé » promis.
// Limites : des fichiers de LibreOffice et de bibliothèques Python, pas de vrai Word, Excel ni PowerPoint de Microsoft (fait 62) ; pas de `.xlsb`.
import { createServer } from 'node:http';
import { readFileSync, readdirSync, existsSync, statSync, mkdtempSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { chromium, say, check } from './lab-common.mjs';
import { importersOf } from '../js/explorer/explorer-drop.js';
import { importFormats } from '../js/files/import-file.js';
import { FILES_APP } from '../js/files/gfs-files.js';
import { LEGACY, legacyOf, legacyRefusal } from '../js/files/legacy-formats.js';
import { createI18n } from '../js/i18n/i18n.js';

const here = dirname(fileURLToPath(import.meta.url));
const PROTO = join(here, '..');
const PP = join(PROTO, 'apps', 'publipostage');
const VENDOR = join(PROTO, 'vendor');
const REAL = join(here, 'formats-reels');
const { t } = createI18n('fr');
// `LAB_MANIFEST` : un autre manifeste (pour vérifier que l'essai échoue sur l'ancienne liste : `git show HEAD:prototype/manifestes/publipostage.json > /tmp/ancien.json`).
const manifest = JSON.parse(readFileSync(process.env.LAB_MANIFEST || join(PROTO, 'manifestes', 'publipostage.json'), 'utf8'));
const entries = importFormats(manifest).map(({ item, type }) => ({ app: manifest.id, valeur: item.valeur, label: item.nom.fr, extensions: item.extensions,
  quiet: item.enCoulisse === true, greyed: false, type: type.valeur }));
entries.push({ app: FILES_APP, valeur: 'pdf', label: 'PDF', extensions: ['.pdf'], greyed: false });
const declared = entries.filter(entry => entry.app !== FILES_APP).flatMap(entry => entry.extensions);

// Les fichiers du dossier de l'essai : les vrais, puis des copies renommées pour ce qu'aucun outil libre ne fabrique (macros, `.ppt`) : { nom: { bytes, note } }.
const disk = mkdtempSync(join(tmpdir(), 'gfs-formats-'));
const corpus = {};
for (const name of readdirSync(REAL)) if (!/\.(py|sh)$/.test(name)) corpus[name] = { path: join(REAL, name), note: '' };
const copyAs = (name, source, note) => { const path = join(disk, name); copyFileSync(join(REAL, source), path); corpus[name] = { path, note }; };
for (const [extension, source] of [['.docm', 'modele.docx'], ['.dotm', 'modele.docx'], ['.xlsm', 'classeur.xlsx'], ['.xltm', 'classeur.xlsx'], ['.pptm', 'presentation.pptx'], ['.potm', 'presentation.pptx'],
  ['.ppsm', 'presentation.pptx'], ['.htm', 'page.html'], ['.xhtml', 'page.html'], ['.markdown', 'notes.md'], ['.mdown', 'notes.md'], ['.mkd', 'notes.md'], ['.txt', 'notes.md']]) {
  copyAs(`copie${extension}`, source, 'copie renommée : pas un vrai fichier de ce type');
}
for (const extension of ['.ppt', '.pps', '.pot']) copyAs(`ancien${extension}`, 'modele.doc', 'simulé : les octets d\'un .doc (même conteneur OLE) sous le nom d\'un ancien PowerPoint');
copyAs('docx-nomme.doc', 'modele.docx', 'un .docx (zip) qui porte l\'extension .doc');
const zipped = join(disk, 'pages.zip');
execFileSync('python3', ['-I', '-c', 'import sys,zipfile; z=zipfile.ZipFile(sys.argv[1],"w"); z.write(sys.argv[2],"index.html"); z.close()', zipped, join(REAL, 'page.html')]);
corpus['pages.zip'] = { path: zipped, note: 'un zip qui contient un index.html' };

// ---- Ce que fait chaque lecteur de Publipostage+, dans un vrai Chromium ---------------------------------------------------------------------------------------------------------
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css' };
const server = createServer((request, response) => {
  const url = new URL(request.url, 'http://x');
  let file = null;
  if (url.pathname === '/h.html') { response.setHeader('content-type', 'text/html'); return response.end('<!doctype html><meta charset=utf-8><body></body>'); }
  if (url.pathname.startsWith('/pp/')) file = join(PP, normalize(url.pathname.slice(4)));
  if (url.pathname.startsWith('/vendor/')) file = join(VENDOR, normalize(url.pathname.slice(8)));
  if (!file || !existsSync(file) || !statSync(file).isFile()) { response.statusCode = 404; return response.end('nf'); }
  response.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
  response.end(readFileSync(file));
}).listen(0, '127.0.0.1');
await new Promise(resolve => server.on('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const version = name => readdirSync(join(VENDOR, name)).sort()[0];
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let reads = {};
try {
  const page = await browser.newPage();
  await page.goto(`${base}/h.html`);
  const load = src => page.evaluate(source => new Promise(resolve => { const s = document.createElement('script'); s.src = source; s.onload = () => resolve('ok'); s.onerror = () => resolve('ERR'); document.head.append(s); }), src);
  // Les scripts de l'app dans l'ordre de son index.html, sans ce qui parle à Grist ou à la page ; `grid-xlsx-import.js` avant `ods-import.js` (le second s'appuie sur le premier).
  const order = [...readFileSync(join(PP, 'index.html'), 'utf8').matchAll(/<script[^>]*src="(js\/[^"?]+)/g)].map(match => match[1])
    .filter(src => !/^js\/(main|gfs-|early-|grist-api|templates|extensions|white-label|perf-trace|open-reads|version|csp-narrow|names-update|schema-)/.test(src));
  const sorted = order.filter(src => src !== 'js/grid-xlsx-import.js');
  sorted.splice(sorted.indexOf('js/ods-import.js'), 0, 'js/grid-xlsx-import.js');
  const scripts = [`/vendor/jszip/${version('jszip')}/dist/jszip.min.js`, `/vendor/exceljs/${version('exceljs')}/dist/exceljs.min.js`, `/vendor/marked/${version('marked')}/marked.min.js`,
    ...sorted.map(src => `/pp/${src}`)];
  const failed = [];
  for (const src of scripts) if ((await load(src)) !== 'ok') failed.push(src);
  const readers = await page.evaluate(() => ['DocxImport', 'OdtImport', 'OdsImport', 'OdpImport', 'GridXlsxImport', 'PptxImport', 'MarkdownImport', 'HtmlImport']
    .filter(name => { try { return (0, eval)(`typeof ${name}`) !== 'object' && (0, eval)(`typeof ${name}`) !== 'function'; } catch { return true; } }));
  // Les scripts qui parlent à Grist ou au courtier ne sont pas chargés : leurs voisins en nomment les globales au chargement (`GfsLink`, `GristAPI`…), sans effet sur les lecteurs.
  check('les bibliothèques et les scripts de lecture de Publipostage+ se chargent (aucun script manquant, les huit lecteurs sont là)', failed.length === 0 && readers.length === 0,
    { echecs: failed.slice(0, 5), lecteursAbsents: readers });
  await page.evaluate(() => { ExportEngines.ensure = async () => {}; });
  for (const [name, { path }] of Object.entries(corpus)) {
    const b64 = readFileSync(path).toString('base64');
    reads[name] = await page.evaluate(async ({ name, b64 }) => {
      const file = new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], name);
      const lower = name.toLowerCase();
      const attempt = async (reader, run) => {
        try { await run(); return { reader, ok: true }; } catch (error) { return { reader, ok: false, code: error && error.code, detail: String((error && error.message) || error).slice(0, 110) }; }
      };
      if (/\.(docx|docm|dotx|dotm|doc|dot)$/.test(lower)) return attempt('DocxImport', () => DocxImport.fromFile(file));
      if (/\.(xlsx|xlsm|xltx|xltm|xls|xlt|xlsb)$/.test(lower)) return attempt('GridXlsxImport', () => GridXlsxImport.openFile(file));
      if (/\.(pptx|ppsx|potx|pptm|potm|ppsm|ppt|pps|pot)$/.test(lower)) return attempt('PptxImport', () => PptxImport.fromFile(file));
      if (/\.(odt|ott|fodt)$/.test(lower)) return attempt('OdtImport', () => OdtImport.fromFile(file));
      if (/\.(ods|ots|fods)$/.test(lower)) return attempt('OdsImport', () => OdsImport.openFile(file));
      if (/\.(odp|otp|fodp)$/.test(lower)) return attempt('OdpImport', () => OdpImport.fromFile(file));
      if (/\.(html|htm|xhtml|zip)$/.test(lower)) return attempt('HtmlImport', () => HtmlImport.fromFile(file));
      if (/\.(md|markdown|mdown|mkd|txt)$/.test(lower)) return attempt('MarkdownImport', async () => { await MarkdownImport.ensureLibLoaded(); return MarkdownImport.fromFile(file); });
      return { reader: '-', ok: null };
    }, { name, b64 }).catch(error => ({ reader: '?', ok: false, detail: `évaluation : ${String(error).slice(0, 100)}` }));
  }
} finally {
  await browser.close();
  server.close();
}

// ---- Ce que décide GFS, puis l'accord des deux ----------------------------------------------------------------------------------------------------------------------------------
const gfsOf = async name => {
  const file = new File([readFileSync(corpus[name].path)], name);
  const found = importersOf(entries, name);
  if (found.length) return { kind: 'accepte', by: found.map(entry => entry.label).join('+') };
  const legacy = legacyOf(name);
  if (!legacy) return { kind: 'refuse' };
  const entry = entries.find(each => each.valeur === legacy.valeur && Array.isArray(each.extensions));
  const refused = await legacyRefusal({ file, entry, legacy }, t);
  return refused && refused.help ? { kind: 'phrase', text: refused.text, button: refused.help.label } : { kind: 'accepte', by: `${entry.label} (nom d'avant, contenu moderne)` };
};
const isOld = read => read.ok === false && (read.code === 'legacy' || read.code === 'oldFormat');
// Les cas qu'on laisse sans déclaration, et pourquoi (une ligne = un fait mesuré et un choix dit, jamais un oubli).
const apart = { 'copie.ppsm': 'PowerPoint avec macros en diaporama : l\'app le lit mais ne le déclare pas (son sélecteur ne l\'offre pas) ; GFS suit les déclarations, à ajouter si l\'app le déclare (08/12)' };
say('| Fichier | GFS | Publipostage+ | Accord |');
const rows = [];
for (const name of Object.keys(corpus).sort()) {
  const gfs = await gfsOf(name);
  const read = reads[name];
  let verdict;
  if (read.ok === true) verdict = gfs.kind === 'accepte' ? 'OK' : apart[name] ? `à part : ${apart[name]}` : 'TROU DE GFS : l\'app le lit, GFS le refuse';
  else if (isOld(read)) verdict = gfs.kind === 'phrase' && gfs.button === 'ex.imp.pickConverted' ? 'OK' : 'IMPASSE : ancien format sans phrase ni bouton';
  else if (read.ok === null) verdict = gfs.kind === 'refuse' || name.endsWith('.pdf') ? 'OK' : 'GFS promet un format que personne ne lit';
  else verdict = `L'APP ÉCHOUE sur un fichier que GFS ${gfs.kind === 'accepte' ? 'accepte' : 'traite'} : ${read.detail}`;
  rows.push({ name, gfs, read, verdict });
  const gfsText = gfs.kind === 'accepte' ? gfs.by : gfs.kind === 'phrase' ? 'ancien format + bouton' : 'refusé';
  const ppText = read.ok === true ? 'lu' : isOld(read) ? 'ancien format (refus voulu)' : read.ok === null ? 'aucun lecteur' : `échec : ${read.detail}`;
  say(`| ${name}${corpus[name].note ? ' *' : ''} | ${gfsText} | ${ppText} | ${verdict} |`);
}
const bad = rows.filter(row => !row.verdict.startsWith('OK') && !row.verdict.startsWith('à part'));
check('chaque fichier tombe dans un cas : lu et accepté, ancien format avec sa phrase et son bouton, ou inconnu des deux', bad.length === 0, bad.map(row => `${row.name} : ${row.verdict}`));

const readOk = name => Boolean(reads[name] && reads[name].ok === true);
const missing = declared.filter(extension => !Object.keys(corpus).some(name => name.toLowerCase().endsWith(extension)));
check('chaque extension que GFS déclare a au moins un fichier d\'essai', missing.length === 0, missing);
const unread = declared.filter(extension => !Object.keys(corpus).filter(name => name.toLowerCase().endsWith(extension)).some(readOk));
check('chaque extension que GFS déclare est lue par l\'app (une liste plus large que l\'app ferait échouer un import annoncé)', unread.length === 0, unread);
const legacyExtensions = LEGACY.flatMap(each => each.extensions);
const legacyMissing = legacyExtensions.filter(extension => !Object.keys(corpus).some(name => name.toLowerCase().endsWith(extension)));
check('chaque ancien format que GFS reconnaît a un fichier d\'essai', legacyMissing.length === 0, legacyMissing);
const legacyReadable = Object.keys(corpus).filter(name => legacyExtensions.some(extension => name.toLowerCase().endsWith(extension)) && name !== 'docx-nomme.doc' && readOk(name));
check('aucune app ne lit un ancien format que GFS dit illisible (sinon la phrase « aucune app ne sait le lire » mentirait)', legacyReadable.length === 0, legacyReadable);
check('un .docx qui porte l\'extension .doc est lu par l\'app et passe chez GFS',
  readOk('docx-nomme.doc') && rows.find(row => row.name === 'docx-nomme.doc').gfs.kind === 'accepte');
