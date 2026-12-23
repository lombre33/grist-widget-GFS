// « Ouvrir comme document dans Publipostage+ », lot 3a (tableaux sans bordure, tabulations ; demande du porteur du 17/12 : « 18 paragraphes avec des taquets de tabulation personnalisés : tabulations de
// largeur standard ») avec la VRAIE Publipostage+ (sous-module `prototype/apps/publipostage`) dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris. Un PDF d'essai
// (labo/pdf-fixture-grille.mjs) : un tableau récapitulatif, un formulaire, des montants à droite, une ligne à tabulations en retrait. Ce qui se mesure : l'app montre quatre tableaux sans bordure aux bonnes
// cases, AUCUNE fenêtre de compte rendu (plus de « tabulations de largeur standard »), et les textes tombent à la place du PDF (distances entre colonnes et entre rangées, à 1 % près ; le zoom de l'éditeur
// s'en déduit).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-pdf-document-grille.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { seedFiles } from './seed.mjs';
import { apply } from './lab-rest.mjs';
import { reloadGfs } from './lab-atelier.mjs';
import { APP, appFrame, shown, itemOf, toExplorer } from './lab-document.mjs';
import { PAGE_PORT, openGfs, importPdf, openRowMenu, waitFor, fitPanel } from './lab-pdf.mjs';
import { grille, texte, filets, TEXT_LINES, RULE_LINES } from './pdf-fixture-grille.mjs';
import { openLine } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const ITEM = new RegExp(`^${t('pdoc.menu', { app: APP }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const WORD_STATUS = lang === 'fr' ? /Word importé\./ : /Word imported\./;
const WAIT = Number(process.env.LAB_WAIT_MS) || 120000;
const NAME = 'Grille.pdf';
const TEXT = 'Texte.pdf';
const RULES = 'Filets.pdf';

async function prepare(run) {
  say('--- 0. le PDF de l\'essai ---');
  await seedFiles(run.frame, { english: true });
  await apply(run, [['AddTable', 'Publipostage_TableLinks', [{ id: 'TargetTable', type: 'Text' }, { id: 'Mode', type: 'Text' }, { id: 'TargetColumn', type: 'Text' }, { id: 'SourceColumn', type: 'Text' },
    { id: 'SourceTable', type: 'Text' }]]]);
  run.frame = await reloadGfs(run);
  const { frame, page } = run;
  await importPdf(page, frame, { name: NAME, mimeType: 'application/pdf', buffer: await grille() });
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await waitFor(page, `${NAME} est listé`, async () => (await frame.locator('.ls-row:not(.folder) .nm .t').allTextContents()).includes(NAME));
  await importPdf(page, frame, { name: TEXT, mimeType: 'application/pdf', buffer: await texte() });
  await waitFor(page, `${TEXT} est listé`, async () => (await frame.locator('.ls-row:not(.folder) .nm .t').allTextContents()).includes(TEXT));
  await importPdf(page, frame, { name: RULES, mimeType: 'application/pdf', buffer: await filets() });
  await waitFor(page, `${RULES} est listé`, async () => (await frame.locator('.ls-row:not(.folder) .nm .t').allTextContents()).includes(RULES));
}

// Où chaque texte est dans l'éditeur de l'app : { left, top } de chaque morceau de texte cherché, en pixels de l'écran.
function placesOf(page, words) {
  return appFrame(page).evaluate((list) => {
    const editor = document.querySelector('.ProseMirror');
    const out = {};
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const found = list.find(word => node.textContent.trim() === word) || list.find(word => /^[A-Za-zÀ-ÿ-]+$/.test(word) && node.textContent.trim().startsWith(word + ' '));
      if (!found || out[found]) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      const size = parseFloat(getComputedStyle(node.parentElement).fontSize); // en pixels
      out[found] = { left: box.left, top: box.top, right: box.right, base: box.bottom - 0.212 * size }; // la ligne de base : le bas du texte moins la descente de la police (0,212 corps pour Arial)
    }
    return out;
  }, words);
}

async function play(run) {
  const { page, frame } = run;
  say('--- 1. la conversion ---');
  await openRowMenu(frame, NAME);
  await openLine(frame, 'more');
  await itemOf(frame, ITEM).click();
  await waitFor(page, `l'app montre ${NAME}`, async () => { const seen = await shown(page); return Boolean(seen) && WORD_STATUS.test(seen.status) && seen.name === 'Grille'; }, WAIT);
  const seen = await shown(page);
  check('aucune fenêtre de compte rendu : plus de « tabulations de largeur standard »', (await frame.locator('.mod').count()) === 0);
  const guide = seen.tables.find(table => table.text.includes('Fonction'));
  check('le tableau récapitulatif est un tableau de l\'app : quatre rangées, trois cases chacune et une case vide devant (le retrait), sans bordure', Boolean(guide) && guide.rows === 4 && guide.cells === 16 && guide.borders.join() === 'none', guide);
  const form = seen.tables.find(table => table.text.includes('Prénom'));
  check('le formulaire est un tableau de trois rangées de deux cases (et la case vide du retrait)', Boolean(form) && form.rows === 3 && form.cells === 9 && form.borders.join() === 'none', form);
  const money = seen.tables.find(table => table.text.includes('112,75'));
  check('les montants sont un tableau de quatre rangées de deux cases', Boolean(money) && money.rows === 4 && money.cells === 12, money);
  const lone = seen.tables.find(table => table.text.includes('Fait à Paris'));
  check('la ligne à tabulations seule et en retrait est aussi un tableau de deux cases (l\'app en fait des colonnes)', Boolean(lone) && lone.rows === 1 && lone.cells === 3, lone); // trois cases : la première, vide, porte le retrait
  check('quatre tableaux, pas un de plus', seen.tables.length === 4, seen.tables.map(table => table.text.slice(0, 30)));

  say('--- 2. où tombent les textes ---');
  const at = await placesOf(page, ['Fonction', 'Durée', 'Niveau', 'Créer', 'Importer', 'Un tableau récapitulatif', 'Nom :', 'Prénom :', 'Date de naissance :', 'Montant', '112,75 €', 'Fait à Paris', 'le 17 décembre 2026', 'Désignation', 'Un formulaire à remplir', 'Les montants', 'Date de naissance :', 'Chocolat chaud', 'Importer']);
  const zoom = (at['Niveau'].left - at['Fonction'].left) / 300; // pixels par point : le PDF met « Fonction » à 100 et « Niveau » à 400
  say('zoom de l\'éditeur (pixels par point)', zoom);
  const pt = px => px / zoom;
  const near = (value, expected, tolerance) => Math.abs(value - expected) <= tolerance;
  check('colonnes : « Durée » à 160 pt de « Fonction », « Niveau » à 140 pt de « Durée » (à 1,5 pt près)', near(pt(at['Durée'].left - at['Fonction'].left), 160, 1.5) && near(pt(at['Niveau'].left - at['Durée'].left), 140, 1.5),
    [pt(at['Durée'].left - at['Fonction'].left), pt(at['Niveau'].left - at['Durée'].left)]);
  check('rangées : « Créer » à 18 pt sous « Fonction », « Importer » à 36 (à 3 pt près : la hauteur de ligne de l\'app n\'est pas celle du PDF)',
    near(pt(at['Créer'].top - at['Fonction'].top), 18, 3) && near(pt(at['Importer'].top - at['Fonction'].top), 36, 4), [pt(at['Créer'].top - at['Fonction'].top), pt(at['Importer'].top - at['Fonction'].top)]);
  check('le tableau commence à 28 pt à droite du titre (100 − 72), à 1,5 pt près', near(pt(at['Fonction'].left - at['Un tableau récapitulatif'].left), 28, 1.5), pt(at['Fonction'].left - at['Un tableau récapitulatif'].left));
  check('formulaire : « Nom : » à 20 pt à droite de « Fonction » (120 − 100, à 1,5 pt près)', near(pt(at['Nom :'].left - at['Fonction'].left), 20, 1.5), pt(at['Nom :'].left - at['Fonction'].left));
  check('« Prénom : » et « Date de naissance : » tombent sur la même verticale que « Nom : »', near(at['Prénom :'].left, at['Nom :'].left, 1) && near(at['Date de naissance :'].left, at['Nom :'].left, 1));
  check('montants : la fin de « Montant » et celle de « 112,75 € » tombent sur la même verticale (à 1,5 pt près)', near(pt(at['Montant'].right - at['112,75 €'].right), 0, 1.5), pt(at['Montant'].right - at['112,75 €'].right));
  check('ligne en retrait : « le 17 décembre 2026 » est à 268 pt de « Fait à Paris » (à 1,5 pt près)', near(pt(at['le 17 décembre 2026'].left - at['Fait à Paris'].left), 268, 1.5), pt(at['le 17 décembre 2026'].left - at['Fait à Paris'].left));
  // La hauteur : la ligne de base de chaque texte, depuis celle du titre, comparée à celle du PDF (le corps change d'un titre à un tableau : l'écart se lit à chaque étape).
  const ys = [['Un tableau récapitulatif', 780], ['Fonction', 750], ['Importer', 714], ['Un formulaire à remplir', 650], ['Nom :', 620], ['Date de naissance :', 580], ['Les montants', 540],
    ['Désignation', 510], ['Chocolat chaud', 456], ['Fait à Paris', 400]];
  const rows = ys.map(([word, y]) => [word, 780 - y, pt(at[word].base - at['Un tableau récapitulatif'].base)]);
  say('hauteur (texte : écart du PDF → écart dans l\'app, en pt)', rows.map(([word, expected, got]) => `${word} ${expected} → ${got.toFixed(1)}`).join(' ; '));
  check('hauteur : chaque texte de la page reste à 3 pt près de sa place (mesuré : 2,2 au plus ; avant le calcul des lignes de Publipostage+ : 26)', rows.every(([, expected, got]) => near(got, expected, 3)), rows.map(([word, expected, got]) => [word, expected, +got.toFixed(1)]));
  run.zoom = zoom;
  const element = await appFrame(page).frameElement();
  await fitPanel(page, frame, 860, 1100);
  await page.waitForTimeout(700);
  await element.screenshot({ path: join(SHOTS, 'pdf-document-grille.png') }).catch(() => {});
  await fitPanel(page, frame, 700, 400);
}

