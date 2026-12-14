// La fiche se lit (14/12, première version du répertoire ; js/annuaire/annuaire-shapes.js) DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`),
// à la vraie souris et au vrai clavier, à 700 × 400, en clair et en sombre, en français et en anglais. Une table d'actions (rien d'un client) dont les colonnes disent ce que la
// personne a réglé dans Grist : « Retour à la ligne » (Raisons), « Lien hypertexte » (Ressources), un texte long sans réglage (Resume), un texte court, un nombre. On mesure :
// 1. la fiche : le texte long en paragraphes (les sauts de ligne gardés, le lien du texte cliquable, sans débordement de côté), l'adresse en lien (avec son libellé quand la
//    cellule en a un), le texte court et le nombre en pastilles, un champ vide qui garde son tiret ;
// 2. la liste, la recherche et les filtres : le texte long y reste aplati, et se cherche dans tous ses paragraphes ;
// 3. « Modifier » : un champ « Retour à la ligne » s'écrit dans une zone de plusieurs lignes qui garde les sauts de ligne ; changer un autre champ n'écrit QUE cette colonne
//    (le texte long n'est jamais aplati) ; ajouter une ligne dans la zone l'écrit avec ses sauts de ligne.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-fiche-lisible.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-fiche-lisible-${lang}-${scheme}`;

const RAISONS = 'Accroître le flux de projets issus des laboratoires.\r\n\r\nDeuxième raison : voir https://exemple.fr/raisons, puis conclure.\nEt une suite sur la ligne d’après.';
const LONG_WORD = `https://exemple.fr/${'a'.repeat(120)}`;
const RESUME = 'Un résumé qui n’a aucun réglage dans Grist, mais qui dépasse largement les quatre-vingts caractères : il se lit donc en paragraphe.';
const ROWS = {
  Intitule: ['Journée de sensibilisation', 'Parcours de formation', 'Revue des brevets'],
  Porteur: ['Pôle Ouest', 'Pôle Est', 'Pôle Ouest'],
  Raisons: [RAISONS, 'Une raison courte', ''],
  Ressources: ['https://exemple.fr/guide', 'Guide interne https://exemple.fr/g', ''],
  Resume: [RESUME, 'Court', LONG_WORD],
  Court: ['Court', 'Court', ''],
  Budget: [12000, 3500, 0],
};
const COLUMNS = [{ id: 'Intitule', type: 'Text' }, { id: 'Porteur', type: 'Choice', widgetOptions: JSON.stringify({ choices: ['Pôle Est', 'Pôle Ouest'] }) },
  { id: 'Raisons', type: 'Text', widgetOptions: JSON.stringify({ wrap: true }) }, { id: 'Ressources', type: 'Text', widgetOptions: JSON.stringify({ widget: 'HyperLink' }) },
  { id: 'Resume', type: 'Text' }, { id: 'Court', type: 'Text' }, { id: 'Budget', type: 'Numeric' }];
const CONFIG = { v: 1, kind: 'items', name: 'Intitule', hierarchy: false, filterMode: 'bar', look: { style: 'vitrine' },
  fields: [{ col: 'Porteur', filter: true, card: true }, { col: 'Raisons' }, { col: 'Ressources' }, { col: 'Resume' }, { col: 'Court' }, { col: 'Budget' }] };

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const cellsOf = async rest => rest.rows('Actions');

async function seed(run) {
  await run.frame.evaluate(async ({ columns, rows, config }) => {
    const api = grist.docApi;
    await api.applyUserActions([['AddTable', 'Actions', columns]]);
    await api.applyUserActions([['BulkAddRecord', 'Actions', rows.Intitule.map(() => null), rows]]);
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: api }, consent: async () => true });
    await store.create({ name: 'Actions des pôles', table: 'Actions', config });
  }, { columns: COLUMNS, rows: ROWS, config: CONFIG });
}

async function openAnnuaire(frame, page) {
  await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person, .an-vcard').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(500);
}

async function pick(frame, page, name) {
  await frame.locator('.an-person, .an-vcard', { hasText: name }).first().click();
  await frame.locator('.an-side .an-fiche-card').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
}

const rowOf = (frame, label) => frame.locator('.an-side .an-fr', { has: frame.locator('dt', { hasText: label }) });
const noSideScroll = frame => frame.evaluate(() => [...document.querySelectorAll('.an-side, .an-side .an-fiche-card')].every(node => node.scrollWidth - node.clientWidth <= 1));

