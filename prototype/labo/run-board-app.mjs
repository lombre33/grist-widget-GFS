// Board+ (la VRAIE app, dépôt `grist-widget-boardPlus` à a7d01b4 = 0.10.0, kit 0.51.0 dans l'app) dans GFS, dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris (inscription au catalogue,
// demande du 23/12 : `gfs.json` copié tel quel dans `manifestes/board.json`, ses vingt modèles dans `modeles/board/`). Ce que GFS donne à l'app, et ce que l'app fait de ce que GFS lui donne :
//   1. L'app s'installe par sa carte (« Installer », puis « Ouvrir »), sans pastille de niveau (le porteur ne l'a pas choisi), s'ouvre dans le sous-cadre isolé (origine « null », sans stockage), démarre
//      sans refus du courtier et sans erreur.
//   2. Rien n'est créé sans accord : « Nouveau tableau » ouvre la fenêtre « Préparer le document » de l'app (les huit tables `Board_`), « Annuler » n'écrit rien, « Créer les tables » crée les huit
//      tables que dit le manifeste (préfixe `Board_`), sans refus du courtier ; GFS range leurs huit pages en retrait sous la sienne (contrats 6.2, point 5).
//   3. Un tableau est un fichier : une note posée par la personne écrit une ligne de `Board_Boards` (type `tableau`, auteur = le nom que GFS donne à l'app) et une ligne de `Board_Elements` ; l'explorateur
//      le liste sous son nom, au type « Tableau blanc », avec un poids que comptent ses éléments (`poids.liees`) ; un double-clic le rouvre dans l'app.
//   4. « Nouveau › Tableau blanc » ouvre un tableau vierge sans rien écrire (l'app écrit au premier geste) ; « Depuis un modèle » : la pastille de Board+ dit vingt modèles, vingt cartes « Tableau blanc » dont huit libres
//      et douze grisées tant que l'extension « Design et maquettes » n'est pas posée (grisé, jamais caché ; la raison est dite) ; « Kanban » écrit une ligne nommée et ses éléments.
//   5. « Nouveau › Importer » : les six formats de Board+ (au nom de l'app) à côté du Markdown de Publipostage+ (deux articles pour `.md`, chacun avec son app) ; un fichier FreeMind choisi arrive à l'app,
//      qui montre son aperçu ; « Annuler » n'écrit rien, « Poser sur le tableau » écrit le tableau.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark.
import { startLab } from './lab-setup.mjs';
import { say, check, constat, fileChooser, importMenu } from './lab-common.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { downloaded, listOf } from './lab-zip.mjs';

const lang = process.env.LAB_LANG || 'fr';
const { t } = createI18n(lang);
const scheme = process.env.LAB_SCHEME || 'light';
const run = `board-${lang}-${scheme}`;
const WORDS = lang === 'fr'
  ? { app: 'Board+', newBoard: 'Nouveau tableau', prepare: 'Préparer le document', create: 'Créer les tables', cancel: 'Annuler', kind: 'Tableau blanc', untitled: 'Tableau sans titre', note: 'Première idée',
    menuTemplate: 'Depuis un modèle…', designExt: 'Design et maquettes', kanban: 'Kanban', mm: 'Carte mentale FreeMind ou Freeplane', mdBoard: 'Plan en Markdown', mdDoc: 'Markdown', pose: 'Poser sur le tableau', preview: 'Importer une carte mentale', mindName: 'Ouvrir l’atelier d’été', importWord: 'Importer' }
  : { app: 'Board+', newBoard: 'New board', prepare: 'Set up the document', create: 'Create the tables', cancel: 'Cancel', kind: 'Whiteboard', untitled: 'Untitled board', note: 'First idea',
    menuTemplate: 'From a template…', designExt: 'Design and mockups', kanban: 'Kanban', mm: 'FreeMind or Freeplane mind map', mdBoard: 'Markdown outline', mdDoc: 'Markdown', pose: 'Add to the board', preview: 'Import a mind map', mindName: 'Ouvrir l’atelier d’été', importWord: 'Import' };
