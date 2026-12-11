// La remise en ordre à l'ouverture (11/12, demande du porteur : « j'aimerais que ça soit bien plus fluide » ; js/sharing/upkeep-control.js ; contrats 11.7, point 13.p), jouée dans un VRAI serveur
// Grist (`bash vrai-serveur.sh`, une personne), à 700 × 400, à la vraie souris, avec le manifeste de la VRAIE Publipostage+ (`manifestes/publipostage.json`) et des tables de l'app à la forme que
// son code leur donne (`apps/publipostage/js/schema-columns.js` : Utilisateur, ModeleId, Epingle, Dossier, Replie). Le décor est celui du retour du porteur : un document partagé AVANT les
// corrections (la formule du dossier des modèles ne lit pas la table de l'app, des fichiers sans auteur), dont le dossier « Groupe 1 » ne montrait pas ses fichiers.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-remise-en-ordre.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. le document d'avant, à l'ouverture, sans rien toucher : la formule des modèles est reprise et les fichiers sans auteur sont attribués au propriétaire, SANS question ni phrase
//      (choix du porteur : « Sans question », puis « sans message ») ; les réglages de l'app ne sont jamais comptés ; le dossier de chaque fichier est calculé par Grist ;
//   2. rouvert : rien à reprendre, rien d'écrit, et la formule garde la colonne « Utilisateur » de la table de l'app (défaut trouvé par cet essai : la mise à jour des noms de GFS réécrivait `r.Utilisateur`
//      en `r.User` à chaque ouverture et cassait le dossier des modèles d'un document aux noms d'avant ; la boucle de l'app s'appelle maintenant `own`) ;
//   3. un document dont le partage n'est pas activé : rien n'est écrit.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, importSamples, shot as pdfShot, contrastProblems } from './lab-pdf.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { apply, rowsOf } from './lab-rest.mjs';
import { activateSharing, watchToasts, FILING } from './lab-dossier-moi.mjs';
import { seedFiles } from './seed.mjs';
import { targetsOf, helperColumns } from '../js/sharing/sharing-model.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const ME = 'essai@example.com';
const MODELS = 'Publipostage_Modeles', PREFS = 'Publipostage_PreferencesModeles';
const shot = (frame, name) => pdfShot(frame, `remise-en-ordre-${lang}-${scheme}-${name}`);
const manifest = JSON.parse(readFileSync(new URL('../manifestes/publipostage.json', import.meta.url), 'utf8'));
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
const until = async (test, ms = 10000) => { const started = Date.now(); while (Date.now() - started < ms) { if (await test()) return true; await new Promise(resolve => setTimeout(resolve, 200)); } return false; };
const fits = (frame, selector) => frame.evaluate(sel => { const box = document.querySelector(sel).getBoundingClientRect(); return box.top >= 0 && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth; }, selector);

