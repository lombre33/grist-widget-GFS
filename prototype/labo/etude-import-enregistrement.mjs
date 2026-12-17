// Étude (11/12, « plus d'une minute pour importer un word » et « 7 fichiers à supprimer + un import, c'est super long », faits vérifiés 311) : où passent les secondes d'un import en coulisse et d'une
// suppression en lot quand le document porte déjà beaucoup de modèles. Un OUTIL D'ÉTUDE, pas un essai : il ne dit pas « OK » ; il mesure et rend les durées et les échanges avec Grist (appels, Mo, par
// méthode et par table : le widget passe par le websocket de la page de Grist). Il faut un serveur sur 8485 derrière le relais (voir `LISEZ-MOI.md`) ; `REPO_DIR=… node etude-import-enregistrement.mjs`.
//   LAB_FILES        chemins de Word séparés par des virgules, déposés l'un après l'autre (la durée de chaque étape de la liste d'import est dite ; pour le dernier, la chronologie des requêtes) ;
//   LAB_RELOAD_BEFORE=<rang>  recharge GFS avant ce fichier (rang à partir de 0) : l'app repart à froid ;
//   LAB_DELETE=«a,b,c»  les noms à supprimer (choisis à la souris : un clic, puis Maj+flèche), LAB_DELETE_DURING=<rang> pendant l'import de ce fichier, sinon après tous les imports ;
//   LAB_PRE_DELETE=<nom>  supprime d'abord ce modèle après le deuxième import : la table de la corbeille existe (le cas de la personne qui a déjà supprimé quelque chose) ;
//   LAB_ONEWAY=<ms>   le retard du relais, par sens (60 par défaut). Mesuré le 11/12 (fichiers de 1,6 Mo, neuf modèles, table de 17 Mo) : sept suppressions, 27 s et 190 Mo avant, 8,5 s et 31 Mo après.
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, fileDrop } from './lab-common.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { seedFiles } from './seed.mjs';
import { PAGE_PORT, openGfs, rowOf } from './lab-pdf.mjs';
import { centerOf } from './lab-common.mjs';
import { startRelay } from './lab-relais.mjs';

