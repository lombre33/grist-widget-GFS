// L'arrivée de GFS (cahier 6.2, point 2 ; contrats 7.4, point 7) dans un vrai Grist, avec les vraies apps, celles que GFS référence, à 700 × 400, à la vraie souris et au vrai clavier : une vue qui
// porte le réglage d'une app s'ouvre sur cette app, sans consigne et sans rien écrire (l'app applique son propre ordre d'arrivée : la ligne, le modèle de la vue, le ★) ; sinon l'explorateur.
//   1. Sans réglage, ou avec un choix retiré (`null`, comme Publipostage+ le retire) : l'explorateur, comme avant.
//   2. Le modèle de la vue de Publipostage+ (`modeleDeLaVue`) : un document, une grille, une présentation (l'extension éteinte : le ★ s'ouvre, comme dans l'app seule ; cochée : la présentation),
//      un modèle disparu (le ★). Rien n'est écrit : ni modèle, ni table, ni réglage ; la barre de GFS est là, « Fichiers » ouvre l'explorateur et Échap ramène à la même app, intacte.
//   3. La fenêtre « Apps et extensions » du premier lancement ne passe pas par-dessus une app qui s'ouvre toute seule ; sans app, elle s'ouvre comme avant.
//   4. Automation+ pour son graphe (`workflow`) : installée, elle s'ouvre ; non installée, l'explorateur ; Publipostage+ et Automation+ servies toutes deux, GFS ne devine pas : l'explorateur.
//   5. Automation+ pour sa table (contrats 2.5, point 4) : 0.15.0 garde son graphe dans la table `Automation_Store` (`Automation` avant la 0.15.6) et n'écrit plus la clé `workflow`. Une vue sans aucun réglage, dont la table a une ligne
//      `Workflow` dans `Automation_Store`, s'ouvre sur Automation+ (la ligne est écrite par la vraie app, à la souris) ; la ligne d'une autre table, ou d'un autre type, ne désigne pas la vue ; un réglage de la
//      vue (le modèle de Publipostage+) parle avant la table. Rien n'est écrit par l'arrivée.
//   Publipostage+ ne s'ouvre seule que sur un modèle choisi (contrats 2.5, point 5 : `reglagesArrivee`, décidé le 12/11) : la date du dernier export, les droits d'accès ou les pièces jointes seuls laissent
//   l'explorateur (la page blanche de l'app n'est plus ce qu'on voit à l'arrivée), un modèle selon la ligne décoché aussi ; coché, ou avec un modèle de la vue, l'app s'ouvre.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark, LAB_READONLY=1 (la section est en lecture seule : l'app s'ouvre aussi, et la fenêtre du premier lancement ne vient pas).
import { startLab } from './lab-setup.mjs';
import { seedFiles } from './seed.mjs';
import { say, check } from './lab-common.mjs';
import { setExtension } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const readonly = process.env.LAB_READONLY === '1';
const run = `arrivee-${lang}-${scheme}${readonly ? '-lecture-seule' : ''}`;
// Les modèles d'essai (seed.mjs) : le ★ du document, le modèle de la vue, une grille, une présentation.
const STAR = { id: '1', name: 'Feuille d’émargement' };
const DOCUMENT = { id: '16', name: 'Contrat de prestation' };
const GRID = { id: '2', name: 'Émargement (grille)' };
const SLIDES = { id: '18', name: 'Support de session' };
const GRAPH = JSON.stringify({ version: 3, active: false, nodes: [], edges: [] });