// La formule du dossier des modèles telle que GFS la posait AVANT les corrections : sans la lecture de la table de rangement de l'app.
const oldFormula = (() => {
  const target = targetsOf([manifest]).find(item => item.table === MODELS);
  return helperColumns({ ...target, set: 'en', filing: null }).find(column => column.id === 'GFS_Folder').formula;
})();
const readsApp = async run => (await rowsOf(run, '_grist_Tables_column')).some(column => column.colId === 'GFS_Folder' && /PreferencesModeles\.lookupRecords\(/.test(column.formula || ''));
const authorOf = async run => ({ files: ((await rowsOf(run, 'GFS_Files')) || []).map(row => [row.Name, row.GFS_Author, row.GFS_Folder]),
  models: ((await rowsOf(run, MODELS)) || []).map(row => [row.Nom, row.TypeModele, row.GFS_Author, row.GFS_Folder]) });
const blankOf = async (run, names) => {
  const files = (await rowsOf(run, 'GFS_Files')).map(row => row.id);
  const models = (await rowsOf(run, MODELS)).filter(row => names.includes(row.Nom)).map(row => row.id);
  await apply(run, [['BulkUpdateRecord', 'GFS_Files', files, { GFS_Author: files.map(() => ''), Author: files.map(() => '') }],
    ['BulkUpdateRecord', MODELS, models, { GFS_Author: models.map(() => '') }]]);
};
async function reopen(run) {
  await run.frame.evaluate(() => location.reload());
  await run.page.waitForTimeout(1500);
  run.frame = await gfsFrame(run.page);
  run.toasts = await watchToasts(run.frame);
  return run.frame;
}
const asking = frame => frame.locator('.mod.ask');

// ----- Le document d'avant : partagé avant les corrections, des fichiers sans auteur, un dossier « Groupe 1 » qui ne montre rien
async function before(run) {
  say('--- 0. le décor : un document partagé avant les corrections ---');
  await importSamples(run);
  await seedFiles(run.frame);
  run.frame = await activateSharing(run, 'Facture.pdf');
  const models = await rowsOf(run, MODELS);
  const NAMES = ['Contrat de prestation', 'Convocation de session'];
  const idOf = name => models.find(row => row.Nom === name).id;
  const authored = models.filter(row => !NAMES.includes(row.Nom) && row.TypeModele !== 'reglages').map(row => row.id);
  await apply(run, [['ModifyColumn', MODELS, 'GFS_Folder', { formula: oldFormula }],
    ['BulkUpdateRecord', MODELS, authored, { GFS_Author: authored.map(() => ME) }]]);
  await blankOf(run, NAMES);
  const files = await rowsOf(run, 'GFS_Files');
  const set = await apply(run, [...files.map(row => ['AddRecord', FILING, null, { User: ME, App: 'gfs-fichiers', File: row.FileId, Folder: 'Groupe 1', Favorite: false }]),
    ...NAMES.map(name => ['AddRecord', PREFS, null, { Utilisateur: ME, ModeleId: idOf(name), Epingle: false, Dossier: 'Groupe 1', Replie: false }])]);
  check('le décor est écrit : 2 PDF et 2 modèles rangés dans « Groupe 1 »', set.status === 200, set.text);
  const state = await authorOf(run);
  check('constat d\'avant : la formule ne lit pas la table de l\'app, quatre fichiers sans auteur', !(await readsApp(run)) &&
    state.files.every(([, author]) => !author) && NAMES.every(name => !state.models.find(([n]) => n === name)[2]), JSON.stringify(state));
  check('constat d\'avant : le dossier des modèles est vide pour GFS (le défaut du porteur)', NAMES.every(name => state.models.find(([n]) => n === name)[3] === ''), JSON.stringify(state.models));
}

// ----- 1. l'ouverture
async function opening(run) {
  say('--- 1. ouverture du document d\'avant : rien à chercher, rien à répondre, rien d\'affiché ---');
  const started = Date.now();
  await reopen(run);
  const { frame } = run;
  const done = await until(async () => (await authorOf(run)).files.every(([, author, folder]) => author === ME && folder === 'Groupe 1'), 40000);
  const seconds = Math.round((Date.now() - started) / 100) / 10;
  say(`  tout est en ordre ${seconds} s après le rechargement`);
  const state = await authorOf(run);
  check('les deux PDF ont leur auteur et leur dossier (calculé par Grist) : « Groupe 1 »', done, JSON.stringify(state.files));
  check('la formule des modèles lit la table de rangement de l\'app, par la colonne du document (Utilisateur)', await readsApp(run) && (await appColumn(run)) === 'Utilisateur', await appColumn(run));
  const filed = ['Contrat de prestation', 'Convocation de session'].map(name => state.models.find(([n]) => n === name));
  check('les deux modèles de l\'app aussi : auteur et dossier de la table de l\'app (calculé par Grist)', filed.every(([, , author, folder]) => author === ME && folder === 'Groupe 1'), JSON.stringify(filed));
  check('la ligne de réglages de l\'app n\'est pas un fichier : jamais attribuée', state.models.filter(([, type]) => type === 'reglages').every(([, , author]) => !author), JSON.stringify(state.models));
  check('les modèles qui avaient déjà leur auteur le gardent', state.models.filter(([name, type]) => type !== 'reglages' && !['Contrat de prestation', 'Convocation de session'].includes(name))
    .every(([, , author]) => author === ME));
  await run.page.waitForTimeout(1500);
  check('aucune question, aucune phrase : rien n\'a été affiché', (await asking(frame).count()) === 0 && (await run.toasts()).length === 0, await run.toasts());
  await shot(frame, '1-apres');
}

// ----- 2. rouvert : plus rien
// Le nom de colonne que la formule du dossier des modèles lit dans la table de l'app (`own.<colonne>`) : celui du document, jamais réécrit par la mise à jour des noms de GFS.
const appColumn = async run => ((await rowsOf(run, '_grist_Tables_column')) || []).filter(column => column.colId === 'GFS_Folder' && /PreferencesModeles/.test(column.formula || ''))
  .map(column => (/own\.(\w+) or/.exec(column.formula) || [])[1]).join();
async function reopened(run) {
  say('--- 2. rouvert : rien à reprendre, rien d\'écrit, la colonne de l\'app garde son nom ---');
  const columns = JSON.stringify((await rowsOf(run, '_grist_Tables_column')).filter(column => column.colId === 'GFS_Folder').map(column => column.formula));
  const state = JSON.stringify(await authorOf(run));
  await reopen(run);
  await run.page.waitForTimeout(9000);
  check('rien n\'est affiché', (await asking(run.frame).count()) === 0 && (await run.toasts()).length === 0, await run.toasts());
  check('la formule lit toujours la colonne « Utilisateur » de la table de l\'app (la mise à jour des noms de GFS ne la réécrit pas)', (await appColumn(run)) === 'Utilisateur', await appColumn(run));
  const formulasAfter = JSON.stringify((await rowsOf(run, '_grist_Tables_column')).filter(column => column.colId === 'GFS_Folder').map(column => column.formula));
  const stateAfter = JSON.stringify(await authorOf(run));
  check('rien n\'est écrit : les formules du dossier sont identiques', formulasAfter === columns, formulasAfter === columns ? '' : { avant: columns.slice(0, 600), apres: formulasAfter.slice(0, 600) });
  check('rien n\'est écrit : les fichiers sont identiques, et les modèles gardent leur dossier', stateAfter === state, stateAfter === state ? '' : { avant: state.slice(0, 900), apres: stateAfter.slice(0, 900) });
}

// ----- 4. le partage n'est pas activé
async function unshared(context) {
  say('--- 3. un document dont le partage n\'est pas activé : rien n\'est écrit ---');
  const run = await openGfs(context, { lang });
  await importSamples(run);
  const files = (await rowsOf(run, 'GFS_Files')).map(row => row.id);
  await apply(run, [['BulkUpdateRecord', 'GFS_Files', files, { GFS_Author: files.map(() => '') }]]);
  const state = JSON.stringify(await authorOf(run));
  await reopen(run);
  await run.page.waitForTimeout(9000);
  check('rien n\'est affiché ni écrit', (await asking(run.frame).count()) === 0 && JSON.stringify(await authorOf(run)) === state);
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
}

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'], env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  await before(run);
  await opening(run);
  await reopened(run);
  check('aucune erreur de GFS dans la console (le document d\'avant)', unexpected(run).length === 0, unexpected(run));
  await unshared(context);
} finally {
  await browser.close();
  pages.close();
}
