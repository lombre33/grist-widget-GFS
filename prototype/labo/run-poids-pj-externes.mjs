// La ligne « Pièces jointes » de la fenêtre « Poids du document » quand le Grist range ses pièces jointes HORS du fichier (retour du porteur, 10/12 : sur la DINUM la ligne disait « 0 o · comptées par Grist : — »
// alors que la liste disait « Avec les pièces jointes du document : 238,9 Mo »). Jouée dans un VRAI serveur Grist 1.7.19 lancé avec un stockage externe (le mode d'essai du serveur : un dossier du
// disque), à 700 × 400, à la vraie souris :
//   bash vrai-serveur.sh avec GRIST_DOCKER_ARGS="-e GRIST_EXTERNAL_ATTACHMENTS_MODE=test"   (puis : REPO_DIR="$(realpath ../..)" node run-poids-pj-externes.mjs ; LAB_LANG=fr|en, LAB_SCHEME=light|dark)
// Le document porte des pièces jointes (dont une envoyée deux fois), toutes passées dans le stockage externe : la base n'en garde plus le contenu (`SQL.stored` = 0). Trois passes, chacune la fenêtre ouverte à la souris :
//   1. rien ne bloque : la base dit le poids compté par Grist (`SQL.counted`) et 0 o dans le fichier ;
//   2. le pare-feu de la DINUM refuse `SQL.counted` (sonde du porteur du 25/11) : le poids vient de la table des pièces jointes, lue par l'API des widgets, comme le chiffre de la liste ;
//   3. la case « + pièces jointes » décochée, le pare-feu toujours là : la fenêtre lit la table à part, la ligne dit le même poids.
// (La table des pièces jointes illisible ET `SQL.counted` refusée : la ligne dit « — », essai Node `test/explorer-pj.test.mjs` et `test/weight-window.test.mjs`.)
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { formatBytes } from '../js/weight/weight.js';
import { PAGE_PORT, contrastProblems, openGfs, shot } from './lab-pdf.mjs';
import { apply, noise, reopened, sql, upload } from './lab-poids.mjs';
import { install } from './lab-sql.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const locale = lang === 'en' ? 'en-GB' : 'fr-FR';
const show = bytes => formatBytes(bytes, locale, t);
const FIREWALL = /SUM\(len\)/i; // `SQL.counted` : la sous-requête dérivée que le pare-feu de la DINUM refuse
let firewall = false;

async function seed(run) {
  await apply(run, [['AddTable', 'Petits', [{ id: 'Nom', type: 'Text' }]]]);
  await apply(run, [['BulkAddRecord', 'Petits', Array.from({ length: 200 }, () => null), { Nom: Array.from({ length: 200 }, (unused, i) => `Nom ${i}`) }]]);
  const sent = await upload(run, [{ name: 'a.jpg', type: 'image/jpeg', buffer: noise(2_000_000, 21) }, { name: 'b.jpg', type: 'image/jpeg', buffer: noise(3_500_000, 22) },
    { name: 'a-bis.jpg', type: 'image/jpeg', buffer: noise(2_000_000, 21) }]);
  say('  pièces envoyées :', sent);
  const setStore = await run.page.evaluate(async id => (await fetch(`/api/docs/${id}/attachments/store`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, body: JSON.stringify({ type: 'external' }) })).status, run.docId);
  const moved = await run.page.evaluate(async id => (await fetch(`/api/docs/${id}/attachments/transferAll`, { method: 'POST', headers: { 'X-Requested-With': 'XMLHttpRequest' } })).status, run.docId);
  check('le document range ses pièces jointes hors du fichier (stockage externe du serveur d\'essai)', setStore === 200 && moved === 200, { setStore, moved });
  for (let i = 0; i < 60; i++) {
    const status = await run.page.evaluate(async id => (await (await fetch(`/api/docs/${id}/attachments/transferStatus`)).json()), run.docId);
    if (status.status.pendingTransferCount === 0 && !status.status.isRunning) { say('  transfert fini :', status.locationSummary); return; }
    await run.page.waitForTimeout(500);
  }
  throw new Error('Le transfert des pièces jointes ne finit pas.');
}