const lab = await startLab({ lang, colorScheme: scheme, query: readonly ? 'readonly=true' : '' });
const { page } = lab;
const warnings = [];
const errors = [];
page.on('console', message => {
  if (message.type() === 'warning' && message.text().startsWith('GFS')) { warnings.push(message.text()); if (process.env.LAB_TRACE_WARN === '1') say('  [avertissement]', message.text().slice(0, 140)); }
  if (message.type() === 'error' && /127\.0\.0\.1:8911/.test(message.location().url || '')) errors.push(message.text());
});
page.on('pageerror', error => errors.push(error.message));
// L'instant (depuis le chargement du cadre de GFS) où il se déclare prêt : ce que coûte l'arrivée, lecture de la table comprise.
await page.addInitScript(() => {
  new MutationObserver((records, observer) => { if (document.body && document.body.dataset.gfs === 'ready') { window.__gfsReadyAt = Math.round(performance.now()); observer.disconnect(); } }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-gfs'] });
});
await page.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', event => window.__csp.push(`${event.violatedDirective} ${event.blockedURI}`)); });
await lab.fitPanel(undefined, 700, 400);
await seedFiles(lab.frame);
await lab.frame.evaluate(() => grist.docApi.applyUserActions([
  ['UpdateRecord', 'Publipostage_Modeles', 1, { EstParDefaut: true }],
  ['UpdateRecord', 'Publipostage_Modeles', 18, { TypeModele: 'presentation' }],
]));

let frame = lab.frame;
let app = null;

// GFS repart : le cadre se recharge, le document et les réglages de la section restent. `firstRun` : comme une personne qui n'est jamais venue (le navigateur n'a pas retenu la fenêtre du premier lancement).
const restart = async ({ firstRun = false } = {}) => {
  if (firstRun) await frame.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('gfs.premier-lancement.')).forEach(key => localStorage.removeItem(key)));
  await frame.evaluate(() => location.reload());
  await page.waitForTimeout(1000);
  frame = await lab.gfsFrame(/access=full/);
  await lab.gfsReady(frame);
  await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);
};
const options = () => frame.evaluate(() => grist.getOptions());
const setOptions = async (values, rest = {}) => {
  await frame.evaluate(async ({ values, rest }) => { await grist.clearOptions(); for (const [key, value] of Object.entries({ ...values, ...rest })) await grist.setOption(key, value); }, { values, rest });
  await page.waitForTimeout(800);
};
const appIds = () => page.frames().filter(f => /^http:\/\/127\.0\.0\.1:8911\/prototype\/apps\//.test(f.url())).map(f => f.url().match(/\/apps\/([^/]+)\//)[1]);
const explorerShown = async () => !(await frame.locator('.ex').isHidden());
const toast = async () => ((await frame.locator('#toast').isVisible()) ? (await frame.locator('#toast').innerText()).replace(/\s+/g, ' ') : '');
const windowOpen = async () => (await frame.locator('.mod').count()) > 0;
const barShown = () => frame.locator('#floaters').isVisible();
// L'app a fini de démarrer quand son coin d'état a dit quelque chose.
const waitStarted = async id => {
  app = await lab.appFrame(new RegExp(`/apps/${id}/`));
  if (!app) return false; // aucune app ne s'est ouverte : l'essai qui la voulait échoue, les suivants continuent
  if (id === 'publipostage') await app.waitForFunction(() => { const e = document.getElementById('status-msg'); return Boolean(e && e.textContent); }, null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  return true;
};
// Ce que la personne voit de Publipostage+ : le modèle ouvert, son espace (document, grille, présentation) et ce que l'app tient du réglage de la vue.
const shown = () => app.evaluate(() => ({
  id: String(Templates.getCurrentId()), name: document.getElementById('template-name').value, grid: GridEditor.isActive(),
  slides: PageLayout.getFormat() === PageLayout.SLIDE_FORMAT, view: ViewTemplate.getId(), usable: ViewTemplate.usableId(), extension: Extensions.isActive('diapositives'),
}));
// Ce que le document retient : les modèles, les réglages enregistrés de la section, la table du rangement et le nombre de pages.
const snapshot = () => frame.evaluate(async () => JSON.stringify({
  modeles: await grist.docApi.fetchTable('Publipostage_Modeles'), vue: (await grist.docApi.fetchTable('_grist_Views_section')).options,
  tables: await grist.docApi.listTables(), pages: (await grist.docApi.fetchTable('_grist_Pages')).id.length,
}));
// L'arrivée sur Publipostage+ : l'explorateur est caché, la barre est là, et l'app montre ce qu'on attend.
const arrivesOnPublipostage = async (model, label, extra = () => true) => {
  const started = await waitStarted('publipostage');
  const seen = started ? await shown() : null;
  const ok = started && !(await explorerShown()) && appIds().join() === 'publipostage' && (await barShown()) && seen.name === model.name && seen.id === model.id && extra(seen);
  check(label, ok, { seen, explorateur: await explorerShown(), apps: appIds(), barre: await barShown() });
  return seen;
};
const showsExplorer = async label => {
  const ok = (await explorerShown()) && appIds().length === 0 && !(await barShown());
  check(label, ok, { explorateur: await explorerShown(), apps: appIds(), barre: await barShown() });
};

// ===== 0. Le premier départ de l'app écrit lui-même dans le document (des colonnes ajoutées à ses tables) : il passe par la fenêtre des apps, sans consigne, avant la première mesure.
await lab.openModules(frame);
await frame.locator('[data-open="publipostage"]').click();
await waitStarted('publipostage');
await restart();

// ===== 1. Sans réglage, ou avec un choix retiré : l'explorateur, comme avant.
say('--- 1. sans réglage');
await setOptions({});
await restart({ firstRun: true });
await showsExplorer('sans réglage : l\'explorateur, comme avant, sans app ni barre');
if (!readonly) check('sans app, la fenêtre « Apps et extensions » du premier lancement s\'ouvre comme avant', await windowOpen());
else check('en lecture seule, la fenêtre du premier lancement ne s\'ouvre pas', !(await windowOpen()));
await lab.shotPanel(run, '1-sans-reglage', frame);
if (await windowOpen()) await page.keyboard.press('Escape');

await setOptions({ modeleDeLaVue: null });
await restart();
await showsExplorer('un modèle de la vue retiré (`null`, comme Publipostage+ le retire) : l\'explorateur');
await setOptions({ modeleDeLaVue: '' });
await restart();
await showsExplorer('un modèle de la vue vide : l\'explorateur');
await setOptions({}, { 'gfs.depart': 'publipostage', autre: 'x' });
await restart();
await showsExplorer('des clés de GFS ou inconnues seules ne désignent aucune app : l\'explorateur');

// ===== 2. Le modèle de la vue : un document.
say('--- 2. le modèle de la vue est un document');
await setOptions({ modeleDeLaVue: DOCUMENT.id });
const before = await snapshot();
const rangementBefore = await lab.rangement(frame);
const optionsBefore = await options();
await lab.forgetActions();
await restart({ firstRun: true });
await arrivesOnPublipostage(DOCUMENT, 'le modèle de la vue (un document) : Publipostage+ s\'ouvre sur lui, l\'explorateur reste fermé, la barre de GFS est là');
check('GFS n\'a rien dit (ni phrase, ni fenêtre), même pour un navigateur où le premier lancement n\'a jamais eu lieu', (await toast()) === '' && !(await windowOpen()), { phrase: await toast(), fenetre: await windowOpen() });
const after = await snapshot();
check('rien n\'est écrit : ni modèle, ni réglage enregistré, ni table, ni page', after === before, { avant: JSON.parse(before).tables, apres: JSON.parse(after).tables });
const rangementAfter = await lab.rangement(frame);
check('la table du rangement n\'a pas été créée ni touchée', JSON.stringify(rangementBefore) === JSON.stringify(rangementAfter), { avant: rangementBefore, apres: rangementAfter });
check('les réglages de la section sont intacts, aucune clé de GFS n\'y est ajoutée', JSON.stringify(await options()) === JSON.stringify(optionsBefore), { avant: optionsBefore, apres: await options() });
const actions = await lab.actions();
say('ce que le moteur a reçu pendant l\'arrivée :', JSON.stringify([...new Set(actions)]));
check('aucune action de structure ni d\'écriture de GFS (pas d\'AddTable, ni d\'écriture dans GFS_Filing)', !actions.some(action => /^AddTable|GFS_Filing|^RemoveTable|^RenameTable/.test(action)), actions);
await lab.shotPanel(run, '2-modele-de-la-vue', frame);

// La barre de GFS et l'explorateur : « Fichiers » ouvre l'explorateur, Échap ramène à la même app, restée vivante.
await app.evaluate(() => { window.__marque = 'vivante'; });
await frame.locator('#floater-files').click();
await frame.locator('.ls-row').first().waitFor();
check('« Fichiers » (la barre) ouvre l\'explorateur par-dessus l\'app', await explorerShown());
await page.keyboard.press('Escape');
await page.waitForTimeout(600);
check('Échap ramène au même modèle, dans la même app (le cadre n\'a pas été rechargé)', !(await explorerShown()) && (await app.evaluate(() => window.__marque)) === 'vivante' && (await shown()).name === DOCUMENT.name, { seen: await shown() });

// ===== 3. Une grille, une présentation, un modèle disparu.
say('--- 3. une grille, une présentation, un modèle disparu');
await setOptions({ modeleDeLaVue: GRID.id });
await restart();
await arrivesOnPublipostage(GRID, 'le modèle de la vue (une grille) : Publipostage+ s\'ouvre sur la grille', seen => seen.grid);
await lab.shotPanel(run, '3-grille', frame);

await setOptions({ modeleDeLaVue: SLIDES.id });
await restart();
await arrivesOnPublipostage(STAR, 'une présentation, l\'extension « Diapositives » éteinte : l\'app ouvre le ★, comme dans l\'app seule (rien d\'écrit, la vue garde son choix)', seen => !seen.extension && seen.view === SLIDES.id && seen.usable === null);

await setOptions({ modeleDeLaVue: '9999' });
await restart();
await arrivesOnPublipostage(STAR, 'un modèle disparu : l\'app l\'ignore et ouvre le ★', seen => seen.view === '9999' && seen.usable === null);

// Les autres réglages de l'app ne disent pas quoi ouvrir (contrats 2.5, point 5 : `reglagesArrivee`) : sans modèle, la vue arrive sur l'explorateur, et non sur la page blanche de l'app.
const RULES = [{ column: 'Statut', operator: '=', value: 'A', modeleId: DOCUMENT.id }];
const RIGHTS = { source: 'personne', table: 'Equipe', emailColumn: 'Email', readOnlyColumn: 'Lecture_seule', exportColumn: '', commentsColumn: '', cleanReading: false };
await setOptions({ modeleDeLaVue: null, dateDernierExport: 'Date' });
await restart();
await showsExplorer('la colonne de la date du dernier export, sans modèle de la vue : l\'explorateur (Publipostage+ n\'aurait que sa page blanche)');
await setOptions({ droitsAcces: RIGHTS, pp_attach_column: 'Pieces', pp_attach_mode: 'add' });
await restart();
await showsExplorer('les droits d\'accès et la colonne des pièces jointes, sans modèle de la vue : l\'explorateur');
await setOptions({ modeleSelonLigne: { enabled: false, rules: RULES, otherwise: 'default' }, dateDernierExport: 'Date' });
await restart();
await showsExplorer('le modèle selon la ligne décoché (ses règles sont gardées) : l\'explorateur');
await setOptions({ modeleSelonLigne: { enabled: true, rules: RULES, otherwise: 'default' } });
await restart();
await arrivesOnPublipostage(STAR, 'le modèle selon la ligne coché, sans modèle de la vue : l\'app s\'ouvre, sur son ordre habituel (aucune ligne retenue : le ★)');
await setOptions({ modeleDeLaVue: DOCUMENT.id, droitsAcces: RIGHTS, dateDernierExport: 'Date' });
await restart();
await arrivesOnPublipostage(DOCUMENT, 'le modèle de la vue avec les autres réglages de l\'app : Publipostage+ s\'ouvre sur le modèle');

// ===== 4. L'extension cochée : la présentation s'ouvre. Cocher écrit la table du rangement (l'accord de la personne) : après les mesures « rien n'est écrit ».
if (!readonly) {
  say('--- 4. la présentation, l\'extension cochée');
  await lab.openModules(frame);
  await setExtension(frame, 'ext:publipostage/diapositives', true);
  await lab.settle(frame);
  await frame.locator('.mod [data-fk="close"]').click();
  await setOptions({ modeleDeLaVue: SLIDES.id });
  await restart();
  await arrivesOnPublipostage(SLIDES, 'une présentation, l\'extension cochée : l\'app s\'ouvre sur la présentation', seen => seen.extension && seen.slides);
  await lab.shotPanel(run, '4-presentation', frame);
}

// ===== 5. Automation+ pour son graphe.
if (!readonly) {
  say('--- 5. Automation+');
  await setOptions({ workflow: GRAPH });
  await restart();
  await showsExplorer('le graphe d\'Automation+ dans la vue, l\'app non installée : l\'explorateur (rien ne s\'installe sans un geste)');
  app = await lab.openApp('automation', /\/apps\/automation\//, frame);
  await page.waitForTimeout(3000);
  await restart();
  await page.waitForTimeout(1500);
  check('le graphe d\'Automation+ dans la vue, l\'app installée : Automation+ s\'ouvre, l\'explorateur reste fermé', !(await explorerShown()) && appIds().join() === 'automation' && (await barShown()), { explorateur: await explorerShown(), apps: appIds() });
  await lab.shotPanel(run, '5-automation', frame);

  await setOptions({ workflow: GRAPH, modeleDeLaVue: DOCUMENT.id });
  await restart();
  await showsExplorer('Publipostage+ et Automation+ toutes deux servies et installées : GFS ne devine pas, l\'explorateur');

  await setOptions({ modeleDeLaVue: DOCUMENT.id });
  await restart();
  await arrivesOnPublipostage(DOCUMENT, 'le modèle de la vue seul, Automation+ installée : Publipostage+ s\'ouvre sur le modèle');

  await setOptions({ workflow: GRAPH, dateDernierExport: 'Date', droitsAcces: RIGHTS });
  await restart();
  await page.waitForTimeout(1500);
  check('le graphe d\'Automation+ avec seulement la date d\'export et les droits de Publipostage+ : une seule app est servie, Automation+ s\'ouvre', !(await explorerShown()) && appIds().join() === 'automation' && (await barShown()), { explorateur: await explorerShown(), apps: appIds() });
}

// ===== 6. Automation+ pour sa table : le graphe est dans `Automation_Store`, la vue n'a aucun réglage.
if (!readonly) {
  say('--- 6. Automation+ pour sa table');
  const automationRows = () => frame.evaluate(async () => {
    if (!(await grist.docApi.listTables()).includes('Automation_Store')) return null;
    const data = await grist.docApi.fetchTable('Automation_Store');
    return data.id.map((id, i) => ({ id, Type: data.Type[i], Table: data.Table[i] }));
  });
  const readyAt = () => frame.evaluate(() => window.__gfsReadyAt ?? null);
  const visibleText = text => app.locator(`text="${text}" >> visible=true`);
  const arrivesOnAutomation = async label => {
    const ok = !(await explorerShown()) && appIds().join() === 'automation' && (await barShown());
    check(label, ok, { explorateur: await explorerShown(), apps: appIds(), barre: await barShown() });
  };

  await setOptions({});
  await restart();
  await showsExplorer('Automation+ installée, sa table pas encore créée, aucun réglage : l\'explorateur (GFS ne crée rien pour la chercher)');
  check('la table `Automation_Store` n\'existe toujours pas', (await automationRows()) === null, await automationRows());
  const waited = { sansTable: await readyAt() };

  // La vraie app, à la souris : elle demande l'accord, crée sa table, et range le graphe dans une ligne `Workflow`.
  app = await lab.openApp('automation', /\/apps\/automation\//, frame);
  await app.getByRole('button', { name: /Créer la table|Create the table/ }).click();
  for (const kind of lang === 'fr' ? ['Déclencheur', 'Action'] : ['Trigger', 'Action']) {
    await app.locator('#add-node').click();
    await visibleText(kind).last().click();
    await page.waitForTimeout(500);
  }
  let rows = null;
  for (let i = 0; i < 40 && !(rows && rows.some(row => row.Type === 'Workflow')); i++) { await page.waitForTimeout(500); rows = await automationRows(); }
  const workflow = rows && rows.find(row => row.Type === 'Workflow');
  check('l\'app a rangé son graphe dans une ligne `Workflow` de la table `Automation_Store`', Boolean(workflow), rows);
  check('et n\'a rien écrit dans les réglages de la vue (pas de clé `workflow`)', ((await options()) || {}).workflow === undefined, await options());
  const viewTable = workflow ? workflow.Table : null;

  // L'arrivée : la vue n'a aucun réglage, la table dit qu'elle est celle d'Automation+.
  const beforeTable = JSON.stringify({ options: await options(), tables: await frame.evaluate(() => grist.docApi.listTables()) });
  await lab.forgetActions();
  await restart();
  await page.waitForTimeout(1500);
  await arrivesOnAutomation('la ligne `Workflow` de la table de la vue, aucun réglage : Automation+ s\'ouvre, l\'explorateur reste fermé, la barre de GFS est là');
  waited.parTable = await readyAt();
  const written = await lab.actions();
  say('ce que le moteur a reçu pendant l\'arrivée :', JSON.stringify([...new Set(written)]));
  // La table du rangement existe depuis la partie 4 : GFS y pose, au démarrage, sa ligne de sonde (pour apprendre l'adresse de la personne, contrats 6.4, point 6), puis la retire. Ce n'est pas l'arrivée.
  const probeOnly = action => /^AddRecord GFS_Filing \[@sonde\]$|^RemoveRecord GFS_Filing$/.test(action);
  check('l\'arrivée n\'écrit ni table, ni réglage de la vue, ni rangement (hors la sonde d\'identité de GFS)', !written.some(action => !probeOnly(action) && /^AddTable|^RemoveTable|^RenameTable|GFS_Filing|_grist_Views_section/.test(action)) && !written.some(action => /Automation/.test(action) && !/^AddRecord Automation|^UpdateRecord Automation/.test(action)), written);
  check('les réglages de la section et la liste des tables sont intacts', JSON.stringify({ options: await options(), tables: await frame.evaluate(() => grist.docApi.listTables()) }) === beforeTable);
  await lab.shotPanel(run, '6-automation-par-sa-table', frame);

  // Un réglage de la vue parle avant la table : le modèle de Publipostage+.
  await setOptions({ modeleDeLaVue: DOCUMENT.id });
  await restart();
  await arrivesOnPublipostage(DOCUMENT, 'le modèle de la vue de Publipostage+ parle avant la table : Publipostage+ s\'ouvre, même avec la ligne `Workflow` d\'Automation+');

  // Les autres réglages de Publipostage+ (droits, date du dernier export) ne parlent pas avant la table : la table est lue, Automation+ s'ouvre.
  await setOptions({ dateDernierExport: 'Date', droitsAcces: RIGHTS });
  await restart();
  await page.waitForTimeout(1500);
  await arrivesOnAutomation('la date d\'export et les droits de Publipostage+ ne parlent pas avant la table : Automation+ s\'ouvre par sa ligne `Workflow`');

  // La ligne ne désigne pas la vue : une autre table, ou un autre type de ligne.
  const rowId = workflow ? workflow.id : 0;
  const setRow = values => frame.evaluate(({ rowId, values }) => grist.docApi.applyUserActions([['UpdateRecord', 'Automation_Store', rowId, values]]), { rowId, values });
  await setOptions({});
  await setRow({ Table: 'Une_autre_table' });
  await restart();
  await showsExplorer('la ligne `Workflow` est celle d\'une autre table : l\'explorateur');
  waited.autreTable = await readyAt();
  await setRow({ Table: viewTable, Type: 'Log' });
  await restart();
  await showsExplorer('une ligne `Log` de cette table n\'est pas un graphe : l\'explorateur');
  await setRow({ Type: 'Workflow' });
  await restart();
  await page.waitForTimeout(1500);
  await arrivesOnAutomation('la ligne rétablie : Automation+ s\'ouvre de nouveau (le refus d\'avant n\'était pas un hasard de délai)');
  say('instant où GFS se déclare prêt (ms depuis le chargement du cadre) :', JSON.stringify({ ...waited, parTableRetablie: await readyAt() }));
}

// En lecture seule, le courtier refuse (GFS_LECTURE_SEULE) les écritures que l'app tente à son premier départ (la migration de ses colonnes, dans un document que la lecture seule n'a pas laissé la migrer d'abord) :
// ce sont ces refus-là, et eux seuls, que l'essai n'écarte pas ; ils ne viennent pas de l'arrivée.
// Ni l'un ni l'autre ne vient de l'arrivée. 1) En lecture seule : les refus du courtier (ci-dessus). 2) À la création de sa table, Automation+ demande une colonne « Auteur » à formule déclenchée (`user.Email`) ; sans la capacité
// « formules » (contrats 3.4, point 2), le courtier refuse, et l'app recrée la table sans formule (sa colonne Auteur reste vide, store.js, `ensureTables`) : un constat de la 0.15.0 dans GFS, dit plus bas, pas une erreur de l'arrivée.
const formulaRefusal = text => /automation : GristDocAPI\.applyUserActions refusé \(GFS_REFUSE\) : Action 1 refusée : Une colonne à formule demande la capacité « formules »/.test(text);
const expected = text => (readonly && /GFS_LECTURE_SEULE|Document ouvert en lecture seule/.test(text)) || formulaRefusal(text);
say('refus attendus (lecture seule : migration des colonnes de l\'app ; Automation+ : la colonne Auteur à formule) :', warnings.filter(expected).length + errors.filter(expected).length, '— dont la colonne Auteur d\'Automation+ :', warnings.filter(formulaRefusal).length);
check('aucune phrase d\'avertissement de GFS (courtier, refus) pendant tout l\'essai', warnings.filter(text => !expected(text)).length === 0, warnings.filter(text => !expected(text)));
check('aucune erreur de script', errors.filter(text => !expected(text)).length === 0, errors.filter(text => !expected(text)));
// Le seul refus connu et accepté (rapport.md, « Accepté ») : le style en ligne que pose le script d'API de Grist dans le cadre de GFS ; il vient à chaque chargement de GFS, sans effet visible.
const refused = { gfs: (await frame.evaluate(() => window.__csp || [])).filter(item => item !== 'style-src-elem inline'), app: app ? await app.evaluate(() => window.__csp || []).catch(() => []) : [] };
check('aucun refus de la politique de sécurité du contenu, hors le style en ligne que le script de Grist pose chez GFS (connu, accepté)', refused.gfs.length === 0 && refused.app.length === 0, refused);
await lab.browser.close();
