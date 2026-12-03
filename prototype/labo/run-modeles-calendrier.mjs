// « Nouveau > Depuis un modèle » avec la VRAIE Calendrier+, celle que GFS référence (6b4cf9f = 0.34.0 : sa fenêtre « Nouvel agenda » est une galerie de modèles, elle s'ouvre sur le modèle que
// GFS demande), dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris. Le manifeste de GFS déclare `modeles` et `ouverture.modele` (consigne 010 de `consignes/calendar-plus/`).
//   1. La galerie : la pastille « Calendrier+ » dit neuf modèles, libre une fois l'app installée ; ses neuf cartes sont du type « Agenda ».
//   2. « Créer » : l'app s'ouvre sur sa fenêtre « Nouvel agenda », le modèle choisi coché, son nom dans la zone de nom ; rien n'est écrit, GFS ne dit rien.
//   3. « Créer l'agenda » sur un modèle qui a des macros (Calendrier_Macros, Référence `Macro` avec sa colonne d'aide) : chaque geste de l'app passe le courtier de GFS, rien n'est refusé.
//      Les pages de ces trois tables se rangent d'elles-mêmes en retrait sous la page de GFS, à la suite de ses sous-pages (choix du porteur du 03/12 : GFS les range pour
//      toutes les apps ; contrats 6.2, point 5), sans replier la page de GFS à cause d'elles.
//   4. Un second modèle, quand `Calendrier_Events` existe déjà : l'agenda naît ; ce que le courtier refuse est dit (ModifyColumn des options, lot à part de l'app).
// LAB_LANG=fr|en, LAB_SCHEME=light|dark.
import { startLab } from './lab-setup.mjs';
import { say, check, constat } from './lab-common.mjs';
import { installApp } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `modeles-calendrier-${lang}-${scheme}`;
const WORDS = lang === 'fr'
  ? { app: 'Calendrier+', menu: 'Depuis un modèle…', kind: 'Agenda', first: 'Agenda d\'événements innovation', firstId: 'evenements-innovation', second: 'Congés et absences', secondId: 'conges-absences' }
  : { app: 'Calendar+', menu: 'From a template…', kind: 'Calendar', first: 'Innovation events calendar', firstId: 'evenements-innovation', second: 'Leave and absences', secondId: 'conges-absences' };
const APP_URL = /(apps\/calendrier|grist-widget-calendar-plus)\//;
const KNOWN = /(^|grist-plugin-api\.js):\d+ (Applying inline style violates|Refused to apply inline style because it violates)|Applying inline style violates|no access tokens|getAccessToken|CommStub method failed: fetchTable/;

const lab = await startLab({ lang, colorScheme: scheme, user: { Email: 'ana@exemple.org', Name: 'Ana', IsLoggedIn: true, UserID: 101 } });
const { page } = lab;
const warnings = [];
const errors = [];
page.on('console', message => {
  if (process.env.LAB_TRACE && message.type() === 'error') say('console.error :', message.text().slice(0, 900));
  if (message.type() === 'warning' && message.text().startsWith('GFS')) warnings.push(message.text());
  if (message.type() === 'error' && !KNOWN.test(message.text())) errors.push(`${message.text().slice(0, 200)} (${message.location().url || ''})`);
});
page.on('pageerror', error => errors.push(error.message));
await lab.fitPanel(undefined, 700, 400);

