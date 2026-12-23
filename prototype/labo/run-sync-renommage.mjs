// Une colonne partagée est renommée dans Grist, dans un VRAI Grist (`GRIST_DOCKER_ARGS="-e ALLOWED_WEBHOOK_DOMAINS=*" bash vrai-serveur.sh`), et GFS remet le partage d'accord SEUL (moteur 5.11.0 du kit) :
// la SOURCE démarre son moteur par le service de GFS (js/sharing/sync-service.js : sa boucle de rattrapage et son gestionnaire `repairFrozen`), comme sur la page de la personne ; aucun écran n'appelle
// `repairRenames`. Avant le moteur 5.11.0 (kit 0.54.0), la colonne renommée partait vide chez le destinataire, ou un filtre posé sur elle laissait passer ce qu'il retenait.
//   SOURCE : une table `Contacts` (Nom, Ville), partagée en continu vers la CIBLE (le parcours de run-sync-partage.mjs) ;
//   SOURCE : `Ville` devient `Commune` dans Grist : la table attend (le lot dit la colonne absente, rien ne part) ;
//   SOURCE : une ville est modifiée (le lot gelé se recalcule, sa marque devient négative) ; un passage du rattrapage (le même que celui de la boucle) remet l'export d'accord :
//   l'export parle de `Commune`, avec `Ville` pour ancien nom ;
//   CIBLE : la ville modifiée arrive dans SA colonne `Ville` (la CIBLE garde son nom, aucune colonne `Commune` n'y naît).
//   GRIST_DOCKER_ARGS="-e ALLOWED_WEBHOOK_DOMAINS=*" bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-sync-renommage.mjs
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { startEngine, handshake } from './lab-partage.mjs';

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });

try {
  const context = await newContext(browser, server);
  const source = await openGfs(context);
  const target = await openGfs(context);
  await startEngine(source.frame, { service: true });
  await startEngine(target.frame);

  await source.frame.evaluate(() => window.__p.apply([
    ['AddTable', 'Contacts', [{ id: 'Nom', type: 'Text' }, { id: 'Ville', type: 'Text' }]],
    ['BulkAddRecord', 'Contacts', [null, null, null], { Nom: ['Ada', 'Bob', 'Cléo'], Ville: ['Lyon', 'Nantes', 'Metz'] }],
  ]));
  const shared = await handshake(source, target, { name: 'Contacts', ids: [], columns: [], picked: [{ table: 'Contacts', columns: ['Nom', 'Ville'], filter: null }] });
  // Les deux boucles du moteur, une passe à la fois (le rattrapage de la SOURCE est celui que le service de GFS a démarré, `catchUp` est son passage).
  const pass = async () => {
    await source.frame.evaluate(() => window.__try(() => window.__s.catchUp()));
    await target.frame.evaluate(() => window.__try(() => window.__s.consolidateAll({ reread: true })));
    return target.rest.rows('GFS_Received');
  };
  const until = async (done, tries = 40) => {
    let rows = [];
    for (let i = 0; i < tries && !done(rows); i++) { await target.page.waitForTimeout(2000); rows = await pass(); }
    return rows;
  };
  const before = await until(rows => rows.filter(row => row.Nom).length === 3);
  check('CIBLE : les trois contacts sont arrivés, avec leur ville', ['Lyon', 'Nantes', 'Metz'].every(city => before.some(row => row.Ville === city)), before.map(row => [row.Nom, row.Ville]));
  const columnsBefore = (await target.rest.columns('GFS_Received')).map(each => each.id);

  // SOURCE : la colonne partagée est renommée dans Grist.
  await source.frame.evaluate(() => window.__p.apply([['RenameColumn', 'Contacts', 'Ville', 'Commune']]));
  await source.page.waitForTimeout(1500);
  const lot = async () => (await source.rest.rows('GFS_Synchro')).find(row => row.Synchro_Type === 'lot');
  const held = await lot();
  say('Le lot de la SOURCE après le renommage :', JSON.stringify({ lot: String(held && held.Synchro_Lot).slice(0, 160), etat: held && held.Sync_Etat }));
  check('SOURCE : la table attend (le lot dit la colonne absente, il n\'envoie rien)', Boolean(held) && /absentes/.test(String(held.Synchro_Lot)) && /Ville/.test(String(held.Synchro_Lot)), held);

  // SOURCE : une ville est modifiée pendant l'attente : le lot gelé se recalcule et sa marque devient négative (sans modification, rien n'attend d'être envoyé, la marque ne bouge pas).
  await source.frame.evaluate(() => window.__p.apply([['UpdateRecord', 'Contacts', 1, { Commune: 'Paris' }]]));
  // SOURCE : le rattrapage (celui de la boucle de GFS : même fonction, même gestionnaire) remet l'export d'accord, sans qu'aucun écran ne l'appelle.
  let rows = [];
  let described = '';
  for (let i = 0; i < 12 && !/Commune/.test(described); i++) {
    await source.frame.evaluate(() => window.__try(() => window.__s.catchUp()));
    await source.page.waitForTimeout(2500);
    rows = await source.rest.rows('GFS_Synchro');
    described = rows.map(row => String(row.Synchro_Colonnes || '')).join(' ');
    const now = rows.find(row => row.Synchro_Type === 'lot');
    say(`passage ${i + 1} : marque ${now && now.Sync_Etat}, lot ${String(now && now.Synchro_Lot).slice(0, 60)}`);
  }
  say('Colonnes décrites par la SOURCE :', described.slice(0, 220));
  check('SOURCE : l\'export parle de `Commune` et se souvient de `Ville` (`was`)', /Commune/.test(described) && /Ville/.test(described), described.slice(0, 300));
  const unfrozen = await lot();
  check('SOURCE : la table n\'attend plus', Boolean(unfrozen) && !/absentes/.test(String(unfrozen.Synchro_Lot)), unfrozen && String(unfrozen.Synchro_Lot).slice(0, 160));

  // SOURCE : la ville modifiée arrive dans la colonne de la CIBLE, qui garde son nom.
  const after = await until(rows2 => rows2.some(row => row.Nom === 'Ada' && row.Ville === 'Paris'));
  check('CIBLE : la ville modifiée arrive dans `Ville`', after.some(row => row.Nom === 'Ada' && row.Ville === 'Paris'), after.map(row => [row.Nom, row.Ville]));
  const columnsAfter = (await target.rest.columns('GFS_Received')).map(each => each.id);
  check('CIBLE : aucune colonne `Commune` n\'y est née', !columnsAfter.includes('Commune') && columnsAfter.includes('Ville') && columnsBefore.includes('Ville'), columnsAfter);
  check('CIBLE : les deux autres contacts n\'ont pas bougé', ['Lyon', 'Nantes', 'Metz'].filter(city => after.some(row => row.Ville === city)).length >= 2 || after.filter(row => row.Ville).length === 3, after.map(row => [row.Nom, row.Ville]));
  void shared;
  for (const each of [source, target]) if (each.problems.length) say('Console de GFS :', each.problems.filter(text => !each.allow.some(known => known.test(text))));
} finally {
  pages.close();
  await browser.close();
}
