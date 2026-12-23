// Des fichiers de l'ordinateur déposés dans l'explorateur entrent dans la liste d'import (demande du porteur, 30/11 : « quand je glisse un fichier dans l'explorateur, ça doit lancer son import »,
// « bien liste d'import comme sur Gdrive, et ça upload au fur et à mesure », « ça ne doit pas les ouvrir, juste les importer » ; js/explorer/explorer-drop.js, js/files/import-queue.js,
// js/explorer/import-list.js), joués dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`) avec la vraie Publipostage+ (`bash build-mirror.sh` d'abord : ses bibliothèques
// viennent du miroir), à 700 × 400. Le dépôt arrive au navigateur comme un vrai fichier du système (`Input.dispatchDragEvent` avec des chemins du disque : lab-common.mjs, `fileDrop`), pas
// comme un `File` fabriqué dans la page. Chromium seulement : le Firefox de la personne reste à elle.
//   bash vrai-serveur.sh && bash build-mirror.sh && REPO_DIR="$(realpath ../..)" node run-depot-fichier.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Le survol : la liste est cernée et dit où le fichier ira ; un dossier de la liste ou du volet s'éclaire seul ; sortir éteint tout ; à la corbeille rien ne s'éclaire (curseur « interdit »,
//      le navigateur n'ouvre pas le fichier) ; le contraste de la phrase.
//   2. Ce qui n'est pas importé : un format que personne ne reçoit, un dossier : une ligne en échec dans la liste d'import avec sa phrase, rien d'écrit dans le
//      document, AUCUNE app ne s'ouvre, l'explorateur reste là.
//   3. Un PDF (que GFS garde lui-même) : la table naît avec l'accord de la personne, le fichier est celui du dépôt (mêmes octets), dans le dossier de la liste, la ligne passe à « Importé » ;
//      un second sur un dossier du volet va dans ce dossier.
//   4. Trois PDF d'un coup : trois lignes, partis un par un (la liste se complète au fur et à mesure), « 3 fichiers traités », le panneau se réduit et se ferme.
//   5. Trois PDF dont deux ont un nom pris : UNE seule fenêtre du nom pris, avec « Faire pareil pour les suivants » ; cochée, les autres noms pris sont réglés sans la revoir.
//   6. Le glisser-déposer des lignes n'a pas bougé : les lignes de la liste se tiennent toujours (labo/run-glisser-explorateur.mjs le mesure en entier).
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check, fileDrop, centerOf, SHOTS } from './lab-common.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { seedFiles } from './seed.mjs';
import { PAGE_PORT, openGfs, names, goTo, rowOf, pdfFile } from './lab-pdf.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const run = `depot-fichier-${lang}-${scheme}`;
const APP_URL = `http://127.0.0.1:${PAGE_PORT}/prototype/apps/publipostage/`;
const exact = text => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

// Les fichiers du disque que la personne dépose : un Markdown, un tableur que personne ne reçoit, un dossier, des PDF.
const disk = mkdtempSync(join(tmpdir(), 'gfs-depot-'));
const onDisk = (name, content) => { const path = join(disk, name); writeFileSync(path, content); return path; };
const files = { markdown: onDisk('note.md', '# Titre déposé\n\nTexte du fichier déposé.'), csv: onDisk('donnees.csv', 'a,b\n1,2\n') };
mkdirSync(join(disk, 'Photos'));
writeFileSync(join(disk, 'Photos', 'vue.txt'), 'une photo');
files.folder = join(disk, 'Photos');
const pdfs = {};
for (const name of ['Facture', 'Devis', 'Alpha', 'Bravo', 'Charlie', 'Delta']) {
  pdfs[name] = pdfFile(`${name}.pdf`, 1, name);
  files[name] = onDisk(`${name}.pdf`, pdfs[name].file.buffer);
}
const facture = pdfs.Facture;
const devis = pdfs.Devis;

