// Étude « Ouvrir dans Grist » (carte du 04/12, « Mesurer d'abord » ; rien n'est codé dans GFS ni dans le kit) : ce que GFS peut faire pour qu'une phrase d'app « faites-le dans Grist »
// porte un bouton, dans un VRAI serveur Grist (`bash vrai-serveur.sh`). Questions :
//   1. Que sait GFS de l'adresse du document (origine, identifiant, page) depuis son cadre ?
//   2. `window.open` depuis le cadre de GFS (geste de la vraie souris) : s'ouvre-t-il, avec la session de la personne, sur le document ?
//   3. Quelles formes d'adresse mènent au document, à une page, aux données brutes ?
//   4. Le sous-cadre d'une app (origine nulle) peut-il le faire seul ?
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
  check('GFS connaît l\'identifiant du document (par `getAccessToken` : baseUrl, sans lire le jeton)', known.baseUrl.includes(docId), known.baseUrl.replace(docId, '<docId>'));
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
  const summary = async popup => ({ url: popup.url().replace(docId, '<docId>'), title: await popup.title(), doc: await popup.locator('.test-doc-name, .test-bc-doc').first().innerText({ timeout: 3000 }).catch(() => '') });
  const [pageNum] = /\/p\/(\d+)/.exec(topUrl) || [];
  const tries = [['le document', `${GRIST}/doc/${docId}`], ['une page', `${GRIST}/doc/${docId}/p/${pageNum ? pageNum.slice(3) : 1}`], ['les données brutes', `${GRIST}/doc/${docId}/p/data`]];
  let shotAt = 0;
  for (const [label, url] of tries) {
    const { result, popup } = await open(url);
    if (!popup) { constat(`${label} : la fenêtre ne s'est pas ouverte (window.open a rendu ${result})`, false, result); continue; }
    const seen = await summary(popup);
    say(`    ${label} :`, { result, ...seen });
    const loggedIn = !/signin|welcome|login/i.test(popup.url());
    check(`${label} : la fenêtre s'ouvre (window.open rend ${result}), avec la session de la personne (pas de page de connexion)`, loggedIn, seen);
    await popup.screenshot({ path: join(SHOTS, `sonde-ouvrir-dans-grist-${shotAt++}.png`) });
    await popup.close();
  }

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
