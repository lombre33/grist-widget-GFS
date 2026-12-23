// Les agendas de Calendrier+ comme fichiers de l'explorateur de GFS (consigne 007, lots 1 et 2 ; contrats 2.4, 5.4 point 1 et 11.19) avec la VRAIE app, celle que GFS référence (e80b3d9 = 0.28.0),
// dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris. Le manifeste de GFS déclare `fichiers` (`Calendrier_Agendas`, ses colonnes, `partage.liees`) et `ouverture` (`fichier`, `nouveau`).
//   1. Le menu « Nouveau » propose « Agenda », grisé tant que l'app n'est pas installée, dégrisé ensuite.
//   2. « Nouveau > Agenda » : l'app s'ouvre sur sa fenêtre « Nouvel agenda » ; rien n'est écrit dans le document avant « Créer l'agenda » ; GFS ne refuse rien.
//   3. « Créer l'agenda » : les deux tables du préfixe de l'app naissent (`Calendrier_Agendas`, `Calendrier_Events` et sa Référence `Agenda`), avec la ligne de l'agenda et son type `agenda`.
//   4. Un événement créé à la souris dans cet agenda porte la Référence de son agenda.
//   5. L'explorateur liste l'agenda (nom, type « Agenda ») ; un double-clic l'ouvre dans l'app déjà ouverte (même cadre, non rechargé), puis app fermée (GFS rechargé).
//   6. « Partager… » s'ouvre sur l'agenda comme sur tout fichier (l'activation demande un vrai serveur : labo/run-agendas-liees.mjs).
// LAB_LANG=fr|en, LAB_SCHEME=light|dark ; LAB_LIVE=1 pour jouer le site en ligne de l'app au lieu de sa copie.
import { startLab } from './lab-setup.mjs';
import { say, check, constat } from './lab-common.mjs';
import { installApp, openLine, closeMenus } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `calendrier-agendas-${lang}-${scheme}`;
const WORDS = lang === 'fr'
  ? { agenda: /^Agenda/, type: 'Agenda', title: 'Ajouter un titre', save: 'Enregistrer', share: /^Partager/, setup: 'Table et colonnes', cancel: 'Annuler' }
  : { agenda: /^Calendar/, type: 'Calendar', title: 'Add a title', save: 'Save', share: /^Share/, setup: 'Table and columns', cancel: 'Cancel' };
const NAME = 'Réunions PUI';
const EVENT = 'Point budget';
const APP_URL = /(apps\/calendrier|grist-widget-calendar-plus)\//;

const lab = await startLab({ lang, colorScheme: scheme, live: process.env.LAB_LIVE === '1' });
const { page } = lab;
const warnings = [];
const pagesTried = [];
const PAGES_TRY = /Lecture de _grist_(Views_section|Pages) non déclarée/;
const errors = [];
const KNOWN = /(^|grist-plugin-api\.js):\d+ (Applying inline style violates|Refused to apply inline style because it violates)|Applying inline style violates|no access tokens|getAccessToken|CommStub method failed: fetchTable/;
// `fetchTable` : grist-static journalise le refus d'une table que le document n'a pas (GFS le lit sous essai et le gère : `GFS_Shares` d'un document sans partage, par exemple).
page.on('console', message => {
  if (process.env.LAB_TRACE && message.type() === 'error') say('console.error :', message.text().slice(0, 900));
  // Les lectures de `_grist_Views_section` et `_grist_Pages` : l'app tente son propre rangement des pages, que GFS fait lui-même (consigne 011, contrats 6.2 point 5) ; dites à part (CONSTAT).
  if (message.type() === 'warning' && message.text().startsWith('GFS') && PAGES_TRY.test(message.text())) pagesTried.push(message.text());
  else if (message.type() === 'warning' && message.text().startsWith('GFS')) warnings.push(message.text());
  if (message.type() === 'error' && !KNOWN.test(message.text())) errors.push(`${message.text().slice(0, 200)} (${message.location().url || ''})`);
});
page.on('pageerror', error => errors.push(error.message));
await lab.fitPanel(undefined, 700, 400);

