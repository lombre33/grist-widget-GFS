// Le niveau du logo (module Annuaire ; retour du porteur du 14/12 : « une personne d'un laboratoire à rattacher à l'établissement : afficher le logo de l'établissement
// et filtrer sur lui »), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris, en clair et en sombre, en
// français et en anglais. Les logos sont de vraies pièces jointes de Grist. Le document : un logo sur le pôle « Ressources », un sur le pôle « Numérique », un sur la direction
// « des finances » ; une personne sans direction (la cheffe du pôle) est le cas de la personne rattachée plus haut, une autre n'a aucune structure. On mesure :
// 1. sans logo réglé, la ligne « Niveau du logo » de « Apparence » est grisée, jamais masquée, avec sa raison ; son bouton mène à « Personnes » (jamais d'impasse) ;
// 2. avec un logo réglé, la ligne se dégrise (« Celui du chemin du logo ») ; sa liste avec recherche offre ce choix puis les trois niveaux ; « Pôle » choisi puis « Enregistrer »,
//    la définition dit `logoLevel` et rien d'autre ne bouge dans le document ;
// 3. au niveau « Pôle » : les personnes du pôle montrent le logo du pôle, même celles dont la direction en a un ; un clic sur le logo filtre sur le pôle (les personnes rattachées
//    plus haut y sont comptées), un second clic défiltre ;
// 4. au niveau « Direction » : celle qui n'a pas de direction montre le logo du pôle (le niveau au-dessus), celle qui a une direction avec logo le sien, celle qui n'a rien n'en a pas ;
//    le bandeau montre les trois logos ; un clic filtre sur le niveau qui porte le logo ;
// 5. « Celui du chemin du logo » rend le comportement d'avant et retire la clé de la définition ;
// 6. la lisibilité (4,5:1).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-logo-niveau.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { apply, rowsOf, patchRow } from './lab-rest.mjs';
import { seedImage } from './lab-annuaire-images.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-logo-niveau-${lang}-${scheme}`;

// L'annuaire : la Vitrine et le bandeau de logos déjà choisis, le logo pas encore réglé.
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', manager: 'Responsable', relations: [], columns: ['email'], look: { style: 'vitrine', logos: true },
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true }],
};
const PATH = 'Structure › Direction › Logo';
// Les personnes du pôle « Ressources » (sa cheffe, la direction des finances et le service Budget, les ressources humaines) et celles de la direction des finances.
const POLE_PEOPLE = ['Camille Durand', 'Emma Rolland', 'Inès Marchand', 'Julien Perrin', 'Nathan Roussel', 'Sarah Benoit', 'Théo Lambert'];
const FINANCE_PEOPLE = ['Camille Durand', 'Inès Marchand', 'Nathan Roussel', 'Théo Lambert'];

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};

