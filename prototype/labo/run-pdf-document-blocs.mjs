// « Ouvrir comme document dans Publipostage+ », lot 2 (tableaux, images, colonnes ; demande du porteur du 11/12, « oui tu lance stp ») avec la VRAIE Publipostage+ (le sous-module `prototype/apps/publipostage`)
// dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris. Trois PDF d'essai (labo/pdf-fixture-blocs.mjs) :
//   « Rapport.pdf » : un tableau à bordures (rangée grise, case fusionnée), deux images (un dégradé, un JPEG), deux colonnes de texte → l'app montre deux tableaux (celui des données, celui des colonnes sans bordure), une image,
//      le texte de chaque case ; aucune fenêtre de compte rendu (rien n'est perdu).
//   « Profil.pdf » : une colonne latérale sombre à texte clair → la case garde son fond et son texte clair.
//   « Entete.pdf » : un logo plat à gauche d'une adresse → un tableau sans bordure de deux cases, le logo en PNG.
//   « Fond.pdf » : une image de fond sous le texte → la fenêtre de compte rendu dit qu'une image n'est pas reprise ; « Ouvrir quand même » ouvre le texte.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-pdf-document-blocs.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { seedFiles } from './seed.mjs';
import { apply } from './lab-rest.mjs';
import { reloadGfs } from './lab-atelier.mjs';
import { APP, appFrame, shown, itemOf, ask, toExplorer } from './lab-document.mjs';
import { PAGE_PORT, openGfs, importPdf, waitForToast, shot, openRowMenu, contrastProblems, windowFits, waitFor, fitPanel } from './lab-pdf.mjs';
import * as fixtures from './pdf-fixture-blocs.mjs';
import { openLine } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const ITEM = new RegExp(`^${t('pdoc.menu', { app: APP }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const WORD_STATUS = lang === 'fr' ? /Word importé\./ : /Word imported\./;
const WAIT = Number(process.env.LAB_WAIT_MS) || 120000;
const FILES = [['Rapport.pdf', fixtures.rapport], ['Profil.pdf', fixtures.profil], ['Entete.pdf', fixtures.entete], ['Fond.pdf', fixtures.fond]];

async function prepare(run) {
  const { page } = run;
  say('--- 0. les PDF de l\'essai ---');
  await seedFiles(run.frame, { english: true });
  await apply(run, [['AddTable', 'Publipostage_TableLinks', [{ id: 'TargetTable', type: 'Text' }, { id: 'Mode', type: 'Text' }, { id: 'TargetColumn', type: 'Text' }, { id: 'SourceColumn', type: 'Text' },
    { id: 'SourceTable', type: 'Text' }]]]);
  run.frame = await reloadGfs(run);
  const { frame } = run;
  let first = true;
  for (const [name, build] of FILES) {
    await importPdf(page, frame, { name, mimeType: 'application/pdf', buffer: await build() });
    if (first) { await frame.locator('.mod.ask').waitFor(); await frame.locator('[data-fk="ask-yes"]').click(); first = false; }
    await waitFor(page, `${name} est listé`, async () => (await frame.locator('.ls-row:not(.folder) .nm .t').allTextContents()).includes(name));
  }
  check('les trois PDF sont dans l\'explorateur', true, await frame.locator('.ls-row:not(.folder) .nm .t').allTextContents());
}

// Le geste : le menu du fichier, « Ouvrir comme document dans l'app » ; rend ce que l'app montre quand elle a rangé le document.
async function convert(run, name, { confirm = false } = {}) {
  const { page, frame } = run;
  await openRowMenu(frame, name);
  await openLine(frame, 'more');
  await itemOf(frame, ITEM).click();
  if (confirm) {
    await ask(frame).waitFor({ timeout: 90000 });
    return null;
  }
  await waitFor(page, `l'app montre ${name}`, async () => { const seen = await shown(page); return Boolean(seen) && WORD_STATUS.test(seen.status) && seen.name === name.replace(/\.pdf$/, ''); }, WAIT);
  return shown(page);
}

// Une capture de tout le document : le panneau s'agrandit le temps de la prise (le panneau de référence est de 700 × 400), puis revient.
async function bigShot(run, name) {
  const element = await appFrame(run.page).frameElement();
  await fitPanel(run.page, run.frame, 860, 1100);
  await run.page.waitForTimeout(700);
  await element.screenshot({ path: join(SHOTS, `pdf-${name}.png`) }).catch(() => {});
  await fitPanel(run.page, run.frame, 700, 400);
  await run.page.waitForTimeout(500);
}