let frame = lab.frame;
let app = null;
const restart = async () => {
  await frame.evaluate(() => location.reload());
  await page.waitForTimeout(1000);
  frame = await lab.gfsFrame(/access=full/);
  await lab.gfsReady(frame);
  await page.waitForTimeout(800);
};
const POLICY = /politique de sécurité|security policy/i;
const rawToast = async () => ((await frame.locator('#toast').isVisible()) ? (await frame.locator('#toast').innerText()).replace(/\s+/g, ' ') : '');
// La phrase du relais S8 sur la feuille de thème du script d'API de Grist est dite à part (CONSTAT plus bas) : les autres phrases de GFS se mesurent ici.
const toast = async () => { const text = await rawToast(); return POLICY.test(text) ? '' : text; };
const tablesOf = () => frame.evaluate(async () => (await grist.docApi.listTables()).map(String));
const rowsOf = table => frame.evaluate(async name => {
  if (!(await grist.docApi.listTables()).map(String).includes(name)) return null;
  const data = await grist.docApi.fetchTable(name);
  const keys = Object.keys(data).filter(key => key !== 'manualSort');
  return data.id.map((id, i) => Object.fromEntries(keys.map(key => [key, data[key][i]])));
}, table);
const typeOf = (table, column) => frame.evaluate(async ([name, col]) => {
  const tables = await grist.docApi.fetchTable('_grist_Tables');
  const columns = await grist.docApi.fetchTable('_grist_Tables_column');
  const id = tables.id[tables.tableId.indexOf(name)];
  const at = columns.id.findIndex((_, i) => columns.parentId[i] === id && columns.colId[i] === col);
  return at < 0 ? null : columns.type[at];
}, [table, column]);
const showFiles = async () => {
  await frame.locator('#floater-files').click();
  await frame.locator('.ls-row').first().waitFor().catch(() => {});
  if (await frame.locator('.tr-row[data-path=""]').first().count()) await frame.locator('.tr-row[data-path=""]').first().click();
};
const row = text => frame.locator('.ls-row', { hasText: text }).first();
// L'appel `origines`, tel que le cadre d'une app le poste à GFS (l'enveloppe de 5.1, comme `section`) ; la réponse revient par un message du cadre parent.
const askOrigins = target => target.evaluate(() => new Promise(resolve => {
  const id = 9000 + Math.floor(Math.random() * 900);
  const timer = setTimeout(() => { removeEventListener('message', on); resolve({ delai: true }); }, 20000);
  function on(event) {
    const data = event.data;
    if (!data || data.gfs !== 0 || data.id !== id || (data.type !== 'reponse' && data.type !== 'erreur')) return;
    clearTimeout(timer);
    removeEventListener('message', on);
    resolve(data.type === 'reponse' ? data.data : { erreur: data.code });
  }
  addEventListener('message', on);
  window.parent.postMessage({ gfs: 0, type: 'appel', id, nom: 'origines' }, '*');
}));
const explorerHidden = () => frame.locator('.ex').isHidden();
const appText = () => app.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')).catch(() => '');
const newMenuItem = async () => {
  await frame.locator('.btn.primary').click();
  await frame.locator('.menu').waitFor();
  await openLine(frame, 'modules');
  return frame.locator('.menu-item', { hasText: WORDS.agenda }).first();
};