let frame = lab.frame;
const restart = async () => {
  await frame.evaluate(() => location.reload());
  await page.waitForTimeout(1000);
  frame = await lab.gfsFrame(/access=full/);
  await lab.gfsReady(frame);
  await page.waitForTimeout(800);
};
const POLICY = /politique de sécurité|security policy/i;
const toast = async () => {
  const text = (await frame.locator('#toast').isVisible()) ? (await frame.locator('#toast').innerText()).replace(/\s+/g, ' ') : '';
  return POLICY.test(text) ? '' : text; // la phrase du relais S8 sur la feuille de thème est dite à part par run-calendrier-agendas.mjs (faits vérifiés 234)
};
const tablesOf = () => frame.evaluate(async () => (await grist.docApi.listTables()).map(String));
const rowsOf = table => frame.evaluate(async name => {
  if (!(await grist.docApi.listTables()).map(String).includes(name)) return null;
  const data = await grist.docApi.fetchTable(name);
  const keys = Object.keys(data).filter(key => key !== 'manualSort');
  return data.id.map((id, i) => Object.fromEntries(keys.map(key => [key, data[key][i]])));
}, table);
// Les colonnes d'une table : { id, type, visibleCol, widgetOptions } d'après `_grist_Tables_column`.
const columnsOf = table => frame.evaluate(async name => {
  const tables = await grist.docApi.fetchTable('_grist_Tables');
  const columns = await grist.docApi.fetchTable('_grist_Tables_column');
  const tableRef = tables.id[tables.tableId.indexOf(name)];
  return columns.id.map((id, i) => ({ id: columns.colId[i], table: columns.parentId[i], type: columns.type[i], visibleCol: columns.visibleCol[i], widgetOptions: columns.widgetOptions[i] }))
    .filter(column => column.table === tableRef);
}, table);
// Les pages du document dans l'ordre du volet : { name (la table, ou « GFS » pour la page qui porte le widget), indentation, pagePos }.
const pagesOf = () => frame.evaluate(async () => {
  const [tables, sections, pages] = await Promise.all(['_grist_Tables', '_grist_Views_section', '_grist_Pages'].map(name => grist.docApi.fetchTable(name)));
  const custom = new Set(sections.id.filter((id, i) => sections.parentKey[i] === 'custom').map(id => sections.parentId[sections.id.indexOf(id)]));
  return pages.id.map((id, i) => {
    const view = pages.viewRef[i];
    const table = tables.id.findIndex((tableId, at) => tables.primaryViewId[at] === view);
    return { name: custom.has(view) ? 'GFS' : (table >= 0 ? tables.tableId[table] : `vue ${view}`), indentation: pages.indentation[i], pagePos: pages.pagePos[i], options: pages.options[i] };
  }).sort((a, b) => a.pagePos - b.pagePos);
});
const gallery = frame.locator('.mod.tp');
const showFiles = async () => { await frame.locator('#floater-files').click(); await frame.locator('.ex').waitFor({ state: 'visible' }); };
const openGallery = async () => {
  await frame.locator('.btn.primary').click();
  await frame.locator('.menu-item', { hasText: WORDS.menu }).click();
  await gallery.waitFor({ state: 'visible' });
  await page.waitForTimeout(500);
};
const card = name => gallery.locator('.tp-card', { hasText: name }).first();
const win = () => lab.appFrame(APP_URL).then(app => app.locator('#app-agenda-window'));

// Installer Calendrier+ par la fenêtre, comme une personne.
await restart();
await lab.openModules(frame);
await installApp(frame, 'calendrier');
await lab.settle(frame);
await page.keyboard.press('Escape');
await frame.locator('.mod').waitFor({ state: 'hidden' });
await restart();
const before = await tablesOf();

// 1. La galerie.
await frame.locator('.ex').waitFor({ state: 'visible' });
await openGallery();
const chip = gallery.locator('.tp-chip', { hasText: WORDS.app });
check('la pastille de l\'app dit ses neuf modèles et n\'est pas grisée', (await chip.getAttribute('aria-disabled')) === null && (await chip.innerText()).includes('9'), await chip.innerText());
await chip.click();
check('Calendrier+ montre ses neuf cartes, libres, sous le type « ' + WORDS.kind + ' »',
  (await gallery.locator('.tp-card').count()) === 9 && (await gallery.locator('.tp-card[aria-disabled="true"]').count()) === 0 && (await gallery.locator('.tp-card', { hasText: WORDS.kind }).count()) === 9,
  { cartes: await gallery.locator('.tp-card').count(), grisees: await gallery.locator('.tp-card[aria-disabled="true"]').count() });
await lab.shotPanel(run, '1-galerie', frame);

