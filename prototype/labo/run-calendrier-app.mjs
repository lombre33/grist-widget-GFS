// Calendrier+ (la VRAIE app, dépôt `grist-widget-calendar-plus` à 2300b6c, kit 0.37.0) dans GFS, dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris (consigne 003 de GFS à
// Calendrier+ : l'inscription au catalogue et les deux demandes du 01/12). Ce que GFS donne à l'app, et ce que l'app fait de ce que GFS lui donne :
//   1. L'app s'installe par sa carte (« Installer », puis « Ouvrir »), s'ouvre dans le sous-cadre isolé (origine « null », sans stockage), démarre sans refus du courtier (ses lectures de
//      `_grist_Tables` et `_grist_Tables_column` sont déclarées au manifeste) et sans erreur ; un document sans table qui convienne la fait proposer « Créer la table Événements ».
//   2. « Créer la table Événements » (question de l'app, contrats 2.3) : au seul clic, la table naît telle que l'app la nomme (sans préfixe, ni `GFS_`), avec ses six colonnes, et sa page ;
//      GFS ne la renomme pas et ne la classe pas ; « Annuler la création » la retire ; GFS n'écrit rien d'autre dans le document.
//   3. « Choisir dans l'annuaire » (`actions.personnes.choisir`, demande du 01/12) : la fenêtre de l'annuaire de GFS s'ouvre par-dessus l'app, la personne choisie à la souris arrive à l'app,
//      qui écrit son NOM seul dans la colonne Personne de la ligne (ni l'adresse, ni le téléphone) ; « Annuler » n'écrit rien.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark ; LAB_LIVE=1 pour jouer le site en ligne de l'app au lieu de sa copie.
import { startLab } from './lab-setup.mjs';
import { say, check, constat } from './lab-common.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `calendrier-${lang}-${scheme}`;
const WORDS = lang === 'fr'
  ? { choose: 'Choisir', cancelPick: 'Annuler', pickTitle: 'Choisir une personne dans l’annuaire', titlePlaceholder: 'Ajouter un titre', untitled: 'Sans titre', create: 'Créer la table Événements', undo: 'Annuler la création', save: 'Enregistrer', table: 'Evenements', person: 'Personne', person_add: /Ajouter une personne de l.annuaire/, title: 'Titre', start: 'Début' }
  : { choose: 'Choose', cancelPick: 'Cancel', pickTitle: 'Choose a person from the directory', titlePlaceholder: 'Add a title', untitled: 'Untitled', create: 'Create the Events table', undo: 'Undo the creation', save: 'Save', table: 'Events', person: 'Person', person_add: /Add a person from the directory/, title: 'Title', start: 'Start' };
const COLUMNS = lang === 'fr' ? ['Titre', 'Debut', 'Fin', 'Categorie', 'Lieu', 'Personne'] : ['Title', 'Start', 'End', 'Category', 'Place', 'Person'];
const APP_URL = /(apps\/calendrier|grist-widget-calendar-plus)\//;

const lab = await startLab({ lang, colorScheme: scheme, live: process.env.LAB_LIVE === '1' });
const { page } = lab;
const refusals = [];
const errors = [];
// Le script d'API de Grist pose sa feuille de thème en ligne et la politique de l'app (`style-src 'self'`) la refuse : attendu et connu (lab-pdf.mjs, KNOWN_MESSAGES), comme pour les autres apps.
const KNOWN = /(^|grist-plugin-api\.js):\d+ (Applying inline style violates|Refused to apply inline style because it violates)|Applying inline style violates|no access tokens|getAccessToken/;
page.on('console', message => {
  if (message.type() === 'warning' && message.text().startsWith('GFS')) refusals.push(message.text());
  if (message.type() === 'error' && !KNOWN.test(message.text())) errors.push(`${message.text().slice(0, 200)} (${message.location().url || ''})`);
});
page.on('pageerror', error => errors.push(error.message));
await lab.fitPanel(undefined, 700, 400);