// Ce que le serveur dit, lu à part par la session de la page de Grist : le fichier, ce que le fichier garde des pièces, et ce que `_grist_Attachments` en compte.
async function expected(run) {
  const one = async statement => Number((await sql(run, statement))[0].octets);
  const meta = await run.page.evaluate(async id => (await (await fetch(`/api/docs/${id}/tables/_grist_Attachments/records`)).json()).records.map(record => record.fields), run.docId);
  const bySum = new Map();
  for (const row of meta.filter(each => !each.timeDeleted)) bySum.set(row.fileIdent, Math.max(bySum.get(row.fileIdent) || 0, row.fileSize));
  return { file: await one('SELECT page_count * page_size AS octets FROM pragma_page_count(), pragma_page_size()'), stored: await one('SELECT COALESCE(SUM(LENGTH(data)), 0) AS octets FROM _gristsys_Files'),
    counted: await one("SELECT COALESCE(SUM(len), 0) AS octets FROM (SELECT COALESCE(MAX(meta.fileSize), 0) * (files.storageId IS NOT NULL) + COALESCE(MAX(LENGTH(files.data)), 0) * (files.storageId IS NULL) AS len FROM _gristsys_Files AS files JOIN _grist_Attachments AS meta ON meta.fileIdent = files.ident WHERE meta.timeDeleted IS NULL GROUP BY meta.fileIdent)"),
    byRows: [...bySum.values()].reduce((a, b) => a + b, 0), files: bySum.size };
}

const openWindow = async frame => {
  await frame.locator('.ex-total').click();
  await frame.locator('.mod.wd').waitFor({ timeout: 10000 });
  await frame.waitForFunction(() => document.querySelector('.wd-exact').dataset.state !== 'loading', null, { timeout: 60000 });
  await frame.waitForTimeout(400); // la lecture de la table des pièces jointes se fait à côté de la base
};
const attachmentsLine = frame => frame.evaluate(() => {
  const line = document.querySelector('.wd-attachments');
  return { value: line.querySelector('dd').textContent.replace(/\s+/g, ' ').trim(), tip: line.title, label: line.querySelector('dt').textContent.trim(), state: document.querySelector('.wd-exact').dataset.state };
});
const closeWindow = async (page, frame) => { await page.keyboard.press('Escape'); await frame.locator('.mod.wd').waitFor({ state: 'detached' }); };

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  await install(context, { blocks: q => firewall && FIREWALL.test(q) });
  const run = await openGfs(context, { lang });
  await seed(run);
  const want = await expected(run);
  say(`  fichier ${want.file} o ; pièces gardées dans le fichier : ${want.stored} o ; comptées par Grist : ${want.counted} o (${want.files} pièces, d'après les lignes : ${want.byRows} o)`);
  check('le fichier ne garde plus le contenu des pièces (stockage externe) : 0 o, mais Grist les compte (7,5 Mo en trois pièces dont deux identiques)', want.stored === 0 && want.counted === 5_500_000 && want.byRows === want.counted && want.files === 2, want);
  const { page } = run;
  await page.reload();
  const again = await reopened(page);
  const total = show(want.counted);
  const inFile = t('wd.attachmentsInFile', { n: show(0) });

  say('--- 1. rien ne bloque : le poids compté par Grist, puis ce que le fichier garde ---');
  await openWindow(again);
  const one = await attachmentsLine(again);
  check(`la ligne dit « ${total} · ${inFile} » (le poids réel d'abord, 0 o dans le fichier)`, one.value === `${total} · ${inFile}` && one.state === 'ok', one);
  check('l\'infobulle explique « dans le fichier » et le stockage externe', one.tip === t('wd.attachmentsTip') && /externe|external/.test(one.tip), one.tip);
  await closeWindow(page, again);

  say('--- 2. le pare-feu refuse `SQL.counted` : le poids vient de la table des pièces jointes (API des widgets) ---');
  firewall = true;
  await openWindow(again);
  const two = await attachmentsLine(again);
  check(`la ligne dit encore « ${total} · ${inFile} » (plus de « — »)`, two.value === `${total} · ${inFile}`, two);
  const lead = await again.evaluate(() => [...document.querySelectorAll('.wd-lead')].map(node => node.textContent.replace(/\s+/g, ' ').trim()));
  check('le chiffre de la ligne est celui de toutes les pièces jointes : la liste (sans fichier d\'app ici) dit le même poids « avec les pièces jointes »', lead.some(text => text.includes(total)), lead);
  check('le bas de la fenêtre tient à 700 × 400 et ses textes ont le contraste voulu', (await contrastProblems(again, '.mod')).length === 0, await contrastProblems(again, '.mod'));
  await shot(again, `poids-pj-externes-${lang}-${scheme}`);
  await closeWindow(page, again);

  say('--- 3. la case « + pièces jointes » décochée : la fenêtre lit la table à part ---');
  await again.locator('.ex-pj input').uncheck();
  await openWindow(again);
  const three = await attachmentsLine(again);
  check(`la ligne dit toujours « ${total} · ${inFile} »`, three.value === `${total} · ${inFile}`, three);
  await closeWindow(page, again);

  const bad = run.problems.filter(problem => ![...run.allow].some(known => known.test(problem)) && !/Failed to load resource|net::ERR/.test(problem));
  check('aucune erreur ni avertissement de GFS dans la console', bad.length === 0, bad);
} finally {
  await browser.close();
  pages.close();
}
