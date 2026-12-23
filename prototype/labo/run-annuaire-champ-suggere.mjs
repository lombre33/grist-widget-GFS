// La suggestion « Adresse fonctionnelle » de l'annuaire (module Annuaire, demande du porteur du 22/12 : des adresses sans personne fixe derrière dans les personnes ;
// réponse du 23/12 : « rien à part un champ suggéré »), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à 700 × 400, à la vraie
// souris et au vrai clavier, en clair et en sombre, en français et en anglais. On mesure :
// 1. « Configurer », onglet « Champs de la fiche » : la suggestion « Adresse fonctionnelle » est là (la colonne « Fonction » du jeu d'essai, une référence, ne la fait pas
//    disparaître), dans les 700 × 400, lisible (4,5:1), et rien n'est écrit dans le document ;
// 2. son clic ouvre « Créer une colonne » : nom déjà écrit, un seul type (oui/non, donc pas de choix de type), la phrase de ce qui s'écrit et celle de ce que c'est ; « Annuler » ne
//    écrit rien et le clavier retourne sur la suggestion ;
// 3. « Créer la colonne » écrit UNE colonne oui/non dans la table des personnes, aucune autre table ni colonne, aucune cellule ; la colonne devient un champ, avec son filtre ; la
//    suggestion disparaît (jamais deux fois la même colonne) ;
// 4. « Enregistrer » écrit le champ dans la définition ; une adresse sans personne fixe (« Accueil CNRS », sans prénom) cochée, la barre des filtres a l'interrupteur « Adresse
//    fonctionnelle » : « Oui » ne garde que cette ligne, qui s'écrit telle quelle (sans majuscules ni inversion), « Non » garde les autres ;
// 5. rouvrir le réglage : la suggestion ne revient pas ; la console est propre.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-champ-suggere.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { apply } from './lab-rest.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-champ-suggere-${lang}-${scheme}`;
const COLUMN = lang === 'en' ? 'Functional_address' : 'Adresse_fonctionnelle'; // la colonne porte le nom que la suggestion écrit, dans la langue de la personne
const LABEL = 'Accueil CNRS';

const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', manager: 'Responsable', relations: [], columns: ['email'], filterMode: 'bar', look: { style: 'vitrine', toggle: true },
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true }],
};

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};
const snap = async rest => JSON.stringify([await rest.rows('Personnes'), await rest.tables(), await rest.columns('Personnes')]);
const focused = frame => frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk);