// Du texte courant, puis une lettre à filets : la ligne de base de chaque premier mot, depuis celle du premier texte, comparée à celle du PDF.
async function playText(run, { name, lines, title, limit, say: heading }) {
  const { page } = run;
  say(heading);
  await toExplorer(run);
  await openRowMenu(run.frame, name);
  await openLine(run.frame, 'more');
  await itemOf(run.frame, ITEM).click();
  await waitFor(page, `l'app montre ${name}`, async () => { const seen = await shown(page); return Boolean(seen) && WORD_STATUS.test(seen.status) && seen.name === name.replace(/\.pdf$/, ''); }, WAIT);
  const words = lines.map(line => line[0]);
  const at = await placesOf(page, words);
  const missing = words.filter(word => !at[word]);
  check(`${title} : chaque premier mot est dans l'app`, missing.length === 0, missing);
  const first = at[words[0]];
  const rows = lines.map(([word, , , y]) => [word, lines[0][3] - y, (at[word].base - first.base) / (run.zoom || 1)]);
  say(`hauteur : ${title}`, rows.map(([word, expected, got]) => `${word} ${expected} → ${(got * 1).toFixed(1)}`).join(' ; '));
  check(limit, rows.every(([, expected, got]) => Math.abs(got - expected) <= 1.5), rows.map(([word, expected, got]) => [word, expected, +got.toFixed(1)]));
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
  await play(run);
  await playText(run, { name: TEXT, lines: TEXT_LINES, title: 'texte courant', say: '--- 3. du texte courant (titres, paragraphes) ---',
    limit: 'texte courant : chaque paragraphe (titres, listes) reste à 1,5 pt près de sa place (mesuré : 1 au plus ; avant : 26)' });
  await playText(run, { name: RULES, lines: RULE_LINES, title: 'lettre à filets', say: '--- 4. des filets (traits sur toute la largeur) ---',
    limit: 'filets : le texte d\'avant, d\'entre et d\'après les traits reste à 1,5 pt près de sa place (le trait court n\'est pas repris)' });
  const unknown = run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !/\/prototype\/apps\/|\/o\/docs\/api\//.test(problem));
  check('GFS n\'a dit ni erreur ni avertissement inconnu', unknown.length === 0, unknown);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems.map(problem => problem.slice(0, 400)));
  throw error;
} finally {
  await browser.close();
  pages.close();
}
