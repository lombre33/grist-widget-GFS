// Tab et Maj+Tab dans les fenêtres qui ont une zone de texte (audit du 15/12, défaut n° 2 : « Tab n'atteint pas les zones de texte » ; contrats 6.4 point 38 ; faits vérifiés 326) dans un
// VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, au vrai clavier : le tour complet de chaque fenêtre est comparé à un oracle écrit à part (lab-tab.mjs : les arrêts que le
// navigateur donne à Tab dans la fenêtre). Les fenêtres : la démarche du guide (« Étapes », « Détails »), « Modifier » une fiche de l'annuaire qui a un champ long (une colonne à retour
// à la ligne), la fenêtre « D'un autre document Grist… » (le code d'invitation à coller), « Modifier la page » de l'Atelier PDF (et la saisie posée sur la page : Tab y quitte le champ sans
// perdre le texte), puis « Nouveau groupe » de « Gérer les partages » (une adresse à la fois, la case « plusieurs adresses » cochée, puis décochée).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-tab-fenetres.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark ; LAB_PHASES=guide,fiche,recevoir,apps,atelier,groupe)
// Sur l'ancien code (`js/ui/modal.js` d'avant le 17/12) les tours des cinq fenêtres échouent : la zone de texte est sautée.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, openRowMenu, waitForNames } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { seedFiles } from './seed.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { PDFDocument, StandardFonts, tiles, tool, openFromToolbar, importPdf, geometry, click, draftText } from './lab-atelier.mjs';
import { tabTour, tabWalk, probe } from './lab-tab.mjs';
import { showFiche } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const phases = (process.env.LAB_PHASES || 'guide,fiche,recevoir,apps,atelier,groupe').split(',');
const { t } = createI18n(lang);
const fk = (frame, key) => frame.locator(`[data-fk="${key}"]`);
const A4 = [595.28, 841.89];

const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', manager: 'Responsable', relations: [], columns: ['email'], filterMode: 'bar', look: { style: 'vitrine' },
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Notes', card: true }, { col: 'Contrat', card: true }],
};

// Le document de l'essai : l'annuaire des personnes (avec une colonne « Notes » à retour à la ligne : un champ long), son annuaire GFS, et un guide sur une table de démarches.
async function seed(frame) {
  await seedAnnuaire(frame);
  await frame.evaluate(async config => {
    await grist.docApi.applyUserActions([['AddColumn', 'Personnes', 'Notes', { type: 'Text', isFormula: false, widgetOptions: JSON.stringify({ wrap: true }) }]]);
    await grist.docApi.applyUserActions([['AddTable', 'Guide_Procedures', [{ id: 'Title', fields: { type: 'Text' } }, { id: 'Keywords', fields: { type: 'Text' } },
      { id: 'Steps', fields: { type: 'Text' } }, { id: 'Details', fields: { type: 'Text' } }]]]);
    await grist.docApi.applyUserActions([['AddColumn', 'Guide_Procedures', 'Parent', { type: 'Ref:Guide_Procedures', isFormula: false }]]);
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const directories = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await directories.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
    const { GuideStore } = await import('/prototype/js/guide/guide-store.js');
    const guides = new GuideStore({ port: { doc: grist.docApi }, consent: async () => true });
    await guides.create({ name: 'Démarches du personnel', table: 'Guide_Procedures',
      config: { v: 1, title: 'Title', parent: 'Parent', keywords: 'Keywords', steps: 'Steps', details: 'Details', directory: '1', roles: [] } });
  }, CONFIG);
  await frame.page().waitForTimeout(600);
}

const closeAll = async page => { for (let i = 0; i < 3; i += 1) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };

// 1. Le guide : « Nouvelle démarche » (Étapes, Détails).
async function playGuide({ page, frame }) {
  say('--- 1. le guide : Nouvelle démarche (Étapes, Détails) ---');
  await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-guide"]') }).click();
  const win = frame.locator('.mod.gd');
  await win.waitFor({ state: 'visible' });
  await page.waitForTimeout(500);
  const add = frame.locator('[data-fk="newproc"], [data-fk="newproc-empty"]').first();
  await add.click();
  await frame.locator('.gd-body[data-mode="edit"]').waitFor({ state: 'visible' });
  const { areas } = await tabTour(page, frame, '.mod.gd', 'le guide, Nouvelle démarche');
  check('« Étapes » et « Détails » sont des arrêts de Tab', areas.some(each => /pf:steps/.test(each)) && areas.some(each => /pf:details/.test(each)), areas);
  await closeAll(page);
}

