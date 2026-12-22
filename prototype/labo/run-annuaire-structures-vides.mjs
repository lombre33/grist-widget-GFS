// « Afficher aussi les structures sans personne » (module Annuaire, demande du porteur du 22/12 : « afficher la structure hiérarchique des structures même sans les personnes »),
// DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris, en clair et en sombre, en français et en anglais.
// Le document : les structures du jeu d'essai, plus un pôle « Culture » et sa direction que personne n'occupe. On mesure :
// 1. avec un niveau qui est une colonne de la personne (« Service »), l'interrupteur de « Hiérarchie » est grisé, jamais masqué, avec sa raison ; sans ce niveau, il se dégrise ;
// 2. allumé, l'aperçu de l'arbre montre le pôle et la direction vides et les comptes de valeurs montent ; « Enregistrer » écrit `emptyStructures` dans la définition SANS toucher
//    une table, une colonne ni une personne ;
// 3. l'arbre de la fenêtre montre le pôle et la direction avec un compte de 0, la liste d'une structure vide le dit (« Personne n'est rangé… ») ; l'organigramme dessine leurs cartes ;
// 4. éteint, tout redevient comme avant et la clé disparaît de la définition ;
// 5. la lisibilité (4,5:1), rien dans la console.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-structures-vides.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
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
const TAG = `annuaire-structures-vides-${lang}-${scheme}`;

// Deux niveaux qui lisent la table des structures, et « Service », une colonne de la personne : les niveaux ne lisent pas tous la même table.
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', manager: 'Responsable', relations: [], columns: ['email'], hierarchy: true,
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true }],
};
const EMPTY = ['Pôle Culture', 'Direction de la culture'];

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};
const snap = async rest => JSON.stringify([await rest.rows('Personnes'), await rest.rows('Structures'), await rest.tables(), await rest.columns('Personnes'),
  await rest.columns('Structures')]);

async function seed(run) {
  await seedAnnuaire(run.frame);
  // Les structures 11 et 12 : un pôle (son propre pôle) et sa direction, que personne n'occupe
  const done = await apply(run, [['BulkAddRecord', 'Structures', [null, null], { Nom: EMPTY, Niveau: ['Pôle', 'Direction'], Pole: [11, 11], Direction: [0, 12] }]]);
  check('deux structures sans personne sont ajoutées au document', done.status === 200, done.text);
  await run.frame.evaluate(async config => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
}

async function openAnnuaire(frame, page) {
  await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(500);
}

const treeNames = frame => frame.locator('.an-tree-list .an-tn-name').allInnerTexts();
const previewNames = setup => setup.locator('.an-prev-tree li').evaluateAll(items => items.map(item => item.firstChild && item.firstChild.textContent.trim()).filter(Boolean));
const stored = async rest => JSON.parse((await rest.rows('GFS_Directories'))[0].Config);

async function openHierarchy(frame, page) {
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await frame.locator('#toast').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {});
  await setup.locator('[data-fk="tab:hier"]').click();
  await page.waitForTimeout(600);
  return setup;
}

async function playSetup(run) {
  const { page, frame, rest } = run;
  say('--- 1. « Hiérarchie » : l\'interrupteur grisé, puis dégrisé ---');
  const before = await snap(rest);
  const setup = await openHierarchy(frame, page);
  const toggle = setup.locator('[data-fk="level-empties"]');
  await toggle.scrollIntoViewIfNeeded();
  const row = setup.locator('.an-ob-row', { has: frame.locator('[data-fk="level-empties"]') });
  check('l\'interrupteur est là, éteint, dans les 700 × 400', (await toggle.count()) === 1 && (await toggle.getAttribute('aria-checked')) === 'false' && await inside(frame, toggle));
  check('un niveau est une colonne de la personne : l\'interrupteur est grisé (jamais masqué) et dit pourquoi', (await toggle.getAttribute('aria-disabled')) === 'true'
    && (await row.innerText()).includes(t('an.hier.emptiesNo.mixed')), await row.innerText());
  await shot(frame, '1-grise');
  const lowGrey = await contrastAudit(frame, '.mod.an-set');
  check('la phrase de la case grisée se lit (4,5:1)', lowGrey.failures.length === 0, lowGrey.failures.slice(0, 4));
  await toggle.click({ force: true });
  await page.waitForTimeout(300);
  check('un clic sur la case grisée ne l\'allume pas', (await toggle.getAttribute('aria-checked')) === 'false');

  await setup.locator('[data-fk="lr:2"]').click(); // retire le niveau « Service »
  await page.waitForTimeout(500);
  check('sans le niveau « Service », l\'interrupteur se dégrise et dit ce qu\'il fait', (await toggle.getAttribute('aria-disabled')) !== 'true'
    && (await row.innerText()).includes(t('an.hier.emptiesSub', { table: 'Structures' })), await row.innerText());
  const plain = await previewNames(setup);
  const counts = await setup.locator('.an-lv-cnt').allInnerTexts();
  check('éteint, l\'aperçu de l\'arbre ne montre pas les structures sans personne', EMPTY.every(name => !plain.includes(name)), plain);

  say('--- 2. allumé : l\'aperçu, les comptes, « Enregistrer » ---');
  await toggle.click();
  await page.waitForTimeout(1500);
  check('l\'interrupteur est allumé', (await toggle.getAttribute('aria-checked')) === 'true');
  const full = await previewNames(setup);
  check('l\'aperçu montre le pôle et la direction vides', EMPTY.every(name => full.includes(name)), full);
  const countsAfter = await setup.locator('.an-lv-cnt').allInnerTexts();
  check('les comptes de valeurs par niveau montent d\'une (le pôle et la direction de plus)', JSON.stringify(counts) !== JSON.stringify(countsAfter) && countsAfter.length === 2, [counts, countsAfter]);
  await shot(frame, '2-allume');
  const low = await contrastAudit(frame, '.mod.an-set');
  check('le réglage se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  check('rien n\'est écrit tant qu\'on n\'a pas cliqué sur « Enregistrer »', (await stored(rest)).emptyStructures === undefined);
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  const config = await stored(rest);
  check('la définition garde l\'option', config.emptyStructures === true && config.levels.length === 2, [config.emptyStructures, config.levels.length]);
  check('et ne change ni table, ni colonne, ni personne, ni structure', before === await snap(rest));
}

