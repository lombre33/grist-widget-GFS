// Le format du nom tapé à la main dans l'annuaire (module Annuaire, demande du porteur du 22/12 : « laisser la personne entrer un formatage manuel, par exemple qu'elle puisse
// taper PRENOM-nom »), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à la vraie souris et au vrai clavier, en clair et en sombre, en
// français et en anglais. Le nom et le prénom sont deux colonnes. On mesure :
// 1. « Configurer », onglet « Personnes » à 700 × 400 : la ligne « Écrire le nom » a quatre choix dont « Sur mesure » ; ce choix ouvre la case du format, déjà remplie du nom d'avant
//    (le clavier y est), les capitales du réglage sont grisées avec leur raison ; taper « PRENOM-nom » met l'aperçu à jour à chaque lettre ; un format sans « Nom » prévient et
//    « Enregistrer » ramène sur la case ; revenir à un ordre prêt puis à « Sur mesure » garde ce qui était tapé ;
// 2. « Enregistrer » écrit l'ordre et le format dans la définition SANS toucher une table, une colonne ni une personne ;
// 3. la liste montre le nom dans le format, avec le même tri (par nom de famille) ; la fenêtre « Modifier » écrit le nom dans le format en haut et suit la frappe du prénom ;
// 4. la lisibilité (4,5:1) du réglage, rien dans la console.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-nom-format.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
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
const TAG = `annuaire-nom-format-${lang}-${scheme}`;

const CONFIG = {
  v: 1, name: 'Nom', first: 'Prenom', title: 'Poste', email: 'Email', manager: 'Responsable', relations: [], columns: ['email'], filterMode: 'bar', look: { style: 'vitrine' },
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', card: true }, { col: 'Teletravail' }],
};

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};
const snap = async rest => JSON.stringify([await rest.rows('Personnes'), await rest.tables(), await rest.columns('Personnes')]);