const listTables = () => lab.frame.evaluate(async () => (await grist.docApi.listTables()).map(String));
const columnsOf = table => lab.frame.evaluate(async name => Object.keys(await grist.docApi.fetchTable(name)).filter(key => key !== 'id' && key !== 'manualSort'), table);
const rowsOf = table => lab.frame.evaluate(async name => {
  const data = await grist.docApi.fetchTable(name);
  const keys = Object.keys(data).filter(key => key !== 'manualSort');
  return data.id.map((id, i) => Object.fromEntries(keys.map(key => [key, data[key][i]])));
}, table);
const pagesCount = () => lab.frame.evaluate(async () => (await grist.docApi.fetchTable('_grist_Pages')).id.length);

// ----- 1. Installer, ouvrir.
// La pastille de niveau (contrats 2.2) : « Alpha » (choix du porteur, 02/12), dans la fenêtre « Apps et extensions », sur la ligne de l'app, un mot et jamais la couleur seule.
await lab.frame.waitForFunction(() => Boolean(document.body) && document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await lab.openModules(lab.frame);
const levelText = (await lab.frame.locator('[data-fk="name:calendrier"]').locator('xpath=..').locator('.lvl').first().innerText().catch(() => '')).trim();
check('la ligne de Calendrier+ porte la pastille « Alpha » (le niveau choisi par le porteur)', /(^|\s)alpha$/i.test(levelText.replace(/\s+/g, ' ')), levelText);
await page.keyboard.press('Escape');
await lab.frame.locator('.mod').waitFor({ state: 'hidden' }).catch(() => {});
const app = await lab.openApp('calendrier', APP_URL);
check('l\'app a un cadre', Boolean(app));
await page.waitForTimeout(5000);
await lab.fitPanel(undefined, 700, 400);
const seen = await app.evaluate(() => ({
  origine: window.origin,
  texte: document.body.innerText.replace(/\s+/g, ' ').slice(0, 300),
  stockage: (() => { try { localStorage.setItem('x', '1'); return 'ok'; } catch (error) { return error.name; } })(),
  fenetre: Boolean(document.querySelector('[role="dialog"], dialog, .nu-modal, .cal-modal')),
}));
say('ce que l\'app voit :', JSON.stringify(seen));
check('l\'app est ouverte dans le sous-cadre isolé (origine null, pas de stockage)', seen.origine === 'null' && seen.stockage === 'SecurityError', seen);
check('GFS ne refuse rien à l\'app au démarrage (`_grist_Tables` et `_grist_Tables_column` sont déclarées)', refusals.length === 0, refusals);
await lab.shotPanel(run, '1-ouverte', lab.frame);

// ----- 2. « Créer la table Événements ». (`GFS_Filing` et sa page sont nées avec l'installation, par l'accord de la personne : le départ des mesures est l'app ouverte.)
const tablesBefore = await listTables();
const pagesBefore = await pagesCount();
const create = app.getByRole('button', { name: WORDS.create });
check('le document n\'a aucune table qui convienne : « Créer la table Événements » est proposé', (await create.count()) === 1, await create.count());
check('rien n\'est écrit avant le clic : aucune table de plus', (await listTables()).length === tablesBefore.length, await listTables());
await create.click();
await page.waitForTimeout(3000);
const afterCreate = await listTables();
const made = afterCreate.filter(name => !tablesBefore.includes(name));
say('tables nées du clic :', JSON.stringify(made), 'pages :', pagesBefore, '→', await pagesCount());
check('une seule table naît, nommée par l\'app, sans préfixe de GFS ni de l\'app', made.length === 1 && made[0] === WORDS.table, made);
if (made.length === 1) {
  check('ses six colonnes sont celles de l\'app, dans la langue de l\'interface', JSON.stringify(await columnsOf(made[0])) === JSON.stringify(COLUMNS), await columnsOf(made[0]));
  check('la table ne porte aucune ligne', (await rowsOf(made[0])).length === 0, await rowsOf(made[0]));
}
check('sa page naît avec elle (une page de plus)', (await pagesCount()) === pagesBefore + 1, await pagesCount());
check('GFS ne refuse rien de ce geste', refusals.length === 0, refusals);
await lab.shotPanel(run, '2-creee', lab.frame);

// « Annuler la création » : la table et sa page repartent ; le clic de nouveau la recrée.
const undo = app.getByRole('button', { name: WORDS.undo });
check('« Annuler la création » est proposé après le clic', (await undo.count()) === 1, await undo.count());
if (await undo.count()) {
  await undo.click();
  await page.waitForTimeout(3000);
  const afterUndo = await listTables();
  check('« Annuler la création » retire la table et sa page', afterUndo.length === tablesBefore.length && (await pagesCount()) === pagesBefore, { tables: afterUndo, pages: await pagesCount() });
  check('GFS ne refuse pas non plus l\'annulation', refusals.length === 0, refusals);
}
await app.getByRole('button', { name: WORDS.create }).click();
await page.waitForTimeout(3000);
check('le clic recrée la table', (await listTables()).includes(WORDS.table), await listTables());

// ----- 3. « Choisir dans l'annuaire ».
// « Enregistrer » : le calendrier lit la table neuve (une seule écriture de réglages, au geste).
await app.getByRole('button', { name: WORDS.save, exact: true }).click();
await page.waitForTimeout(2500);
await page.waitForTimeout(1500);
// Le document d'un établissement : l'annuaire de 18 personnes du labo (jeu-annuaire.mjs), posé par GFS comme avec l'accord de la personne.
const CONFIG = {
  v: 1, name: 'Nom', title: 'Fonction', email: 'Email', phone: 'Tel', manager: 'Responsable', relations: [], columns: ['email'],
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true }, { col: 'Teletravail', filter: true }, { col: 'Arrivee', filter: false }],
};
await seedAnnuaire(lab.frame);
await lab.frame.evaluate(async config => {
  const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
  const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
  await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
}, CONFIG);
await page.waitForTimeout(1500);
// Un événement, par le geste de la personne : un clic sur une case vide du mois, la bulle, un titre, Entrée.
const frameBox = await (await lab.frame.frameElement()).boundingBox();
await page.mouse.click(frameBox.x + 395, frameBox.y + 112); // la case du jeudi 3 décembre, au 700 × 400
await page.waitForTimeout(1200);
await lab.shotPanel(run, '3-bulle', lab.frame);
const pick = lab.frame.locator('.mod.an-pk');
const directory = /annuaire|directory/i;
const openPick = async () => {
  await app.getByRole('button', { name: directory }).first().click();
  await pick.waitFor({ state: 'visible' });
  await page.waitForTimeout(600);
};
await openPick();
const heading = (await pick.locator('.mod-title, h2, .mod-head').first().innerText().catch(() => '')).replace(/\s+/g, ' ');
const names = await pick.locator('.an-pk-row').count();
say('fenêtre de choix :', heading, '|', names, 'personnes');
check('la fenêtre de l\'annuaire de GFS s\'ouvre par-dessus l\'app, avec le titre que l\'app a donné et la liste de l\'annuaire', (await pick.innerText()).includes(WORDS.pickTitle) && names === 18, { names });
check('l\'app reste en place derrière la fenêtre', await app.evaluate(() => document.body.innerText.includes('Décembre') || document.body.innerText.includes('December')));
await lab.shotPanel(run, '3-annuaire', lab.frame);

