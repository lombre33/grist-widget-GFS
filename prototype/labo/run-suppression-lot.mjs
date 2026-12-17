// Supprimer plusieurs fichiers d'une app d'un coup (demande du porteur du 11/12 : « 7 fichiers à supprimer + un import et ça ne semble pas vraiment avancer, c'est super long ; surtout les
// suppressions, ça devrait aller vite non ? » ; js/files/trash.js `moveMany`, js/files/app-files.js `trashMany`, faits vérifiés 311). Joué dans un VRAI serveur Grist avec la vraie Publipostage+,
// à 700 × 400, à la vraie souris et au vrai clavier. Il faut un serveur sur 8485 DERRIÈRE le relais de ce labo (lab-relais.mjs) :
//   GRIST_PORT=8485 GRIST_DOCKER_ARGS="-e APP_HOME_URL=http://127.0.0.1:8484" bash vrai-serveur.sh && bash build-mirror.sh && REPO_DIR="$(realpath ../..)" node run-suppression-lot.mjs
//   (LAB_LANG=fr|en, LAB_SCHEME=light|dark ; LAB_UPSTREAM_PORT pour un autre port que 8485)
//   1. Six modèles Word importés par la vraie app ; Suppr sur quatre d'entre eux, la table de la corbeille à créer : la personne est interrogée UNE fois, les quatre partent de la liste, la phrase les
//      compte, `GFS_Trash` les porte tous les quatre (contenu compris), la table de l'app garde les deux autres ; UN Ctrl+Z les rend tous (à leur numéro), UN Ctrl+Y les remet.
//   2. La corbeille existe : Suppr sur quatre autres modèles échange avec Grist UN lot d'écriture, sans relire la corbeille ni la table de l'app fichier par fichier (avant : deux lectures de la
//      table de l'app, une de la corbeille et une relecture de la liste par fichier) ; un Ctrl+Z les rend ; le panneau tient dans 700 × 400 ; la console de GFS reste muette.
import { mkdtempSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check, fileDrop, centerOf, SHOTS } from './lab-common.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { seedFiles } from './seed.mjs';
import { PAGE_PORT, openGfs, rowOf } from './lab-pdf.mjs';
import { startRelay } from './lab-relais.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const run = `suppression-lot-${lang}-${scheme}`;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const NAMES = ['Zlot 1', 'Zlot 2', 'Zlot 3', 'Zlot 4', 'Zlot 5', 'Zlot 6'];
const disk = mkdtempSync(join(tmpdir(), 'gfs-suppression-lot-'));
const wordPath = join(dirname(fileURLToPath(import.meta.url)), 'formats-reels', 'modele.docx');
const paths = NAMES.map(name => { const path = join(disk, `${name}.docx`); copyFileSync(wordPath, path); return path; });

