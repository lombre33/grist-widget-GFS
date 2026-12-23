// Choisir plusieurs fichiers dans l'explorateur et les ranger (demande du porteur, 08/12 : Ctrl+clic, Maj+clic ; carte « Ctrl+clic choisit » ; lot 1 de docs/etude-selection-multiple.md ;
// js/explorer/explorer-pick.js, js/explorer/explorer-batch.js), dans un VRAI Grist (grist-static), sous Chromium, à 700 × 400, à la vraie souris et au vrai clavier. La sonde ZF
// (labo/sondes/zf-composite/) apporte cinq formulaires et répond à `supprimer` et `dupliquer` comme le fera Form+. LAB_LANG=fr|en, LAB_SCHEME=light|dark.
//   1. Ctrl+clic ajoute et retire une ligne (aucun onglet du navigateur ne s'ouvre), Maj+clic choisit une plage, Maj+flèche l'étend, Ctrl+A choisit tout, Échap vide ; le pied dit « n éléments ».
//   2. Suppr sur deux fichiers : tous deux à la corbeille, UN Ctrl+Z les rend (à leur numéro), UN Ctrl+Y les remet ; la corbeille : Entrée restaure les deux, Suppr les supprime pour de bon après UNE question.
//   3. Le menu du choix (clic droit) : ses articles portent le nombre, ceux d'un seul fichier sont grisés et disent d'en choisir un.
//   4. Déplacer : Ctrl+X, Ctrl+V dans un dossier, puis Ctrl+Z (UN seul pour tout) ; « Déplacer… » du menu ; épingler et dupliquer deux fichiers.
//   5. Le glisser-déposer : une ligne du choix emmène tout le choix sur un dossier, d'un geste.
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { collectWarnings, waiter, seedProbeFiles, reopenGfs, probeTools } from './lab-gestes.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const run = `selection-multiple-${lang}-${scheme}`;
const lab = await startLab({ lang, colorScheme: scheme, probes: ['zf', 'q'] });
await lab.fitPanel(undefined, 700, 400);
const { page } = lab;
const warnings = collectWarnings(page, text => text.startsWith('GFS'));

const NAMES = ['Inscription atelier', 'Enquête', 'Bilan', 'Devis', 'Facture'];
await seedProbeFiles(lab, { SondeZf_Fichiers: NAMES.map((name, index) => [name, 'formulaire', 60 * (index + 1)]) });
const frame = await reopenGfs(lab);