// 2. « Créer » : l'app s'ouvre sur sa fenêtre « Nouvel agenda », sur ce modèle, sans rien écrire.
await card(WORDS.first).click();
check('« Créer » est allumé pour un modèle de Calendrier+', (await gallery.locator('[data-act="create"]').getAttribute('disabled')) === null);
await gallery.locator('[data-act="create"]').click();
let app = await lab.appFrame(APP_URL);
let window_ = app.locator('#app-agenda-window');
await window_.waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
await page.waitForTimeout(1000);
check('l\'app s\'ouvre sur « Nouvel agenda », le modèle demandé coché (et lui seul), son nom dans la zone de nom',
  (await window_.isVisible()) && (await window_.locator(`.agenda-card[data-template="${WORDS.firstId}"][aria-checked="true"]`).count()) === 1
  && (await window_.locator('.agenda-card[aria-checked="true"]').count()) === 1 && (await window_.locator('#agenda-name').inputValue()) === WORDS.first,
  { fenetre: await window_.isVisible(), nom: await window_.locator('#agenda-name').inputValue().catch(() => null) });
check('l\'explorateur et la galerie sont fermés, GFS ne dit rien et n\'a rien refusé', (await frame.locator('.ex').isHidden()) && (await gallery.isHidden()) && (await toast()) === '' && warnings.length === 0, { phrase: await toast(), avertissements: warnings });
check('rien n\'est écrit dans le document avant « Créer l\'agenda »', JSON.stringify(await tablesOf()) === JSON.stringify(before), await tablesOf());
const fitted = await window_.locator('.pp-modal-box').boundingBox().catch(() => null);
const panel = await (await lab.frame.frameElement()).boundingBox();
check('la fenêtre tient dans le panneau de 700 × 400', Boolean(fitted) && fitted.x >= panel.x && fitted.y >= panel.y && fitted.x + fitted.width <= panel.x + panel.width + 1 && fitted.y + fitted.height <= panel.y + panel.height + 1, { fitted, panel });
await lab.shotPanel(run, '2-nouvel-agenda', frame);

// 3. « Créer l'agenda » : les tables et les colonnes du modèle, chaque geste accepté par le courtier.
await window_.locator('.pp-modal-primary').click();
await page.waitForTimeout(5000);
const made = (await tablesOf()).filter(name => !before.includes(name));
say('tables nées :', made);
check('trois tables naissent, et seulement elles : agendas, événements, macros', made.slice().sort().join() === 'Calendrier_Agendas,Calendrier_Events,Calendrier_Macros', made);
const agendas = await rowsOf('Calendrier_Agendas');
check('une ligne : l\'agenda, de type `agenda`, au nom du modèle, avec ses réglages', agendas && agendas.length === 1 && agendas[0].Name === WORDS.first && agendas[0].Kind === 'agenda' && String(agendas[0].Settings || '').length > 2, agendas);
const eventColumns = await columnsOf('Calendrier_Events');
const macroColumn = eventColumns.find(column => column.id === 'Macro');
say('colonnes des événements :', eventColumns.map(column => `${column.id}:${column.type}`).join(' '));
check('la colonne `Macro` est une Référence vers les macros, et montre leur nom (colonne d\'aide posée, pas un numéro)', Boolean(macroColumn) && macroColumn.type === 'Ref:Calendrier_Macros' && macroColumn.visibleCol > 0, macroColumn);
check('les colonnes du modèle sont là : thèmes, publics, organisateur, statut', ['Themes', 'Audience', 'Organizer', 'Status'].every(id => eventColumns.some(column => column.id === id)), eventColumns.map(column => column.id));
const events = await rowsOf('Calendrier_Events');
const macros = await rowsOf('Calendrier_Macros');
say('exemples :', { evenements: events && events.length, macros: macros && macros.length });
check('les exemples du modèle sont écrits (événements dans l\'agenda, macros)', events && events.length > 0 && events.every(event => event.Agenda === agendas[0].id) && macros && macros.length > 0, { evenements: events && events.length, macros: macros && macros.length });
const writesRefused = () => warnings.filter(text => /applyUserActions/.test(text));
check('GFS ne refuse aucune écriture de ces gestes (AddTable, AddColumn avec visibleCol, SetDisplayFormula, AddRecord, BulkAddRecord)', writesRefused().length === 0 && (await toast()) === '', { avertissements: writesRefused(), phrase: await toast() });
// Les pages (contrats 6.2, point 5) : GFS range lui-même la page de chaque table que l'app vient de créer, en retrait sous sa propre page, à la suite de ses sous-pages.
const layout = await pagesOf();
say('pages :', layout.map(page => `${page.name}:${page.indentation}`).join(' '));
const main = layout.find(page => page.name === 'GFS');
const appPages = layout.filter(page => made.includes(page.name));
check('GFS range la page de chaque table de l\'app en retrait sous sa page (trois pages, un niveau de plus)', appPages.length === 3 && appPages.every(page => page.indentation === main.indentation + 1), layout);
const after = layout.slice(layout.indexOf(main) + 1);
check('ces pages suivent la page de GFS : aucune page du premier niveau ne s\'intercale', after.length >= 4 && after.every(page => page.indentation > main.indentation), after.map(page => `${page.name}:${page.indentation}`));
// La marque de GFS (`gfs.pages`, réglage de sa section) ne note que les tables de GFS : celles d'une app ne sont rangées qu'une fois, à leur naissance.
const mark = await frame.evaluate(async () => {
  const sections = await grist.docApi.fetchTable('_grist_Views_section');
  return sections.options.filter((text, i) => sections.parentKey[i] === 'custom').join(' ');
});
check('la marque de GFS ne note pas les tables de l\'app', !mark.includes('Calendrier'), mark.slice(0, 200));
// CONSTAT (app 0.28.4) : l'app tente elle-même de ranger ces pages (lectures de `_grist_Views_section` et `_grist_Pages`) ; le courtier refuse ces lectures (non déclarées), sans conséquence maintenant que GFS
// le fait. Consigne 011 : dans GFS, elle ne tente plus.
constat('l\'app ne tente plus de ranger elle-même ses pages quand GFS le fait (lectures de `_grist_Views_section` et `_grist_Pages` refusées)', !warnings.some(text => /_grist_(Views_section|Pages)/.test(text)), warnings.filter(text => /_grist_(Views_section|Pages)/.test(text)).length + ' refus');
check('la fenêtre se ferme et aucune erreur de l\'app', !(await window_.isVisible()) && errors.length === 0, errors);
await lab.shotPanel(run, '3-agenda-cree', frame);