const TABLES = ['Board_Boards', 'Board_Elements', 'Board_Images', 'Board_Comments', 'Board_Votes', 'Board_Live', 'Board_Answers', 'Board_Versions']; // huit depuis la 0.11.0 (versions nommées)
const APP_URL = /(apps\/board|grist-widget-boardPlus)\//;
const IMPORTED = 'atelier'; // le tableau importé porte le nom du fichier
const FIXTURE = new URL('../apps/board/test/fixtures/atelier.mm', import.meta.url).pathname;
const KNOWN = /(^|grist-plugin-api\.js):\d+ (Applying inline style violates|Refused to apply inline style because it violates)|Applying inline style violates|no access tokens|getAccessToken|CommStub method failed: fetchTable/;

const lab = await startLab({ lang, colorScheme: scheme, user: { Email: 'ana@exemple.org', Name: 'Ana', IsLoggedIn: true, UserID: 101 } });
const { page } = lab;
const refusals = [];
const errors = [];
page.on('console', message => {
  if (message.type() === 'warning' && message.text().startsWith('GFS')) refusals.push(message.text());
  if (message.type() === 'error' && !KNOWN.test(message.text())) errors.push(`${message.text().slice(0, 200)} (${message.location().url || ''})`);
});
page.on('pageerror', error => errors.push(error.message));
await lab.fitPanel(undefined, 700, 400);

const frame = lab.frame;
const tablesOf = () => frame.evaluate(async () => (await grist.docApi.listTables()).map(String));
const rowsOf = table => frame.evaluate(async name => {
  const data = await grist.docApi.fetchTable(name);
  const keys = Object.keys(data).filter(key => key !== 'manualSort');
  return data.id.map((id, i) => Object.fromEntries(keys.map(key => [key, data[key][i]])));
}, table);
// Les pages du document : { view, indentation, pagePos }, dans l'ordre du volet.
const pagesOf = () => frame.evaluate(async () => {
  const pages = await grist.docApi.fetchTable('_grist_Pages');
  return pages.id.map((id, i) => ({ view: pages.viewRef[i], indentation: pages.indentation[i], pagePos: pages.pagePos[i] })).sort((a, b) => a.pagePos - b.pagePos);
});
const showFiles = async () => { await frame.locator('#floater-files').click(); await frame.locator('.ex').waitFor({ state: 'visible' }); await page.waitForTimeout(800); };
const row = text => frame.locator('.ls-row', { hasText: text }).first();
const gallery = frame.locator('.mod.tp');
const { pickWith } = fileChooser(page);
const { openNew, openImport, subItem, sub } = importMenu(page, () => frame, WORDS.importWord);
const panelBox = async () => (await lab.frame.frameElement()).boundingBox();

