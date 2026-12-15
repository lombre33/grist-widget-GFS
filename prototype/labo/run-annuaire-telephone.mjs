// Le format du numéro de téléphone dans l'annuaire (module Annuaire, demande du porteur du 15/12 : « un format français par défaut qui saute tous les 2 caractères, mais prévoir
// dans les paramètres du champ téléphone de pouvoir changer : l'indicatif par défaut, le format US, etc. »), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle,
// `bash vrai-serveur.sh`), à la vraie souris et au vrai clavier, en clair et en sombre, en français et en anglais. On mesure :
// 1. la fenêtre « Modifier » avec le réglage de départ (France) : taper « 0612345678 » donne « 06 12 34 56 78 » caractère après caractère, le curseur suit, Retour arrière efface un
//    chiffre sans buter sur l'espace, un texte (« poste 4321 ») n'est pas touché, un numéro déjà joli s'ouvre sans « Modifié », et RIEN n'est écrit dans Grist avant « Valider » ;
// 2. le réglage (« Configurer », onglet « Personnes ») à 700 × 400 : les deux lignes sous la colonne du téléphone, l'exemple qui suit, la liste des pays avec recherche, l'indicatif
//    grisé (avec sa raison) pour « Aucun format », et « Enregistrer » qui écrit le réglage SANS toucher une table, une colonne ni une personne ;
// 3. avec « Écrire l'indicatif » : le numéro s'ouvre « +33 1 02 03 04 05 », taper « 0612345678 » donne « +33 6 12 34 56 78 » (le « +33 » dès le premier chiffre, le zéro de tête s'efface),
//    et « Modifier » ne propose rien à enregistrer tant que la personne ne change pas le numéro (la table garde « 0102030411 ») ;
// 4. la lisibilité (4,5:1) de la fenêtre de réglage et du formulaire, rien dans la console.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-telephone.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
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
const TAG = `annuaire-telephone-${lang}-${scheme}`;

const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', manager: 'Responsable', relations: [], columns: ['email'], filterMode: 'bar', look: { style: 'vitrine' },
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', card: true }, { col: 'Teletravail' }],
};

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};
const telOf = async (rest, who) => (await rest.rows('Personnes')).find(row => row.Nom === who).Tel;
const snap = async rest => JSON.stringify([await rest.rows('Personnes'), await rest.tables(), await rest.columns('Personnes')]);