// 2. « Modifier » une fiche de l'annuaire qui a un champ long.
async function playFiche({ page, frame }) {
  say('--- 2. « Modifier » une fiche (un champ long) ---');
  await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(500);
  await frame.locator('.an-search input').click();
  await page.keyboard.type('Camille Durand');
  await page.waitForTimeout(400);
  await frame.locator('.an-person, .an-vcard', { hasText: 'Camille Durand' }).first().click();
  await page.waitForTimeout(400);
  await frame.locator('.an-side [data-fk="edit"]').click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  const { areas } = await tabTour(page, frame, '.mod.an-edit', '« Modifier » une fiche');
  check('le champ long (« Notes ») est une zone de texte, et un arrêt de Tab', areas.some(each => /ef:Notes/.test(each)), areas);
  await closeAll(page);
  if (await frame.locator('.mod.an').count()) await closeAll(page);
}

// 3. « Nouveau > Importer > D'un autre document Grist… » : le code d'invitation à coller.
async function playReceive({ page, frame }) {
  say('--- 3. « D\'un autre document Grist… » : le code à coller ---');
  await frame.getByRole('button', { name: /^(Nouveau|New)$/ }).click();
  await frame.getByRole('menuitem', { name: /^(Importer|Import)/ }).click();
  await frame.locator('.menu-sub').getByRole('menuitem', { name: new RegExp(`^${t('sr.entry').replace('…', '')}`) }).click();
  await frame.locator('.mod.so [data-fk="sr-invite"]').waitFor();
  const { areas } = await tabTour(page, frame, '.mod.so', 'la fenêtre des étapes du partage (le code à coller)');
  check('la zone du code d\'invitation est un arrêt de Tab', areas.some(each => /sr-invite/.test(each)), areas);
  await closeAll(page);
}

// 3 bis. « Apps et extensions » : la fiche d'une app, dont le « détail par fonction » est FERMÉ au départ (avec des choix dedans). Ce qu'un détail fermé cache garde une place
// à l'écran mais le clavier n'y entre pas : sans le filtre du détail, Tab restait sur son titre. Le tour, détail fermé puis ouvert (au vrai clavier : Entrée sur le titre).
async function playApps({ page, frame }) {
  say('--- 3 bis. « Apps et extensions » : la fiche d\'une app, détail par fonction fermé puis ouvert ---');
  if (!(await frame.locator('.mod').count())) await frame.locator('.ex-rail .tb', { hasText: /Apps/ }).click();
  await frame.locator('.mod').waitFor({ state: 'visible' });
  await showFiche(frame, 'publipostage');
  const detail = frame.locator('.fp-page details.fp-detail');
  await detail.first().waitFor({ state: 'attached' });
  const choices = await detail.first().locator('input, button, select, textarea').count();
  check('le détail par fonction est fermé au départ, et porte des choix', (await detail.first().evaluate(node => node.open)) === false && choices > 0, choices);
  // La liste bouge pendant le tour (une barre réduite paraît dès qu'on défile) : le tour est mesuré arrêt par arrêt (tabWalk), pas d'un bloc.
  const closed = await frame.evaluate(probe, ['.mod', 0]);
  await tabWalk(page, frame, '.mod', 'la fiche d\'une app, détail fermé', closed.labels.length + 3);
  await frame.evaluate(() => { document.querySelector('.mod .fp-page details.fp-detail summary').focus(); });
  await page.keyboard.press('Enter');
  check('Entrée sur le titre ouvre le détail', await detail.first().evaluate(node => node.open) === true);
  const opened = await frame.evaluate(probe, ['.mod', 0]);
  await tabWalk(page, frame, '.mod', 'la fiche d\'une app, détail ouvert', opened.labels.length + 3);
  check('ouvert, le détail rend ses choix au clavier', opened.labels.length > closed.labels.length, { closed: closed.labels.length, opened: opened.labels.length });
  await closeAll(page);
}