async function seed(run) {
  await seedAnnuaire(run.frame);
  const added = await apply(run, [['AddColumn', 'Structures', 'Logo', { type: 'Attachments', isFormula: false }]]);
  check('la colonne « Pièces jointes » des structures est créée', added.status === 200, added.text);
  const ids = [];
  for (const [name, hue] of [['pole-ressources.png', 200], ['pole-numerique.png', 120], ['direction-finances.png', 20]]) ids.push(await seedImage(run, name, hue));
  check('les logos sont dans Grist (des pièces jointes distinctes)', ids.every(Number.isInteger) && new Set(ids).size === ids.length, ids);
  await apply(run, [['UpdateRecord', 'Structures', 1, { Logo: ['L', ids[0]] }], ['UpdateRecord', 'Structures', 2, { Logo: ['L', ids[1]] }],
    ['UpdateRecord', 'Structures', 4, { Logo: ['L', ids[2]] }]]);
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

async function openLook(frame, page) {
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await setup.locator('[data-fk="tab:look"]').click();
  await page.waitForTimeout(300);
  return setup;
}

// 1. Sans logo réglé : la ligne est grisée, sa phrase et son bouton disent quoi faire.
async function playNeed(run) {
  const { page, frame } = run;
  say('--- 1. sans logo réglé : la ligne est grisée, jamais masquée, et son bouton mène à « Personnes » ---');
  const setup = await openLook(frame, page);
  const button = setup.locator('[data-fk="ll:level"]');
  await button.scrollIntoViewIfNeeded();
  check('la ligne « Niveau du logo » est là, grisée', (await button.count()) === 1 && (await button.getAttribute('aria-disabled')) === 'true');
  const line = setup.locator('.an-set-row', { has: frame.locator('[data-fk="ll:level"]') });
  const text = (await line.innerText()).replace(/\s+/g, ' ');
  check('son libellé et sa phrase disent pourquoi (il faut un logo) ; le bouton « Régler le logo » est là', text.includes(t('an.look.logoLevel')) && text.includes(t('an.look.logoLevelNeedLogo'))
    && text.includes(t('an.look.logosNeedBtn')), text);
  await button.click({ force: true });
  await page.waitForTimeout(250);
  check('une ligne grisée n’ouvre aucune liste', (await frame.locator('.mod.pk').count()) === 0);
  await shot(frame, '1-ligne-grisee');
  await line.locator('button', { hasText: t('an.look.logosNeedBtn') }).click();
  await page.waitForTimeout(300);
  check('le bouton ouvre l’onglet « Personnes » (la colonne du logo est à cet endroit)', (await setup.locator('[data-fk="tab:people"]').getAttribute('aria-selected')) === 'true'
    && (await setup.locator('[data-fk="pc:logo"]').count()) === 1);
  await page.keyboard.press('Escape');
  await setup.waitFor({ state: 'detached' });
}

// Règle le logo comme le ferait l'onglet « Personnes » (le chemin d'une colonne de la table d'une référence), puis recharge GFS.
async function setLogo(run) {
  const { page } = run;
  const row = ((await rowsOf(run, 'GFS_Directories')) || [])[0];
  const config = JSON.parse(row.Config);
  config.logo = PATH;
  const done = await patchRow(run, 'GFS_Directories', row.id, { Config: JSON.stringify(config) });
  check('le logo est réglé dans la définition', done.status === 200, done.text);
  await page.reload();
  run.frame = await gfsFrame(page);
  await openAnnuaire(run.frame, page);
}

// Choisit un niveau du logo dans la liste de « Apparence » (`label` : le texte du choix), puis « Enregistrer » ; rend la définition relue.
async function pickLevel(run, label) {
  const { page, frame, rest } = run;
  const setup = await openLook(frame, page);
  const button = setup.locator('[data-fk="ll:level"]');
  await button.scrollIntoViewIfNeeded();
  await button.click();
  const pick = frame.locator('.mod.pk');
  await pick.waitFor({ state: 'visible' });
  await pick.locator('.wk-item', { hasText: label }).first().click();
  await pick.waitFor({ state: 'detached' });
  await page.waitForTimeout(300);
  check(`le choix « ${label} » est écrit sur le bouton, et le clavier y revient`, (await button.innerText()).includes(label)
    && (await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk)) === 'll:level', await button.innerText());
  const before = JSON.stringify([await rest.rows('Personnes'), await rest.tables(), await rest.columns('Personnes')]);
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  const after = JSON.stringify([await rest.rows('Personnes'), await rest.tables(), await rest.columns('Personnes')]);
  check('« Enregistrer » ne change ni table, ni colonne, ni personne', before === after);
  await frame.locator('[data-fk="v:cards"]').click();
  await frame.locator('.an-vcard').first().waitFor({ timeout: 20000 });
  return JSON.parse((await rest.rows('GFS_Directories'))[0].Config);
}

