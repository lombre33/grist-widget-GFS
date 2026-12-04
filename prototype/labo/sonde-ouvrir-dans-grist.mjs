// Étude « Ouvrir dans Grist » (carte du 04/12, « Mesurer d'abord » ; rien n'est codé dans GFS ni dans le kit) : ce que GFS peut faire pour qu'une phrase d'app « faites-le dans Grist »
// porte un bouton, dans un VRAI serveur Grist (`bash vrai-serveur.sh`). Questions :
//   1. Que sait GFS de l'adresse du document (origine, identifiant, page) depuis son cadre ?
//   2. `window.open` depuis le cadre de GFS (geste de la vraie souris) : s'ouvre-t-il, avec la session de la personne, sur le document ?
//   3. Quelles formes d'adresse mènent au document, à une page, aux données brutes ?
//   4. Le clic est dans le sous-cadre d'une app (origine nulle) : GFS peut-il ouvrir la fenêtre en réponse à son message ? (fait 19-21 : l'app seule ne le peut pas, la fenêtre hérite de son bac à sable)
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node sonde-ouvrir-dans-grist.mjs
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, constat, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext, GRIST } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: 'light' });
  const run = await openGfs(context, { lang: 'fr' });
  const { page, frame, docId } = run;
  await seedAnnuaire(frame);

  say('--- 1. ce que GFS sait de l\'adresse du document ---');
  const topUrl = page.url();
  say('    adresse de la page de Grist :', topUrl.replace(docId, '<docId>'));
  const known = await frame.evaluate(async () => {
    const out = { href: location.href.replace(/[?#].*$/, ''), referrer: document.referrer, topAccess: '', docId: '', baseUrl: '' };
    try { out.topAccess = String(window.top.location.href); } catch (error) { out.topAccess = `refusé : ${error.name}`; }
    try {
      const token = await grist.docApi.getAccessToken({ readOnly: true });
      out.baseUrl = String(token.baseUrl);
      out.keys = Object.keys(token).sort().join(',');
    } catch (error) { out.baseUrl = `erreur : ${error.message}`; }
    return out;
  });
  say('    cadre de GFS :', known);
  // Grist met dans l'adresse un identifiant court (le début de l'identifiant complet) : c'est celui que `getAccessToken` donne aussi.
  const shortId = (/\/api\/docs\/([^/?#]+)/.exec(known.baseUrl) || [])[1] || '';
  check('GFS connaît le document par `getAccessToken` (baseUrl : l\'identifiant court de l\'adresse, sans lire le jeton)', shortId.length > 5 && docId.startsWith(shortId) && topUrl.includes(shortId), [shortId, docId]);
  check('GFS connaît l\'origine de Grist (document.referrer, ou la baseUrl)', known.referrer.startsWith(GRIST) || known.baseUrl.startsWith(GRIST), [known.referrer, known.baseUrl.slice(0, 40)]);
  constat('GFS lit l\'adresse de la page de Grist (`window.top.location`)', !known.topAccess.startsWith('refusé'), known.topAccess);
  const attrs = await page.evaluate(() => [...document.querySelectorAll('iframe')].map(each => ({ sandbox: each.getAttribute('sandbox'), allow: each.getAttribute('allow'), src: (each.getAttribute('src') || '').replace(/[?#].*$/, '') })));
  say('    cadres de la page de Grist :', attrs);

  say('--- 2. `window.open` depuis le cadre de GFS, au vrai clic ---');
  // Un bouton posé dans le cadre de GFS : le clic de la vraie souris donne le geste que le navigateur exige pour ouvrir une fenêtre.
  await frame.evaluate(() => {
    const button = document.createElement('button');
    button.id = 'sonde-open';
    button.textContent = 'sonde';
    button.style.cssText = 'position:fixed;left:8px;top:8px;z-index:99999;padding:6px';
    document.body.append(button);
    button.addEventListener('click', () => {
      const result = window.open(window.__sondeUrl, '_blank');
      window.__sondeResult = result === null ? 'null' : 'fenêtre';
    });
  });
  const open = async url => {
    await frame.evaluate(target => { window.__sondeUrl = target; window.__sondeResult = ''; }, url);
    const waiting = context.waitForEvent('page', { timeout: 8000 }).catch(() => null);
    await frame.locator('#sonde-open').click();
    const popup = await waiting;
    const result = await frame.evaluate(() => window.__sondeResult);
    if (!popup) return { result, popup: null };
    await popup.waitForLoadState('load', { timeout: 20000 }).catch(() => {});
    await popup.waitForTimeout(2500);
    return { result, popup };
  };
  const summary = async popup => ({ url: popup.url().replace(docId, '<docId>'), title: await popup.title(), page: await popup.locator('.test-gristdoc, .test-raw-data-popup, .test-raw-data-list').first().isVisible({ timeout: 3000 }).catch(() => false) });
  const [pageNum] = /\/p\/(\d+)/.exec(topUrl) || [];
  const tries = [['le document', `${GRIST}/doc/${shortId}`], ['une page', `${GRIST}/doc/${shortId}/p/${pageNum ? pageNum.slice(3) : 1}`], ['les données brutes', `${GRIST}/doc/${shortId}/p/data`],
    ['une table brute (ancre #a1.s5)', `${GRIST}/doc/${shortId}/p/data#a1.s5.r1`], ['une page, au widget (ancre #a1.s4)', `${GRIST}/doc/${shortId}/p/2#a1.s4.r1`]];
  let shotAt = 0;
  for (const [label, url] of tries) {
    const { result, popup } = await open(url);
    if (!popup) { constat(`${label} : la fenêtre ne s'est pas ouverte (window.open a rendu ${result})`, false, result); continue; }
    const seen = await summary(popup);
    say(`    ${label} :`, { result, ...seen });
    const loggedIn = !/signin|welcome|login/i.test(popup.url());
    check(`${label} : la fenêtre s'ouvre (window.open rend ${result}), avec la session de la personne (pas de page de connexion), le document chargé`, loggedIn && seen.title.includes('Essai'), seen);
    await popup.screenshot({ path: join(SHOTS, `sonde-ouvrir-dans-grist-${shotAt++}.png`) });
    await popup.close();
  }

  say('--- 2b. avec `noopener` (la fenêtre ne garde pas d\'ouvreur) ---');
  await frame.evaluate(target => {
    const button = document.createElement('button');
    button.id = 'sonde-noopener';
    button.textContent = 'sonde 2';
    button.style.cssText = 'position:fixed;left:80px;top:8px;z-index:99999;padding:6px';
    document.body.append(button);
    button.addEventListener('click', () => { const result = window.open(target, '_blank', 'noopener'); window.__sondeResult = result === null ? 'null' : 'fenêtre'; });
  }, `${GRIST}/doc/${shortId}`);
  const waitingNo = context.waitForEvent('page', { timeout: 8000 }).catch(() => null);
  await frame.locator('#sonde-noopener').click();
  const popupNo = await waitingNo;
  if (popupNo) {
    await popupNo.waitForLoadState('load', { timeout: 20000 }).catch(() => {});
    await popupNo.waitForTimeout(2500);
    const seenNo = await summary(popupNo);
    check('`noopener` : la fenêtre s\'ouvre quand même (window.open rend null, c\'est voulu), avec la session et le document', (await frame.evaluate(() => window.__sondeResult)) === 'null' && seenNo.title.includes('Essai'), seenNo);
    await popupNo.close();
  } else constat('`noopener` : la fenêtre ne s\'est pas ouverte', false, '');
  // Le clic de la personne est dans le sous-cadre d'une app, pas dans GFS : la fenêtre s'ouvre-t-elle quand GFS fait `window.open` en réponse à un message de l'app ? Un sous-cadre isolé
  // comme ceux de GFS (sans `allow-same-origin`), servi par la page de la sonde (la politique de sécurité de GFS refuse le script en ligne d'un cadre sans adresse) ; le clic est celui de la vraie souris.
  await context.route(`http://127.0.0.1:${PAGE_PORT}/sonde-app.html`, route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><button id="go" style="padding:8px">sous-cadre</button><script src="/sonde-app.js"></script>' }));
  await context.route(`http://127.0.0.1:${PAGE_PORT}/sonde-app.js`, route => route.fulfill({ contentType: 'text/javascript', body: 'document.getElementById("go").addEventListener("click", () => { parent.postMessage({ sonde: "ouvrir" }, "*"); });' }));
  await frame.evaluate(target => {
    const child = document.createElement('iframe');
    child.id = 'sonde-sub';
    child.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups allow-modals allow-downloads');
    child.style.cssText = 'position:fixed;left:160px;top:8px;width:200px;height:60px;z-index:99999;background:#fff';
    child.src = '/sonde-app.html';
    document.body.append(child);
    // Le routeur de GFS (js/broker/router.js) ne passe que les messages du sous-cadre actif : la sonde l'est, comme une app qui demande quelque chose au courtier.
    window.GFSRouter.setActive(child.contentWindow, data => {
      if (data && data.sonde === 'ouvrir') { const result = window.open(target, '_blank', 'noopener'); window.__sondeSub = result === null ? 'null' : 'fenêtre'; }
    });
  }, `${GRIST}/doc/${shortId}`);
  await frame.locator('#sonde-sub').waitFor({ state: 'attached' });
  await page.waitForTimeout(1200);
  const sub = frame.childFrames().find(each => each.url().endsWith('/sonde-app.html'));
  check('le sous-cadre isolé de la sonde est chargé (comme une app dans GFS)', Boolean(sub), frame.childFrames().map(each => each.url()));
  const waitingSub = context.waitForEvent('page', { timeout: 8000 }).catch(() => null);
  await sub.locator('#go').click();
  const popupSub = await waitingSub;
  if (popupSub) {
    await popupSub.waitForLoadState('load', { timeout: 20000 }).catch(() => {});
    await popupSub.waitForTimeout(2500);
    const seenSub = await summary(popupSub);
    check('le clic est dans l\'app, GFS fait `window.open` en réponse au message : la fenêtre s\'ouvre (le geste de la personne remonte au cadre de GFS), avec la session et le document', seenSub.title.includes('Essai'), seenSub);
    await popupSub.close();
  } else check('le clic est dans l\'app, GFS fait `window.open` en réponse au message : la fenêtre s\'ouvre', false, await frame.evaluate(() => window.__sondeSub || 'aucune réponse'));
  // Une app qui n'a jamais reçu de clic (un message sans geste, 5 secondes après) : le navigateur peut refuser ; non mesuré avec les réglages de blocage d'un vrai navigateur (le labo les désactive).

  say('--- 3. l\'identifiant d\'une page, d\'après le document ---');
  const meta = await frame.evaluate(async () => {
    const pagesTable = await grist.docApi.fetchTable('_grist_Pages');
    const views = await grist.docApi.fetchTable('_grist_Views');
    const sections = await grist.docApi.fetchTable('_grist_Views_section');
    const tables = await grist.docApi.fetchTable('_grist_Tables');
    return { pages: pagesTable.viewRef.map((view, i) => ({ view, index: pagesTable.pagePos ? pagesTable.pagePos[i] : null })),
      views: views.id.map((id, i) => ({ id, name: views.name[i] })), sections: sections.id.map((id, i) => ({ id, parentId: sections.parentId[i], tableRef: sections.tableRef[i], title: sections.title[i], widget: sections.parentKey[i] })),
      tables: tables.id.map((id, i) => ({ id, tableId: tables.tableId[i], rawView: tables.rawViewSectionRef ? tables.rawViewSectionRef[i] : null })) };
  });
  say('    pages :', meta.pages, 'vues :', meta.views);
  say('    sections :', meta.sections.slice(0, 8));
  say('    tables :', meta.tables.slice(0, 8));
  check('le numéro de page de l\'adresse est l\'identifiant d\'une vue lue dans `_grist_Views`', pageNum && meta.views.some(view => `/p/${view.id}` === pageNum), [pageNum, meta.views]);
  check('GFS sait donc quelle page porte une table : une section de vue dont `tableRef` est cette table', meta.sections.some(section => meta.tables.some(table => table.id === section.tableRef && table.tableId === 'Personnes')),
    meta.sections.length);
} finally {
  await browser.close();
  pages.close();
}