// 4. Un second modèle, `Calendrier_Events` existe : ce que le courtier refuse (ModifyColumn des options d'une colonne qui est déjà là, lot à part de l'app) est dit.
await showFiles();
await openGallery();
await gallery.locator('.tp-chip', { hasText: WORDS.app }).click();
await card(WORDS.second).click();
await gallery.locator('[data-act="create"]').click();
app = await lab.appFrame(APP_URL);
window_ = app.locator('#app-agenda-window');
await window_.waitFor({ state: 'visible', timeout: 30000 }).catch(() => {});
await page.waitForTimeout(1000);
check('la fenêtre s\'ouvre de nouveau sur le second modèle (la même app, non rechargée)', (await window_.isVisible()) && (await window_.locator(`.agenda-card[data-template="${WORDS.secondId}"][aria-checked="true"]`).count()) === 1, await window_.isVisible());
const agendasBefore = (await rowsOf('Calendrier_Agendas')).length;
const warningsBefore = warnings.length;
await window_.locator('.pp-modal-primary').click();
await page.waitForTimeout(5000);
const agendasAfter = await rowsOf('Calendrier_Agendas');
const refused = warnings.slice(warningsBefore).filter(text => /applyUserActions/.test(text));
say('agendas :', agendasAfter.map(item => item.Name), 'avertissements de GFS :', refused, 'fenêtre :', await window_.isVisible(), 'erreur de l\'app :', await window_.locator('.attr-error').innerText().catch(() => ''));
check('le second agenda naît, quoi que le courtier refuse du lot à part', agendasAfter.length === agendasBefore + 1 && agendasAfter.some(item => item.Name === WORDS.second), agendasAfter.map(item => item.Name));
constat('les choix du modèle s\'ajoutent à la colonne `Category` qui existe déjà (ModifyColumn des options : refusé par le courtier, contrats 3.3 point 10)', refused.length === 0, refused);
await lab.shotPanel(run, '4-second-agenda', frame);
check('aucune erreur de script dans l\'app', errors.length === 0, errors);
await lab.browser.close();