const relay = await startRelay({ port: 8484, upstream: Number(process.env.LAB_UPSTREAM_PORT || 8485), oneWayMs: 20 });
const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  await context.addInitScript(() => {
    if (window.top !== window) return;
    // Le Grist du labo pose en bas à droite une alerte « Unexpected error » (la liste des widgets de GitHub est injoignable d'ici) qui recouvre l'explorateur : on la cache.
    document.addEventListener('DOMContentLoaded', () => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('.test-notifier-toast-wrapper { display: none !important; }');
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    });
    // Les échanges de la page de Grist avec son serveur (le widget passe par elle) : une ligne par appel, avec le nom de la méthode, de la table et le poids.
    const Orig = window.WebSocket;
    window.__ws = { calls: [], pending: new Map() };
    const nameOf = message => {
      const args = message.args || [];
      if (message.method === 'applyUserActions' && Array.isArray(args[1])) return `applyUserActions[${[...new Set(args[1].map(action => `${action[0]}:${action[1]}`))].join(',')}]`;
      return typeof args[1] === 'string' ? `${message.method}:${args[1]}` : message.method;
    };
    window.WebSocket = function (...args) {
      const socket = new Orig(...args);
      const send = socket.send.bind(socket);
      socket.send = data => {
        try { const message = JSON.parse(data); if (message && message.reqId !== undefined) window.__ws.pending.set(message.reqId, { name: nameOf(message), out: String(data).length }); } catch (error) { /* pas du JSON */ }
        return send(data);
      };
      socket.addEventListener('message', event => {
        try {
          const message = JSON.parse(event.data);
          if (message && message.reqId !== undefined && window.__ws.pending.has(message.reqId)) {
            const call = window.__ws.pending.get(message.reqId);
            call.inn = String(event.data).length;
            call.end = Date.now();
            window.__ws.calls.push(call);
            window.__ws.pending.delete(message.reqId);
          }
        } catch (error) { /* pas du JSON */ }
      });
      return socket;
    };
    window.WebSocket.prototype = Orig.prototype;
    for (const key of ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED']) window.WebSocket[key] = Orig[key];
  });
  const lab = await openGfs(context, { lang, mirrors: true });
  const { page } = lab;
  await seedFiles(lab.frame, { english: true });
  await page.reload();
  lab.frame = await gfsFrame(page);
  const { frame } = lab;
  await frame.locator('.ls-row').first().waitFor();
  await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready' && document.body.dataset.gfsFirstRun === 'done', null, { timeout: 60000 }).catch(() => {});
  if (await frame.locator('.mod-scrim').count()) { await page.keyboard.press('Escape'); await frame.locator('.mod-scrim').waitFor({ state: 'detached' }).catch(() => {}); }
  const warnings = [];
  page.on('console', message => { if (['warning', 'error'].includes(message.type()) && message.text().startsWith('GFS')) warnings.push(message.text()); });
  const dropper = fileDrop(page);
  const target = await centerOf(rowOf(frame, 'Quittance de loyer'));
  const drop = async list => { await dropper.hover(list, target, { from: { x: target.x, y: target.y - 60 } }); await dropper.drop(list, target); };
  const shot = async name => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${run}-${name}.png`) });
  const toast = frame.locator('#toast');
  const names = () => frame.locator('.ls-row:not(.folder) .nm .t').allInnerTexts();
  const mine = async () => (await names()).filter(name => NAMES.includes(name)).sort();
  const chosen = () => frame.locator('.ls-row[aria-selected="true"] .nm .t').allInnerTexts();
  const table = tableId => frame.evaluate(async id => {
    if (!(await grist.docApi.listTables()).includes(id)) return null;
    const data = await grist.docApi.fetchTable(id);
    return data.id.map((rowId, i) => ({ id: rowId, Name: data.Name ? data.Name[i] : data.Nom ? data.Nom[i] : '' }));
  }, tableId);
  const settle = async () => {
    for (let i = 0; i < 150; i++) {
      await sleep(200);
      const quiet = await page.evaluate(() => {
        const ws = window.__ws;
        return ws.pending.size === 0 && Date.now() - ws.calls.reduce((latest, call) => Math.max(latest, call.end || 0), 0) > 1500;
      });
      if (quiet) return;
    }
  };
  const calls = () => page.evaluate(() => window.__ws.calls.map(call => call.name));
  const until = async (probe, ms = 30000) => { for (let i = 0; i < ms / 200; i++) { if (await probe().catch(() => false)) return true; await sleep(200); } return false; };
  const count = (list, text) => list.filter(name => name === text || name.startsWith(text)).length;
  const agree = async () => {
    const asked = await frame.locator('[data-fk="ask-yes"]').waitFor({ state: 'visible', timeout: 4000 }).then(() => true, () => false);
    if (asked) await frame.locator('[data-fk="ask-yes"]').click();
    return asked;
  };
  // Choisit les lignes `from`… à la vraie souris (un clic, puis Maj+flèche pour chaque ligne de plus).
  const choose = async (first, more) => {
    await rowOf(frame, first).scrollIntoViewIfNeeded().catch(() => {});
    await sleep(300);
    for (let attempt = 0; attempt < 4; attempt++) {
      const at = await centerOf(rowOf(frame, first).locator('.nm .t').first());
      await page.mouse.click(at.x - 20, at.y);
      await sleep(300);
      if ((await chosen()).length) break;
    }
    for (let i = 0; i < more; i++) { await page.keyboard.press('Shift+ArrowDown'); await sleep(60); }
  };
  const peek = () => frame.locator('.imp-row').first().evaluate(row => row.dataset.state).catch(() => null);

  say('--- 1. six modèles Word importés par la vraie Publipostage+ ---');
  for (const path of paths) {
    await drop([path]);
    await frame.locator('.imp-row').first().waitFor({ timeout: 15000 });
    for (let i = 0; i < 800; i++) {
      if (await frame.locator('[data-fk="ask-yes"]').count()) await frame.locator('[data-fk="ask-yes"]').first().click().catch(() => {});
      const state = await peek();
      if (state && state !== 'sending' && state !== 'waiting') break;
      await sleep(100);
    }
    await frame.locator('[data-fk="import-close"]').click().catch(() => {});
    await sleep(300);
  }
  await settle();
  check('les six modèles sont dans la liste', JSON.stringify(await mine()) === JSON.stringify(NAMES), await mine());
  const stored = async () => ((await table('Publipostage_Templates')) || []).filter(each => NAMES.includes(each.Name)).map(each => each.Name).sort();
  check('et dans la table de l\'app', JSON.stringify(await stored()) === JSON.stringify(NAMES), await stored());

  say('--- 2. Suppr sur quatre modèles : la corbeille n\'existe pas encore (la personne est interrogée une fois) ---');
  await choose('Zlot 1', 3);
  check('quatre lignes sont choisies, les quatre premières', JSON.stringify((await chosen()).sort()) === JSON.stringify(NAMES.slice(0, 4)), await chosen());
  await page.keyboard.press('Delete');
  const asked = await agree();
  check('la table de la corbeille est demandée une seule fois', asked === true);
  for (let i = 0; i < 150 && (await mine()).length > 2; i++) await sleep(100);
  check('les quatre modèles sont partis de la liste', JSON.stringify(await mine()) === JSON.stringify(NAMES.slice(4)), await mine());
  await settle();
  const sentence = (await toast.innerText().catch(() => '')).trim();
  check('la phrase compte les quatre', sentence === t('multi.trashed', { n: 4 }), sentence);
  const bin = async () => ((await table('GFS_Trash')) || []).map(each => each.Name).sort();
  const weighty = async () => frame.evaluate(async () => { const data = await grist.docApi.fetchTable('GFS_Trash'); return data.Snapshot.map(each => String(each).length > 1000); });
  check('la corbeille porte les quatre, avec leur contenu', JSON.stringify(await bin()) === JSON.stringify(NAMES.slice(0, 4)) && (await weighty()).every(Boolean), await bin());
  check('la table de l\'app garde les deux autres', JSON.stringify(await stored()) === JSON.stringify(NAMES.slice(4)), await stored());
  await shot('1-apres-suppr');
  await page.keyboard.press('Control+z');
  await until(async () => (await mine()).length === 6 && (await bin()).length === 0);
  await settle();
  check('UN Ctrl+Z rend les quatre', JSON.stringify(await mine()) === JSON.stringify(NAMES) && JSON.stringify(await stored()) === JSON.stringify(NAMES) && (await bin()).length === 0,
    { liste: await mine(), corbeille: await bin() });
  await page.keyboard.press('Control+y');
  await until(async () => (await bin()).length === 4 && (await mine()).length === 2);
  await settle();
  await sleep(1000); // le rétablissement finit de relire la liste avant qu'un autre Ctrl+Z soit pris en compte
  check('UN Ctrl+Y les remet à la corbeille', JSON.stringify(await bin()) === JSON.stringify(NAMES.slice(0, 4)) && JSON.stringify(await stored()) === JSON.stringify(NAMES.slice(4)), await bin());
  await page.keyboard.press('Control+z');
  await until(async () => (await mine()).length === 6 && (await bin()).length === 0);
  await settle();

  say('--- 3. la corbeille existe : quatre autres modèles partent en UN lot, sans relire la corbeille ---');
  await page.evaluate(() => { window.__ws.calls.length = 0; });
  await choose('Zlot 2', 3);
  check('quatre lignes sont choisies', JSON.stringify((await chosen()).sort()) === JSON.stringify(NAMES.slice(1, 5)), await chosen());
  await page.keyboard.press('Delete');
  for (let i = 0; i < 150 && (await mine()).length > 2; i++) await sleep(100);
  await settle();
  const seen = await calls();
  say('   échanges :', JSON.stringify(seen.reduce((total, name) => ({ ...total, [name]: (total[name] || 0) + 1 }), {})));
  check('un seul lot d\'écriture pour les quatre fichiers', count(seen, 'applyUserActions[AddRecord:GFS_Trash') === 1, seen.filter(name => name.startsWith('applyUserActions')));
  // Les relectures de la liste (une par geste : elle relit les tables des apps et la corbeille, petites ici) comptent aussi : le nombre ne doit pas suivre celui des fichiers. Avant : une
  // relecture de la liste, deux lectures de la table de l'app et une de la corbeille PAR fichier (quatre fichiers : douze lectures de la table de l'app, huit de la corbeille).
  check('la corbeille n\'est pas relue fichier par fichier (avant : huit lectures pour quatre fichiers)', count(seen, 'fetchTable:GFS_Trash') <= 2, count(seen, 'fetchTable:GFS_Trash'));
  check('la table de l\'app n\'est pas relue fichier par fichier (avant : douze lectures pour quatre fichiers)', count(seen, 'fetchTable:Publipostage_Templates') <= 4, count(seen, 'fetchTable:Publipostage_Templates'));
  const second = (await toast.innerText().catch(() => '')).trim();
  check('la phrase compte les quatre', second === t('multi.trashed', { n: 4 }), second);
  check('la corbeille porte les quatre', JSON.stringify(await bin()) === JSON.stringify(NAMES.slice(1, 5)), await bin());
  const panel = await frame.locator('.ex').evaluate(node => { const box = node.getBoundingClientRect(); return { fits: box.right <= window.innerWidth && box.bottom <= window.innerHeight, viewport: [window.innerWidth, window.innerHeight] }; });
  check('l\'explorateur tient dans 700 × 400', panel.fits && panel.viewport[0] <= 700 && panel.viewport[1] <= 400, panel);
  await shot('2-lot-suivant');
  await page.keyboard.press('Control+z');
  await until(async () => (await mine()).length === 6);
  await settle();
  check('UN Ctrl+Z rend les quatre derniers', (await mine()).length === 6 && (await stored()).length === 6, { liste: await mine(), table: await stored() });

  const appRead = problem => /\/sql\?q=SELECT.*Failed to load resource: net::ERR_FAILED/.test(problem);
  const unexpected = lab.problems.filter(problem => !lab.allow.some(known => known.test(problem)) && !appRead(problem) && !problem.includes('/prototype/apps/'));
  check('rien dans la console de GFS (avertissements, erreurs, violations de politique), hors ce que Grist et la copie de l\'app disent', unexpected.length === 0 && warnings.length === 0, [...unexpected, ...warnings].slice(0, 3));
} catch (error) {
  say('ERREUR', String(error && error.stack || error).slice(0, 900));
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
  await relay.close();
  process.exit(process.exitCode || 0);
}