const ZF = /zf-composite\//;
const { frameOf, readProbe } = probeTools(page);
const waitFor = waiter(page, 80);
const exact = text => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
const modal = frame.locator('.mod.ask');
const toast = frame.locator('#toast');
const row = name => frame.locator('.ls-row', { has: frame.locator('.t', { hasText: exact(name) }) }).first();
const names = () => frame.locator('.ls-row .t').allInnerTexts();
const chosen = () => frame.locator('.ls-row[aria-selected="true"] .t').allInnerTexts();
const info = () => frame.locator('.ex-info').innerText();
const crumb = path => frame.locator(`.crumbs [data-path="${path}"]`);
const treeRow = path => frame.locator(`.tr-row[data-path="${path}"]`);
const shot = name => lab.shotPanel(run, name, frame);
const said = async text => {
  await toast.filter({ hasText: exact(text) }).waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});
  return (await toast.innerText().catch(() => '')).trim();
};
const quiet = () => toast.waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
const ready = () => waitFor('le contexte de la sonde ZF', async () => { const each = frameOf(ZF); return Boolean(each) && (await readProbe(each)).contexte === true; }, 120);
const answer = (name, value) => frameOf(ZF).evaluate(([key, mode]) => { if (mode) document.body.dataset[key] = mode; else delete document.body.dataset[key]; }, [name, value]);
const showFiles = async name => { if (!(await frame.locator('.ex').isVisible())) await frame.locator('#floater-files').click(); await frame.locator('.tr-row[data-path=""]').click(); await row(name).waitFor(); };
const table = async name => {
  let last = JSON.stringify(await tableNow(name));
  for (let i = 0; i < 25; i++) {
    await page.waitForTimeout(400);
    const now = JSON.stringify(await tableNow(name));
    if (now === last) break;
    last = now;
  }
  return JSON.parse(last);
};
const tableNow = tableId => frame.evaluate(async id => {
  if (!(await grist.docApi.listTables()).includes(id)) return null;
  const data = await grist.docApi.fetchTable(id);
  const columns = Object.keys(data).filter(each => each !== 'id' && !each.startsWith('manualSort'));
  return data.id.map((rowId, i) => ({ id: rowId, ...Object.fromEntries(columns.map(each => [each, data[each][i]])) }));
}, tableId);
const files = async () => ((await table('SondeZf_Fichiers')) || []).map(each => each.Nom).sort();
const bin = async () => ((await table('GFS_Trash')) || []).map(each => each.Name).sort();
const filing = async () => (await table('GFS_Filing')) || [];
const idOf = name => NAMES.indexOf(name) + 1;
const placeOf = async name => { const found = (await filing()).find(each => each.App === 'sonde-zf' && each.File === String(idOf(name))); return found ? found.Folder : ''; };
const pinned = async name => { const found = (await filing()).find(each => each.App === 'sonde-zf' && each.File === String(idOf(name))); return Boolean(found && found.Favorite); };
const undo = () => page.keyboard.press('Control+z');
const redo = () => page.keyboard.press('Control+y');
const sameList = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const agree = async () => {
  const asked = await modal.waitFor({ state: 'visible', timeout: 3000 }).then(() => true, () => false);
  if (asked) await frame.locator('[data-fk="ask-yes"]').click();
};
const makeFolder = async name => {
  await frame.locator('.ex-nav-row .btn.primary').click();
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('ex.newFolder')}`) }).click();
  await frame.locator('[data-fk="name-input"]').fill(name);
  await page.keyboard.press('Enter');
  await agree();
  await row(name).waitFor({ timeout: 8000 });
  await quiet();
};
const ctrlClick = name => row(name).click({ modifiers: ['Control'] });
const shiftClick = name => row(name).click({ modifiers: ['Shift'] });
const menuLabels = () => frame.locator('.menu .menu-item').evaluateAll(nodes => nodes.map(node => ({ text: node.innerText.replace(/\s+/g, ' ').trim(), grey: node.getAttribute('aria-disabled') === 'true' })));
const tabs = () => lab.page.context().pages().length;

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 1. choisir : Ctrl+clic, Maj+clic, Maj+flèche, Ctrl+A, Échap ===');
await lab.openApp('sonde-zf', ZF, frame);
await ready();
await answer('supprimer', 'oui');
await answer('dupliquer', 'oui');
await showFiles('Inscription atelier');
const before = tabs();
const order = await names();
await row(order[1]).click();
await ctrlClick(order[3]);
await page.waitForTimeout(300);
check('Ctrl+clic ajoute une ligne au choix : deux lignes choisies', sameList(await chosen(), [order[1], order[3]]), await chosen());
check('aucun onglet du navigateur ne s\'ouvre', tabs() === before, tabs());
check('le pied dit le nombre et le poids', (await info()).includes(t('multi.info', { n: 2 })) && (await info()).includes(t('multi.hint').slice(0, 20)), await info());
await shot('1-ctrl-clic');
await ctrlClick(order[1]);
check('Ctrl+clic sur une ligne choisie la retire', sameList(await chosen(), [order[3]]) && !(await info()).includes(t('multi.info', { n: 1 })), { choisies: await chosen(), pied: await info() });
await row(order[0]).click();
await shiftClick(order[3]);
check('Maj+clic choisit de la ligne de départ à celle-ci', sameList(await chosen(), order.slice(0, 4)), await chosen());
await page.keyboard.press('Shift+ArrowUp');
check('Maj+↑ resserre la plage d\'une ligne', sameList(await chosen(), order.slice(0, 3)), await chosen());
await page.keyboard.press('Shift+End');
check('Maj+Fin étend jusqu\'à la dernière ligne', sameList(await chosen(), order), await chosen());
await row(order[2]).click();
await page.keyboard.press('Control+a');
check('Ctrl+A choisit tout ce que la liste montre', sameList(await chosen(), order) && (await info()).includes(t('multi.info', { n: order.length })), { choisies: await chosen(), pied: await info() });
await shot('1-tout');
await page.keyboard.press('Escape');
check('Échap vide le choix sans fermer l\'explorateur', (await chosen()).length === 0 && (await frame.locator('.ex').isVisible()), await chosen());
await page.keyboard.press('Delete');
await page.waitForTimeout(500);
check('le choix vidé : Suppr ne vise pas la ligne où est resté le clavier', sameList(await files(), [...NAMES].sort()) && (await bin()).length === 0, { fichiers: await files() });
await page.keyboard.press('Enter');
await page.waitForTimeout(400);
check('Entrée non plus', (await frame.locator('.ex').isVisible()) && (await frame.locator('#toast').isHidden()), '');

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 2. Suppr sur deux fichiers : un seul Ctrl+Z, un seul Ctrl+Y ; la corbeille ===');
await row('Enquête').click();
await ctrlClick('Bilan');
await page.keyboard.press('Delete');
await agree();
await waitFor('les deux à la corbeille', async () => (await bin()).length === 2, 80);
check('Suppr met les deux fichiers choisis à la corbeille', sameList(await bin(), ['Bilan', 'Enquête']) && sameList(await files(), ['Devis', 'Facture', 'Inscription atelier']), { corbeille: await bin() });
check('la phrase compte les fichiers', await said(t('multi.trashed', { n: 2 })) === t('multi.trashed', { n: 2 }), await toast.innerText().catch(() => ''));
check('la ligne qui suit prend le clavier, seule choisie', (await chosen()).length === 1, await chosen());
await quiet();
await undo();
await waitFor('les deux sont revenus', async () => (await bin()).length === 0, 80);
const back = ((await table('SondeZf_Fichiers')) || []).filter(each => ['Enquête', 'Bilan'].includes(each.Nom));
check('UN Ctrl+Z rend les deux, à leur numéro', back.length === 2 && back.every(each => each.id === idOf(each.Nom)) && (await bin()).length === 0, back);
await quiet();
await undo();
check('un second Ctrl+Z n\'a plus rien à défaire', await said(t('undo.nothing')) === t('undo.nothing'));
await quiet();
await redo();
await waitFor('les deux sont repartis', async () => (await bin()).length === 2, 80);
check('UN Ctrl+Y les remet à la corbeille', sameList(await bin(), ['Bilan', 'Enquête']), await bin());
await quiet();
await frame.locator('.tr-row[data-view="trash"]').click();
await row('Enquête').waitFor();
await row('Enquête').click();
await shiftClick('Bilan');
check('à la corbeille aussi, Maj+clic choisit deux lignes', (await chosen()).length === 2, await chosen());
await shot('2-corbeille');
await page.keyboard.press('Enter');
await waitFor('les deux sont restaurés', async () => (await bin()).length === 0, 80);
check('Entrée restaure les deux fichiers', sameList(await files(), [...NAMES].sort()) && (await bin()).length === 0, await files());
await quiet();
await showFiles('Bilan');
await row('Devis').click();
await ctrlClick('Facture');
await page.keyboard.press('Delete');
await agree();
await waitFor('deux à la corbeille', async () => (await bin()).length === 2, 80);
await quiet();
await frame.locator('.tr-row[data-view="trash"]').click();
await row('Devis').waitFor();
await row('Devis').click();
await ctrlClick('Facture');
await page.keyboard.press('Delete');
await modal.waitFor({ state: 'visible', timeout: 5000 });
check('Suppr dans la corbeille : UNE question pour les deux, avec leur nombre', (await modal.innerText()).includes(t('multi.purgeTitle', { n: 2 })), await modal.innerText());
await shot('2-purge');
await frame.locator('[data-fk="ask-yes"]').click();
await waitFor('supprimés pour de bon', async () => (await bin()).length === 0, 80);
check('les deux sont supprimés pour de bon', sameList(await files(), ['Bilan', 'Enquête', 'Inscription atelier']) && (await bin()).length === 0, { fichiers: await files(), corbeille: await bin() });
check('la phrase le dit', await said(t('multi.purged', { n: 2 })) === t('multi.purged', { n: 2 }), await toast.innerText().catch(() => ''));
await quiet();
await showFiles('Bilan');

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 3. le menu du choix ===');
await row('Enquête').click();
await ctrlClick('Bilan');
await row('Bilan').click({ button: 'right', modifiers: [] });
await frame.locator('.menu').waitFor();
const items = await menuLabels();
const counted = label => t('multi.counted', { label, n: 2 });
check('le menu d\'une ligne du choix est celui de tout le choix : les gestes portent le nombre', [t('ex.pin'), t('ex.duplicate'), t('ex.move'), t('trash.move')].every(label => items.some(item => item.text.startsWith(counted(label)) && !item.grey)), items);
check('ouvrir, onglet, partager, renommer restent là, grisés', [t('ex.open'), t('otab.menu'), t('share.menu'), t('ex.rename')].every(label => items.some(item => item.text.startsWith(label) && item.grey)), items);
check('le choix n\'a pas changé en ouvrant le menu', sameList((await chosen()).sort(), ['Bilan', 'Enquête']), await chosen());
await shot('3-menu');
await frame.locator('.menu .menu-item', { hasText: t('ex.open') }).first().click({ force: true });
check('un clic sur un article grisé dit d\'en choisir un', await said(t('multi.one')) === t('multi.one'), await toast.innerText().catch(() => ''));
await quiet();
await page.keyboard.press('F2');
check('F2 sur plusieurs lignes dit la même chose', await said(t('multi.one')) === t('multi.one'));
await quiet();

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 4. déplacer (Ctrl+X, Ctrl+V), un seul Ctrl+Z ; épingler ; dupliquer ===');
await makeFolder('Contrats');
await row('Enquête').click();
await ctrlClick('Bilan');
await page.keyboard.press('Control+x');
check('Ctrl+X retient les deux lignes, la phrase dit combien', await said(t('multi.cut', { n: 2 })) === t('multi.cut', { n: 2 }), await toast.innerText().catch(() => ''));
await quiet();
await row('Contrats').dblclick();
await frame.locator('.crumbs .here', { hasText: exact('Contrats') }).waitFor();
await page.keyboard.press('Control+v');
await waitFor('les deux dans Contrats', async () => (await placeOf('Bilan')) === 'Contrats' && (await placeOf('Enquête')) === 'Contrats', 80);
check('Ctrl+V range les deux dans « Contrats »', (await placeOf('Bilan')) === 'Contrats' && (await placeOf('Enquête')) === 'Contrats' && sameList((await names()).sort(), ['Bilan', 'Enquête']), await names());
check('les deux lignes rangées prennent le choix', sameList((await chosen()).sort(), ['Bilan', 'Enquête']), await chosen());
check('la phrase dit combien et où', await said(t('multi.moved', { n: 2, folder: 'Contrats' })) === t('multi.moved', { n: 2, folder: 'Contrats' }), await toast.innerText().catch(() => ''));
await shot('4-deplace');
await quiet();
await undo();
await waitFor('les deux à la racine', async () => (await placeOf('Bilan')) === '' && (await placeOf('Enquête')) === '', 80);
check('UN Ctrl+Z les ramène tous les deux à la racine', (await placeOf('Bilan')) === '' && (await placeOf('Enquête')) === '', await filing());
await quiet();
await crumb('').click();
await row('Contrats').waitFor();
await row('Enquête').click();
await ctrlClick('Bilan');
await row('Bilan').click({ button: 'right' });
await frame.locator('.menu .menu-item', { hasText: t('ex.move') }).first().click();
await frame.locator('.mod').waitFor({ state: 'visible', timeout: 5000 });
check('« Déplacer… » : la fenêtre des dossiers porte le nombre', (await frame.locator('.mod').innerText()).includes(t('multi.moveTitle', { n: 2 })), await frame.locator('.mod').innerText());
await shot('4-fenetre-dossiers');
await frame.locator('.mod').getByText('Contrats', { exact: true }).first().click(); // choisir le dossier dans la fenêtre vaut confirmer
await waitFor('les deux dans Contrats par le menu', async () => (await placeOf('Bilan')) === 'Contrats' && (await placeOf('Enquête')) === 'Contrats', 80);
check('le dossier choisi reçoit les deux', (await placeOf('Bilan')) === 'Contrats' && (await placeOf('Enquête')) === 'Contrats', await filing());
await quiet();
await undo();
await waitFor('retour', async () => (await placeOf('Bilan')) === '', 80);
await quiet();
await row('Enquête').click();
await ctrlClick('Bilan');
await row('Bilan').click({ button: 'right' });
await frame.locator('.menu .menu-item', { hasText: counted(t('ex.pin')) }).first().click();
await waitFor('les deux épinglés', async () => (await pinned('Bilan')) && (await pinned('Enquête')), 80);
check('« Épingler en favori » épingle les deux', (await pinned('Bilan')) && (await pinned('Enquête')), await filing());
await quiet();
await undo();
await waitFor('plus épinglés', async () => !(await pinned('Bilan')) && !(await pinned('Enquête')), 80);
check('UN Ctrl+Z retire les deux favoris', !(await pinned('Bilan')) && !(await pinned('Enquête')), await filing());
await quiet();
await row('Enquête').click();
await ctrlClick('Bilan');
await page.keyboard.press('Control+d');
await waitFor('quatre formulaires', async () => (await files()).length === 5, 120);
check('Ctrl+D fait une copie de chacun', (await files()).length === 5, await files());
await quiet();
await undo();
await waitFor('retour à trois', async () => (await files()).length === 3, 120);
check('UN Ctrl+Z met les deux copies à la corbeille', (await files()).length === 3 && (await bin()).length === 2, { fichiers: await files(), corbeille: await bin() });
await quiet();

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 5. glisser-déposer : une ligne du choix emmène tout le choix ===');
const center = async locator => { const box = await locator.boundingBox(); return { x: box.x + Math.min(box.width / 2, 60), y: box.y + box.height / 2 }; };
await showFiles('Bilan');
await row('Enquête').click();
await ctrlClick('Bilan');
const start = await center(row('Enquête'));
const end = await center(row('Contrats'));
await page.mouse.move(start.x, start.y);
await page.mouse.down();
await page.mouse.move(start.x + 12, start.y + 12, { steps: 4 });
await page.mouse.move(end.x, end.y, { steps: 14 });
await page.waitForTimeout(300);
const during = { dim: (await frame.locator('.is-dragging .t').allInnerTexts()).sort(), lit: await frame.locator('.is-drop').evaluateAll(nodes => nodes.map(node => node.dataset.key)) };
await shot('5-glisser');
await page.mouse.up();
check('en cours de glissement, les deux lignes du choix s\'effacent et « Contrats » s\'éclaire', sameList(during.dim, ['Bilan', 'Enquête']) && sameList(during.lit, ['dir:Contrats']), during);
await waitFor('les deux déposés', async () => (await placeOf('Bilan')) === 'Contrats' && (await placeOf('Enquête')) === 'Contrats', 80);
check('le dépôt range les deux dans « Contrats », d\'un geste', (await placeOf('Bilan')) === 'Contrats' && (await placeOf('Enquête')) === 'Contrats', await filing());
check('la phrase dit combien', await said(t('multi.moved', { n: 2, folder: 'Contrats' })) === t('multi.moved', { n: 2, folder: 'Contrats' }), await toast.innerText().catch(() => ''));
await quiet();
await undo();
await waitFor('retour des deux', async () => (await placeOf('Bilan')) === '' && (await placeOf('Enquête')) === '', 80);
check('UN Ctrl+Z les ramène', (await placeOf('Bilan')) === '' && (await placeOf('Enquête')) === '', await filing());
await quiet();
await row('Inscription atelier').click();
const solo = await center(row('Inscription atelier'));
await page.mouse.move(solo.x, solo.y);
await page.mouse.down();
await page.mouse.move(solo.x + 12, solo.y + 12, { steps: 4 });
await page.mouse.move(end.x, end.y, { steps: 14 });
await page.waitForTimeout(250);
await page.mouse.up();
await waitFor('le fichier seul déposé', async () => (await placeOf('Inscription atelier')) === 'Contrats', 80);
check('une ligne hors du choix part seule, avec le geste d\'une ligne', (await placeOf('Inscription atelier')) === 'Contrats' && (await placeOf('Bilan')) === '', await filing());
await quiet();

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 6. Espace, Ctrl+Espace, Maj+Espace et « Vider le choix » du pied (demande de Publipostage+ : les deux explorateurs sont identiques) ===');
await showFiles('Bilan');
const rest = await names();
await row(rest[0]).click();
await ctrlClick(rest[2]);
check('départ : deux lignes choisies', sameList(await chosen(), [rest[0], rest[2]]), await chosen());
await page.keyboard.press('Control+Space');
check('Ctrl+Espace retire la ligne du clavier du choix', sameList(await chosen(), [rest[0]]), await chosen());
await page.keyboard.press('Control+Space');
check('Ctrl+Espace la remet', sameList(await chosen(), [rest[0], rest[2]]), await chosen());
await page.keyboard.press('Shift+Space');
check('Maj+Espace choisit de la ligne de départ à la ligne du clavier (ici la même)', sameList(await chosen(), [rest[2]]), await chosen());
await row(rest[0]).click();
await ctrlClick(rest[2]);
await page.keyboard.press('Space');
check('Espace seule choisit la ligne du clavier, comme un clic', sameList(await chosen(), [rest[2]]), await chosen());
check('Espace ne fait pas défiler la liste et n\'ouvre rien', (await frame.locator('.ex').isVisible()) && (await frame.locator('#toast').isHidden()), '');
await page.keyboard.press('Control+a');
await page.waitForTimeout(200);
const clearButton = frame.locator('.ex-info [data-fk="clear-choice"]');
check('à partir de deux lignes, le pied porte « Vider le choix » (une icône, un nom, une infobulle)', await clearButton.count() === 1
  && (await clearButton.getAttribute('aria-label')) === t('multi.clear') && (await clearButton.getAttribute('title')) === t('multi.clear') && (await clearButton.locator('svg').count()) === 1, await info());
const geometry = await frame.evaluate(() => {
  const rect = node => { const box = node.getBoundingClientRect(); return { x: box.x, y: box.y, r: box.right, b: box.bottom, w: box.width, h: box.height }; };
  const bar = document.querySelector('.ex-info');
  const button = bar.querySelector('[data-fk="clear-choice"]');
  const second = bar.querySelector('.l2');
  return { bar: rect(bar), button: rect(button), second: rect(second), buttonSeen: document.elementFromPoint(rect(button).x + rect(button).w / 2, rect(button).y + rect(button).h / 2) === button || button.contains(document.elementFromPoint(rect(button).x + rect(button).w / 2, rect(button).y + rect(button).h / 2)) };
});
check('le bouton est dans la ligne du pied, après le choix et avant le reste, sans la faire grandir, et le clic le touche', geometry.button.r <= geometry.bar.r + 0.5 && geometry.button.x > geometry.bar.x + geometry.bar.r / 3 && geometry.bar.h === 24
  && geometry.button.w >= 24 && geometry.buttonSeen && geometry.button.r <= geometry.second.x, geometry);
await shot('6-vider');
await clearButton.click();
await page.waitForTimeout(250);
check('« Vider le choix » vide le choix', (await chosen()).length === 0 && await frame.locator('.ex-info [data-fk="clear-choice"]').count() === 0, { choisies: await chosen(), pied: await info() });
const focused = await frame.evaluate(() => { const active = document.activeElement; const holder = active && active.closest ? active.closest('[data-key]') : null; return holder ? holder.dataset.key : null; });
check('le clavier revient à une ligne de la liste (le choix vidé ne vise rien)', focused !== null, focused);
const filesBefore = await files();
const binBefore = await bin();
await page.keyboard.press('Delete');
await page.waitForTimeout(500);
check('le choix vidé par le bouton : Suppr ne vise pas la ligne où est resté le clavier', sameList(await files(), filesBefore) && sameList(await bin(), binBefore), { fichiers: await files(), corbeille: await bin() });

check('aucun avertissement de GFS', warnings.length === 0, warnings);
await lab.browser.close();
