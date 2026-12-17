// Un `.doc` (l'ancien Word), un `.xls`, un format que personne ne reçoit : « Jamais d'impasse » dans le dépôt et dans « Nouveau > Importer » (relevé du 08/12 : un `.doc` glissé ou choisi
// tombait sur « n'est pas un format que GFS sait importer », sans un geste ; js/files/legacy-formats.js, js/explorer/explorer-drop.js, js/explorer/import-list.js, js/broker/openings.js).
// Joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`) avec la vraie Publipostage+ (`bash build-mirror.sh`), à 700 × 400, à la vraie souris ; le fichier arrive comme un vrai fichier du
// système (`fileDrop`), le sélecteur du système reçoit le fichier choisi (`fileChooser`). Les fichiers sont de vrais fichiers (labo/formats-reels/ : un vrai `.doc` et un vrai `.xls` écrits par
// LibreOffice, un vrai `.docx`).
//   bash vrai-serveur.sh && bash build-mirror.sh && REPO_DIR="$(realpath ../..)" node run-depot-ancien-format.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. un `.doc` et un `.xls` déposés : deux lignes en échec, chacune avec sa phrase (le logiciel, l'extension à laquelle enregistrer) et son bouton « Choisir le fichier converti… » ; rien
//      n'est écrit, aucune app ne s'ouvre, tout tient dans le panneau 700 × 400, la phrase se lit (4,5:1) ;
//   2. le bouton, à la souris : le sélecteur s'ouvre sur les extensions de Word (pas du `.xls`), le `.docx` choisi suit la voie d'un dépôt dans le même dossier et devient un modèle ;
//   3. un `.docx` qui porte l'extension `.doc` n'est pas refusé : il s'importe ;
//   4. un format que personne ne reçoit (`.csv`) : sa phrase et « Choisir un autre fichier… » (le sélecteur propose toutes les extensions que « Importer » reçoit) ; annuler ne change rien ;
//   5. « Nouveau > Importer > Word » : le sélecteur montre aussi `.doc` et `.dot` ; un `.doc` choisi ouvre une fenêtre qui dit pourquoi, « Annuler » laisse tout en place, son bouton rouvre
//      le sélecteur et le `.docx` choisi ouvre l'app ;
//   6. un fichier moderne de nom que l'app refuse en coulisse (ici le conteneur d'un `.doc` sous le nom `.docx`, comme un `.docx` protégé par un mot de passe) : la ligne dit l'échec et porte
//      « Importer par le menu… » (le sélecteur de Word) ; annuler ne change rien ; le choisir ouvre l'app à l'écran, où elle dit elle-même pourquoi (relevé tel quel, c'est l'app qui parle).
import { mkdtempSync, copyFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check, constat, fileDrop, fileChooser, centerOf, SHOTS } from './lab-common.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { seedFiles } from './seed.mjs';
import { PAGE_PORT, openGfs, rowOf } from './lab-pdf.mjs';
import { forgetTabMemory } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const run = `depot-ancien-format-${lang}-${scheme}`;
const APP_URL = `http://127.0.0.1:${PAGE_PORT}/prototype/apps/publipostage/`;
const here = dirname(fileURLToPath(import.meta.url));
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const disk = mkdtempSync(join(tmpdir(), 'gfs-ancien-'));
const real = name => join(here, 'formats-reels', name);
const onDisk = (name, source) => { const path = join(disk, name); if (source) copyFileSync(source, path); else writeFileSync(path, 'a,b\n1,2\n'); return path; };
const files = { doc: onDisk('Avenant.doc', real('modele.doc')), xls: onDisk('Budget.xls', real('classeur.xls')), docx: onDisk('Courrier.docx', real('modele.docx')),
  fake: onDisk('Faux.doc', real('modele.docx')), csv: onDisk('donnees.csv'),
  // le conteneur d'un ancien fichier (un .docx protégé par un mot de passe en a la signature) sous un nom moderne : GFS le laisse partir, l'app le refuse
  protege: onDisk('Protege.docx', real('modele.doc')) };