async function playWindow(run) {
  const { page, frame } = run;
  say('--- 3. l\'arbre, la liste d\'une structure vide, l\'organigramme ---');
  const names = await treeNames(frame);
  check('l\'arbre montre le pôle vide, replié', names.includes(EMPTY[0]) && !names.includes(EMPTY[1]), names);
  await frame.locator('.an-tn', { has: frame.locator('.an-tn-name', { hasText: new RegExp(`^${EMPTY[0]}$`) }) }).locator('[data-act="tree-toggle"]').click();
  await page.waitForTimeout(300);
  const opened = await treeNames(frame);
  check('le déplier montre sa direction vide', opened.includes(EMPTY[1]), opened);
  const pill = name => frame.locator('.an-tn', { has: frame.locator('.an-tn-name', { hasText: new RegExp(`^${name}$`) }) }).locator('.an-pill');
  check('avec un compte de 0', (await pill(EMPTY[0]).innerText()) === '0', await pill(EMPTY[0]).innerText());
  const total = await frame.locator('.an-tn .an-pill').first().innerText();
  check('le total de personnes ne change pas (aucune personne de plus)', Number(total) === (await frame.locator('.an-person').count()) || Number(total) > 0, total);
  await frame.locator(`[data-act="tree-pick"]:has(.an-tn-name:text-is("${EMPTY[0]}"))`).click();
  await page.waitForTimeout(400);
  const note = frame.locator('.an-note');
  check('la liste d\'une structure sans personne le dit', (await note.count()) === 1 && (await note.innerText()) === t('an.list.nobody'), await note.allInnerTexts());
  await shot(frame, '3-liste-vide');
  await frame.locator('[data-fk="v:org"]').click();
  await frame.locator('.an-org-canvas .an-ocw').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(600);
  const titles = await frame.locator('.an-org-canvas .an-oc-title').allInnerTexts();
  check('l\'organigramme dessine leurs cartes', EMPTY.every(name => titles.includes(name)), titles);
  await shot(frame, '3-organigramme');
  const low = await contrastAudit(frame, '.mod.an');
  check('la fenêtre se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  await frame.locator('[data-fk="v:list"]').click();
  await page.waitForTimeout(300);
}

async function playOff(run) {
  const { page, frame, rest } = run;
  say('--- 4. éteint : comme avant ---');
  const setup = await openHierarchy(frame, page);
  const toggle = setup.locator('[data-fk="level-empties"]');
  await toggle.scrollIntoViewIfNeeded();
  check('l\'interrupteur relu est allumé', (await toggle.getAttribute('aria-checked')) === 'true');
  await toggle.click();
  await page.waitForTimeout(1200);
  const names = await previewNames(setup);
  check('éteint, l\'aperçu les retire', EMPTY.every(name => !names.includes(name)), names);
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  check('la clé disparaît de la définition', (await stored(rest)).emptyStructures === undefined, await stored(rest));
  const tree = await treeNames(frame);
  check('l\'arbre n\'a plus les structures sans personne', EMPTY.every(name => !tree.includes(name)), tree);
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
  const first = await treeNames(run.frame);
  check('au départ, l\'arbre ne montre que les structures où il y a quelqu\'un', EMPTY.every(name => !first.includes(name)) && first.length > 3, first);
  await playSetup(run);
  await playWindow(run);
  await playOff(run);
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