async function seed(run) {
  await seedAnnuaire(run.frame);
  const rows = await run.rest.rows('Personnes');
  const id = name => rows.find(row => row.Nom === name).id;
  // Une personne dont le numéro est écrit « en vrac » dans la table : la liste le montre au format sans que la table change.
  await apply(run, [['UpdateRecord', 'Personnes', id('Yanis Morel'), { Tel: '0102030411' }]]);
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

// Ouvre « Modifier » sur la fiche de la personne dont le nom contient `who`.
async function openEdit(frame, page, who) {
  const side = frame.locator('.an-side');
  if (await side.isVisible().catch(() => false)) { await frame.locator('.an-side [data-fk="side-x"]').click(); await page.waitForTimeout(200); }
  await frame.locator('.an-search input').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.type(who);
  await page.waitForTimeout(400);
  await frame.locator('.an-person, .an-vcard', { hasText: who }).first().click();
  await page.waitForTimeout(400);
  await frame.locator('.an-side [data-fk="edit"]').click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
}

const closeEdit = async (frame, page) => {
  await page.keyboard.press('Escape');
  await frame.locator('.mod.an-edit').waitFor({ state: 'detached' });
  await page.waitForTimeout(200);
};
const noteOf = async frame => (await frame.locator('.mod.an-edit .mod-note').innerText()).replace(/\s+/g, ' ').trim();
const valueOf = frame => frame.locator('.mod.an-edit [data-fk="ef:phone"]').inputValue();
const caretOf = frame => frame.evaluate(() => document.querySelector('.mod.an-edit [data-fk="ef:phone"]').selectionStart);

// 1. Le réglage de départ : France, sans indicatif.
async function playFrench(run) {
  const { page, frame, rest } = run;
  say('--- 1. « Modifier » avec le réglage de départ (France) ---');
  await openEdit(frame, page, 'Yanis Morel');
  const field = frame.locator('.mod.an-edit [data-fk="ef:phone"]');
  check('le numéro écrit « en vrac » dans la table s’ouvre au format : « 01 02 03 04 11 »', (await valueOf(frame)) === '01 02 03 04 11', await valueOf(frame));
  check('rien n’est « Modifié » : le pied le dit, « Relire la fiche » est grisé', (await frame.locator('.mod.an-edit .is-changed').count()) === 0
    && (await noteOf(frame)) === t('an.edit.nothing') && (await frame.locator('[data-fk="ed-next"]').getAttribute('aria-disabled')) === 'true', await noteOf(frame));
  await closeEdit(frame, page);
  check('et la table n’a pas bougé (« 0102030411 »)', (await telOf(rest, 'Yanis Morel')) === '0102030411', await telOf(rest, 'Yanis Morel'));

  await openEdit(frame, page, 'Julien Perrin');
  await field.click();
  await page.keyboard.press('Control+A');
  const states = [];
  for (const sign of '0612345678') { await page.keyboard.type(sign); states.push(await valueOf(frame)); }
  check('taper « 0612345678 » : les chiffres se groupent par deux, au fil de la frappe', JSON.stringify(states)
    === JSON.stringify(['0', '06', '06 1', '06 12', '06 12 3', '06 12 34', '06 12 34 5', '06 12 34 56', '06 12 34 56 7', '06 12 34 56 78']), states);
  check('le curseur reste à la fin et le clavier dans la case', (await caretOf(frame)) === 14 && (await frame.evaluate(() => document.activeElement.dataset.fk)) === 'ef:phone');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  check('Retour arrière efface un chiffre à la fois, sans buter sur l’espace', (await valueOf(frame)) === '06 12 34 5', await valueOf(frame));
  await page.keyboard.type('6');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.type('9');
  check('taper au milieu : le chiffre se pose là, le reste se regroupe, le curseur reste devant les mêmes chiffres', (await valueOf(frame)) === '06 12 39 45 6' && (await caretOf(frame)) === 9,
    [await valueOf(frame), await caretOf(frame)]);
  await page.keyboard.press('Control+A');
  await page.keyboard.type('poste 4321');
  check('un texte n’est jamais touché (« poste 4321 »)', (await valueOf(frame)) === 'poste 4321', await valueOf(frame));
  await page.keyboard.press('Control+A');
  await page.keyboard.type('06.12.34.56.78');
  check('des points tapés : le numéro se remet au format', (await valueOf(frame)) === '06 12 34 56 78', await valueOf(frame));
  const row = field.locator('xpath=ancestor::div[contains(@class,"an-set-row")][1]');
  check('la ligne est marquée « Modifié » (le mot, pas la couleur seule)', ((await row.getAttribute('class')) || '').includes('is-changed')
    && (await row.locator('.an-ed-tag').innerText()) === t('an.edit.changed'), await row.innerText());
  await shot(frame, '1-modifier');
  const low = await contrastAudit(frame, '.mod.an-edit');
  check('le formulaire se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  check('rien n’est écrit dans Grist tant qu’on n’a pas validé', (await telOf(rest, 'Julien Perrin')) === '', await telOf(rest, 'Julien Perrin'));
  await frame.locator('[data-fk="ed-next"]').click();
  await page.waitForTimeout(300);
  const changed = (await frame.locator('.mod.an-edit .an-ed-change').allInnerTexts()).map(each => each.replace(/\s+/g, ' '));
  check('la relecture montre le numéro au format', changed.length === 1 && changed[0].includes('06 12 34 56 78'), changed);
  const before = await rest.rows('Personnes');
  await frame.locator('[data-fk="ed-next"]').click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'detached', timeout: 20000 });
  await page.waitForTimeout(1200);
  const after = await rest.rows('Personnes');
  const moved = after.filter(row => JSON.stringify(row) !== JSON.stringify(before.find(each => each.id === row.id)));
  check('« Valider » écrit le numéro tel que montré, sur la seule ligne de la personne', moved.length === 1 && moved[0].Nom === 'Julien Perrin' && moved[0].Tel === '06 12 34 56 78',
    moved.map(row => [row.Nom, row.Tel]));
}