const call = (page, method, path) => page.evaluate(async ([m, p]) => {
  const response = await fetch(p, { method: m, headers: { 'Content-Type': 'application/json' } });
  const text = await response.text();
  let json = null; try { json = JSON.parse(text); } catch { /* texte */ }
  return { status: response.status, json };
}, [method, path]);
const states = async lab => ((await call(lab.page, 'GET', `/api/docs/${lab.docId}/states`)).json || { states: [] }).states.length;
const appFrame = page => page.frames().find(each => each.url().startsWith(APP_URL) && !each.isDetached());
const appShown = frame => frame.locator('iframe.app-frame').evaluateAll(nodes => nodes.some(node => getComputedStyle(node).visibility !== 'hidden' && node.getBoundingClientRect().width > 0));
// Les lignes de la liste d'import : [nom, état, phrase, bouton ou null].
const listedOf = frame => frame.locator('.imp-row').evaluateAll(nodes => nodes.map(node => [node.querySelector('.imp-name').textContent, node.dataset.state, node.querySelector('.imp-state').textContent,
  node.querySelector('.imp-help') ? node.querySelector('.imp-help').textContent.trim() : null]));
// Où est un élément dans le cadre de GFS (700 × 400) : entièrement visible ?
const boxOf = locator => locator.evaluate(node => { const r = node.getBoundingClientRect(); return { inside: r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight && r.width > 0,
  viewport: [window.innerWidth, window.innerHeight], rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] }; });