async function seed(run) {
  await seedAnnuaire(run.frame);
  await run.frame.evaluate(async config => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
}

async function openAnnuaire(frame, page) {
  await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person, .an-vcard').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(500);
}

// Le réglage, onglet « Champs de la fiche ».
async function openFields(frame, page) {
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  await frame.locator('#toast').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
  await frame.locator('[data-fk="tab:fields"]').click();
  await page.waitForTimeout(300);
  return setup;
}

// 1 à 3. La suggestion, la fenêtre de création, la colonne écrite.
async function playSuggestion(run) {
  const { page, frame, rest } = run;
  say('--- 1. la suggestion « Adresse fonctionnelle » ---');
  const setup = await openFields(frame, page);
  const pill = setup.locator('[data-fk="sug-functional"]');
  const before = await snap(rest);
  const tablesBefore = await rest.tables();
  const cellsBefore = (await rest.rows('Personnes')).map(each => [each.Nom, each.Email]);
  const columns = (await rest.columns('Personnes')).map(column => column.id);
  check('le jeu d’essai a une colonne « Fonction » (une référence) et aucune colonne « fonctionnelle »', columns.includes('Fonction') && !columns.some(id => /fonctionnel/i.test(id)), columns);
  await pill.scrollIntoViewIfNeeded();
  check('la suggestion « Adresse fonctionnelle » est là, avec les autres suggestions', (await pill.count()) === 1 && (await pill.innerText()).trim() === t('an.fld.functional')
    && (await setup.locator('.an-sug').count()) > 1, await setup.locator('.an-sug').allInnerTexts());
  check('sa bulle dit à quoi elle sert', (await pill.getAttribute('title')) === t('an.fld.functionalHint'), await pill.getAttribute('title'));
  check('elle tient dans les 700 × 400', await inside(frame, pill), await pill.boundingBox());
  await shot(frame, '1-suggestion');
  const low = await contrastAudit(frame, '.mod.an-set');
  check('l’onglet se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  check('rien n’est écrit dans le document', before === await snap(rest));

  say('--- 2. « Créer une colonne » ---');
  await pill.click();
  const win = frame.locator('.mod.an-nl');
  await win.waitFor({ state: 'visible' });
  const name = win.locator('[data-fk="nc-name"]');
  check('la fenêtre a le nom déjà écrit « ' + t('an.fld.functional') + ' », et le clavier y est', (await name.inputValue()) === t('an.fld.functional') && (await focused(frame)) === 'nc-name', await name.inputValue());
  check('un seul type (oui/non) : pas de choix de type', (await win.locator('.an-seg').count()) === 0);
  const hints = await win.locator('.an-set-hint').allInnerTexts();
  check('elle dit ce qui s’écrit dans le document et à quoi sert la colonne', hints.at(-1) === t('an.fld.functionalHint') && hints.at(-2).includes('Personnes'), hints.slice(-2));
  check('« Créer la colonne » est prêt, dans les 700 × 400', (await win.locator('[data-fk="nc-ok"]').getAttribute('aria-disabled')) === 'false' && await inside(frame, win.locator('[data-fk="nc-ok"]')));
  await shot(frame, '2-creer');
  const lowWin = await contrastAudit(frame, '.mod.an-nl');
  check('la fenêtre se lit (4,5:1)', lowWin.failures.length === 0, lowWin.failures.slice(0, 4));
  await win.locator('[data-fk="nc-cancel"]').click();
  await win.waitFor({ state: 'detached' });
  await page.waitForTimeout(250);
  check('« Annuler » n’écrit rien, la suggestion est toujours là et le clavier y retourne', before === await snap(rest) && (await pill.count()) === 1 && (await focused(frame)) === 'sug-functional',
    await focused(frame));

  say('--- 3. « Créer la colonne » ---');
  await pill.click();
  await win.waitFor({ state: 'visible' });
  await win.locator('[data-fk="nc-ok"]').click();
  await win.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(600);
  const after = (await rest.columns('Personnes'));
  const made = after.find(column => column.id === COLUMN);
  check('UNE colonne oui/non est écrite dans « Personnes »', Boolean(made) && made.type === 'Bool' && after.length === columns.length + 1, [made, after.length, columns.length]);
  check('aucune autre table, aucune cellule ne change', JSON.stringify(await rest.tables()) === JSON.stringify(tablesBefore)
    && JSON.stringify((await rest.rows('Personnes')).map(each => [each.Nom, each.Email])) === JSON.stringify(cellsBefore));
  const row = setup.locator('.an-frow', { hasText: COLUMN });
  check('la colonne est un champ, avec son filtre allumé', (await row.count()) === 1 && (await row.locator('[data-act="fld-filter"]').getAttribute('aria-checked')) === 'true',
    await setup.locator('.an-frow').allInnerTexts());
  check('la suggestion a disparu (jamais deux fois la même colonne)', (await pill.count()) === 0);
  await shot(frame, '3-champ');
  return setup;
}

// 4. « Enregistrer », une adresse fonctionnelle cochée, le filtre.
async function playFilter(run, setup) {
  const { page, frame, rest } = run;
  say('--- 4. « Enregistrer », une adresse fonctionnelle, le filtre ---');
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(800);
  const config = JSON.parse((await rest.rows('GFS_Directories'))[0].Config);
  const field = (config.fields || []).find(each => each.col === COLUMN);
  check('la définition garde le champ, avec son filtre', Boolean(field) && field.filter === true, config.fields);
  const people = (await rest.rows('Personnes')).filter(row => row.Nom);
  const done = await apply(run, [['AddRecord', 'Personnes', null, { Nom: LABEL, Email: 'accueil@example.org', [COLUMN]: true }]]);
  check('une adresse sans personne fixe : « ' + LABEL + ' », sans prénom, cochée', done.status === 200, done.text);
  await frame.locator('.mod.an .an-search input').click();
  await page.keyboard.press('Escape');
  await frame.locator('.mod.an').waitFor({ state: 'detached', timeout: 10000 });
  await page.waitForTimeout(400);
  await openAnnuaire(frame, page);
  const total = people.length + 1;
  const cards = () => frame.locator('.an-person').count();
  await frame.locator('.an-fbar').waitFor({ state: 'visible' });
  check('toutes les personnes et l’adresse sont dans la liste', (await cards()) === total, [await cards(), total]);
  const segment = value => frame.locator(`[data-fk="fw:${COLUMN}:${value}"]`);
  check('la barre des filtres a l’interrupteur « Adresse fonctionnelle »', (await segment('true').count()) === 1 && (await segment('false').count()) === 1);
  await segment('true').click();
  await page.waitForTimeout(400);
  const names = await frame.locator('.an-person .an-pe-name').allInnerTexts();
  check('« Oui » ne garde que l’adresse fonctionnelle, écrite telle quelle', (await cards()) === 1 && names.some(each => each.trim() === LABEL), names);
  await shot(frame, '4-oui');
  await segment('false').click();
  await page.waitForTimeout(400);
  check('« Non » garde toutes les autres', (await cards()) === people.length, [await cards(), people.length]);
  await segment('false').click();
  await page.waitForTimeout(300);
}

// 5. Rouvrir le réglage.
async function playReopen(run) {
  const { page, frame } = run;
  say('--- 5. rouvrir le réglage ---');
  const setup = await openFields(frame, page);
  check('la suggestion ne revient pas', (await setup.locator('[data-fk="sug-functional"]').count()) === 0);
  check('le champ est une ligne du réglage', (await setup.locator('.an-frow', { hasText: COLUMN }).count()) === 1);
  await shot(frame, '5-rouvert');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seed(run);
  await openAnnuaire(run.frame, run.page);
  const setup = await playSuggestion(run);
  await playFilter(run, setup);
  await playReopen(run);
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
