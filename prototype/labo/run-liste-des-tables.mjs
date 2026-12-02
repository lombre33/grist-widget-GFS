// La liste des tables que Grist rend à la page de GFS dès le début du chargement est-elle complète (retour de Grist-BI, consigne 033, question « un faux négatif de `listTables()` juste
// après l'ouverture ? ») : joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400 ; un script posé avant la page de GFS (`addInitScript`) appelle `grist.docApi.listTables()`
// toutes les 25 ms dès que l'API existe, pendant 8 s, au premier chargement puis après un rechargement du cadre. Ce que l'essai mesure :
//   1. la première réponse arrive en moins de 2 s et dit toutes les tables du document, chaque fois (aucune liste vide ni partielle) ;
//   2. de même après le rechargement du cadre.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-liste-des-tables.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
// Ce que l'essai ne dit pas : un serveur plus lent, un document plus gros, une autre version de Grist, ni la page d'une app (elle passe par le courtier, qui relaie `listTables` à Grist).
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  await context.addInitScript(() => {
    if (!/prototype\/index\.html/.test(location.href)) return;
    window.__listes = [];
    const t0 = performance.now();
    const timer = setInterval(async () => {
      if (!(window.grist && grist.docApi)) return;
      const at = Math.round(performance.now() - t0);
      try { window.__listes.push([at, (await grist.docApi.listTables()).length]); } catch (error) { window.__listes.push([at, `erreur : ${String(error && error.message).slice(0, 40)}`]); }
    }, 25);
    setTimeout(() => clearInterval(timer), 8000);
  });
  const lab = await openGfs(context, { lang, mirrors: true });
  const total = (await lab.rest.tables()).length;
  const measure = (label, samples) => {
    const counts = {};
    for (const [, count] of samples || []) counts[count] = (counts[count] || 0) + 1;
    say(`   ${label} : ${(samples || []).length} appels, le premier à ${samples && samples[0] ? samples[0][0] : '?'} ms, comptes ${JSON.stringify(counts)} (le document a ${total} tables)`);
    check(`${label} : la liste est complète dès le premier appel, chaque fois`, Array.isArray(samples) && samples.length > 20 && samples[0][0] < 2000 && samples.every(([, count]) => count === total), counts);
  };
  say('--- 1. le premier chargement ---');
  measure('premier chargement', await lab.frame.evaluate(() => window.__listes));
  say('--- 2. le cadre rechargé ---');
  await lab.frame.evaluate(() => location.reload());
  await sleep(12000);
  const frame = lab.page.frames().find(each => /prototype\/index\.html/.test(each.url()));
  measure('rechargement', await frame.evaluate(() => window.__listes));
} finally {
  await browser.close();
  pages.close();
}
