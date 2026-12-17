// Deux pages de GFS sur le MÊME document qui ajoutent la même colonne en même temps (audit du 17/12, piste vue sous charge dans `run-partages-recus` : la table reçue portait
// `Accepted2` et `Refused2` en plus des deux marques), dans un VRAI Grist (`bash vrai-serveur.sh`). Chaque page lit les colonnes, trouve la colonne absente, puis envoie `AddColumn` :
// un portail devant `applyUserActions` tient les deux écritures jusqu'à ce que les deux pages aient fini de lire, pour que la course soit la même à chaque passe, chargée ou non.
//   0. la mesure brute : deux `AddColumn` du même nom ; ce que Grist rend à chacune (`retValues`) ;
//   1. `ensureMarks` (js/sharing/received-marks.js) sur la table reçue, deux pages : deux colonnes de marque, pas quatre ;
//   2. `OwnTable.existing` (js/files/own-table.js) sur une table de GFS, deux pages : une colonne ajoutée, pas deux ;
//   (la table créée en double par deux pages : run-table-deux-pages.mjs)
// REPO_DIR="$(realpath ../..)" node run-colonnes-deux-pages.mjs
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { install, together, columnsOf, make } from './lab-deux-pages.mjs';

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

  check('aucune erreur de GFS dans la console', [one, two].every(run => run.problems.filter(problem => !run.allow.some(known => known.test(problem))).length === 0),
    [one, two].map(run => run.problems.slice(0, 2)));
} finally {
  await browser.close();
  pages.close();
}