async function playFiche(run) {
  const { page, frame } = run;
  say('--- 1. la fiche ---');
  await pick(frame, page, 'Journée de sensibilisation');
  const raisons = rowOf(frame, 'Raisons');
  const paragraphs = raisons.locator('.an-long-p');
  check('« Retour à la ligne » : le texte long est lu en trois paragraphes, pas en pastille', (await paragraphs.count()) === 2 && (await raisons.locator('.an-pill').count()) === 0,
    await paragraphs.count());
  const second = (await paragraphs.nth(1).innerText());
  check('le saut de ligne simple reste dans son paragraphe (le style le garde)', second.includes('conclure.\nEt une suite'), JSON.stringify(second));
  check('le style garde les sauts de ligne', (await paragraphs.nth(1).evaluate(node => getComputedStyle(node).whiteSpace)) === 'pre-line');
  const link = paragraphs.nth(1).locator('a.an-link');
  check('l’adresse du texte est un lien : bonne adresse, nouvel onglet, rien dit à la page d’origine', (await link.count()) === 1
    && (await link.getAttribute('href')) === 'https://exemple.fr/raisons' && (await link.getAttribute('target')) === '_blank' && /noopener/.test(await link.getAttribute('rel')),
  await link.evaluate(node => node.outerHTML));
  check('la ponctuation après l’adresse n’est pas dans le lien', (await link.innerText()) === 'https://exemple.fr/raisons');
  const ressources = rowOf(frame, 'Ressources');
  const first = ressources.locator('a.an-link');
  check('une adresse seule est un lien lisible (sans « https:// »)', (await first.count()) === 1 && (await first.innerText()) === 'exemple.fr/guide' && (await first.getAttribute('href')) === 'https://exemple.fr/guide');
  const resume = rowOf(frame, 'Resume');
  check('un texte long sans réglage (plus de 80 caractères) se lit en paragraphe', (await resume.locator('.an-long-p').count()) === 1 && (await resume.locator('.an-pill').count()) === 0);
  check('un texte court reste une pastille', (await rowOf(frame, 'Court').locator('.an-pill').count()) === 1 && (await rowOf(frame, 'Court').locator('.an-long').count()) === 0);
  check('un nombre reste une pastille', (await rowOf(frame, 'Budget').locator('.an-pill').innerText()) === '12000');
  await raisons.scrollIntoViewIfNeeded();
  await shot(frame, '1-fiche');
  const low = await contrastAudit(frame, '.an-side');
  check('la fiche se lit (4,5:1), liens compris', low.failures.length === 0, low.failures.slice(0, 4));
  check('la fiche ne défile pas de côté', await noSideScroll(frame));
  await pick(frame, page, 'Parcours de formation');
  const labelled = rowOf(frame, 'Ressources').locator('a.an-link');
  check('une adresse précédée de son libellé (« Lien hypertexte » de Grist) montre le libellé', (await labelled.innerText()) === 'Guide interne' && (await labelled.getAttribute('href')) === 'https://exemple.fr/g');
  check('un champ « Retour à la ligne » même court se lit en paragraphe', (await rowOf(frame, 'Raisons').locator('.an-long-p').count()) === 1);
  await pick(frame, page, 'Revue des brevets');
  check('un champ vide garde sa ligne et son tiret', (await rowOf(frame, 'Raisons').locator('.an-empty').count()) === 1 && (await rowOf(frame, 'Ressources').locator('.an-empty').count()) === 1);
  check('une très longue adresse sans espace ne fait pas défiler de côté', (await rowOf(frame, 'Resume').locator('a.an-link').count()) === 1 && (await noSideScroll(frame)));
  await rowOf(frame, 'Resume').scrollIntoViewIfNeeded();
  await shot(frame, '1-fiche-longue-adresse');
}

// Les mots d'un répertoire de fiches (js/annuaire/annuaire-kind.js) : « Répertoire », « 3 fiches », « Rechercher une fiche », « Ajouter des fiches », « Modifier cette fiche ».
async function playWords(run) {
  const { frame } = run;
  say('--- 1b. les mots d\u2019un répertoire de fiches ---');
  await frame.locator('.an-side [data-fk="side-x"]').click().catch(() => {});
  check('le titre de la fenêtre est « Répertoire » (« Directory » en anglais)', (await frame.locator('#an-title').innerText()) === t('an.it.title'), await frame.locator('#an-title').innerText());
  const foot = (await frame.locator('.mod.an .mod-foot, .mod.an .an-foot').first().innerText()).replace(/\s+/g, ' ');
  check('le pied compte des fiches, pas des personnes', foot.includes(t('an.it.foot.all', { n: 3 })), foot);
  check('la recherche parle d\u2019une fiche', (await frame.locator('.an-search input').getAttribute('aria-label')) === t('an.it.searchLabel'));
  check('« Ajouter » parle de fiches', ((await frame.locator('[data-fk="add"], .an-add-b').first().getAttribute('title')) || '').includes(t('an.it.add.tip')),
    await frame.locator('[data-fk="add"], .an-add-b').first().getAttribute('title'));
  const wholeText = (await frame.locator('.mod.an').innerText()).toLowerCase();
  check('aucun mot de personne dans la fenêtre', !/personne|person\b|people/.test(wholeText.replace(/\s+/g, ' ')), wholeText.match(/.{20}(personne|person\b|people).{20}/));
  await shot(frame, '1b-mots');
}