// 1. Le menu « Nouveau » : Calendrier+ n'est pas installée, la ligne est là, grisée ; installée, elle ne l'est plus.
await frame.waitForFunction(() => Boolean(document.body) && document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await restart();
let item = await newMenuItem();
check('« Nouveau » propose « Agenda » (le manifeste de Calendrier+ déclare ce type), grisé tant que l\'app n\'est pas installée', (await item.count()) === 1 && (await item.getAttribute('aria-disabled')) === 'true', await item.count());
await lab.shotPanel(run, '0-menu-grise', frame);
await closeMenus(page, frame);
await lab.openModules(frame);
await installApp(frame, 'calendrier');
await lab.settle(frame);
await page.keyboard.press('Escape');
await frame.locator('.mod').waitFor({ state: 'hidden' });
await restart();
const before = await tablesOf();
item = await newMenuItem();
check('Calendrier+ installée, la ligne « Agenda » n\'est plus grisée', (await item.getAttribute('aria-disabled')) !== 'true', await item.getAttribute('aria-disabled'));

// 2. « Nouveau > Agenda » : la fenêtre « Nouvel agenda », rien d'écrit.
await item.click();
app = await lab.appFrame(APP_URL);
const win = app.locator('#app-agenda-window');
await win.waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
await page.waitForTimeout(1000);
check('« Nouveau > Agenda » : Calendrier+ s\'ouvre sur sa fenêtre « Nouvel agenda », l\'explorateur se ferme', (await win.isVisible()) && (await explorerHidden()), { fenetre: await win.isVisible() });
check('GFS ne dit rien et n\'a rien refusé', (await toast()) === '' && warnings.length === 0, { phrase: await toast(), avertissements: warnings });
check('rien n\'est écrit dans le document avant « Créer l\'agenda »', JSON.stringify(await tablesOf()) === JSON.stringify(before), await tablesOf());
const summary = (await win.locator('.attr-summary').innerText().catch(() => '')).replace(/\s+/g, ' ');
say('la phrase de l\'app :', summary);
check('la fenêtre dit les tables qui seront créées', /Calendrier_Agendas/.test(summary) && /Calendrier_Events/.test(summary), summary);
const fitted = await win.locator('.pp-modal-box').boundingBox().catch(() => null);
const panel = await (await lab.frame.frameElement()).boundingBox();
check('la fenêtre tient dans le panneau de 700 × 400', Boolean(fitted) && fitted.x >= panel.x && fitted.y >= panel.y && fitted.x + fitted.width <= panel.x + panel.width + 1 && fitted.y + fitted.height <= panel.y + panel.height + 1, { fitted, panel });
await lab.shotPanel(run, '1-nouvel-agenda', frame);

// 3. « Créer l'agenda ».
await win.locator('#agenda-name').fill(NAME);
await win.locator('.pp-modal-primary').click();
await page.waitForTimeout(3500);
const made = (await tablesOf()).filter(name => !before.includes(name));
say('tables nées :', made);
check('les deux tables du préfixe de l\'app naissent, et seulement elles', made.slice().sort().join() === 'Calendrier_Agendas,Calendrier_Events', made);
const agendas = await rowsOf('Calendrier_Agendas');
check('une ligne : l\'agenda, de type `agenda`, avec sa date et son auteur', agendas && agendas.length === 1 && agendas[0].Name === NAME && agendas[0].Kind === 'agenda' && agendas[0].ModifiedAt > 0, agendas);
check('la colonne `Agenda` des événements est une Référence vers les agendas', (await typeOf('Calendrier_Events', 'Agenda')) === 'Ref:Calendrier_Agendas', await typeOf('Calendrier_Events', 'Agenda'));
check('GFS ne refuse rien de ce geste (AddTable des deux tables, AddRecord de la ligne)', warnings.length === 0, warnings);
check('la fenêtre se ferme et l\'app montre l\'agenda ouvert', !(await win.isVisible()) && (await appText()).includes(NAME), (await appText()).slice(0, 200));
await lab.shotPanel(run, '2-agenda-cree', frame);

// CONSTAT (app, 0.25.0) : dans un document dont la vue n'a aucune table choisie, la fenêtre « Table et colonnes » s'affiche aussi par-dessus l'agenda qu'on vient de créer.
const setup = app.locator('.pp-modal-box', { hasText: WORDS.setup });
const setupShown = await setup.isVisible().catch(() => false);
constat('l\'agenda créé ou ouvert ne laisse pas la fenêtre « Table et colonnes » par-dessus (document dont la vue n\'a pas de table)', !setupShown, 'la fenêtre « Table et colonnes » est affichée');
if (setupShown) { await setup.getByRole('button', { name: WORDS.cancel }).click(); await page.waitForTimeout(800); }
// CONSTAT (GFS, relais S8) : la politique de l'app refuse la feuille de thème en ligne du script d'API de Grist (faits vérifiés 17) ; le relais le dit à la personne.
constat('aucune phrase de GFS sur la politique de sécurité de l\'app à son ouverture', !POLICY.test(await rawToast()), await rawToast());

// 4. Un événement, par le geste de la personne : un clic sur une case vide, la bulle, un titre, Entrée.
const frameBox = await (await lab.frame.frameElement()).boundingBox();
await page.mouse.click(frameBox.x + 395, frameBox.y + 112);
await page.waitForTimeout(1200);
const titleField = app.getByPlaceholder(WORDS.title);
await titleField.click().catch(() => {});
await page.keyboard.type(EVENT, { delay: 20 });
await app.getByRole('button', { name: WORDS.save, exact: true }).click();
await page.waitForTimeout(3000);
const events = await rowsOf('Calendrier_Events');
say('événements :', events);
check('un événement est né dans `Calendrier_Events`, avec la Référence de son agenda', events && events.length === 1 && events[0].Title === EVENT && events[0].Agenda === agendas[0].id, events);
check('GFS ne refuse pas l\'écriture de l\'événement', warnings.length === 0, warnings);
await lab.shotPanel(run, '3-evenement', frame);

// Un deuxième agenda, écrit comme l'app l'écrit, avec son propre événement : ce que GFS ouvre, c'est CET agenda-là.
await frame.evaluate(async () => {
  await grist.docApi.applyUserActions([['AddRecord', 'Calendrier_Agendas', null, { Name: 'Autre agenda', Kind: 'agenda', ModifiedAt: Math.floor(Date.now() / 1000), ModifiedBy: '' }]]);
});
const second = (await rowsOf('Calendrier_Agendas')).find(item => item.Name === 'Autre agenda');
await frame.evaluate(async id => {
  await grist.docApi.applyUserActions([['AddRecord', 'Calendrier_Events', null, { Agenda: id, Title: 'Événement de l\'autre', Start: 1796302800 }]]);
}, second.id);

// ce que GFS dit à l'app de ses agendas (contrats 5.4, point 18) : un document sans partage de GFS, une seule personne, donc « Mes agendas » et modifiable
const origins = await askOrigins(app);
say('`origines` :', origins);
check('`origines` : sans partage de GFS, les deux agendas sont « moi », modifiables, avec leur type et leur numéro de ligne', origins && origins.partage === false && Array.isArray(origins.fichiers)
  && origins.fichiers.length === 2 && origins.fichiers.every(file => file.origine === 'moi' && ['ecriture', 'admin'].includes(file.droit) && file.type === 'agenda'
    && /^\d+$/.test(file.id)) && origins.fichiers.map(file => file.id).sort().join() === `${agendas[0].id},${second.id}`, origins);

// 5. L'explorateur liste l'agenda ; un double-clic l'ouvre dans l'app déjà ouverte, puis app fermée.
await app.evaluate(() => { window.__marque = 'avant'; });
await showFiles();
await row(NAME).waitFor({ timeout: 15000 }).catch(() => {});
const line = (await row(NAME).innerText().catch(() => '')).replace(/\s+/g, ' ');
say('la ligne de l\'agenda :', line);
check('l\'explorateur liste l\'agenda par son nom, avec son type', line.includes(NAME) && line.includes(WORDS.type), line);
await lab.shotPanel(run, '4-explorateur', frame);
await row(NAME).dblclick();
await page.waitForTimeout(2500);
const reopen = { cache: await explorerHidden(), marque: await app.evaluate(() => window.__marque), nom: (await appText()).includes(NAME), phrase: await toast() };
check('le double-clic ouvre l\'agenda dans l\'app déjà ouverte (même cadre, non rechargé), sans phrase de GFS', reopen.cache && reopen.marque === 'avant' && reopen.nom && reopen.phrase === '', reopen);
await restart();
await showFiles();
await row(NAME).dblclick();
app = await lab.appFrame(APP_URL);
for (let i = 0; i < 40 && !(await appText()).includes(EVENT); i++) await page.waitForTimeout(500);
await page.waitForTimeout(1500);
const reopened = await appText();
check('GFS rechargé, le double-clic lance Calendrier+ sur CET agenda : son événement, pas celui de l\'autre agenda', reopened.includes(EVENT) && !reopened.includes('Événement de l’autre') && !reopened.includes('Événement de l\'autre'), reopened.slice(-260));
await showFiles();
await row('Autre agenda').dblclick();
await page.waitForTimeout(3500);
const other = await appText();
check('le double-clic de l\'autre agenda, l\'app étant ouverte : son événement à lui, plus celui du premier', (other.includes('Événement de l’autre') || other.includes('Événement de l\'autre') || other.includes('autre')) && !other.includes(EVENT), other.slice(-260));
await lab.shotPanel(run, '5-rouvert', frame);

// 6. « Partager… » sur l'agenda : l'aperçu dit la table liée, rien n'est posé avant l'accord.
await showFiles();
await row(NAME).click({ button: 'right' });
await frame.getByRole('menuitem', { name: WORDS.share }).click();
await frame.locator('.mod.sh .rt-content').waitFor({ timeout: 15000 });
check('« Partager… » s\'ouvre sur l\'agenda comme sur tout fichier (son nom dans le titre)', (await frame.locator('#share-title').innerText()).includes(NAME), await frame.locator('#share-title').innerText());
// grist-static ne laisse pas à GFS prouver qu'il est propriétaire (pas de serveur) : l'activation, l'aperçu des tables liées et les règles se mesurent dans un VRAI serveur
// (labo/run-agendas-liees.mjs, par le plan de GFS, sept comptes ; labo/run-agendas-origines.mjs pour ce que l'app apprend).
say('la fenêtre « Partager » dans grist-static :', (await frame.locator('.mod.sh').innerText()).replace(/\s+/g, ' ').slice(0, 260));
await lab.shotPanel(run, '6-partager', frame);
check('aucune erreur de l\'app ni de GFS pendant tout le rejeu', warnings.length === 0 && errors.length === 0, { avertissements: warnings, erreurs: errors });
constat('l\'app ne tente plus de ranger elle-même ses pages quand GFS le fait (consigne 011 : lectures de `_grist_Views_section` et `_grist_Pages` refusées)', pagesTried.length === 0, pagesTried.length + ' refus');
await lab.browser.close();
