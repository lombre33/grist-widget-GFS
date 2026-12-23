// La ligne « Pièces jointes » de la fenêtre « Poids du document » quand le Grist range ses pièces jointes HORS du fichier (retour du porteur, 10/12 : sur la DINUM la ligne disait « 0 o · comptées par Grist : — »
// alors que la liste disait « Avec les pièces jointes du document : 238,9 Mo »). Jouée dans un VRAI serveur Grist 1.7.19 lancé avec un stockage externe (le mode d'essai du serveur : un dossier du
// disque), à 700 × 400, à la vraie souris :
//   bash vrai-serveur.sh avec GRIST_DOCKER_ARGS="-e GRIST_EXTERNAL_ATTACHMENTS_MODE=test"   (puis : REPO_DIR="$(realpath ../..)" node run-poids-pj-externes.mjs ; LAB_LANG=fr|en, LAB_SCHEME=light|dark)
// Le document porte des pièces jointes (dont une envoyée deux fois), toutes passées dans le stockage externe : la base n'en garde plus le contenu (`SQL.stored` = 0). Cinq passes, chacune la fenêtre ouverte à la souris :
//   1. rien ne bloque : la base dit le poids compté par Grist (`SQL.counted`) et 0 o dans le fichier ;
//   2. le pare-feu de la DINUM refuse `SQL.counted` (sonde du porteur du 25/11) : le poids vient de la table des pièces jointes, lue par l'API des widgets, comme le chiffre de la liste ;
//   3. la case « + pièces jointes » décochée, le pare-feu toujours là : la fenêtre lit la table à part, la ligne dit le même poids.
//   4. la surveillance des 12 Go (js/weight/weight-guard.js ; le porteur, 10/12 : la limite de 15 Go compte toutes les pièces jointes) : le fichier « dit » 12 Go moins 1 Mo (la lecture du fichier est remplacée sur
//      le réseau, comme dans run-poids-alerte.mjs), le pare-feu refuse `SQL.counted` : les 5,2 Mo de pièces rangées dehors font passer le total au-dessus de 12 Go, le bandeau rouge paraît ; à 12 Go moins 100 Mo : rien ;
//   5. le réglage « stockage des pièces jointes » du document se lit-il depuis un widget ? (`GET /attachments/store`, `GET /attachments/transferStatus` avec le jeton en lecture seule, depuis le cadre d'envoi, et
//      `_grist_DocInfo.documentSettings` par l'API des widgets) : mesuré et dit, rien n'est affiché.
// (La table des pièces jointes illisible ET `SQL.counted` refusée : la ligne dit « — », essai Node `test/explorer-pj.test.mjs` et `test/weight.test.mjs`.)
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { formatBytes } from '../js/weight/weight.js';
import { PAGE_PORT, contrastProblems, openGfs, shot } from './lab-pdf.mjs';
import { apply, noise, reopened, sql, upload } from './lab-poids.mjs';
import { GO } from '../js/weight/weight-guard.js';
import { alertText } from '../js/weight/weight-alert.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const locale = lang === 'en' ? 'en-GB' : 'fr-FR';
const show = bytes => formatBytes(bytes, locale, t);
const FIREWALL = /SUM\(len\)/i; // `SQL.counted` : la sous-requête dérivée que le pare-feu de la DINUM refuse
const SQL_FILE = 'SELECT page_count * page_size AS octets FROM pragma_page_count(), pragma_page_size()';
let firewall = false;
let fakeFile = null; // le poids que la lecture du fichier « dit » (octets), ou null : le vrai
const BANNER = '.ex-notices .banner--danger';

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
  return { name: line.querySelector('dt').textContent.trim(), value: line.querySelector('dd').textContent.replace(/\s+/g, ' ').trim(), tip: line.title, label: line.querySelector('dt').textContent.trim(), state: document.querySelector('.wd-exact').dataset.state };
});
const closeWindow = async (page, frame) => { await page.keyboard.press('Escape'); await frame.locator('.mod.wd').waitFor({ state: 'detached' }); };

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  // Le pare-feu (la requête n'arrive pas à Grist : la page ne lit rien, comme à la DINUM) et, au besoin, un poids du fichier changé sur le réseau (la requête part de Node avec la même adresse et le même jeton ;
  // `route.fetch()` ajouterait le cookie de la session, que Grist refuse d'une autre origine).
  await context.route(/\/api\/docs\/[^/]+\/sql\?/, async route => {
    const url = route.request().url();
    const q = new URL(url).searchParams.get('q') || '';
    if (firewall && FIREWALL.test(q)) { await route.abort('failed'); return; }
    if (fakeFile === null || q !== SQL_FILE) { await route.continue(); return; }
    const response = await fetch(url, { headers: { Origin: route.request().headers().origin || 'null' } });
    const body = await response.json();
    body.records = [{ fields: { octets: fakeFile } }];
    const headers = Object.fromEntries(response.headers);
    delete headers['content-length'];
    delete headers['content-encoding'];
    await route.fulfill({ status: response.status, headers, body: JSON.stringify(body) });
  });
  const run = await openGfs(context, { lang, query: '&suite=127.0.0.1' }); // l'hôte du serveur d'essai, donné comme instance de La Suite : la surveillance du poids lit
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
  check(`le nom de la ligne dit où Grist range les pièces : « ${t('wd.attachments')} (${t('wd.storage.external')}) » (lu dans Grist : \`/attachments/transferStatus\`)`, one.name === `${t('wd.attachments')} (${t('wd.storage.external')})`, one.name);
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

  say('--- 3. la case des pièces jointes décochée (dans la fenêtre, depuis le 23/12) : la fenêtre lit la table à part ---');
  await openWindow(again);
  await again.locator('.wd-pj input').uncheck();
  await closeWindow(page, again);
  await openWindow(again);
  const three = await attachmentsLine(again);
  check(`la ligne dit toujours « ${total} · ${inFile} »`, three.value === `${total} · ${inFile}`, three);
  await closeWindow(page, again);

  say('--- 4. la surveillance des 12 Go compte les pièces rangées dehors, même quand le pare-feu refuse le compte de Grist ---');
  const watched = async fake => {
    fakeFile = fake;
    await page.reload();
    const frame = await reopened(page);
    await page.waitForTimeout(10000); // la surveillance lit 5 s après le départ
    return { frame, banner: await frame.locator(BANNER).count() ? (await frame.locator(`${BANNER} .banner-text`).innerText()).replace(/\s+/g, ' ').trim() : null };
  };
  const over = await watched(12 * GO - 1024 * 1024);
  const wantText = alertText(12 * GO - 1024 * 1024 + want.counted, locale, t);
  check('le fichier dit 12 Go moins 1 Mo, les pièces rangées dehors font 5,2 Mo : le bandeau rouge paraît, avec le poids de Grist (fichier plus pièces)', over.banner === wantText.replace(/\s+/g, ' ').trim(), { vu: over.banner, attendu: wantText });
  await shot(over.frame, `poids-pj-externes-alerte-${lang}-${scheme}`);
  const under = await watched(12 * GO - 100 * 1024 * 1024);
  check('le fichier dit 12 Go moins 100 Mo : 5,2 Mo de pièces de plus restent sous 12 Go, aucun bandeau', under.banner === null, under.banner);
  fakeFile = null;
  firewall = false;
  await page.reload();
  const last = await reopened(page);

  say('--- 5. le réglage de stockage des pièces jointes se lit-il depuis un widget ? ---');
  await openWindow(last); // le cadre d'envoi est ouvert par la lecture du poids
  await closeWindow(page, last);
  const probe = await last.evaluate(async () => {
    const { token, baseUrl } = await window.grist.docApi.getAccessToken({ readOnly: true });
    const info = await window.grist.docApi.fetchTable('_grist_DocInfo');
    return { token, baseUrl, settings: info.documentSettings ? info.documentSettings[0] : null };
  });
  const sender = page.frames().find(frame => /\/transfer\/index\.html/.test(frame.url()));
  const read = path => sender.evaluate(async url => { try { const reply = await fetch(url); return { status: reply.status, body: (await reply.text()).slice(0, 300) }; } catch (error) { return { error: String(error) }; } },
    `${probe.baseUrl.replace(/\/+$/, '')}${path}?auth=${encodeURIComponent(probe.token)}`);
  const store = await read('/attachments/store');
  const status = await read('/attachments/transferStatus');
  say('  /attachments/store :', store);
  say('  /attachments/transferStatus :', status);
  say('  _grist_DocInfo.documentSettings :', probe.settings);
  check('le cadre d\'envoi lit `/attachments/store` avec le jeton en lecture seule : { type: "external" }', store.status === 200 && JSON.parse(store.body).type === 'external', store);
  check('et `/attachments/transferStatus` : où sont les pièces (`locationSummary`)', status.status === 200 && JSON.parse(status.body).locationSummary === 'external', status);
  check('et `_grist_DocInfo.documentSettings` par l\'API des widgets dit le magasin choisi (`attachmentStoreId`)', Boolean(probe.settings) && /attachmentStoreId/.test(probe.settings), probe.settings);
  say('--- 6. des pièces dans le fichier ET dehors : « stockage mixte » ---');
  const internal = await page.evaluate(async id => (await fetch(`/api/docs/${id}/attachments/store`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, body: JSON.stringify({ type: 'internal' }) })).status, run.docId);
  await upload(run, [{ name: 'c.jpg', type: 'image/jpeg', buffer: noise(300_000, 23) }]);
  const where = await page.evaluate(async id => (await (await fetch(`/api/docs/${id}/attachments/transferStatus`)).json()).locationSummary, run.docId);
  check('le document garde une pièce dans son fichier, les autres dehors (le réglage repassé à « interne »)', internal === 200 && where === 'mixed', { internal, where });
  await openWindow(last);
  const six = await attachmentsLine(last);
  check(`le nom de la ligne dit « ${t('wd.attachments')} (${t('wd.storage.mixed')}) » et le fichier garde maintenant 293 Ko des pièces`, six.name === `${t('wd.attachments')} (${t('wd.storage.mixed')})` && !/dans le fichier : 0 o|in the file: 0 B/.test(six.value), six);
  await shot(last, `poids-pj-mixte-${lang}-${scheme}`);
  await closeWindow(page, last);
  const bad = run.problems.filter(problem => ![...run.allow].some(known => known.test(problem)) && !/Failed to load resource|net::ERR/.test(problem));
  check('aucune erreur ni avertissement de GFS dans la console', bad.length === 0, bad);
} finally {
  await browser.close();
  pages.close();
}
