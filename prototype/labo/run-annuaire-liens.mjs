// Les liens fonctionnels de l'organigramme de l'annuaire (module Annuaire ; demande du porteur du 08/12, d'après l'organigramme DIESE : « lien fonctionnel » en pointillés, appui en
// trait plein ; le lien relie une personne à une STRUCTURE et à une autre PERSONNE), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à
// 700 × 400, à la vraie souris, en clair et en sombre, en français et en anglais. Le dessin lui-même (cartes posées, traits, légende, contraste) se mesure sous Firefox
// (`test/annuaire-organigramme-liens-firefox.mjs`) : ici ce qui dépend de Grist et de ce que la personne fait de bout en bout. On mesure :
// 1. sans rien régler, l'organigramme est celui d'aujourd'hui : aucune carte posée, aucune légende ;
// 2. l'onglet « Relations » : chaque relation a ses trois traits (aucun au départ), « Ajouter un lien à une structure » est là, tout tient dans la page de 700 × 400 ;
// 3. un clic choisit le trait d'une relation ; « Ajouter un lien » ouvre la liste des colonnes de texte (celle d'une relation n'y est pas), la colonne choisie se voit, son nom se tape ;
// 4. « Enregistrer » ne réécrit que la ligne de l'annuaire (`GFS_Directories`) : `link` des relations et `structLinks` y sont, le reste de la définition ne bouge pas ;
// 5. l'organigramme des structures pose les cartes à côté des structures (celle d'une personne chez sa propre structure, ou chez une structure qui n'existe pas, n'y est pas) et
//    dit ses traits dans la légende ; chez les responsables, les relations se tracent entre les cartes ; rechargé dans un cadre neuf, tout revient, lu dans le document ;
// 6. la lisibilité (4,5:1) du dessin, de la légende et de l'onglet ; la console de GFS reste muette.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-liens.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { gfsFrame } from './lab-droits.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-liens-${lang}-${scheme}`;

// L'annuaire d'avant : deux relations (l'assistant·e, le référent·e), aucun trait, aucun lien à une structure.
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', manager: 'Responsable', columns: ['email'],
  relations: [{ col: 'Assistant', label: 'Assistant·e', inverse: 'Assistant·e de', card: true }, { col: 'Referents', label: 'Référent·e', inverse: '', card: false }],
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true }, { col: 'Competences', filter: true }, { col: 'Teletravail', filter: true }, { col: 'Service' }],
};

// La colonne « Site » : le nom d'une structure où la personne a un lien fonctionnel. Hélène (n° 1, sans structure) au pôle Numérique, Yanis (13) à la direction des finances,
// Zoé (16) au pôle Ressources, Léa (18) à la direction des ressources humaines ; Nathan (3) nomme sa propre direction et Julien (8) une structure qui n'existe pas : ni l'un ni l'autre
// n'a de carte posée.
const SITES = { 1: 'Pôle Numérique', 13: 'Direction des finances', 16: 'Pôle Ressources', 18: 'Direction des ressources humaines', 3: 'Direction des finances', 8: 'Direction fantôme' };
const EXPECTED_SIDES = 4;
const NAME = 'Rattachement fonctionnel';

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};
const snap = async rest => ({ people: await rest.rows('Personnes'), annuaires: await rest.rows('GFS_Directories'), tables: await rest.tables(), columns: await rest.columns('Personnes') });
const others = (a, b) => ['people', 'tables', 'columns'].filter(key => JSON.stringify(a[key]) !== JSON.stringify(b[key]));

