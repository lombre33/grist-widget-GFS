// Un serveur qui refuse la lecture rapide ne reçoit qu'UN refus par page (23/12, relecture du lot « Accélérer la première ouverture » : la lecture des lignes de
// chaque table partait ensemble dès le début, un serveur qui refusait recevait un refus par table, et la console de la personne autant de lignes rouges ;
// js/broker/sql-gate.js, la première lecture d'une page qui n'a rien vu passer part seule), dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400.
// Un document de 14 modèles de 400 Ko (au-dessus des 4 Mo où GFS lit les fichiers en SQL), les tables de l'app sous leurs seuls noms anglais :
//   1. un document à règles d'accès, son propriétaire, onglet neuf : Grist refuse le jeton prudent UNE fois (403 lisible), puis tout part avec celui qui peut écrire ;
//   2. un pare-feu qui refuse toute lecture de la structure et des lignes (une erreur de réseau pour la page) : UNE seule requête refusée, aucune aux rechargements
//      suivants (la note de l'onglet), l'explorateur lit en entier et montre les mêmes fichiers ;
//   3. sans refus : les lectures partent ensemble dès que l'onglet a vu `/sql` passer (aux rechargements, la note `ok`), la première part seule seulement avant.
//   REPO_DIR="$(realpath ../..)" node run-sql-un-refus.mjs        (Grist sur 8484 : `bash vrai-serveur.sh`)
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { install, loads as loadsOf, kindOf, net } from './lab-sql.mjs';
import { apply } from './lab-droits.mjs';
import { reopened } from './lab-poids.mjs';

const SUITE = '&suite=127.0.0.1';
const TEXT = names => names.map(id => ({ id, type: 'Text' }));
// Plusieurs tables de fichiers : la lecture légère lance une lecture de lignes par table (Publipostage, Calendrier, Form, BI), c'est elles qui partaient ensemble.
const TABLES = {
  Calendrier_Agendas: TEXT(['Name']),
  FormPlus_Formulaires: TEXT(['Name']),
  BI_Dashboard_Config: TEXT(['Name']),
  Publipostage_Templates: [...TEXT(['Name', 'Content', 'TemplateType', 'ModifiedAt', 'ModifiedBy', 'Token']), { id: 'IsDefault', type: 'Bool' }],
  Publipostage_TemplatePreferences: [...TEXT(['User', 'Folder']), { id: 'TemplateId', type: 'Int' }, { id: 'Pinned', type: 'Bool' }],
};
const NAMES = Array.from({ length: 14 }, (unused, i) => `Gros ${String(i + 1).padStart(3, '0')}`);
let block = () => false; // les lectures que la doublure du pare-feu refuse

async function seed(run, rules) {
  const statuses = [await apply(run.page, run.docId, Object.entries(TABLES).map(([id, columns]) => ['AddTable', id, columns]))];
  for (const name of NAMES) statuses.push(await apply(run.page, run.docId, [['AddRecord', 'Publipostage_Templates', null, { Name: name, Content: 'x'.repeat(4e5), TemplateType: 'document', Token: name }]]));
  check('le document est semé', statuses.every(status => status === 200), statuses);
  if (rules) {
    check('la règle d\'accès est posée', await apply(run.page, run.docId, [['AddRecord', '_grist_ACLResources', -1, { tableId: 'Clients', colIds: '*' }],
      ['AddRecord', '_grist_ACLRules', null, { resource: -1, aclFormula: 'user.Access != OWNER', permissionsText: '-CRUD' }]]) === 200);
  }
}

const pluginApi = await requireServer();
createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, {});
  await install(context, { delay: 0, blocks: q => block(q) });
  const run = async (label, rules, blocker) => {
    block = blocker;
    const doc = await openGfs(context, { lang: 'fr', query: SUITE });
    await seed(doc, rules);
    // Un onglet neuf : ni le souvenir du poids ni celui de la lecture rapide (la page ouverte avant le semis du document les a écrits).
    await (await reopened(doc.page)).evaluate(() => {
      for (const store of [window.localStorage, window.sessionStorage]) for (const key of Object.keys(store)) if (/^gfs\.(heavy|sql)\./.test(key)) store.removeItem(key);
    });
    const seen = [];
    for (let i = 1; i <= 3; i++) {
      const [entry] = await loadsOf(doc, label, { count: 1, wait: 3000 });
      seen.push({ ...entry, light: net.filter(each => ['structure', 'lignes'].includes(kindOf(each.q))).map(each => each.answer) });
    }
    return seen;
  };
  const sameNames = seen => seen.every(entry => JSON.stringify(entry.shown) === JSON.stringify(NAMES.slice(0, entry.shown.length)));

  say('--- 1. un document à règles d\'accès, son propriétaire, onglet neuf ---');
  const ruled = await run('règles', true, () => false);
  say('  lectures légères par chargement :', JSON.stringify(ruled.map(each => each.light)));
  check('l\'explorateur montre les fichiers à chaque chargement', sameNames(ruled), ruled.map(each => each.shown));
  check('au premier chargement : UN seul refus de Grist, pas un par table', ruled[0].light.filter(answer => answer === '403 Grist').length === 1, ruled[0].light);
  check('aux chargements suivants : aucun refus (la note de l\'onglet, tout part avec le jeton qui peut écrire)', ruled.slice(1).every(each => each.light.every(answer => answer === '200')), ruled.slice(1).map(each => each.light));

  say('--- 2. un pare-feu qui refuse la structure et les lignes ---');
  const walled = await run('pare-feu', false, q => /gfs_octets|_grist_Tables_column/.test(q));
  say('  lectures légères par chargement :', JSON.stringify(walled.map(each => each.light)));
  check('l\'explorateur lit en entier et montre les mêmes fichiers', sameNames(walled), walled.map(each => each.shown));
  check('au premier chargement : UNE seule lecture légère refusée', walled[0].light.filter(answer => answer === 'bloquée').length === 1, walled[0].light);
  check('aux chargements suivants : aucune (la note de l\'onglet)', walled.slice(1).every(each => each.light.length === 0), walled.slice(1).map(each => each.light));

  say('--- 3. sans refus ---');
  const open = await run('sans refus', false, () => false);
  say('  lectures légères par chargement :', JSON.stringify(open.map(each => each.light)));
  check('aucune lecture refusée, tous les chargements', open.every(each => each.light.every(answer => answer === '200')), open.map(each => each.light));
  check('les lectures légères partent à chaque chargement (le document est lourd)', open.every(each => each.light.length >= 1), open.map(each => each.light));
  check('le premier chargement d\'un onglet neuf a lu autant de tables que les suivants (rien n\'est perdu à attendre la première)', open[0].light.length === open[1].light.length, open.map(each => each.light.length));
} finally {
  await browser.close();
  process.exit(process.exitCode || 0);
}
