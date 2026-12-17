// Deux pages de GFS sur le MÊME document qui créent la même table de GFS en même temps (audit du 17/12, suite de run-colonnes-deux-pages.mjs ; fait 335), dans un VRAI Grist
// (`bash vrai-serveur.sh`). Avant : Grist ne refusait pas la seconde `AddTable`, il créait `GFS_Neuve2` avec sa page, sa vue et trois sections, et la seconde page y écrivait ses lignes :
// une page rechargée ne les voyait plus (mesuré le 17/12). Un portail (lab-deux-pages.mjs) tient les deux `AddTable` jusqu'à ce que les deux pages aient fini de lire :
//   1. `OwnTable.ready` sur une table absente, deux pages : une seule table `GFS_Neuve`, que les deux pages désignent, sans avertissement « Grist a nommé… » ;
//   2. rien d'orphelin : une page, une vue et trois sections de plus que le document d'avant, pas le double (Grist retire page et vue avec la table) ;
//   3. chaque page écrit une ligne dans sa table, une instance neuve (une page rechargée) les lit toutes les deux.
// REPO_DIR="$(realpath ../..)" node run-table-deux-pages.mjs
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { install, together, tablesOf, structure } from './lab-deux-pages.mjs';

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server);
  const one = await openGfs(context, {});
  const two = await openGfs(context, { path: one.path });
  const a = one.frame;
  const b = two.frame;
  await Promise.all([install(a), install(b)]);
  const before = await structure(a);

  say('--- 1. deux pages créent la table ---');
  const ids = await together(a, b, async () => {
    const { OwnTable } = await import('/prototype/js/files/own-table.js');
    const table = new OwnTable({ port: { doc: grist.docApi }, name: 'GFS_Neuve', columns: [{ id: 'FileId', type: 'Text' }], consent: async () => true });
    const state = await table.ready(['FileId']);
    window.__own = table;
    return { id: table.id, columns: state.columns };
  });
  const tables = (await tablesOf(a)).filter(name => /^GFS_Neuve/i.test(name));
  check('une seule table, `GFS_Neuve`', tables.join() === 'GFS_Neuve', tables);
  check('les deux pages la désignent', ids.every(each => each.id === 'GFS_Neuve'), ids);
  check('elle a sa colonne', ids.every(each => each.columns.includes('FileId')), ids);

  say('--- 2. rien d\'orphelin ---');
  const after = await structure(a);
  const count = (list, name) => list.filter(each => each === name).length;
  check('une page de plus (pas deux)', after.pages === before.pages + 1, [before.pages, after.pages]);
  check('une vue de plus, pas deux', after.views.length === before.views.length + 1 && count(after.views, 'GFS_Neuve') === 1, after.views);
  check('trois sections de plus, toutes à `GFS_Neuve`, aucune à une table retirée', count(after.sections, 'GFS_Neuve') === 3 && after.sections.length === before.sections.length + 3 && !after.sections.some(each => each.startsWith('?')), after.sections);

  say('--- 3. les lignes des deux pages sont lues ensemble ---');
  await Promise.all([a, b].map((frame, i) => frame.evaluate(async tag => grist.docApi.applyUserActions([['AddRecord', window.__own.id, null, { FileId: tag }]]), i ? 'page-B' : 'page-A')));
  const read = await a.evaluate(async () => {
    const { OwnTable } = await import('/prototype/js/files/own-table.js');
    const fresh = new OwnTable({ port: { doc: grist.docApi }, name: 'GFS_Neuve', columns: [{ id: 'FileId', type: 'Text' }], consent: async () => true });
    const state = await fresh.load();
    return { id: fresh.id, rows: state.data.FileId };
  });
  check('une instance neuve lit les deux lignes dans `GFS_Neuve`', read.id === 'GFS_Neuve' && read.rows.slice().sort().join() === 'page-A,page-B', read);
  // Le constat : la page qui a gagné la course lance le rangement des pages (js/files/page-tree.js) pendant que l'autre retire sa table en trop ; son rangement peut échouer sur la
  // page retirée (avertissement, une fois) : la page de la table reste où Grist l'a mise jusqu'au prochain rangement, à la prochaine ouverture. Dit, jamais un verdict.
  const rangement = after.indentation.filter(([name]) => name === 'GFS_Neuve');
  const warned = [one, two].flatMap(run => run.problems.filter(problem => /les pages de ses tables n'ont pas pu être rangées/.test(problem)));
  say(`constat : la page de GFS_Neuve (nom, retrait) ${JSON.stringify(rangement)} ; avertissement de rangement : ${warned.length ? 'oui' : 'non'}`);
  const others = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !/les pages de ses tables n'ont pas pu être rangées/.test(problem));
  check('aucune autre erreur ni avertissement de GFS dans la console', [one, two].every(run => others(run).length === 0), [one, two].map(run => others(run).map(each => each.slice(0, 200))));
} finally {
  await browser.close();
  pages.close();
}