// Ce que l'organigramme montre : les cartes posées, les traits de lien, la légende.
const links = frame => frame.evaluate(() => {
  const canvas = document.querySelector('.an-org-canvas');
  if (!canvas) return null;
  const legend = document.querySelector('.an-org-legend');
  const scroll = document.querySelector('.an-org-scroll').getBoundingClientRect();
  const box = legend && !legend.hidden ? legend.getBoundingClientRect() : null;
  return { sides: [...canvas.querySelectorAll('.an-ocw.is-side')].map(node => ({ name: node.querySelector('.an-oc-title').textContent.trim(), line: node.dataset.line,
      border: getComputedStyle(node.querySelector('.an-oc')).borderTopStyle })),
    paths: [...canvas.querySelectorAll('.an-lines path.an-fl')].map(path => path.dataset.line), legend: legend && !legend.hidden ? [...legend.querySelectorAll('.an-lg')].map(item => item.textContent.trim()) : [],
    covers: box ? scroll.bottom - box.top > 1 : false };
});

async function seed(run) {
  await seedAnnuaire(run.frame);
  await run.frame.evaluate(async ([config, sites]) => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    await grist.docApi.applyUserActions([['AddColumn', 'Personnes', 'Site', { type: 'Text' }]]);
    await grist.docApi.applyUserActions([['BulkUpdateRecord', 'Personnes', Object.keys(sites).map(Number), { Site: Object.values(sites) }]]);
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, [CONFIG, SITES]);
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

// 1. Sans rien régler.
async function playBefore(run) {
  const { frame } = run;
  say('--- 1. sans rien régler ---');
  await openOrg(run);
  const now = await links(frame);
  check('l’organigramme est celui d’aujourd’hui : aucune carte posée, aucun trait de lien, aucune légende', now.sides.length === 0 && now.paths.length === 0 && now.legend.length === 0, now);
  await shot(frame, '1-avant');
}

// 2. L'onglet « Relations ».
async function playRelations(run) {
  const { page, frame } = run;
  say('--- 2. l’onglet « Relations » ---');
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await setup.locator('[data-fk="tab:relations"]').click();
  await page.waitForTimeout(300);
  const buttons = await setup.locator('[data-fk^="rk:"]').count();
  check('chacune des deux relations a ses trois traits (aucun, pointillés, trait plein)', buttons === 6, buttons);
  check('« Aucun » est choisi au départ pour chacune', (await setup.locator('[data-fk="rk:0:none"]').getAttribute('aria-pressed')) === 'true'
    && (await setup.locator('[data-fk="rk:1:none"]').getAttribute('aria-pressed')) === 'true');
  const add = setup.locator('[data-fk="sl-add"]');
  check('« Ajouter un lien à une structure » est là et n’est pas grisé (l’annuaire a une hiérarchie)', (await add.count()) === 1 && (await add.getAttribute('aria-disabled')) !== 'true');
  check('l’onglet « Relations » tient dans la page de 700 × 400, sans déborder sur le côté', await inside(frame, setup)
    && (await setup.evaluate(node => node.scrollWidth - node.clientWidth)) <= 1, await setup.boundingBox());
  await shot(frame, '2-relations');
}

// 3. Un clic choisit.
async function playChoose(run) {
  const { page, frame } = run;
  say('--- 3. un clic choisit ---');
  const setup = frame.locator('.mod.an-set');
  for (const key of ['rk:0:solid', 'rk:1:dashed']) {
    await setup.locator(`[data-fk="${key}"]`).click();
    await page.waitForTimeout(250);
    check(`« ${key} » choisi : la commande est enfoncée et garde le focus`, (await setup.locator(`[data-fk="${key}"]`).getAttribute('aria-pressed')) === 'true'
      && (await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk)) === key, await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk));
  }
  await setup.locator('[data-fk="sl-add"]').click();
  await frame.locator('[data-fk="pick-use:Site"]').waitFor({ timeout: 10000 });
  const offered = await frame.locator('[data-fk^="pick-use:"]').evaluateAll(nodes => nodes.map(node => node.dataset.fk.slice(9)));
  check('la liste offre les colonnes de texte (« Site »), pas celle d’une relation (« Assistant », « Referents »)', offered.includes('Site') && !offered.includes('Assistant') && !offered.includes('Referents'), offered);
  await shot(frame, '3a-liste');
  await frame.locator('[data-fk="pick-use:Site"]').click();
  await page.waitForTimeout(400);
  check('la colonne choisie se voit sur la carte du lien', (await setup.locator('[data-fk="sp:0"]').innerText()).includes('Site'), await setup.locator('[data-fk="sp:0"]').innerText());
  await setup.locator('[data-fk="sn:0"]').click();
  await page.keyboard.type(NAME);
  await page.waitForTimeout(200);
  check('le nom du lien se tape', (await setup.locator('[data-fk="sn:0"]').inputValue()) === NAME, await setup.locator('[data-fk="sn:0"]').inputValue());
  check('le réglage ne déborde pas de la page de 700 × 400', await inside(frame, setup), await setup.boundingBox());
  await shot(frame, '3b-lien');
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
  check('la définition dit le trait de chaque relation : l’assistant·e en trait plein, le référent·e en pointillés', config.relations[0].link === 'solid' && config.relations[1].link === 'dashed', config.relations);
  check('la définition dit le lien à une structure : la colonne « Site », son nom, ses pointillés', Array.isArray(config.structLinks) && config.structLinks.length === 1
    && config.structLinks[0].col === 'Site' && config.structLinks[0].label === NAME && config.structLinks[0].line === 'dashed', config.structLinks);
  check('le reste de la définition est gardé (niveaux, champs, relations nommées)', config.levels.length === 3 && config.fields.length === 4 && config.relations[0].col === 'Assistant'
    && config.relations[0].inverse === 'Assistant·e de' && config.relations[1].col === 'Referents', config);
}

