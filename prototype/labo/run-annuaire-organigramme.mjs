// L'apparence de l'organigramme de l'annuaire (module Annuaire ; demande du porteur du 08/12, lot « Style, couleurs et traits » et son exemple DIESE, puis du 22/12 : cinq cartes harmonisées,
// Vitrine à bandeau plein, « Une seule teinte », épaisseur du trait), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris, en clair
// et en sombre, en français et en anglais. Le dessin lui-même (cartes, cadre, traits, contraste dans chaque style) se mesure sous Firefox (`test/annuaire-organigramme-firefox.mjs`) :
// ici ce qui dépend de Grist et de ce que la personne fait de bout en bout. On mesure :
// 1. sans rien choisir, l'organigramme est celui d'aujourd'hui (style Classique, aucune teinte, trait normal) ;
// 2. l'onglet « Apparence » : le groupe « Organigramme » (vignettes, teintes, cases), les cases grisées avec leur raison, tout tient dans la page de 700 × 400 ;
// 3. un clic choisit (Vitrine à bandeau plein, personnes dans la carte, une seule teinte, vert, trait épais) : les cases se dégrisent, le focus reste sur la commande choisie ;
// 4. « Enregistrer » ne réécrit que la ligne de l'annuaire (`GFS_Directories`) : `look.org` y est, l'apparence des cartes et le reste de la définition ne bougent pas ;
// 5. l'organigramme se redessine au style choisi (classe, teinte, épaisseur du trait) ; rechargé dans un cadre neuf, il revient tel quel, lu dans le document ;
// 6. la lisibilité (4,5:1) du dessin et des deux onglets ; la console de GFS reste muette.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-organigramme.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { ORG_STYLES, ORG_FLOWS, ORG_COLORS, ORG_LINES, ORG_WEIGHTS, ORG_SIZES, ORG_CORNERS, ORG_RELIEFS, ORG_VISUALS, ORG_NUMBERS, ORG_FLAGS, ORG_AUTO } from '../js/annuaire/annuaire-org-look.js';
import { TINTS } from '../js/annuaire/annuaire-look.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { gfsFrame } from './lab-droits.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-organigramme-${lang}-${scheme}`;

// L'annuaire d'avant : aucune apparence, trois niveaux (Pôle, Direction, Service), pas de réglage de l'organigramme.
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', manager: 'Responsable', relations: [], columns: ['email'],
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true }, { col: 'Competences', filter: true }, { col: 'Teletravail', filter: true }, { col: 'Service' }],
};

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};
const snap = async rest => ({ people: await rest.rows('Personnes'), annuaires: await rest.rows('GFS_Directories'), tables: await rest.tables(), columns: await rest.columns('Personnes') });
const others = (a, b) => ['people', 'tables', 'columns'].filter(key => JSON.stringify(a[key]) !== JSON.stringify(b[key]));

// Ce que l'organigramme montre : la classe, la teinte, l'épaisseur des traits, les cartes qui se recouvrent.
const drawing = frame => frame.evaluate(() => {
  const canvas = document.querySelector('.an-org-canvas');
  if (!canvas) return null;
  const cards = [...canvas.querySelectorAll('.an-ocw:not(.is-person)')].map(node => node.getBoundingClientRect());
  const overlaps = cards.flatMap((a, i) => cards.slice(i + 1).filter(b => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
  const columns = new Set(cards.map(card => Math.round(card.left / 10))).size;
  return { classes: canvas.className, tint: canvas.dataset.tint || '', cards: cards.length, overlaps: overlaps.length, columns,
    widths: [...new Set([...canvas.querySelectorAll('.an-lines path')].map(path => getComputedStyle(path).strokeWidth))] };
});

async function seed(run) {
  await seedAnnuaire(run.frame);
  await run.frame.evaluate(async config => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
}

async function openAnnuaire(run) {
  const { frame } = run;
  await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person').first().waitFor({ timeout: 20000 });
  await run.page.waitForTimeout(300);
}

async function openOrg(run) {
  await run.frame.locator('[data-fk="v:org"]').click();
  await run.frame.locator('.an-org-canvas .an-ocw').first().waitFor({ timeout: 15000 });
  await run.page.waitForTimeout(400);
}

// 1. Sans rien choisir.
async function playBefore(run) {
  const { frame } = run;
  say('--- 1. sans rien choisir ---');
  await openOrg(run);
  const now = await drawing(frame);
  check('l’organigramme est celui d’aujourd’hui : style Classique, aucune teinte, trait normal (1,5 px), de haut en bas', now.classes.includes('is-classic') && !now.classes.includes('is-tinted') && now.tint === ''
    && !now.classes.includes('flow-right') && now.widths.length === 1 && now.widths[0] === '1.5px', now);
  check('plusieurs cartes, aucune posée sur une autre', now.cards >= 4 && now.overlaps === 0, now);
  await shot(frame, '1-classique');
}

// 2. L'onglet « Apparence ».
async function playLook(run) {
  const { page, frame } = run;
  say('--- 2. l’onglet « Apparence » ---');
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await setup.locator('[data-fk="tab:look"]').click();
  await page.waitForTimeout(300);
  check('l’onglet « Apparence » tient dans la page de 700 × 400', await inside(frame, setup), await setup.boundingBox());
  check('le groupe « Organigramme » a son titre', (await setup.locator('.an-set-group').allInnerTexts()).some(text => text.toLowerCase().includes(t('an.org.set.group').toLowerCase())), await setup.locator('.an-set-group').allInnerTexts());
  const commands = await setup.locator('[data-fk^="ox:"]:not([data-fk="ox:field:need"])').count();
  const choices = [ORG_STYLES, ORG_FLOWS, ORG_COLORS, ORG_LINES, ORG_WEIGHTS, TINTS, ORG_SIZES, ORG_CORNERS, ORG_RELIEFS, ORG_VISUALS, ORG_NUMBERS].reduce((sum, list) => sum + list.length, 0);
  check('le groupe « Organigramme » a toutes ses commandes : cinq cartes, forme, contenu, sens, couleurs, traits, teintes, cases et « Champ au choix »', commands === choices + ORG_FLAGS.length + ORG_AUTO.length + 1, commands);
  check('le sens de lecture est « De haut en bas » au départ, « De gauche à droite » est proposé', (await setup.locator('[data-fk="ox:flow:down"]').getAttribute('aria-pressed')) === 'true'
    && (await setup.locator('[data-fk="ox:flow:right"]').getAttribute('aria-pressed')) === 'false', await setup.locator('[data-fk^="ox:flow:"]').count());
  check('« Classique », « Aucune » couleur, « Équerre » et « Normal » sont choisis au départ', (await setup.locator('[data-fk="ox:style:classic"]').getAttribute('aria-pressed')) === 'true'
    && (await setup.locator('[data-fk="ox:color:none"]').getAttribute('aria-pressed')) === 'true' && (await setup.locator('[data-fk="ox:lines:elbow"]').getAttribute('aria-pressed')) === 'true'
    && (await setup.locator('[data-fk="ox:weight:mid"]').getAttribute('aria-pressed')) === 'true');
  const grey = async key => ({ off: (await setup.locator(`[data-fk="ox:flag:${key}"]`).getAttribute('aria-disabled')) === 'true', title: await setup.locator(`[data-fk="ox:flag:${key}"]`).getAttribute('title') });
  const greyed = await Promise.all(['lineColor', 'nameInk', 'banner', 'inside', 'center'].map(grey));
  check('sans couleur ni Vitrine, cinq cases sont grisées (jamais masquées) et chacune dit pourquoi', greyed.every(each => each.off && each.title), greyed);
  check('les sept teintes sont grisées tant que « Une seule teinte » n’est pas choisi', (await setup.locator('[data-fk^="ox:tint:"][aria-disabled="true"]').count()) === 7);
  await shot(frame, '2-apparence');
  const centered = () => setup.locator('[data-fk="ox:flag:center"]').getAttribute('aria-checked');
  const was = await centered();
  await setup.locator('[data-fk="ox:flag:center"]').click({ force: true });
  await page.waitForTimeout(200);
  check('une case grisée ne change rien au clic', (await centered()) === was && (await setup.locator('[data-fk="ox:flag:center"]').getAttribute('aria-disabled')) === 'true', [was, await centered()]);
}

// 3. Un clic choisit.
async function playChoose(run) {
  const { page, frame } = run;
  say('--- 3. un clic choisit ---');
  const setup = frame.locator('.mod.an-set');
  const stays = async key => (await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk)) === key;
  await setup.locator('[data-fk="ox:style:profile"]').click();
  await page.waitForTimeout(250);
  check('« Profil » grise le visuel carré avec sa raison (rond seulement)', (await setup.locator('[data-fk="ox:visual:square"]').getAttribute('aria-disabled')) === 'true'
    && Boolean(await setup.locator('[data-fk="ox:visual:square"]').getAttribute('title')));
  for (const key of ['style:vitrine']) {
    await setup.locator(`[data-fk="ox:${key}"]`).click();
    await page.waitForTimeout(250);
  }
  for (const key of ['banner', 'inside']) {
    await setup.locator(`[data-fk="ox:flag:${key}"]`).click();
    await page.waitForTimeout(250);
    check(`« ${key} » allumée : l’interrupteur le dit et garde le focus`, (await setup.locator(`[data-fk="ox:flag:${key}"]`).getAttribute('aria-checked')) === 'true' && await stays(`ox:flag:${key}`));
  }
  for (const key of ['flow:right', 'color:single', 'tint:green', 'weight:thick']) {
    await setup.locator(`[data-fk="ox:${key}"]`).click();
    await page.waitForTimeout(250);
    check(`« ${key} » choisi : la commande est enfoncée et garde le focus`, (await setup.locator(`[data-fk="ox:${key}"]`).getAttribute('aria-pressed')) === 'true'
      && (await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk)) === `ox:${key}`, await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk));
  }
  const free = await Promise.all(['lineColor', 'nameInk', 'center'].map(key => setup.locator(`[data-fk="ox:flag:${key}"]`).getAttribute('aria-disabled')));
  check('la Vitrine à bandeau et une teinte dégrisent « traits de la couleur », « nom dans la teinte » et « texte centré »', free.every(value => value === null), free);
  check('« Une seule teinte » dégrise les sept teintes, le vert est choisi', (await setup.locator('[data-fk^="ox:tint:"][aria-disabled="true"]').count()) === 0
    && (await setup.locator('[data-fk="ox:tint:green"]').getAttribute('aria-pressed')) === 'true');
  check('le réglage ne déborde pas de la page de 700 × 400', await inside(frame, setup), await setup.boundingBox());
  await shot(frame, '3-vitrine');
}

// 4. « Enregistrer ».
async function playSave(run) {
  const { page, frame, rest } = run;
  say('--- 4. « Enregistrer » ---');
  const setup = frame.locator('.mod.an-set');
  const before = await snap(rest);
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  const after = await snap(rest);
  check('« Enregistrer » ne réécrit que la ligne de l’annuaire : ni table, ni colonne, ni personne ne change', others(before, after).length === 0
    && JSON.stringify(before.annuaires) !== JSON.stringify(after.annuaires), others(before, after));
  const config = JSON.parse(after.annuaires[0].Config);
  const org = (config.look || {}).org || {};
  check('la définition dit l’apparence de l’organigramme : Vitrine à bandeau, personnes dans la carte, de gauche à droite, une seule teinte, vert, trait épais', org.style === 'vitrine' && org.banner === true
    && org.inside === true && org.flow === 'right' && org.color === 'single' && org.tint === 'green' && org.weight === 'thick' && org.lines === 'elbow', org);
  check('l’apparence des cartes (Classique) et le reste de la définition sont gardés', config.look.style === 'classic' && config.levels.length === 3 && config.fields.length === 4, config);
}

// 5. Le dessin, puis un cadre neuf.
async function playRedraw(run) {
  const { page, frame } = run;
  say('--- 5. le dessin suit ---');
  await openOrg(run);
  const now = await drawing(frame);
  check('l’organigramme est redessiné en Vitrine à bandeau, de gauche à droite, en vert, trait épais (2,5 px), sans carte posée sur une autre', ['is-vitrine', 'has-banner', 'has-inside'].every(name => now.classes.includes(name))
    && now.classes.includes('is-tinted') && now.classes.includes('flow-right') && now.tint === 'green' && now.widths.length === 1 && now.widths[0] === '2.5px' && now.overlaps === 0, now);
  check('de gauche à droite, les cartes de niveaux différents sont dans des colonnes différentes (la deuxième est à droite de la première)', now.columns >= 2, now.columns);
  await shot(frame, '4-redessine');
  await page.reload();
  run.frame = await gfsFrame(page);
  await openAnnuaire(run);
  await openOrg(run);
  const again = await drawing(run.frame);
  check('après un rechargement (cadre neuf), l’apparence et le sens de lecture reviennent, lus dans le document', again.classes.includes('is-vitrine') && again.classes.includes('has-banner') && again.classes.includes('flow-right')
    && again.tint === 'green' && again.widths[0] === '2.5px', again);
  await shot(run.frame, '5-recharge');
}

// 6. La lisibilité.
async function playContrast(run) {
  const { page, frame } = run;
  say('--- 6. la lisibilité ---');
  const drawn = await contrastAudit(frame, '.an-org-canvas');
  check('les textes de l’organigramme (Vitrine à bandeau, vert) se lisent (4,5:1), pastilles comprises', drawn.failures.length === 0, drawn.failures.slice(0, 4));
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await setup.locator('[data-fk="tab:look"]').click();
  await page.waitForTimeout(250);
  const low = await contrastAudit(frame, '.mod.an-set');
  check('les textes de « Apparence » se lisent (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  await page.keyboard.press('Escape');
  await setup.waitFor({ state: 'detached' });
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seed(run);
  await openAnnuaire(run);
  await playBefore(run);
  await playLook(run);
  await playChoose(run);
  await playSave(run);
  await playRedraw(run);
  await playContrast(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
