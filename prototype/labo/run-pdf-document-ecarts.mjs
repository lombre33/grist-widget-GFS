// « Ouvrir comme document dans Publipostage+ », lot 3b : l'écart de chaque paragraphe de la première page d'un PDF, entre sa place dans le PDF et sa place dans l'éditeur de la VRAIE
// Publipostage+ (sous-module `prototype/apps/publipostage`) ouverte par GFS dans un VRAI serveur Grist (`bash vrai-serveur.sh`). C'est une mesure, pas un essai : elle dit, pour chaque
// paragraphe retrouvé (les mêmes premiers mots), de combien de points il est plus bas (y) ou plus à droite (x) que dans le PDF, les écarts se comptant depuis le premier paragraphe retrouvé.
// Les PDF sont ceux qu'on donne : de vrais documents du porteur quand il en envoie, ou le corpus d'essai.
//   bash vrai-serveur.sh && LAB_PDFS=/chemin/a.pdf,/chemin/b.pdf REPO_DIR="$(realpath ../..)" node run-pdf-document-ecarts.mjs
// Limites : la première page ; un paragraphe qui change de coupure dans l'app ne se retrouve pas toujours ; le « x » d'un point de liste est celui du marqueur dans le PDF et du texte dans l'app
// (un écart de 7 points qui n'en est pas un).
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { serve } from './lab-server.mjs';
import { chromium, say } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { seedFiles } from './seed.mjs';
import { apply } from './lab-rest.mjs';
import { reloadGfs } from './lab-atelier.mjs';
import { APP, appFrame, shown, itemOf, toExplorer } from './lab-document.mjs';
import { PAGE_PORT, openGfs, importPdf, openRowMenu, waitFor } from './lab-pdf.mjs';
import { pdfjs } from '../test/retext-engine.mjs';
import { openLine } from './lab-gestes.mjs';

const { t } = createI18n('fr');
const ITEM = new RegExp(`^${t('pdoc.menu', { app: APP }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const WORD_STATUS = /Word importé\./;
const files = (process.env.LAB_PDFS || '').split(',').filter(Boolean);
const norm = (s) => s.toLowerCase().replace(/^[•▪◦·\-–\d.)\s\uF000-\uF0FF]+/, '').replace(/[^a-z0-9àâçéèêëîïôûùüÿ]/g, '').slice(0, 14);

async function pdfLines(path) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), verbosity: 0 }).promise;
  const page = await doc.getPage(1);
  const h = page.getViewport({ scale: 1 }).height;
  const content = await page.getTextContent();
  const lines = [];
  content.items.filter((i) => i.str.trim()).forEach((i) => {
    const y = h - i.transform[5];
    const size = Math.hypot(i.transform[2], i.transform[3]);
    const l = lines.find((x) => Math.abs(x.y - y) < 0.2 * size);
    if (l) { l.parts.push([i.transform[4], i.str]); } else lines.push({ y, size, parts: [[i.transform[4], i.str]] });
  });
  lines.forEach((l) => { l.parts.sort((a, b) => a[0] - b[0]); l.text = l.parts.map((p) => p[1]).join(' '); l.key = norm(l.text); l.x = l.parts[0][0]; });
  return lines;
}

function ppBlocks(page) {
  return appFrame(page).evaluate(() => {
    const out = [];
    const pm = document.querySelector('.ProseMirror');
    out.zoom = (4 / 3) * pm.getBoundingClientRect().width / pm.offsetWidth;
    document.querySelectorAll('.ProseMirror p, .ProseMirror h1, .ProseMirror h2, .ProseMirror h3, .ProseMirror h4').forEach((el) => {
      const text = el.textContent.trim();
      if (!text) return;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node && !node.textContent.trim()) node = walker.nextNode();
      if (!node) return;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getClientRects()[0] || range.getBoundingClientRect();
      const px = parseFloat(getComputedStyle(node.parentElement).fontSize);
      const m = /font-size:\s*([\d.]+)pt/.exec(node.parentElement.getAttribute('style') || '') || /font-size:\s*([\d.]+)pt/.exec(el.getAttribute('style') || '');
      out.push({ text, base: box.bottom - 0.212 * px, left: box.left, px, pt: m ? parseFloat(m[1]) : null, cell: Boolean(el.closest('td,th')) });
    });
    return { zoom: out.zoom, list: out };
  });
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'], env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: 'light', acceptDownloads: true });
  run = await openGfs(context, { lang: 'fr', mirrors: true });
  await seedFiles(run.frame, { english: true });
  await apply(run, [['AddTable', 'Publipostage_TableLinks', [{ id: 'TargetTable', type: 'Text' }, { id: 'Mode', type: 'Text' }, { id: 'TargetColumn', type: 'Text' }, { id: 'SourceColumn', type: 'Text' }, { id: 'SourceTable', type: 'Text' }]]]);
  run.frame = await reloadGfs(run);
  const { page } = run;
  for (const path of files) {
    const name = path.split('/').pop();
    const frame = run.frame;
    await importPdf(page, frame, { name, mimeType: 'application/pdf', buffer: readFileSync(path) });
    if (await frame.locator('.mod.ask').waitFor({ timeout: 6000 }).then(() => true, () => false)) await frame.locator('[data-fk="ask-yes"]').click().catch(() => {});
    await waitFor(page, `${name} listé`, async () => (await frame.locator('.ls-row:not(.folder) .nm .t').allTextContents()).includes(name));
    await openRowMenu(frame, name);
    await openLine(frame, 'more');
    await itemOf(frame, ITEM).click();
    const base = name.replace(/\.pdf$/, '');
    await waitFor(page, `l'app montre ${name}`, async () => { const seen = await shown(page); return Boolean(seen) && WORD_STATUS.test(seen.status) && seen.name === base; }, 150000);
    await page.waitForTimeout(800);
    const got = await ppBlocks(page);
    const pp = got.list;
    const pl = await pdfLines(path);
    const zoom = got.zoom;
    const used = new Set();
    const rows = [];
    pp.forEach((b) => {
      const key = norm(b.text);
      const hit = pl.findIndex((l, i) => !used.has(i) && l.key === key);
      if (hit < 0 || !key) return;
      used.add(hit);
      rows.push({ text: b.text.slice(0, 28), pdf: pl[hit].y, pp: b.base / zoom, cell: b.cell, ppx: b.left / zoom, pdfx: pl[hit].x });
    });
    const ref = rows[0];
    const dev = rows.map((r) => ({ ...r, err: (r.pp - ref.pp) - (r.pdf - ref.pdf), dx: (r.ppx - ref.ppx) - (r.pdfx - ref.pdfx) }));
    const abs = dev.map((d) => Math.abs(d.err));
    say(`${name} : ${dev.length}/${pp.length} paragraphes appariés (${pl.length} lignes PDF) ; zoom ${zoom.toFixed(3)} ; erreur max ${Math.max(...abs).toFixed(1)} pt, moyenne ${(abs.reduce((a, b) => a + b, 0) / abs.length).toFixed(2)} pt`);
    say(dev.map((d) => `${d.err >= 0 ? '+' : ''}${d.err.toFixed(1)} / x ${d.dx >= 0 ? '+' : ''}${d.dx.toFixed(1)} ${d.cell ? '[case] ' : ''}${d.text}`).join('\n'));
    await toExplorer(run);
  }
} finally {
  await browser.close();
  pages.close();
}