// 4. « Modifier la page » de l'Atelier PDF : le tour, puis la saisie posée sur la page.
async function makeContract() {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const first = doc.addPage(A4);
  first.drawText('Contrat de prestation', { x: 50, y: A4[1] - 82, size: 22, font });
  return { name: 'Contrat.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) };
}
async function playAtelier({ page, frame }) {
  say('--- 4. l\'Atelier PDF : « Modifier la page » ---');
  await importPdf(page, frame, await makeContract());
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await waitForNames(frame, ['Contrat.pdf']);
  await frame.locator('.ls-row:not(.folder)', { hasText: 'Contrat.pdf' }).first().click();
  await openFromToolbar(frame);
  await tiles(frame).first().waitFor();
  await tiles(frame).nth(0).click();
  await tool(frame, 'edit').click();
  await frame.locator('.mod.at-ed').waitFor();
  await frame.locator('.at-ed-sheet:not([hidden])').waitFor({ timeout: 30000 });
  await tabTour(page, frame, '.mod.at-ed', '« Modifier la page »');
  // la saisie posée sur la page : un texte tapé, puis Tab
  const g = await geometry(frame);
  await fk(frame, 'at-ed-tool-text').click();
  await click(page, g, [60, 460]);
  await frame.locator('.at-ed-field:not([hidden])').waitFor();
  await page.keyboard.type('Bonjour');
  await page.waitForTimeout(900);
  const inField = await frame.evaluate(() => document.activeElement && document.activeElement.classList.contains('at-ed-field'));
  await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  const after = await frame.evaluate(() => { const node = document.activeElement; return node ? `${node.tagName.toLowerCase()}[${node.dataset.fk || node.id || node.className}]` : null; });
  const kept = (await draftText(frame)).includes('"text":"Bonjour"');
  say(`    Tab dans la saisie posée sur la page : le clavier passe à ${after}`);
  check('le clavier était dans la saisie posée sur la page', inField === true);
  check('Tab quitte la saisie sans perdre le texte (il est dans le brouillon), et la fenêtre reste ouverte', kept && await frame.locator('.mod.at-ed').isVisible()
    && await frame.locator('.at-ed-field:not([hidden])').count() === 0, { after, kept });
  await closeAll(page);
  if (await frame.locator('.mod.at').count()) await closeAll(page);
}

// 5. « Gérer les partages » : Nouveau groupe.
const FIRST = 'Contrat de prestation';
async function playGroup(run) {
  const { page } = run;
  let { frame } = run;
  say('--- 5. « Gérer les partages » : Nouveau groupe ---');
  await seedFiles(frame);
  await page.reload();
  frame = await gfsFrame(page);
  await frame.locator('.ls-row').first().waitFor();
  await openRowMenu(frame, FIRST);
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('share.menu')}`) }).click();
  await frame.locator('.mod.sh .rt-content').waitFor();
  await fk(frame, 'share-manage').click();
  await frame.locator('.mod.mg .rt-content').waitFor();
  await fk(frame, 'manage-activate').click();
  await frame.locator('.mod.ask').waitFor();
  const old = frame;
  await Promise.all([(async () => { for (let i = 0; i < 240 && !old.isDetached(); i += 1) await page.waitForTimeout(250); frame = await gfsFrame(page, { keep: true }); })(),
    fk(frame, 'ask-yes').click()]);
  await frame.locator('.mod.mg .rt-content').waitFor({ timeout: 40000 });
  await fk(frame, 'manage-tab-groups').click();
  await fk(frame, 'manage-group-new').click();
  await fk(frame, 'manage-group-name').waitFor();
  // Le champ des postes se lit quand le clavier y arrive ; sans annuaire il se ferme, et son bouton prend sa place et le clavier (23/12).
  await fk(frame, 'manage-group-postes').focus();
  await fk(frame, 'manage-poste-fix').waitFor();
  await page.waitForTimeout(200);
  check('le champ des postes se ferme pendant que le clavier y est : le clavier passe à son bouton', await frame.evaluate(() => document.activeElement.dataset.fk) === 'manage-poste-fix');
  await fk(frame, 'manage-group-name').focus();
  await tabTour(page, frame, '.mod.mg', 'Nouveau groupe (une adresse à la fois)');
  await fk(frame, 'manage-group-bulk-toggle').check();
  await page.waitForTimeout(200);
  const on = await tabTour(page, frame, '.mod.mg', 'Nouveau groupe (« plusieurs adresses » cochée)');
  check('la zone « plusieurs adresses » est un arrêt de Tab', on.areas.some(each => /manage-group-bulk/.test(each)), on.areas);
  await fk(frame, 'manage-group-bulk-toggle').uncheck();
  await page.waitForTimeout(200);
  const off = await tabTour(page, frame, '.mod.mg', 'Nouveau groupe (« plusieurs adresses » décochée)');
  check('décochée, la zone n\'est plus un arrêt (elle est cachée)', !off.areas.some(each => /manage-group-bulk/.test(each)), off.areas);
  await closeAll(page);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seed(run.frame);
  const plays = { guide: playGuide, fiche: playFiche, recevoir: playReceive, apps: playApps, atelier: playAtelier, groupe: playGroup };
  for (const name of phases) await plays[name](run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !/la lecture légère des fichiers est éteinte pour cette session/.test(problem));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  say('ÉCHEC de l\'essai :', String(error && error.message).slice(0, 600));
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
}