// ----- 1. Installer, ouvrir.
await frame.waitForFunction(() => Boolean(document.body) && document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await lab.openModules(frame);
const line = frame.locator('[data-fk="name:board"]');
check('Board+ est dans la fenêtre « Apps et extensions »', (await line.count()) === 1 && (await line.innerText()).includes(WORDS.app), await line.count());
check('sa ligne ne porte aucune pastille de niveau (le porteur n\'en a pas choisi : pas de `maturite` au manifeste)', (await line.locator('xpath=..').locator('.lvl').count()) === 0, await line.locator('xpath=..').locator('.lvl').allInnerTexts());
await page.keyboard.press('Escape');
await frame.locator('.mod').waitFor({ state: 'hidden' }).catch(() => {});
const app = await lab.openApp('board', APP_URL);
check('l\'app a un cadre', Boolean(app));
await page.waitForTimeout(4000);
const seen = await app.evaluate(() => ({
  origine: window.origin,
  stockage: (() => { try { localStorage.setItem('x', '1'); return 'ok'; } catch (error) { return error.name; } })(),
  texte: document.body.innerText.replace(/\s+/g, ' ').slice(0, 200),
}));
say('ce que l\'app voit :', JSON.stringify(seen));
check('l\'app est ouverte dans le sous-cadre isolé (origine null, pas de stockage)', seen.origine === 'null' && seen.stockage === 'SecurityError', seen);
check('GFS ne refuse rien à l\'app au démarrage', refusals.length === 0, refusals);
await lab.shotPanel(run, '1-ouverte', frame);

// ----- 2. L'accord avant la création des tables.
const tablesBefore = await tablesOf();
const pagesBefore = await pagesOf();
await app.getByRole('button', { name: WORDS.newBoard }).click();
await app.getByText(WORDS.prepare).waitFor({ timeout: 10000 });
const asked = await app.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
check('l\'app demande l\'accord en nommant les huit tables qu\'elle crée', TABLES.every(name => asked.includes(name)), asked.slice(0, 300));
check('rien n\'est écrit avant l\'accord', JSON.stringify(await tablesOf()) === JSON.stringify(tablesBefore), await tablesOf());
await lab.shotPanel(run, '2-accord', frame);
await app.getByRole('button', { name: WORDS.cancel }).click();
await page.waitForTimeout(1500);
check('« Annuler » n\'écrit rien : aucune table de plus', JSON.stringify(await tablesOf()) === JSON.stringify(tablesBefore), await tablesOf());
await app.getByRole('button', { name: WORDS.newBoard }).click();
await app.getByRole('button', { name: WORDS.create }).click();
await page.waitForTimeout(6000);
const made = (await tablesOf()).filter(name => !tablesBefore.includes(name));
say('tables nées :', made);
check('huit tables naissent, celles du manifeste (préfixe `Board_`), et seulement elles', made.slice().sort().join() === TABLES.slice().sort().join(), made);
const pagesAfter = await pagesOf();
const newPages = pagesAfter.slice(1).filter(item => !pagesBefore.some(old => old.view === item.view));
const main = pagesAfter[0];
check('GFS range les huit pages de l\'app en retrait sous sa page (contrats 6.2, point 5)', newPages.length === TABLES.length && newPages.every(item => item.indentation === main.indentation + 1), { avant: pagesBefore.length, apres: pagesAfter });
check('GFS ne refuse aucun des gestes de l\'app (sept AddTable, leurs colonnes)', refusals.length === 0, refusals);

// ----- 3. Un tableau est un fichier.
const box = await panelBox();
await page.mouse.dblclick(box.x + 380, box.y + 80); // plus haut que les boutons de départ du tableau vide (Board+ 0.19.0, page du 23/12)
await page.waitForTimeout(800);
await page.keyboard.type(WORDS.note);
await page.waitForTimeout(500);
await page.keyboard.press('Escape');
await page.waitForTimeout(3500);
const boards = await rowsOf('Board_Boards');
const elements = await rowsOf('Board_Elements');
say('tableaux :', boards.map(item => [item.Name, item.BoardType, item.ModifiedBy]), 'éléments :', elements.map(item => [item.Type, item.Text]));
check('la première note écrit une ligne de `Board_Boards` : type `tableau`, nom vierge, auteur = le nom que GFS donne à l\'app', boards.length === 1 && boards[0].BoardType === 'tableau' && boards[0].Name === WORDS.untitled && boards[0].ModifiedBy === 'Ana', boards);
check('et une ligne de `Board_Elements` rattachée à ce tableau', elements.length === 1 && elements[0].Text === WORDS.note && elements[0].Board === boards[0].id, elements);
check('GFS ne refuse aucune écriture de l\'app', refusals.length === 0, refusals);
await showFiles();
const file = row(WORDS.untitled);
const fileText = (await file.innerText()).replace(/\s+/g, ' ');
say('ligne de l\'explorateur :', fileText);
check('l\'explorateur liste le tableau sous son nom, au type « ' + WORDS.kind + ' »', (await file.count()) === 1 && fileText.includes(WORDS.kind), fileText);
check('son poids compte ses éléments (`poids.liees`) : pas « 0 o »', !/(^|\s)0 (o|B)(\s|$)/.test(fileText), fileText);
await lab.shotPanel(run, '3-explorateur', frame);
await file.dblclick();
await frame.locator('.ex').waitFor({ state: 'hidden' });
await page.waitForTimeout(2500);
const reopened = await app.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
check('un double-clic rouvre le tableau dans l\'app déjà ouverte (sa note est là)', reopened.includes(WORDS.note) || (await app.getByText(WORDS.note).count()) > 0, reopened.slice(0, 200));

// ----- 4. « Nouveau » > Tableau blanc, puis « Depuis un modèle ».
await showFiles();
await openNew();
const newItem = frame.locator('.menu > .menu-item', { hasText: new RegExp(`^${WORDS.kind}`) }).first();
check('le menu « Nouveau » offre « ' + WORDS.kind + ' » (le type de Board+, `actions.ouvrir`)', (await newItem.count()) === 1, await frame.locator('.menu').first().innerText());
await newItem.click();
await frame.locator('.ex').waitFor({ state: 'hidden' });
await page.waitForTimeout(2500);
check('un tableau vierge s\'ouvre sans rien écrire (l\'app écrit au premier geste)', (await rowsOf('Board_Boards')).length === 1 && refusals.length === 0, await rowsOf('Board_Boards'));
await showFiles();
await openNew();
await frame.locator('.menu-item', { hasText: WORDS.menuTemplate }).click();
await gallery.waitFor({ state: 'visible' });
await page.waitForTimeout(600);
const chip = gallery.locator('.tp-chip', { hasText: WORDS.app });
check('la pastille de Board+ dit ses vingt modèles et n\'est pas grisée', (await chip.getAttribute('aria-disabled')) === null && /20/.test(await chip.innerText()), await chip.innerText());
await chip.click();
const cards = gallery.locator('.tp-card');
const greyed = gallery.locator('.tp-card[aria-disabled="true"]');
check('Board+ montre ses vingt cartes sous le type « ' + WORDS.kind + ' » : huit libres, douze grisées (l\'extension « Design et maquettes » n\'est pas posée)',
  (await cards.count()) === 20 && (await greyed.count()) === 12 && (await gallery.locator('.tp-card', { hasText: WORDS.kind }).count()) === 20,
  { cartes: await cards.count(), grisees: await greyed.count() });
const greyedTitles = await greyed.evaluateAll(nodes => nodes.map(node => node.title));
check('chaque carte grisée dit pourquoi (au survol) : l\'extension qui lui manque', greyedTitles.length === 12 && greyedTitles.every(text => new RegExp(WORDS.designExt, 'i').test(text)), greyedTitles.slice(0, 2));
await greyed.first().click({ force: true }); // une carte grisée porte `aria-disabled` : Playwright la tient pour « non activée », le clic reste celui de la vraie souris
const footNote = await gallery.locator('.tp-note').innerText();
check('un clic sur une carte grisée dit la raison au pied de la fenêtre, sans rien créer', new RegExp(WORDS.designExt, 'i').test(footNote) && (await rowsOf('Board_Boards')).length === 1, footNote);
const thumbs = await gallery.locator('.tp-card img').evaluateAll(images => images.map(image => [image.complete, image.naturalWidth]));
check('chaque carte montre sa vignette (servie par GFS, `modeles/board/`)', thumbs.length === 20 && thumbs.every(([complete, width]) => complete && width > 0), thumbs.length);
await lab.shotPanel(run, '4-galerie', frame);
await gallery.locator('.tp-card', { hasText: WORDS.kanban }).first().click();
await gallery.locator('[data-act="create"]').click();
await page.waitForTimeout(6000);
const afterModel = await rowsOf('Board_Boards');
const kanban = afterModel.find(item => item.Name === WORDS.kanban);
const kanbanElements = (await rowsOf('Board_Elements')).filter(item => kanban && item.Board === kanban.id);
check('« Kanban » écrit une ligne nommée et ses éléments (le modèle est posé par l\'app, le courtier ne refuse rien)', Boolean(kanban) && kanban.BoardType === 'tableau' && kanbanElements.length > 0 && refusals.length === 0, { tableaux: afterModel.map(item => item.Name), elements: kanbanElements.length, refus: refusals });
await lab.shotPanel(run, '5-kanban', frame);

// ----- 5. « Nouveau » > Importer.
await showFiles();
await openImport();
const labels = (await sub().locator('.menu-item .menu-label').allInnerTexts()).map(text => text.trim());
const hints = (await sub().locator('.menu-item').allInnerTexts()).map(text => text.replace(/\s+/g, ' '));
say('sous-menu :', labels);
check('le sous-menu liste les six formats de Board+ (Board+ ou Excalidraw, OPML, XMind, FreeMind, Mermaid, Markdown), chacun au type « ' + WORDS.kind + ' » et au nom de l\'app',
  labels.filter(text => /^(Board\+|Carte mentale|Mind map|Plan en|Markdown outline|OPML|XMind|FreeMind|Mermaid)/.test(text)).length >= 6 && hints.filter(text => text.includes(WORDS.kind) && text.includes('Board+')).length === 6, hints);
check('le Markdown de Publipostage+ et celui de Board+ ont chacun leur article, au nom de leur app (la personne choisit)', hints.some(text => text.startsWith(WORDS.mdDoc) && text.includes('Publipostage+')) && hints.some(text => text.startsWith(WORDS.mdBoard) && text.includes('Board+')), hints);
await lab.shotPanel(run, '6-importer', frame);
const rowsBefore = (await rowsOf('Board_Boards')).length;
const picked = await pickWith(() => subItem(WORDS.mm).click(), FIXTURE);
check('le sélecteur de fichier propose les terminaisons de FreeMind (`.mm`)', /\.mm/.test(picked.accept || ''), picked);
await page.waitForTimeout(4000);
const preview = await app.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
check('le fichier choisi arrive à l\'app, qui montre l\'aperçu de la carte mentale', preview.includes(WORDS.preview) && preview.includes(WORDS.mindName), preview.slice(0, 300));
check('rien n\'est écrit pendant l\'aperçu', (await rowsOf('Board_Boards')).length === rowsBefore, await rowsOf('Board_Boards'));
await lab.shotPanel(run, '7-apercu', frame);
await app.locator('#bp-mind').getByRole('button', { name: WORDS.cancel }).click();
await page.waitForTimeout(1500);
check('« ' + WORDS.cancel + ' » n\'écrit rien', (await rowsOf('Board_Boards')).length === rowsBefore, await rowsOf('Board_Boards'));
await showFiles();
await openImport();
await pickWith(() => subItem(WORDS.mm).click(), FIXTURE);
await app.getByText(WORDS.preview).waitFor({ timeout: 10000 });
await app.locator('#bp-mind').getByRole('button', { name: WORDS.pose }).click();
await page.waitForTimeout(4500);
const imported = await rowsOf('Board_Boards');
const mind = imported.find(item => item.Name === IMPORTED);
check('« ' + WORDS.pose + ' » écrit le tableau, au nom du fichier importé, avec ses éléments', Boolean(mind) && (await rowsOf('Board_Elements')).filter(item => item.Board === mind.id).length >= 6, imported.map(item => item.Name));
await lab.shotPanel(run, '8-importe', frame);

// ----- 5 bis. « Télécharger » (consigne 001, faite par l'app en 0.15.0 : `actions.exporter` { tableau: [json, pdf] }) : le tableau sort en deux fichiers côte à côte, le `.json` que
// « Importer » relit et un PDF, fabriqués par l'app dans le cadre caché de GFS (`onFabriquer`, en lecture seule) ; rien n'est écrit dans le document.
await showFiles();
const exportRow = row(IMPORTED);
const exportBefore = await Promise.all(TABLES.map(async name => (await rowsOf(name)).length));
await exportRow.click({ button: 'right' });
await frame.locator('.menu').waitFor();
const downloadItem = frame.getByRole('menuitem', { name: new RegExp('^' + t('files.download').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) });
check('le menu d\'un tableau a un article « Télécharger » actif (dégrisé depuis que Board+ déclare `exporter`)', await downloadItem.count() === 1 && await downloadItem.getAttribute('aria-disabled') !== 'true', await downloadItem.count());
const got = await downloaded(page, () => downloadItem.click());
say('téléchargé :', got.name, got.zip.entries.map(entry => [entry.name, entry.size]));
check('le tableau part en un petit ZIP du nom du tableau, avec un fichier par format', got.name === IMPORTED + '.zip' && JSON.stringify(listOf(got.zip)) === JSON.stringify([IMPORTED + '.json', IMPORTED + '.pdf']), [got.name, listOf(got.zip)]);
const head = name => got.zip.entries.find(entry => entry.name === name)?.head ?? '';
check('le `.json` commence par une accolade (que « Importer » relira)', head(IMPORTED + '.json').startsWith('7b'), head(IMPORTED + '.json'));
check('le PDF commence par « %PDF- » et a un vrai poids', head(IMPORTED + '.pdf').startsWith('255044462d') && (got.zip.entries.find(entry => entry.name === IMPORTED + '.pdf')?.size ?? 0) > 1000, head(IMPORTED + '.pdf'));
check('l\'archive est saine', got.zip.bad === null, got.zip.bad);
const exportAfter = await Promise.all(TABLES.map(async name => (await rowsOf(name)).length));
check('rien n\'est écrit dans le document pendant la fabrication (mêmes lignes dans les huit tables)', JSON.stringify(exportAfter) === JSON.stringify(exportBefore), [exportBefore, exportAfter]);
await page.keyboard.press('Escape').catch(() => {});

// ----- 6. La corbeille : « Mettre à la corbeille », « Restaurer », « Supprimer définitivement » (`suppression.ligne`).
const TRASH = { move: lang === 'fr' ? 'Mettre à la corbeille' : 'Move to trash', purgeNote: 'trash.purged' };
await showFiles();
const victim = rowsOf('Board_Boards').then(list => list.find(item => item.Name === WORDS.untitled));
const victimRow = await victim;
const elementsOf = key => rowsOf('Board_Elements').then(list => list.filter(item => item.BoardKey === key));
const elementsBefore = await elementsOf(victimRow.Key);
// Le contenu d'un tableau tient à six tables : on y pose, pour le tableau jeté, un commentaire, un vote, une image (lourde) et une réponse de sondage ; et un commentaire pour
// le tableau importé, qui doit rester.
const seed = (key, id) => frame.evaluate(async ({ key, id }) => grist.docApi.applyUserActions([
  ['AddRecord', 'Board_Comments', null, { Board: id, BoardKey: key, Key: 'c-' + key, Text: 'bien vu' }],
  ['AddRecord', 'Board_Votes', null, { Board: id, BoardKey: key, Element: 'e', Voter: 'ana' }],
  ['AddRecord', 'Board_Images', null, { Board: id, BoardKey: key, Key: 'i-' + key, Name: 'x.png', Data: 'A'.repeat(50000) }],
  ['AddRecord', 'Board_Answers', null, { Board: id, BoardKey: key, Element: 'e', Round: 1, Voter: 'ana', Value: 'oui' }],
]), { key, id });
await seed(victimRow.Key, victimRow.id);
const keptBoard = (await rowsOf('Board_Boards')).find(item => item.Name === IMPORTED);
await seed(keptBoard.Key, keptBoard.id);
const contentOf = async key => Object.fromEntries(await Promise.all(['Board_Elements', 'Board_Images', 'Board_Comments', 'Board_Votes', 'Board_Answers']
  .map(async table => [table, (await rowsOf(table)).filter(item => item.BoardKey === key).length])));
const victimContent = await contentOf(victimRow.Key);
const keptContent = await contentOf(keptBoard.Key);
say('contenu du tableau jeté', victimContent, 'du tableau gardé', keptContent);
check('le tableau jeté a des lignes dans les cinq tables de contenu', Object.values(victimContent).every(count => count >= 1), victimContent);
await row(WORDS.untitled).click();
await page.keyboard.press('Delete');
await frame.locator('.mod.ask').waitFor();
await frame.locator('[data-fk="ask-yes"]').click(); // la table `GFS_Trash` naît avec l'accord de la personne
await page.waitForTimeout(3500);
const afterTrash = await rowsOf('Board_Boards');
const orphans = await elementsOf(victimRow.Key);
say('éléments du tableau jeté : avant', elementsBefore.map(item => [item.id, item.Board]), 'après', orphans.map(item => [item.id, item.Board]));
check('à la corbeille : la ligne du tableau quitte `Board_Boards`, les autres n\'ont pas bougé', !afterTrash.some(item => item.id === victimRow.id) && afterTrash.length === (await rowsOf('Board_Boards')).length && afterTrash.length >= 2, afterTrash.map(item => item.Name));
check('ses éléments restent dans le document, rattachés par la clé `BoardKey` (c\'est elle qui les rend au tableau restauré)', orphans.length === elementsBefore.length && orphans.every(item => item.BoardKey === victimRow.Key), orphans);
constat('Grist vide la Référence `Board` des éléments quand la ligne du tableau part : le partage (`partage.liees`) ne les tient plus que par la clé tant que l\'app ne les a pas rattachés', orphans.every(item => item.Board !== 0), orphans.map(item => item.Board));
await frame.locator('.tr-row[data-view="trash"]').click();
await page.waitForTimeout(1200);
const binRow = row(WORDS.untitled);
check('la vue « Corbeille » montre le tableau', (await binRow.count()) === 1, await frame.locator('.ex').innerText());
await binRow.click();
await page.keyboard.press('Enter');
await page.waitForTimeout(3500);
const restored = (await rowsOf('Board_Boards')).find(item => item.Name === WORDS.untitled);
check('« Restaurer » rend la ligne au même numéro, avec sa clé', Boolean(restored) && restored.id === victimRow.id && restored.Key === victimRow.Key, restored);
check('et les éléments sont toujours là', (await elementsOf(victimRow.Key)).length === elementsBefore.length);
check('à la corbeille ET restauré, rien du contenu n\'a bougé (commentaires, votes, images, réponses)', JSON.stringify(await contentOf(victimRow.Key)) === JSON.stringify(victimContent), await contentOf(victimRow.Key));
await frame.locator('.tr-row[data-view="me"], .tr-row').first().click().catch(() => {});
await showFiles().catch(() => {});
await row(WORDS.untitled).click();
await page.keyboard.press('Delete');
await frame.locator('.mod.ask').waitFor({ timeout: 5000 }).then(() => frame.locator('[data-fk="ask-yes"]').click()).catch(() => {});
await page.waitForTimeout(3000);
await frame.locator('.tr-row[data-view="trash"]').click();
await page.waitForTimeout(1200);
await row(WORDS.untitled).click();
await page.keyboard.press('Delete');
await frame.locator('.mod.ask').waitFor({ timeout: 5000 });
await frame.locator('[data-fk="ask-yes"]').click();
await page.waitForTimeout(3500);
const leftBoards = (await rowsOf('Board_Boards')).some(item => item.Key === victimRow.Key);
const leftElements = await elementsOf(victimRow.Key);
const bin = await rowsOf('GFS_Trash');
check('« Supprimer définitivement » : la corbeille ne garde plus le tableau', !leftBoards && !bin.some(item => item.Name === WORDS.untitled), bin.map(item => item.Name));
check('et ses éléments quittent le document avec lui (décidé le 23/12 : « tout part avec lui, mais par le système de la corbeille »)', leftElements.length === 0, `${leftElements.length} élément(s) restent dans Board_Elements, sans tableau`);
const leftContent = await contentOf(victimRow.Key);
check('ses commentaires, ses votes, ses images et ses réponses de sondage aussi : aucune ligne ne reste dans les cinq tables', Object.values(leftContent).every(count => count === 0), leftContent);
check('le contenu du tableau gardé n\'a pas bougé', JSON.stringify(await contentOf(keptBoard.Key)) === JSON.stringify(keptContent), await contentOf(keptBoard.Key));
await lab.shotPanel(run, '9-corbeille', frame);

// ----- 7. Ce qui reste.
check('GFS n\'a rien refusé à l\'app, du début à la fin', refusals.length === 0, refusals.slice(0, 3));
check('aucune erreur de l\'app ni de GFS', errors.length === 0, errors.slice(0, 3));
constat('la copie du kit de l\'app (0.51.0) ne rend pas `lecteurs` dans `context()` : Board+ se fie à sa déclaration (demande à GFS du 23/12, à poser en carte)', false, 'FIXED du kit ne nomme pas `lecteurs`');
await lab.browser.close();