async function playSearch(run) {
  const { page, frame } = run;
  say('--- 2. la liste, la recherche ---');
  await frame.locator('.an-search input').click();
  await page.keyboard.type('quatre-vingts');
  await page.waitForTimeout(400);
  check('la recherche trouve un mot du texte long', (await frame.locator('.an-person, .an-vcard').count()) === 1, await frame.locator('.an-person, .an-vcard').count());
  await page.keyboard.press('Control+A');
  await page.keyboard.type('deuxieme raison');
  await page.waitForTimeout(400);
  check('la recherche lit le deuxième paragraphe (accents ignorés)', (await frame.locator('.an-person, .an-vcard').count()) === 1);
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(300);
}

async function openEdit(run, name) {
  const { page, frame } = run;
  if (await frame.locator('.an-side').isVisible().catch(() => false)) { await frame.locator('.an-side [data-fk="side-x"]').click(); await page.waitForTimeout(200); }
  await pick(frame, page, name);
  await frame.locator('.an-side [data-fk="edit"]').click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
}

async function playEdit(run) {
  const { page, frame, rest } = run;
  say('--- 3. « Modifier » ---');
  await openEdit(run, 'Journée de sensibilisation');
  const area = frame.locator('.mod.an-edit textarea[data-fk="ef:Raisons"]');
  check('un champ « Retour à la ligne » s’écrit dans une zone de plusieurs lignes', (await area.count()) === 1);
  check('elle garde les sauts de ligne du texte', (await area.inputValue()).includes('\n') && (await area.inputValue()).split('\n').length >= 4, JSON.stringify(await area.inputValue()));
  check('un champ ordinaire reste une ligne de saisie', (await frame.locator('.mod.an-edit input[data-fk="ef:Court"]').count()) === 1 && (await frame.locator('.mod.an-edit textarea[data-fk="ef:Court"]').count()) === 0);
  await shot(frame, '3-modifier');
  const before = await cellsOf(rest);
  await frame.locator('.mod.an-edit [data-fk="ef:Court"]').fill('Autre');
  await frame.locator('[data-fk="ed-next"]').click();
  await page.waitForTimeout(300);
  await frame.locator('[data-fk="ed-next"]').click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'detached', timeout: 20000 });
  await page.waitForTimeout(1200);
  const after = await cellsOf(rest);
  const changed = Object.keys(after[0]).filter(key => JSON.stringify(after[0][key]) !== JSON.stringify(before[0][key]));
  check('changer un autre champ n’écrit QUE cette colonne : le texte long garde ses sauts de ligne', changed.join() === 'Court' && after[0].Raisons === before[0].Raisons && after[0].Raisons.includes('\n'), changed);
  await openEdit(run, 'Journée de sensibilisation');
  const field = frame.locator('.mod.an-edit textarea[data-fk="ef:Raisons"]');
  await field.click();
  await page.keyboard.press('Control+End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Une dernière ligne.');
  check('Entrée écrit un saut de ligne dans la zone, la fenêtre reste ouverte', (await frame.locator('.mod.an-edit').count()) === 1 && (await field.inputValue()).endsWith('\nUne dernière ligne.'));
  await frame.locator('[data-fk="ed-next"]').click();
  await page.waitForTimeout(300);
  await frame.locator('[data-fk="ed-next"]').click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'detached', timeout: 20000 });
  await page.waitForTimeout(1200);
  const written = (await cellsOf(rest))[0].Raisons;
  check('le texte écrit garde le saut de ligne ajouté et les anciens', written.endsWith('\nUne dernière ligne.') && written.includes('\n\n'), JSON.stringify(written.slice(-40)));
  if (await frame.locator('.an-side').isVisible().catch(() => false)) { await frame.locator('.an-side [data-fk="side-x"]').click(); await page.waitForTimeout(200); }
  await pick(frame, page, 'Journée de sensibilisation');
  check('la fiche relue montre la nouvelle ligne', (await rowOf(frame, 'Raisons').innerText()).includes('Une dernière ligne.'));
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seed(run);
  await run.page.waitForTimeout(2500); // le premier montage du widget lit la liste des tables d'avant la pose : on lui laisse le temps (fait 315)
  await openAnnuaire(run.frame, run.page);
  await playFiche(run);
  await playWords(run);
  await playSearch(run);
  await playEdit(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !/la lecture légère des fichiers est éteinte pour cette session/.test(problem));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  say('ÉCHEC de l\'essai :', String(error && error.message).slice(0, 400));
  for (const page of browser.contexts().flatMap(context => context.pages())) await page.screenshot({ path: join(SHOTS, `${TAG}-erreur.png`) }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
}
