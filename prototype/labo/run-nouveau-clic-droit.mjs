// Le clic droit dans le vide de l'explorateur ouvre le menu « Nouveau » (idée 4 de docs/idees.md, go du porteur du 03/12), dans un vrai Grist (grist-static), à 700 × 400, à la VRAIE souris
// (Playwright : le bouton droit du pointeur, jamais dispatchEvent) et au vrai clavier. LAB_LANG=fr|en, LAB_SCHEME=light|dark.
//   REPO_DIR="$(realpath ../..)" node lab-server.mjs &  puis  REPO_DIR="$(realpath ../..)" node run-nouveau-clic-droit.mjs
//   1. Dans le vide sous une ligne : le menu « Nouveau » s'ouvre sous le pointeur, avec les articles du bouton ; il tient dans le panneau (retourné vers le haut, ramené du bord) ; le clavier
//      est sur son premier article ; Échap le ferme et rend le clavier à la liste ; « Nouveau dossier » dit le dossier ouvert ; rien n'est écrit tant que la personne n'a pas validé.
//   2. Ailleurs : une ligne garde son menu (« Plus d'actions »), un titre de colonne, la barre de défilement et le volet des dossiers gardent le menu du navigateur (non retenu).
//   3. Une liste vide (la phrase « Aucun fichier »), les vignettes, la corbeille : le même menu. Un clic gauche dehors le ferme ; un second clic droit le déplace, un seul menu à la fois.
//   4. Au clavier : touche Menu / Maj+F10 sur une ligne : le menu de la ligne (comme avant) ; dans une liste vide, ce que le navigateur donne est noté (constat).
import { startLab } from './lab-setup.mjs';
import { seedFiles } from './seed.mjs';
import { say, check, constat } from './lab-common.mjs';
import { collectWarnings } from './lab-gestes.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const run = `nouveau-clic-droit-${lang}-${scheme}`;
const lab = await startLab({ lang, colorScheme: scheme });
const { page } = lab;
const warnings = collectWarnings(page);
await lab.fitPanel(undefined, 700, 400);
await seedFiles(lab.frame);
await lab.frame.evaluate(() => location.reload());
await page.waitForTimeout(1000);
const frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
await page.waitForTimeout(800);