// 5. Le dessin, puis un cadre neuf.
async function playDraw(run, again = false) {
  const { page, frame } = run;
  say(again ? '--- 5b. après un rechargement ---' : '--- 5. le dessin suit ---');
  await openOrg(run);
  const now = await links(frame);
  check(`l’organigramme des structures pose ${EXPECTED_SIDES} cartes en pointillés, reliées par un trait (ni celle de la propre structure de Nathan, ni celle de la structure qui n’existe pas)`,
    now.sides.length === EXPECTED_SIDES && now.sides.every(side => side.line === 'dashed' && side.border === 'dashed') && now.paths.length >= EXPECTED_SIDES
    && !now.sides.some(side => side.name.startsWith('Nathan') || side.name.startsWith('Julien')), now);
  check(`la légende dit le lien « ${NAME} » ; elle ne recouvre pas le bas du dessin`, now.legend.includes(NAME) && !now.covers, now);
  await shot(frame, again ? '5b-recharge' : '5a-structures');
  await frame.locator('[data-fk="om:managers"]').click();
  await page.waitForTimeout(400);
  const managers = await links(frame);
  check('chez les responsables, les relations se tracent entre les cartes (quatre traits) sans carte posée ; la légende dit « Assistant·e » et « Référent·e »', managers.sides.length === 0
    && managers.paths.length === 4 && managers.paths.filter(line => line === 'solid').length === 2 && managers.legend.includes('Assistant·e') && managers.legend.includes('Référent·e'), managers);
  await shot(frame, again ? '5c-responsables-recharge' : '5b-responsables');
  if (!again) {
    await page.reload();
    run.frame = await gfsFrame(page);
    await openAnnuaire(run);
    await playDraw(run, true);
  }
}

// 6. La lisibilité.
async function playContrast(run) {
  const { page, frame } = run;
  say('--- 6. la lisibilité ---');
  const drawn = await contrastAudit(frame, '.an-org');
  check('les textes de l’organigramme (cartes posées, légende comprise) se lisent (4,5:1)', drawn.failures.length === 0, drawn.failures.slice(0, 4));
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await setup.locator('[data-fk="tab:relations"]').click();
  await page.waitForTimeout(250);
  const low = await contrastAudit(frame, '.mod.an-set');
  check('les textes de « Relations » se lisent (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  check(`le titre « ${t('an.sl.title')} » est dans l’onglet`, (await setup.innerText()).toLowerCase().includes(t('an.sl.title').toLowerCase()));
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
  await playRelations(run);
  await playChoose(run);
  await playSave(run);
  await playDraw(run);
  await playContrast(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
