// Deux pages de GFS sur le MÊME document qui ajoutent la même colonne en même temps (audit du 17/12, piste vue sous charge dans `run-partages-recus` : la table reçue portait
// `Accepted2` et `Refused2` en plus des deux marques), dans un VRAI Grist (`bash vrai-serveur.sh`). Chaque page lit les colonnes, trouve la colonne absente, puis envoie `AddColumn` :
// un portail devant `applyUserActions` tient les deux écritures jusqu'à ce que les deux pages aient fini de lire, pour que la course soit la même à chaque passe, chargée ou non.
//   0. la mesure brute : deux `AddColumn` du même nom ; ce que Grist rend à chacune (`retValues`) ;
//   1. `ensureMarks` (js/sharing/received-marks.js) sur la table reçue, deux pages : deux colonnes de marque, pas quatre ;
//   2. `OwnTable.existing` (js/files/own-table.js) sur une table de GFS, deux pages : une colonne ajoutée, pas deux ;
//   3. (constat, sans verdict) `OwnTable.ready` sur une table absente, deux pages : combien de tables, sous quels noms.
// REPO_DIR="$(realpath ../..)" node run-colonnes-deux-pages.mjs
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const sleep = ms => new Promise(done => setTimeout(done, ms));

// Le portail : chaque `applyUserActions` de la page compte qu'il attend, puis passe quand le portail s'ouvre.
const install = frame => frame.evaluate(() => {
  if (window.__real) return;
  window.__real = grist.docApi.applyUserActions.bind(grist.docApi);
  window.__waiting = 0;
  window.__gate = null;
  grist.docApi.applyUserActions = async (...args) => {
    if (window.__gate) { window.__waiting += 1; await window.__gate; }
    return window.__real(...args);
  };
});
const close = frame => frame.evaluate(() => { window.__waiting = 0; window.__gate = new Promise(open => { window.__open = open; }); });
const release = frame => frame.evaluate(() => { window.__open(); window.__gate = null; });

// Les deux pages lancent `job` ; les deux écritures partent ensemble.
async function together(a, b, job, arg) {
  await Promise.all([close(a), close(b)]);
  const runs = [a.evaluate(job, arg), b.evaluate(job, arg)];
  for (let i = 0; i < 100; i += 1) {
    const [x, y] = await Promise.all([a.evaluate(() => window.__waiting), b.evaluate(() => window.__waiting)]);
    if (x >= 1 && y >= 1) break;
    await sleep(100);
  }
  await Promise.all([release(a), release(b)]);
  return Promise.all(runs);
}
const columnsOf = (frame, table) => frame.evaluate(async name => Object.keys(await grist.docApi.fetchTable(name)).filter(key => !['id', 'manualSort'].includes(key)), table);
const tables = frame => frame.evaluate(async () => (await grist.docApi.listTables()).map(String));
const make = (frame, table, columns) => frame.evaluate(({ table, columns }) => grist.docApi.applyUserActions([['AddTable', table, columns]]), { table, columns });

try {
  const context = await newContext(browser, server);
  const one = await openGfs(context, {});
  const two = await openGfs(context, { path: one.path });
  const a = one.frame;
  const b = two.frame;
  await Promise.all([install(a), install(b)]);

  say('--- 0. la mesure brute : deux AddColumn du même nom ---');
  await make(a, 'Brut', [{ id: 'Nom', type: 'Text' }]);
  const raw = await together(a, b, () => grist.docApi.applyUserActions([['AddColumn', 'Brut', 'Marque', { type: 'Bool', isFormula: false }]]), null);
  const given = raw.map(result => result && result.retValues && result.retValues[0] && result.retValues[0].colId);
  say(`Grist rend : ${JSON.stringify(raw)}`);
  check('Grist ne refuse pas : la seconde colonne naît sous un autre nom (`Marque` et `Marque2`)', given.includes('Marque') && given.includes('Marque2'), given);
  check('et la table porte les deux', (await columnsOf(a, 'Brut')).join() === 'Nom,Marque,Marque2', await columnsOf(a, 'Brut'));

  say('--- 1. ensureMarks, deux pages ---');
  await make(a, 'GFS_Received', [{ id: 'FileId', type: 'Text' }, { id: 'Name', type: 'Text' }]);
  const done = await together(a, b, async () => {
    const { ensureMarks } = await import('/prototype/js/sharing/received-marks.js');
    return ensureMarks(grist.docApi, ['GFS_Received']);
  }, null);
  const marks = await columnsOf(a, 'GFS_Received');
  check('la table reçue a ses deux marques, pas quatre', marks.join() === 'FileId,Name,Accepted,Refused', marks);
  check('les deux pages disent avoir posé les marques ou rien (jamais une erreur)', done.every(list => Array.isArray(list)), done);

  say('--- 2. OwnTable, deux pages ---');
  await make(a, 'Propre', [{ id: 'FileId', type: 'Text' }]);
  await together(a, b, async () => {
    const { OwnTable } = await import('/prototype/js/files/own-table.js');
    const own = new OwnTable({ port: { doc: grist.docApi }, name: 'Propre', columns: [{ id: 'FileId', type: 'Text' }, { id: 'Extra', type: 'Text' }], consent: async () => true });
    return own.existing(['Extra']).then(state => Boolean(state));
  }, null);
  const own = await columnsOf(a, 'Propre');
  check('la table de GFS a sa colonne en plus, une seule fois', own.join() === 'FileId,Extra', own);

  say('--- 3. constat : OwnTable.ready sur une table absente, deux pages ---');
  const made = await together(a, b, async () => {
    const { OwnTable } = await import('/prototype/js/files/own-table.js');
    const own = new OwnTable({ port: { doc: grist.docApi }, name: 'GFS_Neuve', columns: [{ id: 'FileId', type: 'Text' }], consent: async () => true });
    await own.ready(['FileId']);
    return own.id;
  }, null);
  const names = (await tables(a)).filter(name => /^GFS_Neuve/i.test(name));
  say(`constat : les deux pages créent la table, elle porte ${names.length} nom(s) : ${names.join(', ')} ; chaque page garde ${made.join(' et ')}`);
  // L'avertissement du constat 3 est voulu : la page qui crée la seconde table dit que Grist l'a nommée autrement.
  const wanted = [/Grist a nommé la table GFS_Neuve2 au lieu de GFS_Neuve/];
  const unexpected = run => run.problems.filter(problem => ![...run.allow, ...wanted].some(known => known.test(problem)));
  check('aucune erreur de GFS dans la console (hors l\'avertissement voulu du constat 3)', [one, two].every(run => unexpected(run).length === 0), [one, two].map(run => unexpected(run).map(each => each.slice(0, 200))));
} finally {
  await browser.close();
  pages.close();
}