// Annuler : rien ne s'écrit, la bulle de l'app est toujours là.
const rowsBefore = (await rowsOf(WORDS.table)).length;
await pick.getByRole('button', { name: WORDS.cancelPick, exact: true }).click();
await pick.waitFor({ state: 'hidden' });
await page.waitForTimeout(800);
check('« Annuler » ferme la fenêtre sans rien écrire dans le document', (await rowsOf(WORDS.table)).length === rowsBefore, await rowsOf(WORDS.table));
check('la bulle de l\'app est toujours ouverte après l\'annulation', await app.getByRole('button', { name: directory }).count() > 0);

// Choisir : la personne, à la vraie souris ; « Choisir » envoie la personne à l'app.
await openPick();
await pick.locator('.an-pk-row', { hasText: 'Camille Durand' }).click();
await page.waitForTimeout(300);
await lab.shotPanel(run, '3-choisie', lab.frame);
await pick.getByRole('button', { name: WORDS.choose, exact: true }).click();
await pick.waitFor({ state: 'hidden' });
await page.waitForTimeout(800);
const bubbleText = (await app.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
check('la bulle de l\'app montre la personne choisie', bubbleText.includes('Camille Durand'), bubbleText.slice(-300));
await lab.shotPanel(run, '3-dans-la-bulle', lab.frame);
// Un titre, « Enregistrer » : la ligne naît, avec le NOM seul dans la colonne Personne.
await app.getByPlaceholder(WORDS.titlePlaceholder).click();
await page.keyboard.type('Point budget', { delay: 20 });
await app.getByRole('button', { name: WORDS.save, exact: true }).click();
await page.waitForTimeout(3000);
const rows = await rowsOf(WORDS.table);
say('lignes :', JSON.stringify(rows));
check('une ligne est née, avec le nom de la personne dans la colonne Personne', rows.length === rowsBefore + 1 && rows.at(-1)[COLUMNS[5]] === 'Camille Durand', rows.at(-1));
const written = JSON.stringify(rows.at(-1));
check('ni l\'adresse, ni le téléphone, ni la fonction de la personne ne sont écrits', !/camille\.durand@|01 02 03 04 11|Cheffe du service/.test(written), written);
check('GFS ne refuse rien de tout cela', refusals.length === 0, refusals);

// Depuis la fiche d'un événement : « Ajouter une personne de l'annuaire ». CONSTAT (app, `app/shell.js:219` à 2300b6c) : `adapter.personRefusal?.() ?? 'person.notGfs'` donne « Dans Grist Factory
// Suite seulement » quand l'adaptateur répond `null` (« rien ne s'y oppose »), donc le bouton de la fiche reste grisé même dans GFS, alors que la bulle de création, elle, est dégrisée.
await page.waitForTimeout(1000);
await app.getByText('Point budget', { exact: false }).first().click();
await page.waitForTimeout(1200);
await lab.shotPanel(run, '4-fiche', lab.frame);
const add = app.getByRole('button', { name: WORDS.person_add });
const cardState = await add.evaluate(button => ({ disabled: button.getAttribute('aria-disabled'), title: button.title }));
constat('la fiche de l\'événement dégrise « Ajouter une personne de l\'annuaire » dans GFS (la bulle de création le fait)', cardState.disabled !== 'true', cardState);
await page.keyboard.press('Escape');
await page.waitForTimeout(600);

// Le clavier : la fenêtre de choix se ferme à Échap, sans rien écrire ; la bulle de l'app reste là.
await page.mouse.click(frameBox.x + 395 + 90, frameBox.y + 112 + 130); // une case vide, la semaine suivante
await page.waitForTimeout(1200);
await openPick();
await page.keyboard.press('Escape');
await pick.waitFor({ state: 'hidden' });
await page.waitForTimeout(500);
check('Échap ferme la fenêtre de choix sans rien écrire', (await rowsOf(WORDS.table)).length === rowsBefore + 1, await rowsOf(WORDS.table));
check('GFS ne refuse rien du reste', refusals.length === 0, refusals);

check('aucune erreur de l\'app ni de GFS', errors.length === 0 && refusals.length === 0, { errors: errors.slice(0, 3), refusals: refusals.slice(0, 3) });
await lab.browser.close();