// Ouvre « Configurer » : l'onglet « Personnes » et la ligne du format du numéro, amenée à l'écran.
async function openSetup(frame, page) {
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await page.waitForTimeout(400);
  const button = setup.locator('[data-fk="phone-fmt"]');
  await button.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  return setup;
}
const exampleOf = setup => setup.locator('[data-fk="phone-example"]').innerText();
const switchOf = setup => setup.locator('[data-fk="phone-intl"]');

// Choisit un pays dans la liste avec recherche du réglage.
async function pickCountry(frame, page, setup, label) {
  await setup.locator('[data-fk="phone-fmt"]').click();
  const pick = frame.locator('.mod.pk');
  await pick.waitFor({ state: 'visible' });
  await page.waitForTimeout(200);
  await pick.locator('.wk-item', { hasText: label }).first().click();
  await pick.waitFor({ state: 'detached' });
  await page.waitForTimeout(300);
}

// 2. Le réglage.
async function playSetup(run) {
  const { page, frame, rest } = run;
  say('--- 2. « Configurer » : le format du numéro ---');
  const setup = await openSetup(frame, page);
  const button = setup.locator('[data-fk="phone-fmt"]');
  check('les lignes du format du numéro sont sous la colonne du téléphone, dans les 700 × 400', (await button.count()) === 1 && await inside(frame, button) && await inside(frame, switchOf(setup)));
  check('le pays de départ est « France », l’indicatif éteint', (await button.innerText()).includes(t('an.phone.fmt.FR')) && (await switchOf(setup).getAttribute('aria-checked')) === 'false');
  check('l’exemple montre un numéro français', (await exampleOf(setup)).includes('06 12 34 56 78'), await exampleOf(setup));
  await shot(frame, '2-reglage');
  const low = await contrastAudit(frame, '.mod.an-set');
  check('le réglage se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));

  await button.click();
  const pick = frame.locator('.mod.pk');
  await pick.waitFor({ state: 'visible' });
  await page.waitForTimeout(200);
  const choices = await pick.locator('.wk-item').allInnerTexts();
  check('la liste offre quatre pays et « Aucun format », chacun avec son exemple', choices.length === 5 && choices.some(each => each.includes('(212)') || each.includes('(555)'))
    && choices.some(each => each.includes('06 12 34 56 78')), choices);
  await shot(frame, '2-liste');
  const lowList = await contrastAudit(frame, '.mod.pk');
  check('la liste se lit (4,5:1)', lowList.failures.length === 0, lowList.failures.slice(0, 4));
  await page.keyboard.type(lang === 'fr' ? 'suis' : 'swit');
  await page.waitForTimeout(300);
  check('la recherche retrouve « Suisse » sans accent ni majuscule', (await pick.locator('.wk-item').count()) === 1 && (await pick.locator('.wk-item').innerText()).includes(t('an.phone.fmt.CH')),
    await pick.locator('.wk-item').allInnerTexts());
  await page.keyboard.press('Escape');
  await pick.waitFor({ state: 'detached' });
  check('Échap referme la liste sans rien changer', (await button.innerText()).includes(t('an.phone.fmt.FR')));

  await pickCountry(frame, page, setup, t('an.phone.fmt.US'));
  check('« États-Unis » choisi : le bouton et l’exemple le disent', (await button.innerText()).includes(t('an.phone.fmt.US')) && /\(\d{3}\) \d{3}-\d{4}/.test(await exampleOf(setup)), await exampleOf(setup));
  await pickCountry(frame, page, setup, t('an.phone.fmt.none'));
  check('« Aucun format » : l’indicatif est grisé (jamais masqué) et dit pourquoi', (await switchOf(setup).getAttribute('aria-disabled')) === 'true'
    && (await setup.locator('.an-set-row', { has: frame.locator('[data-fk="phone-intl"]') }).innerText()).includes(t('an.set.phoneIntlOff')));
  check('l’exemple dit que le numéro reste tel que saisi', (await exampleOf(setup)) === t('an.set.phoneExampleNone'), await exampleOf(setup));
  await switchOf(setup).click({ force: true });
  check('un clic sur l’indicatif grisé ne change rien', (await switchOf(setup).getAttribute('aria-checked')) === 'false');
  await shot(frame, '2-aucun');
  await pickCountry(frame, page, setup, t('an.phone.fmt.FR'));
  await switchOf(setup).click();
  await page.waitForTimeout(200);
  check('« France » avec l’indicatif : l’exemple montre « +33 6 12 34 56 78 »', (await switchOf(setup).getAttribute('aria-checked')) === 'true' && (await exampleOf(setup)).includes('+33 6 12 34 56 78'),
    await exampleOf(setup));
  await shot(frame, '2-indicatif');
  const lowAfter = await contrastAudit(frame, '.mod.an-set');
  check('le réglage avec l’indicatif se lit (4,5:1)', lowAfter.failures.length === 0, lowAfter.failures.slice(0, 4));
  const before = await snap(rest);
  const stored = (await rest.rows('GFS_Directories'))[0].Config;
  check('rien n’est écrit tant qu’on n’a pas cliqué sur « Enregistrer »', !JSON.parse(stored).phoneFormat);
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  const config = JSON.parse((await rest.rows('GFS_Directories'))[0].Config);
  check('« Enregistrer » écrit le format dans la définition de l’annuaire', config.phoneFormat && config.phoneFormat.country === 'FR' && config.phoneFormat.intl === true, config.phoneFormat);
  check('et ne change ni table, ni colonne, ni personne', before === await snap(rest));
}

// 3. Avec l'indicatif.
async function playInternational(run) {
  const { page, frame, rest } = run;
  say('--- 3. avec « Écrire l’indicatif » ---');
  await openEdit(frame, page, 'Yanis Morel');
  check('le numéro s’ouvre avec l’indicatif : « +33 1 02 03 04 11 »', (await valueOf(frame)) === '+33 1 02 03 04 11', await valueOf(frame));
  check('et rien n’est « Modifié »', (await frame.locator('.mod.an-edit .is-changed').count()) === 0 && (await noteOf(frame)) === t('an.edit.nothing'));
  await closeEdit(frame, page);
  check('la table n’a toujours pas bougé', (await telOf(rest, 'Yanis Morel')) === '0102030411');
  await openEdit(frame, page, 'Théo Lambert');
  const field = frame.locator('.mod.an-edit [data-fk="ef:phone"]');
  await field.click();
  await page.keyboard.press('Control+A');
  const states = [];
  for (const sign of '0612') { await page.keyboard.type(sign); states.push(await valueOf(frame)); }
  check('taper « 0612 » : le « +33 » vient dès le premier chiffre, le zéro de tête s’efface', JSON.stringify(states) === JSON.stringify(['+33 ', '+33 6', '+33 6 1', '+33 6 12']), states);
  await page.keyboard.type('345678');
  check('le numéro complet : « +33 6 12 34 56 78 »', (await valueOf(frame)) === '+33 6 12 34 56 78', await valueOf(frame));
  for (let i = 0; i < 10; i += 1) await page.keyboard.press('Backspace');
  check('tout effacer vide le champ (le « +33 » ne reste pas seul)', (await valueOf(frame)) === '', await valueOf(frame));
  await page.keyboard.type('0612345678');
  await shot(frame, '3-indicatif');
  await frame.locator('[data-fk="ed-next"]').click();
  await page.waitForTimeout(300);
  await frame.locator('[data-fk="ed-next"]').click();
  await frame.locator('.mod.an-edit').waitFor({ state: 'detached', timeout: 20000 });
  await page.waitForTimeout(1200);
  check('« Valider » écrit « +33 6 12 34 56 78 »', (await telOf(rest, 'Théo Lambert')) === '+33 6 12 34 56 78', await telOf(rest, 'Théo Lambert'));
  const call = await frame.evaluate(() => [...document.querySelectorAll('a[href^="tel:"]')].map(link => link.getAttribute('href')));
  say('liens d’appel visibles :', JSON.stringify(call));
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
  await playFrench(run);
  await playSetup(run);
  await playInternational(run);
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