// Le contraste (4,5:1) du texte d'un élément sur le fond de son panneau, lus sur la page.
const contrastOf = locator => locator.evaluate(node => {
  const channels = value => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const luminance = ([r, g, b]) => { const f = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  let background = node; let color = [255, 255, 255];
  while (background) { const value = getComputedStyle(background).backgroundColor; if (!/rgba?\(0, 0, 0, 0\)|transparent/.test(value)) { color = channels(value); break; } background = background.parentElement; }
  const [a, b] = [luminance(channels(getComputedStyle(node).color)), luminance(color)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
});

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  const lab = await openGfs(context, { lang, mirrors: true });
  const { page } = lab;
  await seedFiles(lab.frame, { english: true });
  await page.reload();
  lab.frame = await gfsFrame(page);
  let { frame } = lab;
  await frame.locator('.ls-row').first().waitFor();
  await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready' && document.body.dataset.gfsFirstRun === 'done', null, { timeout: 60000 }).catch(() => {});
  if (await frame.locator('.mod-scrim').count()) { await page.keyboard.press('Escape'); await frame.locator('.mod-scrim').waitFor({ state: 'detached' }).catch(() => {}); }
  const dropper = fileDrop(page);
  const chooser = fileChooser(page);
  const listed = () => listedOf(frame);
  const shot = async name => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${run}-${name}.png`) });
  const said = async () => ((await frame.locator('#toast').isVisible()) ? (await frame.locator('#toast').innerText()).trim() : '');
  const target = await centerOf(rowOf(frame, 'Quittance de loyer'));
  const drop = async paths => { await dropper.hover(paths, target, { from: { x: target.x, y: target.y - 60 } }); await dropper.drop(paths, target); };
  const helpButton = index => frame.locator('.imp-row').nth(index).locator('.imp-help');
  // La fenêtre « Créer des tables… ? » de l'app démarrée en coulisse : « Créer », jusqu'à ce que `finished()` soit vrai.
  const answerTables = async finished => { for (let i = 0; i < 1200; i++) { const yes = frame.locator('.mod.ask [data-fk="ask-yes"]'); if (await yes.count()) await yes.first().click(); if (await finished()) return; await sleep(150); } };

  say('--- 1. un .doc et un .xls déposés ---');
  const before = await states(lab);
  const tablesBefore = await lab.rest.tables();
  check('le compte des états du document se lit', before > 0, before);
  await drop([files.doc, files.xls]);
  await frame.locator('.imp-row').nth(1).waitFor({ timeout: 10000 });
  await sleep(600);
  const refused = await listed();
  const word = { name: 'Avenant.doc', format: 'Word', target: '.docx' };
  const excel = { name: 'Budget.xls', format: 'Excel', target: '.xlsx' };
  check('deux lignes en échec, dans l\'ordre du dépôt, chacune avec sa phrase (le logiciel, l\'extension) et son bouton',
    same(refused, [['Avenant.doc', 'failed', t('ex.drop.legacy', word), t('ex.imp.pickConverted')], ['Budget.xls', 'failed', t('ex.drop.legacy', excel), t('ex.imp.pickConverted')]]), refused);
  check('la phrase ne dit plus « n\'est pas un format que GFS sait importer »', refused.every(row => !row[2].includes(t('ex.drop.unknown', { name: row[0] }))), refused);
  check('rien n\'est écrit dans le document, aucune table n\'est créée, aucune app ne s\'ouvre, l\'explorateur reste là',
    (await states(lab)) === before && same(await lab.rest.tables(), tablesBefore) && !appFrame(page) && (await frame.locator('.ex').isVisible()), { avant: before, apres: await states(lab) });
  check('GFS ne dit rien en bandeau : la liste dit tout', (await said()) === '', await said());
  const panel = await boxOf(frame.locator('.imp'));
  const first = await boxOf(helpButton(0));
  check('le panneau et le bouton de la première ligne tiennent dans 700 × 400', panel.inside && first.inside, { panel, first });
  // Deux lignes de quatre lignes de texte ne tiennent pas ensemble dans un panneau de 60 % de la hauteur : la liste défile (comme pour tout long lot). La seconde ligne doit
  // s'atteindre à la vraie molette, avec son bouton entier dans la liste, et le bouton garde son sélecteur à lui (Excel, pas Word).
  const listBox = await frame.locator('.imp-list').boundingBox();
  await page.mouse.move(listBox.x + 80, listBox.y + 40);
  await page.mouse.wheel(0, 300);
  await sleep(400);
  const second = await boxOf(helpButton(1));
  const inList = await helpButton(1).evaluate(node => { const r = node.getBoundingClientRect(); const l = node.closest('.imp-list').getBoundingClientRect(); return r.top >= l.top && r.bottom <= l.bottom; });
  check('la molette amène la seconde ligne : son bouton est entier dans la liste, dans 700 × 400', second.inside && inList, { second, inList });
  const secondPick = await chooser.pickWith(() => helpButton(1).click(), []);
  check('le bouton de la ligne Excel propose les extensions d\'Excel, pas celles de Word', secondPick.accept === '.xlsx,.xlsm,.xltx,.xltm' && !secondPick.multiple, secondPick);
  await sleep(500);
  check('annuler ce sélecteur ne change rien : les deux lignes sont là', same((await listed()).map(row => row[0]), ['Avenant.doc', 'Budget.xls']), await listed());
  await frame.locator('.imp-list').evaluate(node => { node.scrollTop = 0; });
  const sentence = await contrastOf(frame.locator('.imp-row').first().locator('.imp-state'));
  const label = await contrastOf(helpButton(0));
  check('la phrase et le bouton se lisent : contraste de 4,5:1 au moins', sentence >= 4.5 && label >= 4.5, { sentence, label });
  await shot('1-liste-ancien-format');

  say('--- 2. le bouton « Choisir le fichier converti… » ---');
  const picked = await chooser.pickWith(() => helpButton(0).click(), files.docx);
  check('le sélecteur s\'ouvre dans le geste, sur les extensions de Word (le fichier converti), un seul fichier', picked.accept === '.docx,.docm,.dotx,.dotm' && !picked.multiple, picked);
  await frame.locator('.imp-row', { hasText: 'Courrier.docx' }).waitFor({ timeout: 15000 });
  check('le fichier choisi suit la voie d\'un dépôt : une nouvelle liste, une ligne, sans les refus d\'avant', same((await listed()).map(row => row[0]), ['Courrier.docx']), await listed());
  await frame.locator('.mod.ask').waitFor({ timeout: 180000 });
  await answerTables(async () => (await listed()).every(row => row[1] === 'done' || row[1] === 'failed'));
  const converted = await listed();
  check('« Importé » : l\'app a fabriqué le modèle en coulisse', same(converted, [['Courrier.docx', 'done', t('ex.imp.added'), null]]), converted);
  const templates = (await lab.rest.rows('Publipostage_Templates')).filter(row => row.Name === 'Courrier');
  check('le modèle « Courrier » est écrit, du type « document »', templates.length === 1 && templates[0].TemplateType === 'document', templates);
  check('l\'app est restée cachée, l\'explorateur est là', !(await appShown(frame)) && (await frame.locator('.ex').isVisible()));
  await shot('2-converti-importe');

  say('--- 3. un .docx qui porte l\'extension .doc ---');
  await drop([files.fake]);
  await frame.locator('.imp-row[data-state="done"], .imp-row[data-state="failed"]').first().waitFor({ timeout: 120000 });
  await answerTables(async () => (await listed()).every(row => row[1] === 'done' || row[1] === 'failed'));
  const faked = await listed();
  check('il n\'est pas refusé : « Importé », sans bouton', same(faked, [['Faux.doc', 'done', t('ex.imp.added'), null]]), faked);
  const fakeTemplates = (await lab.rest.rows('Publipostage_Templates')).filter(row => row.Name === 'Faux');
  check('le modèle « Faux » est écrit (l\'app lit le contenu, pas le nom)', fakeTemplates.length === 1 && fakeTemplates[0].TemplateType === 'document', fakeTemplates);

  say('--- 4. un format que personne ne reçoit ---');
  await frame.locator('[data-fk="import-close"]').click().catch(() => {});
  const before4 = await states(lab);
  await drop([files.csv]);
  await frame.locator('.imp-row[data-state="failed"]').first().waitFor({ timeout: 10000 });
  const unknown = await listed();
  check('la ligne dit « format inconnu » et porte « Choisir un autre fichier… »', same(unknown, [['donnees.csv', 'failed', t('ex.drop.unknown', { name: 'donnees.csv' }), t('ex.imp.pickOther')]]), unknown);
  const other = await chooser.pickWith(() => helpButton(0).click(), []);
  const accepted = other.accept.split(',');
  check('le sélecteur propose toutes les extensions que « Importer » reçoit (Word, Excel, Markdown…, PDF), un seul fichier',
    ['.docx', '.xlsx', '.md', '.html', '.odt', '.pdf'].every(extension => accepted.includes(extension)) && !accepted.includes('.doc') && !other.multiple, other);
  await sleep(700);
  check('annuler ne change rien : la ligne et le document sont ceux d\'avant', same(await listed(), unknown) && (await states(lab)) === before4, await listed());
  await shot('3-format-inconnu');
  await frame.locator('[data-fk="import-close"]').click();

  say('--- 5. « Nouveau > Importer > Word » ---');
  await frame.getByRole('button', { name: /^(Nouveau|New)$/ }).click();
  await frame.getByRole('menuitem', { name: /^(Importer|Import)/ }).click();
  const wordItem = frame.locator('.menu-sub').getByRole('menuitem', { name: /^Word/ });
  const menuPick = await chooser.pickWith(() => wordItem.click(), files.doc);
  check('le sélecteur propose aussi `.doc` et `.dot` (la personne voit son fichier), pas seulement `.docx`', menuPick.accept === '.docx,.docm,.dotx,.dotm,.doc,.dot', menuPick);
  await frame.locator('.mod.ask').waitFor({ timeout: 10000 });
  const asked = { title: await frame.locator('#ask-title').innerText(), text: await frame.locator('#ask-text').innerText(), yes: await frame.locator('[data-fk="ask-yes"]').innerText(),
    no: await frame.locator('[data-fk="ask-no"]').innerText(), box: await boxOf(frame.locator('.mod.ask')) };
  check('la fenêtre dit pourquoi (ancien format Word, à enregistrer en .docx), son bouton choisit le fichier converti', asked.title === t('ex.import.legacyTitle')
    && asked.text.includes(t('ex.drop.legacy', word)) && asked.yes === t('ex.imp.pickConverted'), asked);
  check('elle propose « Annuler » et tient dans 700 × 400', asked.no.length > 0 && asked.box.inside, asked);
  await shot('4-fenetre-menu');
  await frame.locator('[data-fk="ask-no"]').click();
  await frame.locator('.mod.ask').waitFor({ state: 'detached' });
  check('« Annuler » laisse tout en place : l\'explorateur est là, aucune app ouverte, rien en bandeau', (await frame.locator('.ex').isVisible()) && !(await appShown(frame)) && (await said()) === '', await said());
  await frame.getByRole('button', { name: /^(Nouveau|New)$/ }).click();
  await frame.getByRole('menuitem', { name: /^(Importer|Import)/ }).click();
  await chooser.pickWith(() => wordItem.click(), files.doc);
  await frame.locator('.mod.ask').waitFor({ timeout: 10000 });
  const again = await chooser.pickWith(() => frame.locator('[data-fk="ask-yes"]').click(), files.docx);
  check('le bouton rouvre le sélecteur, sur les extensions du format et ses anciens noms', again.accept === '.docx,.docm,.dotx,.dotm,.doc,.dot', again);
  await frame.waitForFunction(() => !document.querySelector('.ex') || document.querySelector('.ex').offsetParent === null, null, { timeout: 120000 }).catch(() => {});
  await sleep(2000);
  check('le .docx choisi ouvre l\'app (l\'explorateur se retire, le cadre de l\'app est montré)', Boolean(appFrame(page)) && (await appShown(frame)), { app: Boolean(appFrame(page)) });

  say('--- 6. un fichier que l\'app refuse en coulisse ---');
  await forgetTabMemory(frame);
  await page.reload();
  lab.frame = await gfsFrame(page);
  frame = lab.frame;
  await frame.locator('.ls-row').first().waitFor();
  await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready', null, { timeout: 60000 }).catch(() => {});
  await drop([files.protege]);
  await frame.locator('.imp-row[data-state="failed"]').first().waitFor({ timeout: 180000 }).catch(() => {});
  await answerTables(async () => (await listed()).every(row => row[1] === 'done' || row[1] === 'failed'));
  const refused6 = await listed();
  check('la ligne dit l\'échec et porte « Importer par le menu… » (pas de phrase sans geste)', refused6.length === 1 && refused6[0][1] === 'failed' && refused6[0][3] === t('ex.imp.viaMenu'), refused6);
  // l'app, redémarrée par le rechargement, écrit ses propres tables et lignes de démarrage (la question « Créer des tables… » a été accordée) : ce qui compte, c'est qu'aucun modèle n'ait été fait
  const made = (await lab.rest.rows('Publipostage_Templates')).filter(row => row.Name === 'Protege');
  check('aucun modèle « Protege » n\'est écrit : le fichier n\'a pas été importé', made.length === 0, made.map(row => row.Name));
  await shot('5-echec-en-coulisse');
  const cancelled6 = await chooser.pickWith(() => helpButton(0).click(), []);
  check('le bouton ouvre le sélecteur de Word, avec les anciens noms', cancelled6.accept === '.docx,.docm,.dotx,.dotm,.doc,.dot' && !cancelled6.multiple, cancelled6);
  await sleep(500);
  check('annuler ne change rien : la ligne est là, l\'explorateur aussi', same(await listed(), refused6) && (await frame.locator('.ex').isVisible()), await listed());
  await chooser.pickWith(() => helpButton(0).click(), files.protege);
  await frame.waitForFunction(() => !document.querySelector('.ex') || document.querySelector('.ex').offsetParent === null, null, { timeout: 120000 }).catch(() => {});
  await sleep(2500);
  check('choisi par le menu, le fichier ouvre l\'app à l\'écran', Boolean(appFrame(page)) && (await appShown(frame)), { app: Boolean(appFrame(page)) });
  const spoken = appFrame(page) ? (await appFrame(page).locator('body').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 400) : '';
  say('RELEVÉ', 'ce que l\'app dit à l\'écran :', spoken);
  constat('l\'app dit elle-même pourquoi (relevé : ce qu\'on lit à l\'écran, 400 signes)', /ancien|legacy|\.docx|mot de passe|password|protég|illisible|unreadable/i.test(spoken), spoken);
  await shot('6-app-a-l-ecran');
  check('GFS n\'a posé aucun avertissement de page', chooser.strays() === 0);
} finally {
  await browser.close();
  pages.close();
}