async function playReport(run) {
  say('--- 1. un rapport : tableau, image, colonnes ---');
  const seen = await convert(run, 'Rapport.pdf');
  check('le texte du titre, du paragraphe et de la suite y est', ['Rapport du service', 'tableau des résultats', 'Après la figure'].every(text => seen.text.includes(text)), seen.text.slice(0, 200));
  const data = seen.tables.find(table => table.text.includes('Désignation'));
  check('le tableau de données est un tableau de l\'app, de trois rangées, avec ses cases', Boolean(data) && data.rows === 3 && ['Désignation', 'Quantité', 'Montant', 'Salle de réunion', '1 250 €', '4 730 €'].every(text => data.text.includes(text)), data);
  check('sa rangée grise garde son fond et sa case « Total » reste fusionnée', data.fills.length >= 3 && data.spans >= 1, data);
  const cols = seen.tables.find(table => table.text.includes('Colonne gauche'));
  check('les deux colonnes sont deux cases côte à côte d\'un tableau sans bordure', Boolean(cols) && cols.rows === 1 && cols.cells === 2 && cols.text.includes('Colonne droite : ligne 7') && cols.borders.join() === 'none', cols);
  check('les deux images sont là, réduites à leur taille d\'affichage (jamais plus de 2 points par point) ; la photo passe en JPEG', seen.images.length === 2
    && seen.images.every(image => image.w > 0 && image.w <= 440) && seen.images.some(image => /jpeg/.test(image.type)), seen.images);
  check('aucune fenêtre de compte rendu : rien n\'est perdu', (await run.frame.locator('.mod').count()) === 0);
  await bigShot(run, 'document-blocs-rapport');
}

async function playProfile(run) {
  say('--- 2. un CV à colonne latérale sombre ---');
  await toExplorer(run);
  const seen = await convert(run, 'Profil.pdf');
  const table = seen.tables.find(each => each.text.includes('Claire Martin'));
  check('le CV est un tableau de deux cases, sans bordure, la latérale gardant son fond sombre et son texte clair',
    Boolean(table) && table.cells === 2 && table.fills.length >= 1 && table.whiteText && table.text.includes('Poste 6') && table.borders.join() === 'none', table);
  await bigShot(run, 'document-blocs-profil');
}

async function playLetterhead(run) {
  say('--- 3. un logo à côté d\'une adresse ---');
  await toExplorer(run);
  const seen = await convert(run, 'Entete.pdf');
  const table = seen.tables.find(each => each.text.includes('Association Les Jardins'));
  check('le logo et l\'adresse sont les deux cases d\'un tableau sans bordure, le logo en PNG', Boolean(table) && table.cells === 2 && table.borders.join() === 'none'
    && seen.images.length === 1 && /png/.test(seen.images[0].type) && seen.text.includes('Un paragraphe sous l’en-tête'), [table, seen.images]);
  await bigShot(run, 'document-blocs-entete');
}

async function playBackground(run) {
  const { page } = run;
  say('--- 4. une image de fond : le compte rendu ---');
  await toExplorer(run);
  const { frame } = run;
  await convert(run, 'Fond.pdf', { confirm: true });
  const text = await ask(frame).innerText();
  check('la fenêtre dit qu\'une image n\'est pas reprise et que le reste l\'est',
    text.includes(t('pdoc.report.intro')) && text.includes(t('pdoc.lost.images', { n: 1 })), text);
  const fits = await windowFits(frame);
  check('la fenêtre tient dans le panneau de 700 × 400', fits.shown && fits.inPanel && fits.overflowing.length === 0, fits);
  const contrast = await contrastProblems(frame, '.mod.ask');
  check('contraste de 4,5:1 dans la fenêtre', contrast.length === 0, contrast);
  await shot(frame, 'document-blocs-compte-rendu');
  await frame.locator('[data-fk="ask-yes"]').click();
  await waitFor(page, 'l\'app montre Fond', async () => { const seen = await shown(page); return Boolean(seen) && WORD_STATUS.test(seen.status) && seen.name === 'Fond'; }, WAIT);
  const seen = await shown(page);
  check('« Ouvrir quand même » ouvre le texte, sans image', seen.text.includes('Un texte posé sur un fond en image') && seen.images.length === 0, seen);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'], env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme, acceptDownloads: true });
  run = await openGfs(context, { lang, mirrors: true });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await prepare(run);
  await playReport(run);
  await playProfile(run);
  await playLetterhead(run);
  await playBackground(run);
  say('Console (tout ce que GFS a dit) :', run.problems.map(problem => problem.slice(0, 300)));
  const unknown = run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !/\/prototype\/apps\/|\/o\/docs\/api\//.test(problem));
  check('GFS n\'a dit ni erreur ni avertissement inconnu', unknown.length === 0, unknown);
} catch (error) {
  if (run) {
    say('Ce que GFS a dit dans la console :', run.problems.map(problem => problem.slice(0, 400)));
    await shot(run.frame, 'document-blocs-erreur').catch(() => {});
  }
  throw error;
} finally {
  await browser.close();
  pages.close();
}