const sleep = ms => page.waitForTimeout(ms);
const shot = name => lab.shotPanel(run, name, frame);
const exact = text => new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\d*\\s*$`);
const panel = async () => (await frame.frameElement()).boundingBox();
const zone = () => frame.locator('.ex-scroll').boundingBox();
const menus = () => frame.locator('.menu[role="menu"]:not(.menu-sub)');
const menuLabels = async () => (await menus().first().locator('.menu-item .menu-label').allInnerTexts()).map(text => text.trim());
const tables = () => frame.evaluate(async () => (await grist.docApi.listTables()).map(String).sort());
// Les `contextmenu` que la page de GFS a vus, après les écouteurs de l'explorateur : l'événement a-t-il été pris (`prevented`) ou laissé au navigateur ?
const seen = () => frame.evaluate(() => window.__ctx.slice());
const newButton = () => frame.locator('.ex-nav-row .btn.primary');
const goTo = async text => { await frame.locator('.tr-row', { hasText: exact(text) }).click(); await sleep(400); };
const rightClick = async (x, y) => { await page.mouse.move(x, y); await page.mouse.click(x, y, { button: 'right' }); await sleep(250); };
const crumbs = async () => (await frame.locator('nav.crumbs').innerText()).replace(/\s+/g, ' ').trim();
// Ce que la page trouve sous un point de la page de Grist (coordonnées du cadre = celles de la page moins le coin du cadre).
const under = async (x, y) => {
  const at = await panel();
  return frame.evaluate(([fx, fy]) => { const node = document.elementFromPoint(fx, fy); return node ? { cls: String(node.className), row: Boolean(node.closest('[data-key]')) } : null; }, [x - at.x, y - at.y]);
};

await frame.evaluate(() => { window.__ctx = []; document.addEventListener('contextmenu', event => window.__ctx.push({ prevented: event.defaultPrevented, x: Math.round(event.clientX), y: Math.round(event.clientY), button: event.button })); });
say('panneau :', await panel());

// Les articles du bouton « Nouveau » : ceux que le clic droit doit montrer aussi.
await newButton().click();
await sleep(250);
const buttonLabels = await menuLabels();
await shot('0-menu-du-bouton');
await page.keyboard.press('Escape');
await sleep(150);
say('articles du bouton :', buttonLabels);
check('le bouton « Nouveau » ouvre le menu : « Nouveau dossier » d\'abord, « Depuis un modèle… » et « Importer » dedans', buttonLabels[0] === t('ex.newFolder') && buttonLabels.includes(t('ex.templates')), buttonLabels);

say('--- 1. dans le vide, sous une ligne ---');
await goTo(t('ex.me'));
await frame.locator('.ls-row.folder', { hasText: 'Facturation' }).dblclick();
await sleep(500);
check('on est dans « Facturation » (une seule ligne : le dessous est vide)', (await crumbs()).includes('Facturation') && (await frame.locator('.ls-row').count()) === 1, await crumbs());
await frame.evaluate(() => { window.__ctx = []; });
const before = await tables();
const area = await zone();
const rowBox = await frame.locator('.ls-row').first().boundingBox();
const bounds = await panel();
const blank = { x: Math.round(area.x + 30), y: Math.round(rowBox.y + rowBox.height + 14) };
say('zone de la liste :', area, '| ligne :', rowBox, '| point visé :', blank, '| dessous :', await under(blank.x, blank.y));
check('le point visé est bien du vide : ni ligne, ni titre', !(await under(blank.x, blank.y)).row);
await rightClick(blank.x, blank.y);
check('un menu s\'ouvre, un seul, et c\'est « Nouveau »', (await menus().count()) === 1 && (await menus().first().getAttribute('aria-label')) === t('ex.new'));
const contextLabels = await menuLabels();
check('ses articles sont ceux du bouton, dans le même ordre', JSON.stringify(contextLabels) === JSON.stringify(buttonLabels), contextLabels);
const box = await menus().first().boundingBox();
say('menu :', box);
const inside = box.x >= bounds.x && box.y >= bounds.y && box.x + box.width <= bounds.x + bounds.width && box.y + box.height <= bounds.y + bounds.height;
check('il tient dans le panneau 700 × 400', inside, { box, bounds });
// À 700 × 400, les treize articles (300 px) ne tiennent ni sous le pointeur ni au-dessus : le menu est ramené dans le panneau, comme celui du bouton. Là où il y a la place (section 5), il s'ouvre au pointeur.
const roomBelow = blank.y + 4 + box.height <= bounds.y + bounds.height - 4;
const roomAbove = blank.y - 4 - box.height >= bounds.y + 4;
check(roomBelow ? 'il a la place : son coin haut gauche est au pointeur (4 px sous lui)' : roomAbove ? 'il n\'a pas la place dessous : il passe au-dessus du pointeur' : 'il n\'a la place ni dessous ni dessus : il est ramené dans le panneau, son bord gauche au pointeur',
  Math.abs(box.x - blank.x) <= 1 && (roomBelow ? Math.abs(box.y - (blank.y + 4)) <= 1 : roomAbove ? box.y + box.height <= blank.y + 1 : inside), { box, blank });
check('le clavier est sur son premier article, « ' + t('ex.newFolder') + ' »', (await frame.evaluate(() => document.activeElement.textContent.trim())) === t('ex.newFolder'));
check('l\'événement a été pris : le menu du navigateur ne s\'ajoute pas', (await seen()).at(-1)?.prevented === true, await seen());
await shot('1-menu-au-pointeur');
await page.keyboard.press('Escape');
await sleep(250);
check('Échap le ferme, et le clavier revient à la liste', (await menus().count()) === 0 && (await frame.evaluate(() => document.activeElement.classList.contains('ex-list'))));

// Du vide tout en haut de la zone (sous le titre de colonne et la ligne, tout à droite) : le menu est ramené dans le panneau.
const edge = { x: Math.round(area.x + area.width - 24), y: Math.round(rowBox.y + rowBox.height + 6) };
await rightClick(edge.x, edge.y);
const edgeBox = await menus().first().boundingBox();
check('près du bord droit : le menu est ramené dans le panneau, sans le dépasser', edgeBox.x + edgeBox.width <= bounds.x + bounds.width && edgeBox.x >= bounds.x, { edgeBox, bounds });
await page.keyboard.press('Escape');
await sleep(200);

// « Nouveau dossier » : le dossier ouvert ; rien n'est écrit tant que la personne ne valide pas.
await rightClick(blank.x, blank.y);
await menus().first().getByRole('menuitem', { name: new RegExp(`^${t('ex.newFolder')}`) }).click();
await frame.locator('#nw-title').waitFor();
const title = (await frame.locator('#nw-title').textContent()).trim();
check('« Nouveau dossier » depuis le clic droit dit le dossier ouvert', title === t('ex.newFolderTitle', { folder: 'Facturation' }), title);
await shot('2-nouveau-dossier');
await page.keyboard.press('Escape');
await sleep(400);
check('Échap : rien n\'est créé, ni dossier ni table', JSON.stringify(await tables()) === JSON.stringify(before) && (await frame.locator('.ls-row').count()) === 1, await tables());

say('--- 2. ailleurs que dans le vide ---');
await frame.evaluate(() => { window.__ctx = []; });
const line = await frame.locator('.ls-row').first().boundingBox();
await rightClick(Math.round(line.x + 120), Math.round(line.y + line.height / 2));
check('sur une ligne : le menu de la ligne (« Plus d\'actions »), pas « Nouveau »', (await menus().count()) === 1 && (await menus().first().getAttribute('aria-label')) === t('ex.more'), await menus().first().getAttribute('aria-label'));
await page.keyboard.press('Escape');
await sleep(200);
const head = await frame.locator('.hd[data-sort="name"]').first().boundingBox();
await frame.evaluate(() => { window.__ctx = []; });
await rightClick(Math.round(head.x + 20), Math.round(head.y + head.height / 2));
check('sur un titre de colonne : aucun menu de GFS, le menu du navigateur reste', (await menus().count()) === 0 && (await seen()).at(-1)?.prevented === false, await seen());
await frame.evaluate(() => { window.__ctx = []; });
const tree = await frame.locator('.ex-tree').boundingBox();
await rightClick(Math.round(tree.x + tree.width / 2), Math.round(tree.y + tree.height - 12));
check('dans le volet des dossiers : aucun menu de GFS, le menu du navigateur reste', (await menus().count()) === 0 && (await seen()).at(-1)?.prevented === false, await seen());
await frame.evaluate(() => { window.__ctx = []; });
await rightClick(Math.round(area.x + 90), Math.round(area.y - 40));
check('sur le haut de l\'explorateur (hors de la liste) : aucun menu de GFS', (await menus().count()) === 0 && (await seen()).at(-1)?.prevented === false, await seen());

say('--- 3. liste vide, vignettes, corbeille, plusieurs menus ---');
await frame.locator('.inp-search input').fill('zzzzzz');
await sleep(400);
const noRows = (await frame.locator('.ls-row').count()) === 0;
const empty = await frame.locator('.ex-scroll .empty').boundingBox();
await rightClick(Math.round(empty.x + empty.width / 2), Math.round(empty.y + 6));
check('liste vide (aucun résultat) : le menu « Nouveau » s\'ouvre sur la phrase', noRows && (await menus().count()) === 1 && (await menus().first().getAttribute('aria-label')) === t('ex.new'));
await shot('3-liste-vide');
// Un second clic droit ailleurs déplace le menu : un seul à la fois.
// Le menu pèse 452 px depuis que ses articles grisés disent ce qu'il leur manque (« Demande l'extension… ») : à 80 px de la liste il serait ramené du bord, ce que la partie 1 mesure ; ici il tient.
const second = { x: Math.round(area.x + 30), y: Math.round(area.y + 80) };
await rightClick(second.x, second.y);
const moved = await menus().first().boundingBox();
check('un second clic droit : toujours un seul menu, déplacé sous le nouveau pointeur', (await menus().count()) === 1 && Math.abs(moved.x - second.x) <= 1, { moved, second });
const info = await frame.locator('.ex-info').boundingBox();
await page.mouse.click(Math.round(info.x + 6), Math.round(info.y + info.height / 2));
await sleep(250);
check('un clic gauche dehors (la barre d\'information) le ferme', (await menus().count()) === 0);
await frame.locator('.inp-search input').fill('');
await sleep(300);
await goTo(t('ex.me'));
await frame.locator('button[aria-label]', { has: frame.locator('use[href="#i-tiles"]') }).click();
await sleep(400);
const first = await frame.locator('.th').nth(0).boundingBox();
const next = await frame.locator('.th').nth(1).boundingBox();
const gap = { x: Math.round((first.x + first.width + next.x) / 2), y: Math.round(first.y + first.height / 2) };
say('vignettes : première', first, '| suivante', next, '| point visé (entre les deux)', gap, '| dessous', await under(gap.x, gap.y));
check('entre deux vignettes, le point visé est bien du vide', next.y === first.y && !(await under(gap.x, gap.y)).row);
await rightClick(gap.x, gap.y);
check('vignettes : entre deux vignettes, le même menu « Nouveau »', (await menus().count()) === 1 && (await menus().first().getAttribute('aria-label')) === t('ex.new'));
await shot('4-vignettes');
await page.keyboard.press('Escape');
await sleep(200);
await frame.locator('button[aria-label]', { has: frame.locator('use[href="#i-list"]') }).click();
await sleep(300);
await goTo(t('trash.view'));
const bin = await frame.locator('.ex-scroll').boundingBox();
await rightClick(Math.round(bin.x + bin.width / 2), Math.round(bin.y + bin.height - 10));
check('corbeille : le même menu que le bouton (« Nouveau » y est aussi ouvert)', (await menus().count()) === 1 && (await menus().first().getAttribute('aria-label')) === t('ex.new'));
await page.keyboard.press('Escape');
await sleep(200);
await goTo(t('ex.me'));

say('--- 4. au clavier ---');
await frame.locator('.ls-row').first().click();
await page.keyboard.press('Shift+F10');
await sleep(250);
check('Maj+F10 sur une ligne : le menu de la ligne, comme avant', (await menus().count()) === 1 && (await menus().first().getAttribute('aria-label')) === t('ex.more'));
await page.keyboard.press('Escape');
await sleep(200);
await frame.locator('.inp-search input').fill('zzzzzz');
await sleep(300);
await frame.evaluate(() => { window.__ctx = []; document.querySelector('.ex-list').focus(); });
await page.keyboard.press('Shift+F10');
await sleep(300);
const keyboardSeen = await seen();
say('contextmenu au clavier, liste vide (cadre : x, y relatifs au panneau) :', keyboardSeen);
constat('Maj+F10 dans une liste vide : un menu de GFS s\'ouvre', (await menus().count()) === 1, { menus: await menus().count(), contextmenu: keyboardSeen });
await page.keyboard.press('Escape');
await frame.locator('.inp-search input').fill('');

say('--- 5. là où il y a la place (panneau 700 × 760) ---');
await lab.fitPanel(undefined, 700, 760);
await sleep(600);
await goTo(t('ex.me'));
await frame.locator('.ls-row.folder', { hasText: 'Facturation' }).dblclick();
await sleep(500);
const tall = await panel();
const tallRow = await frame.locator('.ls-row').first().boundingBox();
const roomy = { x: Math.round(tallRow.x + 30), y: Math.round(tallRow.y + tallRow.height + 14) };
say('panneau :', tall, '| point visé :', roomy);
await rightClick(roomy.x, roomy.y);
const roomyBox = await menus().first().boundingBox();
check('avec la place : le menu s\'ouvre au pointeur, son bord gauche à lui, son haut 4 px dessous', Math.abs(roomyBox.x - roomy.x) <= 1 && Math.abs(roomyBox.y - (roomy.y + 4)) <= 1, { roomyBox, roomy });
await shot('5-panneau-haut');
await page.keyboard.press('Escape');

check('la console de GFS est muette (aucun avertissement)', warnings.length === 0, warnings);
await lab.browser.close();