const call = (page, method, path, body) => page.evaluate(async ([m, p, b]) => {
  const response = await fetch(p, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
  const text = await response.text();
  let json = null; try { json = JSON.parse(text); } catch { /* texte */ }
  return { status: response.status, json, text: text.slice(0, 400) };
}, [method, path, body]);
const rows = async (run, table) => { const answer = await call(run.page, 'GET', `/api/docs/${run.docId}/tables/${table}/records`); return answer.status === 200 ? answer.json.records.map(row => ({ id: row.id, ...row.fields })) : []; };
// Ce que le document a reçu depuis le début : le nombre d'états (une écriture de plus en ajoute un).
const states = async run => ((await call(run.page, 'GET', `/api/docs/${run.docId}/states`)).json || { states: [] }).states.length;
// Le centre d'un élément que l'on voit : amené dans le champ (à 700 × 400, le volet est plus court que ses lignes : la dernière est sous son bord, où la souris ne la touche pas),
// puis deux mesures à 300 ms d'écart qui s'accordent.
async function settled(locator) {
  await locator.scrollIntoViewIfNeeded();
  let before = await centerOf(locator);
  for (let i = 0; i < 20; i++) {
    await sleep(300);
    const now = await centerOf(locator);
    if (now.x === before.x && now.y === before.y) return now;
    before = now;
  }
  return before;
}
const folderRow = (frame, name) => frame.locator('.ls-row.folder', { has: frame.locator('.t', { hasText: exact(name) }) });
const treeRow = (frame, path) => frame.locator(`.tr-row[data-path="${path}"]`);
const appFrame = page => page.frames().find(each => each.url().startsWith(APP_URL) && !each.isDetached());
// Le contraste (4,5:1) de la phrase du survol : la couleur du texte sur son fond, lues sur la page.
const contrastOfPill = zone => zone.evaluate(node => {
  const style = getComputedStyle(node, '::after');
  const channels = value => (value.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const luminance = ([r, g, b]) => { const f = v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const [a, b] = [luminance(channels(style.color)), luminance(channels(style.backgroundColor))];
  return { ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), color: style.color, background: style.backgroundColor, text: style.content };
});

// Les lignes de la liste d'import : [nom, état, ce que dit la ligne].
const listedOf = frame => frame.locator('.imp-row').evaluateAll(nodes => nodes.map(node => [node.querySelector('.imp-name').textContent, node.dataset.state, node.querySelector('.imp-state').textContent]));
// Les questions de GFS pendant l'import (créer la table des fichiers, créer celle du rangement) : « oui », jusqu'à ce que `finished()` soit vrai.
async function answerAsks(frame, finished) {
  for (let i = 0; i < 200; i++) {
    const ask = frame.locator('[data-fk="ask-yes"]');
    if (await ask.count()) await ask.first().click();
    if (await finished()) return;
    await sleep(150);
  }
}
const waitRow = async (lab, name) => { for (let i = 0; i < 100; i++) { const row = (await lab.rest.rows('GFS_Files')).find(each => each.Name === name); if (row) return row; await sleep(300); } return null; };

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  const lab = await openGfs(context, { lang, mirrors: true });
  const { page } = lab;
  await seedFiles(lab.frame);
  await page.reload();
  lab.frame = await gfsFrame(page);
  const { frame } = lab;
  await frame.locator('.ls-row').first().waitFor();
  await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready' && document.body.dataset.gfsFirstRun === 'done', null, { timeout: 60000 }).catch(() => {});
  if (await frame.locator('.mod-scrim').count()) { await page.keyboard.press('Escape'); await frame.locator('.mod-scrim').waitFor({ state: 'detached' }).catch(() => {}); }
  const dropper = fileDrop(page);
  const outside = { x: 20, y: 20 }; // hors du cadre de GFS : la page de Grist
  // Ce que le cadre de GFS voit passer (dans la phase de remontée, après les écouteurs de l'explorateur) : le dépôt est-il permis, quel curseur.
  await frame.evaluate(() => {
    window.__seen = [];
    for (const type of ['dragover', 'drop']) window.addEventListener(type, event => window.__seen.push({ type, prevented: event.defaultPrevented, effect: event.dataTransfer.dropEffect }));
  });
  const seen = () => frame.evaluate(() => window.__seen.slice());
  const listed = () => listedOf(frame);
  const zone = frame.locator('.ex-main');
  const lit = () => frame.locator('.is-drop').evaluateAll(nodes => nodes.map(node => (node.dataset.path !== undefined ? `chemin:${node.dataset.path}` : node.dataset.key || node.className.split(' ')[0])));
  const label = () => zone.evaluate(node => node.dataset.drop || null);
  const shot = async name => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${run}-${name}.png`) });
  // Ce que la personne lit dans la phrase de GFS : rien quand elle n'est pas affichée.
  const said = async () => ((await frame.locator('#toast').isVisible()) ? (await frame.locator('#toast').innerText()).trim() : '');

  say('--- 1. le survol ---');
  const onFile = await centerOf(rowOf(frame, 'Quittance de loyer'));
  await dropper.hover([files.markdown], onFile, { from: { x: onFile.x, y: onFile.y - 60 } });
  check('sur la liste : toute la liste est cernée, rien d\'autre ne s\'éclaire', same(await lit(), ['ex-main']), await lit());
  check('la phrase dit où le fichier ira (« Moi »)', (await label()) === t('ex.drop.into', { folder: t('ex.me') }), await label());
  const last = (await seen()).at(-1);
  check('le dépôt est permis (le navigateur n\'ouvrira pas le fichier) et le curseur dit « copier »', last && last.prevented === true && last.effect === 'copy', last);
  const pill = await contrastOfPill(zone);
  check('la phrase se lit : contraste de 4,5:1 au moins', pill.ratio >= 4.5 && pill.text.includes(t('ex.drop.into', { folder: t('ex.me') }).slice(0, 8)), pill);
  await shot('1-survol-liste');
  const onStock = await centerOf(folderRow(frame, 'Stock'));
  await dropper.hover([files.markdown], onStock, { from: onFile });
  check('sur un dossier de la liste : lui seul s\'éclaire, la liste n\'est plus cernée', same(await lit(), ['dir:Stock']), await lit());
  check('la phrase nomme ce dossier', (await label()) === t('ex.drop.into', { folder: 'Stock' }), await label());
  await shot('2-survol-dossier');
  const onTree = await settled(treeRow(frame, 'Facturation'));
  await dropper.hover([files.markdown], onTree, { from: onStock });
  check('sur un dossier du volet : lui seul s\'éclaire', same(await lit(), ['chemin:Facturation']), await lit());
  const onRoot = await settled(treeRow(frame, ''));
  await dropper.hover([files.markdown], onRoot, { from: onTree });
  check('sur « Moi » du volet : la racine s\'éclaire, la phrase dit « Moi »', same(await lit(), ['chemin:']) && (await label()) === t('ex.drop.into', { folder: t('ex.me') }), { lit: await lit(), label: await label() });
  await dropper.hover([files.markdown], outside, { from: onRoot, steps: 8 });
  check('sortir de l\'explorateur éteint tout', same(await lit(), []) && (await label()) === null, { lit: await lit(), label: await label() });
  await dropper.cancel([files.markdown], outside);

  await goTo(frame, new RegExp(`^\\s*${t('trash.view')}`));
  await frame.locator('.crumbs .here').filter({ hasText: t('trash.view') }).waitFor();
  const inTrash = await centerOf(frame.locator('.ex-scroll'));
  await frame.evaluate(() => { window.__seen.length = 0; });
  await dropper.hover([files.markdown], inTrash, { from: { x: inTrash.x, y: inTrash.y - 40 } });
  const refused = (await seen()).at(-1);
  check('à la corbeille : rien ne s\'éclaire, le curseur dit « interdit », le navigateur n\'ouvre pas le fichier', same(await lit(), []) && (await label()) === null && refused && refused.prevented === true && refused.effect === 'none', { lit: await lit(), refused });
  await dropper.drop([files.markdown], inTrash);
  await sleep(600);
  check('et un dépôt n\'y importe rien (pas de phrase, pas de liste d\'import, aucune app ouverte)', (await said()) === '' && (await frame.locator('.imp').isHidden()) && (await frame.locator('.ex').isVisible()) && !appFrame(page), await said());
  await goTo(frame, new RegExp(`^\\s*${t('ex.me')}\\s*\\d*\\s*$`));
  await frame.locator('.ls-row.folder').first().waitFor();

  say('--- 2. ce qui n\'est pas importé ---');
  const before = await states(lab);
  check('le compte des états du document se lit (de quoi voir qu\'un dépôt écrit ou non)', before > 0, before);
  check('la liste d\'import n\'est pas là tant que rien n\'est déposé (et la corbeille n\'en a pas fait une)', await frame.locator('.imp').isHidden());
  const target = await centerOf(rowOf(frame, 'Quittance de loyer'));
  const from = { x: target.x, y: target.y - 60 };
  const drop = async paths => { await dropper.hover(paths, target, { from }); await dropper.drop(paths, target); };
  await drop([files.csv, files.folder]);
  await frame.locator('.imp-row').nth(1).waitFor({ timeout: 10000 });
  const refusals = await listed();
  // Markdown n'est plus un refus depuis le 01/12 (`enCoulisse`, run-depot-coulisse.mjs) : `ex.drop.later` n'arrive plus qu'à une app qui déclare un import sans le coulisse (test/explorer-drop.test.mjs).
  check('deux lignes, dans l\'ordre du dépôt, toutes en échec avec leur phrase (format inconnu, dossier)',
    same(refusals, [['donnees.csv', 'failed', t('ex.drop.unknown', { name: 'donnees.csv' })], ['Photos', 'failed', t('ex.drop.folder', { name: 'Photos' })]]), refusals);
  check('chaque ligne en échec porte son bouton (« Jamais d\'impasse » : choisir un autre fichier)', (await frame.locator('.imp-row[data-state="failed"] .imp-help').count()) === 2);
  check('le titre dit « 2 fichiers traités » : plus rien ne tourne', (await frame.locator('.imp-title').innerText()) === t('ex.imp.finished', { n: 2 }), await frame.locator('.imp-title').innerText());
  await sleep(600);
  check('rien n\'est écrit dans le document, AUCUNE app ne s\'ouvre, l\'explorateur reste là', (await states(lab)) === before && !appFrame(page) && (await frame.locator('.ex').isVisible()), { avant: before, apres: await states(lab) });
  check('GFS ne dit rien en bandeau : la liste dit tout', (await said()) === '', await said());
  check('rien ne reste éclairé après un dépôt', same(await lit(), []) && (await label()) === null);
  await shot('3-liste-refus');
  await frame.locator('[data-fk="import-close"]').click();
  check('fermer la liste la retire, le clavier revient à la liste de l\'explorateur', await frame.locator('.imp').isHidden() && (await frame.evaluate(() => document.activeElement && document.activeElement.classList.contains('ex-list'))));

  say('--- 3. un PDF, que GFS garde lui-même ---');
  await folderRow(frame, 'Stock').dblclick();
  await frame.locator('.crumbs .here', { hasText: exact('Stock') }).waitFor();
  const inStock = await centerOf(frame.locator('.ls-row:not(.folder)').first());
  await dropper.hover([files.Facture], inStock, { from: { x: inStock.x, y: inStock.y + 40 } });
  await dropper.drop([files.Facture], inStock);
  await frame.locator('.mod.ask').waitFor({ timeout: 15000 });
  check('la table de GFS n\'existe pas : la personne est interrogée avant tout (comme pour « Nouveau > Importer > PDF »)', /GFS_Files/.test(await frame.locator('.ask-tables').textContent()) && !(await lab.rest.tables()).includes('GFS_Files'));
  check('pendant la question, la ligne dit « Envoi… »', same((await listed()).map(row => row.slice(0, 2)), [['Facture.pdf', 'sending']]), await listed());
  await answerAsks(frame, () => listed().then(rowsNow => rowsNow.every(row => row[1] !== 'sending')));
  check('la ligne passe à « Importé »', same(await listed(), [['Facture.pdf', 'done', t('ex.imp.added')]]), await listed());
  check('le PDF apparaît dans la liste de « Stock »', (await names(frame)).includes('Facture.pdf'), await names(frame));
  check('GFS ne dit rien en bandeau', (await said()) === '', await said());
  const stored = (await lab.rest.rows('GFS_Files')).find(row => row.Name === 'Facture.pdf');
  const bytes = stored ? await lab.rest.attachment(stored.Content[1]) : null;
  check('le fichier est celui du dépôt, octet pour octet', Boolean(stored) && stored.Origin === 'import' && bytes && bytes.hash === facture.hash && bytes.type === 'application/pdf', { stored, bytes });
  const place = stored ? (await rows(lab, 'GFS_Filing')).filter(row => row.File === stored.FileId) : [];
  check('il est rangé dans « Stock » (le dossier de la liste)', place.length === 1 && place[0].Folder === 'Stock', place);
  await shot('4-liste-importe');
  // Un second PDF, déposé sur le dossier « Stock » du volet depuis la racine : la liste précédente est finie, la nouvelle la remplace.
  await frame.locator('.crumbs button', { hasText: exact(t('ex.me')) }).click();
  await folderRow(frame, 'Stock').waitFor();
  const onStockTree = await centerOf(treeRow(frame, 'Stock'));
  await dropper.hover([files.Devis], onStockTree, { from: { x: onStockTree.x + 200, y: onStockTree.y } });
  check('sur le volet : « Stock » s\'éclaire', same(await lit(), ['chemin:Stock']), await lit());
  await dropper.drop([files.Devis], onStockTree);
  const devisRow = await waitRow(lab, 'Devis.pdf');
  await answerAsks(frame, () => listed().then(rowsNow => rowsNow.every(row => row[1] !== 'sending' && row[1] !== 'waiting')));
  const devisPlace = devisRow ? (await rows(lab, 'GFS_Filing')).filter(row => row.File === devisRow.FileId) : [];
  check('le second est dans « Stock » (le dossier du volet visé), pas à la racine où la liste était', devisRow && devisPlace.length === 1 && devisPlace[0].Folder === 'Stock', { devisRow, devisPlace });
  check('le contenu du second est celui du dépôt', devisRow && (await lab.rest.attachment(devisRow.Content[1])).hash === devis.hash);
  check('la liste du dépôt précédent est remplacée : une seule ligne', same((await listed()).map(row => row[0]), ['Devis.pdf']), await listed());
  await folderRow(frame, 'Stock').dblclick();
  await frame.locator('.crumbs .here', { hasText: exact('Stock') }).waitFor();

  say('--- 4. trois PDF d\'un coup ---');
  const hereNow = await centerOf(frame.locator('.ls-row:not(.folder)').first());
  const seenStates = [];
  const stop = { done: false };
  const watching = (async () => { while (!stop.done) { seenStates.push((await listed()).map(row => row[1]).join(',')); await sleep(40); } })();
  await dropper.hover([files.Alpha, files.Bravo, files.Charlie], hereNow, { from: { x: hereNow.x, y: hereNow.y + 40 } });
  await dropper.drop([files.Alpha, files.Bravo, files.Charlie], hereNow);
  await frame.locator('.imp-row').nth(2).waitFor({ timeout: 10000 });
  await answerAsks(frame, async () => (await listed()).length === 3 && (await listed()).every(row => row[1] === 'done'));
  stop.done = true;
  await watching;
  const finished = await listed();
  check('trois lignes « Importé », dans l\'ordre du dépôt', same(finished, [['Alpha.pdf', 'done', t('ex.imp.added')], ['Bravo.pdf', 'done', t('ex.imp.added')], ['Charlie.pdf', 'done', t('ex.imp.added')]]), finished);
  const trail = [...new Set(seenStates.filter(Boolean))];
  check('ils partent un par un : jamais deux « Envoi… » ensemble, et l\'on a vu au moins un fichier en attente pendant qu\'un autre partait', trail.every(each => each.split(',').filter(state => state === 'sending').length <= 1) && trail.some(each => each.includes('waiting')), trail);
  check('le titre dit « 3 fichiers traités »', (await frame.locator('.imp-title').innerText()) === t('ex.imp.finished', { n: 3 }), await frame.locator('.imp-title').innerText());
  const listedNames = await names(frame);
  check('les trois noms sont dans la liste du dossier', ['Alpha.pdf', 'Bravo.pdf', 'Charlie.pdf'].every(name => listedNames.includes(name)), listedNames);
  await frame.locator('[data-fk="import-fold"]').click();
  check('« Réduire la liste » ne laisse que l\'en-tête, le titre est gardé et le clavier reste sur le bouton', (await frame.locator('.imp-row').count()) === 0 && (await frame.locator('.imp-title').innerText()) === t('ex.imp.finished', { n: 3 })
    && (await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk)) === 'import-fold');
  await frame.locator('[data-fk="import-fold"]').click();
  check('« Déplier » rend les trois lignes', (await frame.locator('.imp-row').count()) === 3);
  // L'accessibilité renforcée : les boutons de la liste d'import (`.rb`) ont la cible de 36 px que leur donne css/explorer.css (css/acces.css ne nomme plus `.rb` : une classe, une seule feuille).
  const ambiance = await frame.evaluate(() => { const before = document.documentElement.getAttribute('data-ambiance'); document.documentElement.setAttribute('data-ambiance', 'renforcee'); return before; });
  const targets = await frame.locator('.imp .rb').evaluateAll(nodes => nodes.map(node => { const box = node.getBoundingClientRect(); return [Math.round(box.width), Math.round(box.height)]; }));
  check('en accessibilité renforcée, les boutons de la liste d\'import (réduire, fermer) font 36 × 36 px', targets.length >= 2 && targets.every(size => same(size, [36, 36])), targets);
  await frame.evaluate(before => { if (before === null) document.documentElement.removeAttribute('data-ambiance'); else document.documentElement.setAttribute('data-ambiance', before); }, ambiance);
  await shot('5-liste-trois');
  await frame.locator('[data-fk="import-close"]').click();

  say('--- 5. trois PDF dont deux ont un nom pris ---');
  const again = await centerOf(frame.locator('.ls-row:not(.folder)').first());
  await dropper.hover([files.Alpha, files.Bravo, files.Delta], again, { from: { x: again.x, y: again.y + 40 } });
  await dropper.drop([files.Alpha, files.Bravo, files.Delta], again);
  await frame.locator('.mod').waitFor({ timeout: 15000 });
  check('le premier nom pris : la fenêtre du nom pris s\'ouvre, rien n\'est écrasé sans la personne', (await frame.locator('.mod').count()) === 1 && (await lab.rest.rows('GFS_Files')).filter(row => row.Name === 'Alpha.pdf').length === 1);
  check('la case « Faire pareil pour les suivants » est offerte (il reste des fichiers)', (await frame.locator('[data-fk="conflict-again"]').count()) === 1);
  check('la liste montre le fichier en cours et les deux autres en attente', same((await listed()).map(row => row[1]), ['sending', 'waiting', 'waiting']), await listed());
  await shot('6-nom-pris');
  await frame.locator('[data-fk="conflict-again"]').check();
  await frame.locator('[data-fk="conflict-both"]').click();
  await frame.locator('.imp-title', { hasText: t('ex.imp.finished', { n: 3 }) }).waitFor({ timeout: 30000 });
  const lot = await listed();
  check('« Garder les deux » vaut pour Alpha et Bravo : « Importé sous … », Delta « Importé », une seule fenêtre', same(lot, [['Alpha.pdf', 'done', t('ex.imp.copied', { name: 'Alpha (1).pdf' })],
    ['Bravo.pdf', 'done', t('ex.imp.copied', { name: 'Bravo (1).pdf' })], ['Delta.pdf', 'done', t('ex.imp.added')]]) && (await frame.locator('.mod').count()) === 0, lot);
  const allNames = (await lab.rest.rows('GFS_Files')).map(row => row.Name);
  check('le document garde Alpha, Alpha (1), Bravo, Bravo (1) et Delta', ['Alpha.pdf', 'Alpha (1).pdf', 'Bravo.pdf', 'Bravo (1).pdf', 'Delta.pdf'].every(name => allNames.includes(name)), allNames);
  await frame.locator('[data-fk="import-close"]').click();
  // Renoncer au nom pris : « Ignoré ».
  await dropper.hover([files.Charlie], again, { from: { x: again.x, y: again.y + 40 } });
  await dropper.drop([files.Charlie], again);
  await frame.locator('.mod').waitFor({ timeout: 15000 });
  check('un seul fichier : pas de case « les suivants »', (await frame.locator('[data-fk="conflict-again"]').count()) === 0);
  await page.keyboard.press('Escape');
  await frame.locator('.imp-row[data-state="skipped"]').waitFor({ timeout: 15000 });
  check('renoncer au nom pris : la ligne dit « Ignoré », rien n\'est ajouté', same(await listed(), [['Charlie.pdf', 'skipped', t('ex.imp.skipped')]]) && (await lab.rest.rows('GFS_Files')).filter(row => row.Name.startsWith('Charlie')).length === 1, await listed());
  await frame.locator('[data-fk="import-close"]').click();

  say('--- 6. le glisser-déposer des lignes n\'a pas bougé ---');
  const rowToMove = rowOf(frame, 'Facture.pdf');
  const hasLine = await rowToMove.count();
  say(hasLine ? '(une ligne se tient : labo/run-glisser-explorateur.mjs mesure le déplacement entier)' : '(pas de ligne à tenir ici)');
  check('les lignes de la liste se tiennent toujours (draggable)', hasLine === 0 || (await frame.locator('.ls-row[data-key]').evaluateAll(nodes => nodes.every(node => node.draggable))));

  // La console de GFS : les messages de la page de l'app elle-même (son sous-module `kit`, que le labo ne sert pas, répond sans en-tête CORS) ne comptent pas.
  const unexpected = lab.problems.filter(problem => !lab.allow.some(known => known.test(problem)) && !problem.includes('/prototype/apps/'));
  if (unexpected.length) say(JSON.stringify(unexpected, null, 1).slice(0, 1500));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