// 2. La liste du niveau du logo, puis le choix de « Pôle ».
async function playPick(run) {
  const { page, frame } = run;
  say('--- 2. la ligne se dégrise, sa liste offre les niveaux ---');
  const setup = await openLook(frame, page);
  const button = setup.locator('[data-fk="ll:level"]');
  await button.scrollIntoViewIfNeeded();
  check('la ligne est dégrisée et dit « Celui du chemin du logo »', (await button.getAttribute('aria-disabled')) === null && (await button.innerText()).includes(t('an.look.logoLevelAuto')));
  check('sa phrase dit ce que le niveau fait', (await setup.locator('.an-set-row', { has: frame.locator('[data-fk="ll:level"]') }).innerText()).includes(t('an.look.logoLevelSub')));
  check('l’onglet « Apparence » tient dans la page de 700 × 400', await inside(frame, setup), await setup.boundingBox());
  await shot(frame, '2-ligne-degrisee');
  await button.click();
  const pick = frame.locator('.mod.pk');
  await pick.waitFor({ state: 'visible' });
  const items = await pick.locator('.wk-item').allInnerTexts();
  check('la liste offre « Celui du chemin du logo » puis les trois niveaux de la hiérarchie', items.length === 4 && items[0].includes(t('an.look.logoLevelAuto'))
    && ['Pôle', 'Direction', 'Service'].every((name, at) => items[at + 1].includes(name)), items);
  check('la liste tient dans la page de 700 × 400', await inside(frame, pick), await pick.boundingBox());
  await pick.locator('input[type="search"]').fill('direc');
  await page.waitForTimeout(250);
  check('la recherche garde « Direction » seul', (await pick.locator('.wk-item').count()) === 1 && (await pick.locator('.wk-item').first().innerText()).includes('Direction'),
    await pick.locator('.wk-item').allInnerTexts());
  await shot(frame, '3-liste-niveaux');
  await page.keyboard.press('Escape');
  await pick.waitFor({ state: 'detached' });
  await page.waitForTimeout(250);
  check('renoncer ne change rien : le bouton dit toujours « Celui du chemin du logo »', (await button.innerText()).includes(t('an.look.logoLevelAuto')));
  await page.keyboard.press('Escape');
  await setup.waitFor({ state: 'detached' });
}

const cardOf = (frame, name) => frame.locator('.an-vcard').filter({ has: frame.locator('.an-pe-name', { hasText: new RegExp(`^${name}$`) }) });
// Le logo d'une carte : { col, value } de son bouton, ou null.
const logoOnCard = async (frame, name) => {
  const logo = cardOf(frame, name).locator('.an-logo.is-btn');
  return (await logo.count()) ? logo.first().evaluate(node => ({ col: node.dataset.col, value: node.dataset.value })) : null;
};
const namesShown = frame => frame.locator('.an-vcard .an-pe-name').allInnerTexts();

// 3. Au niveau « Pôle ».
async function playPole(run) {
  const { page, frame } = run;
  say('--- 3. au niveau « Pôle » ---');
  const config = await pickLevel(run, 'Pôle');
  check('la définition dit `logoLevel` = « Structure › Pole »', config.logoLevel === 'Structure › Pole' && config.logo === PATH, [config.logoLevel, config.logo]);
  await frame.locator('[data-fk="v:cards"]').click();
  await frame.locator('.an-vcard').first().waitFor({ timeout: 20000 });
  await frame.locator('.an-vcard .an-logo.is-btn:not(.is-wait)').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(800);
  const emma = await logoOnCard(frame, 'Emma Rolland');
  const nathan = await logoOnCard(frame, 'Nathan Roussel');
  const louis = await logoOnCard(frame, 'Louis Girard');
  check('la cheffe du pôle (sans direction) montre le logo de son pôle, au niveau « Pôle » (clé @L0)', emma && emma.value === 'Pôle Ressources' && emma.col === '@L0', emma);
  check('le directeur des finances, dont la direction a un logo, montre quand même celui du pôle', nathan && nathan.value === 'Pôle Ressources' && nathan.col === '@L0', nathan);
  check('une personne d’un autre pôle montre le logo du sien', louis && louis.value === 'Pôle Numérique', louis);
  check('une personne sans structure n’a pas de logo', (await logoOnCard(frame, 'Hélène Marchetti')) === null);
  check('une personne d’un pôle sans logo n’en a pas', (await logoOnCard(frame, 'Chloé Fontaine')) === null);
  await shot(frame, '4-niveau-pole');
  const all = await frame.locator('.an-vcard').count();
  const logo = cardOf(frame, 'Emma Rolland').locator('.an-logo.is-btn').first();
  const title = t('an.vc.filterBy', { name: 'Pôle', value: 'Pôle Ressources' });
  check('le logo dit sur quoi il filtre : le pôle', (await logo.getAttribute('aria-label')) === title && (await logo.getAttribute('aria-pressed')) === 'false', await logo.getAttribute('aria-label'));
  await logo.click();
  await page.waitForTimeout(500);
  const shown = (await namesShown(frame)).sort();
  check('un clic sur ce logo laisse les personnes du pôle, y compris celle rattachée au pôle seul', JSON.stringify(shown) === JSON.stringify([...POLE_PEOPLE].sort()), shown);
  check('le logo est allumé', (await cardOf(frame, 'Emma Rolland').locator('.an-logo.is-btn').first().getAttribute('aria-pressed')) === 'true');
  await shot(frame, '5-pole-filtre');
  await cardOf(frame, 'Emma Rolland').locator('.an-logo.is-btn').first().click();
  await page.waitForTimeout(500);
  check('un second clic défiltre : toutes les cartes reviennent', (await frame.locator('.an-vcard').count()) === all, await frame.locator('.an-vcard').count());
}