const files = (process.env.LAB_FILES || '').split(',').filter(Boolean);
const oneWay = Number(process.env.LAB_ONEWAY || 60);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const relay = await startRelay({ port: 8484, upstream: 8485, oneWayMs: oneWay });
const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: 'light' });
  await context.addInitScript(() => {
    if (window.top !== window) return;
    document.addEventListener('DOMContentLoaded', () => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('.test-notifier-toast-wrapper { display: none !important; }');
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    });
  });
  // Les échanges de la page de Grist avec son serveur (le widget passe par elle) : appels et poids, par méthode et par table.
  await context.addInitScript(() => {
    if (window.top !== window) return;
    const Orig = window.WebSocket;
    window.__ws = { calls: [], pending: new Map() };
    const nameOf = m => {
      const a = m.args || [];
      if (m.method === 'applyUserActions' && Array.isArray(a[1])) return `applyUserActions[${[...new Set(a[1].map(x => `${x[0]}:${x[1]}`))].join(',')}]`;
      return typeof a[1] === 'string' ? `${m.method}:${a[1]}` : m.method;
    };
    window.WebSocket = function (...args) {
      const ws = new Orig(...args);
      const send = ws.send.bind(ws);
      ws.send = data => {
        try { const m = JSON.parse(data); if (m && m.reqId !== undefined) window.__ws.pending.set(m.reqId, { name: nameOf(m), out: String(data).length, t: Date.now() }); } catch (e) { /* pas du JSON */ }
        return send(data);
      };
      ws.addEventListener('message', event => {
        try {
          const m = JSON.parse(event.data);
          if (m && m.reqId !== undefined && window.__ws.pending.has(m.reqId)) {
            const p = window.__ws.pending.get(m.reqId); p.inn = String(event.data).length; p.end = Date.now(); window.__ws.calls.push(p); window.__ws.pending.delete(m.reqId);
          }
        } catch (e) { /* pas du JSON */ }
      });
      return ws;
    };
    window.WebSocket.prototype = Orig.prototype;
    for (const key of ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED']) window.WebSocket[key] = Orig[key];
  });
  const lab = await openGfs(context, { lang: 'fr', mirrors: true });
  const { page } = lab;
  await seedFiles(lab.frame, { english: true });
  await page.reload();
  lab.frame = await gfsFrame(page);
  let { frame } = lab;
  await frame.locator('.ls-row').first().waitFor();
  await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready' && document.body.dataset.gfsFirstRun === 'done', null, { timeout: 60000 }).catch(() => {});
  if (await frame.locator('.mod-scrim').count()) { await page.keyboard.press('Escape'); await frame.locator('.mod-scrim').waitFor({ state: 'detached' }).catch(() => {}); }
  const dropper = fileDrop(page);
  let target = await centerOf(rowOf(frame, 'Quittance de loyer'));
  const drop = async paths => { await dropper.hover(paths, target, { from: { x: target.x, y: target.y - 60 } }); await dropper.drop(paths, target); };
  const peek = () => frame.locator('.imp-row').first().evaluate(row => ({ state: row.dataset.state, step: row.querySelector('.imp-step') ? row.querySelector('.imp-step').textContent : '' })).catch(() => null);

  let log = [];
  const traces = [];
  page.on('console', message => { const text = message.text(); if (text.startsWith('TRACE')) traces.push([Date.now() - origin, text.slice(6)]); });
  const reloadBefore = Number(process.env.LAB_RELOAD_BEFORE || -1); // le rang (à partir de 0) du fichier avant lequel GFS est rechargé : l'app repart à froid
  let origin = 0;
  const pending = new Map();
  const short = url => url.replace(/^https?:\/\/[^/]+/, '').replace(/\/docs\/[A-Za-z0-9]+/, '/docs/ID').replace(/\?.*$/, m => '?…').slice(0, 90);
  page.on('request', request => { if (/\/api\/docs\//.test(request.url())) pending.set(request, { start: Date.now() - origin, method: request.method(), url: short(request.url()), out: (request.postData() || '').length }); });
  page.on('requestfinished', async request => {
    const entry = pending.get(request); if (!entry) return;
    let size = 0; try { size = (await (await request.response()).body()).length; } catch { /* déjà libérée */ }
    log.push({ ...entry, end: Date.now() - origin, size, status: (await request.response())?.status() });
    pending.delete(request);
  });

  const wsReset = () => page.evaluate(() => { window.__ws.calls.length = 0; });
  const wsSummary = async label => {
    const calls = await page.evaluate(() => window.__ws.calls);
    const by = new Map();
    for (const c of calls) {
      const e = by.get(c.name) || { n: 0, inn: 0, out: 0 };
      e.n++; e.inn += c.inn || 0; e.out += c.out || 0; by.set(c.name, e);
    }
    const mo = n => (n / 1048576).toFixed(1);
    const total = [...by.values()].reduce((t, e) => ({ n: t.n + e.n, inn: t.inn + e.inn, out: t.out + e.out }), { n: 0, inn: 0, out: 0 });
    say(`   [${label}] échanges avec Grist : ${total.n} appels, ${mo(total.inn)} Mo reçus, ${mo(total.out)} Mo envoyés`);
    for (const [name, e] of [...by].sort((a, b) => b[1].inn + b[1].out - a[1].inn - a[1].out).slice(0, 8)) say(`      ${String(e.n).padStart(3)} × ${name.slice(0, 90)}  reçu ${mo(e.inn)} Mo, envoyé ${mo(e.out)} Mo`);
  };
  const deleteNames = (process.env.LAB_DELETE || '').split(',').filter(Boolean);
  const deleteAfter = Number(process.env.LAB_DELETE_DURING || -1); // le rang du fichier pendant l'import duquel on supprime (-1 : après tous les imports)
  const removeThem = async (label, names = deleteNames) => {
    const first = rowOf(frame, names[0]);
    await first.waitFor({ timeout: 15000 });
    await first.scrollIntoViewIfNeeded().catch(() => {});
    await sleep(1500);
    for (let attempt = 0; attempt < 4; attempt++) {
      const a = await centerOf(first.locator('.nm .t').first()); await page.mouse.click(a.x - 20, a.y);
      await sleep(400);
      if (await frame.locator('.ls-row.selected, .ls-row[aria-selected="true"]').count()) break;
    }
    for (const name of names.slice(1)) { await page.keyboard.press('Shift+ArrowDown'); await sleep(60); }
    say(`   lignes choisies : ${await frame.locator('.ls-row.selected, .ls-row[aria-selected="true"]').count()}`);
    await wsReset();
    const begun = Date.now();
    await page.keyboard.press('Delete');
    await sleep(2500);
    await (await frame.frameElement()).screenshot({ path: `/tmp/etude-import/del-${label.replace(/\W+/g, '-')}.png` });
    const gone = async () => { for (const name of names) if (await rowOf(frame, name).count()) return false; return true; };
    let disappeared = null;
    for (;;) {
      if (disappeared === null && await gone()) { disappeared = Date.now() - begun; say(`   ${label} : les ${names.length} lignes ont disparu de la liste après ${(disappeared / 1000).toFixed(1)} s`); }
      if (await frame.locator('[data-fk="ask-yes"]').count()) { say('   (une fenêtre demande l\'accord : « oui »)'); await frame.locator('[data-fk="ask-yes"]').first().click().catch(() => {}); }
      if (Date.now() - begun > 120000) break;
      await sleep(100);
      netBusy = await page.evaluate(() => {
        const ws = window.__ws; const last = ws.calls.reduce((m, c) => Math.max(m, c.end || 0), 0);
        return ws.pending.size > 0 || Date.now() - last < 2500;
      }).catch(() => true);
      // la fin : la file des écritures est vide quand « Supprimé » est dit ; on se contente d'attendre la fin des échanges avec Grist
      if (disappeared !== null && Date.now() - begun - disappeared > 3000 && !pendingNet()) break;
    }
    say(`   ${label} : suppression finie après ${((Date.now() - begun) / 1000).toFixed(1)} s`);
    await wsSummary(label);
    return Date.now() - begun;
  };
  let lastTraceAt = Date.now();
  let netBusy = true;
  const pendingNet = () => netBusy;
  page.on('console', message => { if (message.text().startsWith('TRACE')) lastTraceAt = Date.now(); });
  for (let index = 0; index < files.length; index++) {
    const path = files[index];
    if (index === reloadBefore) {
      await page.reload();
      lab.frame = await gfsFrame(page);
      await lab.frame.locator('.ls-row').first().waitFor();
      await lab.frame.waitForFunction(() => document.body?.dataset.gfs === 'ready', null, { timeout: 60000 }).catch(() => {});
      frame = lab.frame;
      if (await frame.locator('.mod-scrim').count()) { await page.keyboard.press('Escape'); await sleep(500); }
      target = await centerOf(rowOf(frame, 'Quittance de loyer'));
      await sleep(1500);
    }
    log = []; traces.length = 0; origin = Date.now();
    await drop([path]);
    await frame.locator('.imp-row').first().waitFor({ timeout: 15000 });
    let deleting = null;
    if (process.env.LAB_PRE_DELETE && index === 0) { /* fait après le premier import */ }
    if (deleteNames.length && index === deleteAfter) deleting = removeThem(`pendant l'import #${index + 1}`);
    const steps = []; let last = '';
    for (;;) {
      const row = await peek();
      if (row) {
        const label = row.state === 'sending' ? row.step : `${row.state}:${row.step}`;
        if (label !== last) { steps.push([label, Date.now() - origin]); last = label; }
        if (row.state !== 'sending' && row.state !== 'waiting') break;
      }
      if (await frame.locator('[data-fk="ask-yes"]').count()) await frame.locator('[data-fk="ask-yes"]').first().click().catch(() => {});
      if (Date.now() - origin > 280000) { steps.push(['ABANDON', Date.now() - origin]); break; }
      await sleep(80);
    }
    const spans = steps.map(([label, at], i) => `${label} ${((((steps[i + 1] || [0, Date.now() - origin])[1]) - at) / 1000).toFixed(1)} s`);
    say(`#${index + 1} ${path.split('/').pop()} : ${((Date.now() - origin) / 1000).toFixed(1)} s — ${spans.join(' | ')}`);
    if (index === files.length - 1 || process.env.LAB_TIMELINE === 'all') {
      const sorted = log.sort((a, b) => a.start - b.start);
      for (const e of sorted) if (e.end - e.start >= 150 || e.out > 100000 || e.size > 100000) say(`   ${String(e.start).padStart(6)}→${String(e.end).padStart(6)} ms  ${e.method} ${e.url}  out=${(e.out / 1024).toFixed(0)}Ko in=${(e.size / 1024).toFixed(0)}Ko ${e.status}`);
      say(`   (${sorted.length} requêtes vers Grist, ${(sorted.reduce((s, e) => s + e.size, 0) / 1048576).toFixed(1)} Mo reçus, ${(sorted.reduce((s, e) => s + e.out, 0) / 1048576).toFixed(1)} Mo envoyés)`);
      for (const [at, text] of traces) say(`   TRACE ${String(at).padStart(6)} ms  ${text}`);
      say(`   étapes : ${JSON.stringify(steps)}`);
    }
    if (deleting) await deleting;
    if (process.env.LAB_PRE_DELETE && index === 1) { log = []; await removeThem('préparation de la corbeille', [process.env.LAB_PRE_DELETE]); }
    await frame.locator('[data-fk="import-close"]').click().catch(() => {});
    await sleep(500);
  }
  if (deleteNames.length && deleteAfter < 0) { log = []; traces.length = 0; origin = Date.now(); await removeThem('sans import'); for (const [at, text] of traces) say(`   TRACE ${String(at).padStart(6)} ms  ${text}`); }
} catch (error) {
  say('ERREUR', String(error && error.stack || error).slice(0, 900));
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
  await relay.close();
  process.exit(process.exitCode || 0);
}