// Le nom d'une personne en deux colonnes : le premier mot est le prénom, le reste le nom de famille.
async function seed(run) {
  await seedAnnuaire(run.frame);
  const rows = (await run.rest.rows('Personnes')).filter(row => row.Nom);
  const split = rows.map(row => { const at = row.Nom.indexOf(' '); return at < 0 ? ['', row.Nom] : [row.Nom.slice(0, at), row.Nom.slice(at + 1)]; });
  const done = await apply(run, [['AddColumn', 'Personnes', 'Prenom', { type: 'Text', isFormula: false }],
    ['BulkUpdateRecord', 'Personnes', rows.map(row => row.id), { Nom: split.map(each => each[1]), Prenom: split.map(each => each[0]) }]]);
  check('le prénom est une colonne à part', done.status === 200, done.text);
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

const listNames = frame => frame.locator('.an-person .an-pe-name').allInnerTexts();
const exampleOf = setup => setup.locator('[data-fk="name-example"]').innerText();
const nameIn = text => text.replace(/^[^:]*:\s*/, '').trim();

// Ouvre « Configurer » et amène la ligne « Écrire le nom » à l'écran.
async function openSetup(frame, page) {
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  await frame.locator('#toast').waitFor({ state: 'hidden', timeout: 20000 }).catch(() => {}); // l'avis de GFS à l'ouverture ne couvre plus la fenêtre sur les captures
  await setup.locator('[data-fk="order:custom"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  return setup;
}

// 1 et 2. Le réglage.
async function playSetup(run, before) {
  const { page, frame, rest } = run;
  say('--- 1. « Configurer » : « Écrire le nom », « Sur mesure » ---');
  const setup = await openSetup(frame, page);
  const custom = setup.locator('[data-fk="order:custom"]');
  const buttons = await setup.locator('[data-act="order"]').count();
  check('la ligne « Écrire le nom » a quatre choix, « Sur mesure » en dernier, dans les 700 × 400', buttons === 4 && (await custom.innerText()) === t('an.set.order.custom') && await inside(frame, custom),
    await custom.innerText());
  check('« Prénom Nom » est choisi au départ et la case du format n’est pas là', (await setup.locator('[data-fk="order:first-last"]').getAttribute('aria-pressed')) === 'true'
    && (await setup.locator('[data-fk="name-format"]').count()) === 0);
  const sample = nameIn(await exampleOf(setup));
  const [first, ...rest_] = sample.split(' ');
  const last = rest_.join(' ');
  check('l’aperçu est le nom d’une personne de la table', Boolean(first) && Boolean(last), sample);

  await custom.click();
  await page.waitForTimeout(300);
  const input = setup.locator('[data-fk="name-format"]');
  check('« Sur mesure » ouvre la case du format, déjà remplie du nom d’avant, et le clavier y est', (await input.inputValue()) === 'Prénom Nom'
    && (await frame.evaluate(() => document.activeElement.dataset.fk)) === 'name-format', await input.inputValue());
  check('les capitales du réglage sont grisées (jamais masquées) avec leur raison', (await setup.locator('[data-fk="upper-toggle"]').getAttribute('aria-disabled')) === 'true'
    && (await setup.locator('.an-set-row', { has: frame.locator('[data-fk="upper-toggle"]') }).innerText()).includes(t('an.set.upperCustom')));
  check('l’aperçu est le même que celui d’« Prénom Nom »', nameIn(await exampleOf(setup)) === sample, await exampleOf(setup));
  check('la case du format est dans les 700 × 400', await inside(frame, input) && await inside(frame, setup.locator('[data-fk="name-example"]')));
  await page.keyboard.press('Control+A');
  await page.keyboard.type('PRENOM-nom');
  check('taper « PRENOM-nom » : l’aperçu écrit le prénom en capitales, un tiret, le nom en minuscules', nameIn(await exampleOf(setup)) === `${first.toLocaleUpperCase('fr')}-${last.toLocaleLowerCase('fr')}`,
    await exampleOf(setup));
  check('le clavier est resté dans la case', (await frame.evaluate(() => document.activeElement.dataset.fk)) === 'name-format');
  await shot(frame, '1-sur-mesure');
  const low = await contrastAudit(frame, '.mod.an-set');
  check('le réglage se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));

  await page.keyboard.press('Control+A');
  await page.keyboard.type('Prénom');
  const warn = setup.locator('[data-fk="name-format-warn"]');
  check('un format sans « Nom » prévient, et l’aperçu garde l’ordre de départ', (await warn.innerText()) === t('an.set.nameFormatBad') && nameIn(await exampleOf(setup)) === sample,
    [await warn.innerText(), await exampleOf(setup)]);
  await shot(frame, '1-prevenu');
  const lowWarn = await contrastAudit(frame, '.mod.an-set');
  check('la phrase qui prévient se lit (4,5:1)', lowWarn.failures.length === 0, lowWarn.failures.slice(0, 4));
  await setup.locator('[data-fk="set-save"]').click();
  await page.waitForTimeout(500);
  check('« Enregistrer » ne ferme pas la fenêtre : la phrase dit quoi faire et le clavier retourne dans la case', (await setup.isVisible())
    && (await setup.locator('.mod-note').innerText()).includes(t('an.set.errNameFormat')) && (await frame.evaluate(() => document.activeElement.dataset.fk)) === 'name-format',
    await setup.locator('.mod-note').innerText());
  await page.keyboard.press('Control+A');
  await page.keyboard.type('NOM Prénom');
  check('un format qui se lit retire la phrase et écrit « NOM Prénom »', (await warn.innerText()) === '' && nameIn(await exampleOf(setup)) === `${last.toLocaleUpperCase('fr')} ${first}`,
    [await warn.innerText(), await exampleOf(setup)]);

  await setup.locator('[data-fk="order:last-first"]').click();
  await page.waitForTimeout(250);
  check('revenir à un ordre prêt retire la case et rend les capitales', (await setup.locator('[data-fk="name-format"]').count()) === 0
    && (await setup.locator('[data-fk="upper-toggle"]').getAttribute('aria-disabled')) !== 'true' && nameIn(await exampleOf(setup)) === `${last} ${first}`, await exampleOf(setup));
  await setup.locator('[data-fk="order:custom"]').click();
  await page.waitForTimeout(250);
  check('« Sur mesure » de nouveau : le format tapé est gardé', (await setup.locator('[data-fk="name-format"]').inputValue()) === 'NOM Prénom', await setup.locator('[data-fk="name-format"]').inputValue());
  await shot(frame, '1-garde');

  say('--- 2. « Enregistrer » ---');
  const written = await snap(rest);
  const stored = JSON.parse((await rest.rows('GFS_Directories'))[0].Config);
  check('rien n’est écrit tant qu’on n’a pas cliqué sur « Enregistrer »', stored.order !== 'custom' && !stored.nameFormat, [stored.order, stored.nameFormat]);
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  const config = JSON.parse((await rest.rows('GFS_Directories'))[0].Config);
  check('la définition garde l’ordre « sur mesure » et le format tapé', config.order === 'custom' && config.nameFormat === 'NOM Prénom', [config.order, config.nameFormat]);
  check('et ne change ni table, ni colonne, ni personne', written === await snap(rest));
  return { first, last, before };
}

// 3. La liste et la fenêtre « Modifier ».
async function playList(run, { first, last, before }) {
  const { page, frame } = run;
  say('--- 3. la liste et « Modifier » ---');
  await page.waitForTimeout(800);
  const after = await listNames(frame);
  check('la liste écrit les noms dans le format : « ' + `${last.toLocaleUpperCase('fr')} ${first}` + ' »', after.some(each => each.trim() === `${last.toLocaleUpperCase('fr')} ${first}`), after.slice(0, 5));
  const family = names => names.map(each => each.trim().split(' ')[0].toLocaleLowerCase('fr'));
  const beforeFamilies = [...before].map(each => each.trim().split(' ').slice(1).join(' ').split(' ')[0].toLocaleLowerCase('fr'));
  check('le tri reste par nom de famille : même ordre qu’avant', JSON.stringify(family(after)) === JSON.stringify(beforeFamilies), [family(after).slice(0, 6), beforeFamilies.slice(0, 6)]);
  await shot(frame, '3-liste');

  await frame.locator('.an-search input').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type(last);
  await page.waitForTimeout(400);
  await frame.locator('.an-person, .an-vcard', { hasText: last }).first().click();
  await page.waitForTimeout(400);
  await frame.locator('.an-side [data-fk="edit"]').click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  const top = frame.locator('.mod.an-edit [data-live="name"]');
  check('« Modifier » écrit le nom en haut dans le format', (await top.innerText()) === `${last.toLocaleUpperCase('fr')} ${first}`, await top.innerText());
  const field = frame.locator('.mod.an-edit [data-fk="ef:first"]');
  await field.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Zoé');
  check('et suit la frappe du prénom', (await top.innerText()) === `${last.toLocaleUpperCase('fr')} Zoé`, await top.innerText());
  await shot(frame, '3-modifier');
  await page.keyboard.press('Control+A');
  await page.keyboard.type(first);
  await page.keyboard.press('Escape');
  await frame.locator('.mod.an-edit').waitFor({ state: 'detached' });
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
  const before = await listNames(run.frame);
  const done = await playSetup(run, before);
  await playList(run, done);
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