// 4. Au niveau « Direction ».
async function playDirection(run) {
  const { page, frame } = run;
  say('--- 4. au niveau « Direction » : sans logo à ce niveau, celui du niveau au-dessus ---');
  const config = await pickLevel(run, 'Direction');
  check('la définition dit `logoLevel` = « Structure › Direction »', config.logoLevel === 'Structure › Direction', config.logoLevel);
  await frame.locator('[data-fk="v:cards"]').click();
  await frame.locator('.an-vcard').first().waitFor({ timeout: 20000 });
  await frame.locator('.an-vcard .an-logo.is-btn:not(.is-wait)').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(800);
  const nathan = await logoOnCard(frame, 'Nathan Roussel');
  const emma = await logoOnCard(frame, 'Emma Rolland');
  const louis = await logoOnCard(frame, 'Louis Girard');
  check('la direction des finances a un logo : ses personnes le montrent (clé @L1)', nathan && nathan.value === 'Direction des finances' && nathan.col === '@L1', nathan);
  check('la cheffe du pôle, sans direction, montre le logo de son pôle (clé @L0)', emma && emma.value === 'Pôle Ressources' && emma.col === '@L0', emma);
  check('la direction du numérique n’a pas de logo : celui de son pôle', louis && louis.value === 'Pôle Numérique' && louis.col === '@L0', louis);
  check('une personne sans structure n’a toujours pas de logo', (await logoOnCard(frame, 'Hélène Marchetti')) === null);
  const band = frame.locator('.an-vb .an-vb-logo');
  await band.first().scrollIntoViewIfNeeded();
  await frame.locator('.an-vb .an-vb-logo:not(.is-wait) img').first().waitFor({ timeout: 25000 });
  const values = (await band.evaluateAll(nodes => nodes.map(node => node.dataset.value))).sort();
  check('le bandeau montre les trois logos, chacun une fois', JSON.stringify(values) === JSON.stringify(['Direction des finances', 'Pôle Numérique', 'Pôle Ressources']), values);
  await shot(frame, '6-niveau-direction');
  const all = await frame.locator('.an-vcard').count();
  await cardOf(frame, 'Nathan Roussel').locator('.an-logo.is-btn').first().click();
  await page.waitForTimeout(500);
  const shown = (await namesShown(frame)).sort();
  check('un clic sur le logo de la direction ne laisse que ses personnes', JSON.stringify(shown) === JSON.stringify([...FINANCE_PEOPLE].sort()), shown);
  await cardOf(frame, 'Nathan Roussel').locator('.an-logo.is-btn').first().click();
  await page.waitForTimeout(500);
  check('un second clic défiltre', (await frame.locator('.an-vcard').count()) === all);
  const text = await contrastAudit(frame, '.an-list');
  check('les cartes et le bandeau se lisent (4,5:1)', text.failures.length === 0, text.failures.slice(0, 4));
}

// 5. « Celui du chemin du logo » : le comportement d'avant.
async function playBack(run) {
  const { frame } = run;
  say('--- 5. « Celui du chemin du logo » rend le comportement d’avant ---');
  const config = await pickLevel(run, t('an.look.logoLevelAuto'));
  check('la clé disparaît de la définition', !('logoLevel' in config), config);
  await frame.locator('[data-fk="v:cards"]').click();
  await frame.locator('.an-vcard .an-logo.is-btn:not(.is-wait)').first().waitFor({ timeout: 25000 });
  await run.page.waitForTimeout(800);
  const nathan = await logoOnCard(frame, 'Nathan Roussel');
  check('le directeur des finances montre le logo de sa direction', nathan && nathan.value === 'Direction des finances', nathan);
  check('la cheffe du pôle, sans direction, n’a pas de logo (comme avant)', (await logoOnCard(frame, 'Emma Rolland')) === null);
  check('la direction du numérique, sans logo, n’en a pas non plus', (await logoOnCard(frame, 'Louis Girard')) === null);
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
  await playNeed(run);
  await setLogo(run);
  await playPick(run);
  await playPole(run);
  await playDirection(run);
  await playBack(run);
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
