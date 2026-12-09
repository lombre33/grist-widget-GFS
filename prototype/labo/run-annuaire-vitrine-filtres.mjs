// La barre des filtres de la Vitrine (module Annuaire ; demande du porteur du 04/12, lot 3b : « un interrupteur à deux valeurs » et « un point de couleur sur les menus de filtre »),
// DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier, en clair et en sombre, en français et en
// anglais. On mesure :
// 1. avec les filtres en panneau, la case « Interrupteur » est grisée (jamais masquée) avec sa raison ; son bouton met les filtres en barre, la case se dégrise ;
// 2. allumée puis « Enregistrer », la définition dit `look.toggle` et `filterMode`, rien d'autre ne bouge dans le document ;
// 3. la barre : « Télétravail » (deux valeurs : oui, non) est un interrupteur, les autres filtres restent des boutons à menu ; chacun porte le point de la teinte de son champ ;
// 4. à la vraie souris, un segment choisit sa valeur et la liste suit ; l'autre segment remplace le premier ; le même segment une seconde fois le retire ;
// 5. au vrai clavier, Tab atteint les segments, Espace choisit, le clavier reste sur le segment ;
// 6. en panneau, le titre de chaque filtre porte le même point ;
// 7. (lot 3c) la barre reste en haut : à 700 px elle ne bouge pas quand la liste défile ; dans un cadre de 500 px, où la colonne défile d'un bloc, le fil et la barre restent collés en haut ;
// 8. la lisibilité (4,5:1) de la barre.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-vitrine-filtres.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, fitPanel } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { rowsOf, patchRow } from './lab-rest.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-filtres-${lang}-${scheme}`;

// L'annuaire : la Vitrine avec « une couleur par champ », trois filtres sur la carte (contrat : trois valeurs, compétences : plusieurs, télétravail : oui ou non), en panneau.
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', manager: 'Responsable', relations: [], columns: ['email'], look: { style: 'vitrine', colors: true },
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true, card: true }, { col: 'Competences', filter: true, card: true }, { col: 'Teletravail', filter: true, card: true }],
};

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};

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
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(500);
  await frame.locator('[data-fk="v:cards"]').click();
  await frame.locator('.an-vcard').first().waitFor({ timeout: 20000 });
}

// 1 et 2. La case « Interrupteur » : grisée en panneau, dégrisée par son bouton, enregistrée.
async function playSetup(run) {
  const { page, frame, rest } = run;
  say('--- 1. filtres en panneau : la case « Interrupteur » est grisée, son bouton met les filtres en barre ---');
  check('en panneau : le bouton « Filtres » est là, pas de barre', (await frame.locator('[data-fk="filters"]').count()) === 1 && (await frame.locator('.an-fbar').count()) === 0);
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await setup.locator('[data-fk="tab:look"]').click();
  await page.waitForTimeout(300);
  const row = setup.locator('[data-fk="lo:toggle"]');
  await row.scrollIntoViewIfNeeded();
  const line = setup.locator('.an-ob-row', { has: frame.locator('[data-fk="lo:toggle"]') });
  const text = (await line.innerText()).replace(/\s+/g, ' ');
  check('la case est là, éteinte et grisée, sa phrase dit pourquoi et porte le bouton « Afficher en barre »', (await row.getAttribute('aria-disabled')) === 'true'
    && (await row.getAttribute('aria-checked')) === 'false' && text.includes(t('an.look.toggleNeed')) && text.includes(t('an.look.toggleNeedBtn')), text);
  await row.click({ force: true });
  await page.waitForTimeout(200);
  check('une case grisée ne change rien au clic', (await row.getAttribute('aria-checked')) === 'false');
  await shot(frame, '1-case-grisee');
  await line.locator('button', { hasText: t('an.look.toggleNeedBtn') }).click();
  await page.waitForTimeout(300);
  check('le bouton dégrise la case (les filtres sont en barre dans le brouillon) ; la phrase et le bouton disparaissent', (await row.getAttribute('aria-disabled')) === null
    && (await setup.locator('[data-fk="lo-bar"]').count()) === 0 && (await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk)) === 'lo:toggle');
  await row.click();
  await page.waitForTimeout(250);
  check('un clic l’allume', (await row.getAttribute('aria-checked')) === 'true');
  await shot(frame, '2-case-allumee');
  const before = JSON.stringify([await rest.rows('Personnes'), await rest.tables(), await rest.columns('Personnes')]);
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  const after = JSON.stringify([await rest.rows('Personnes'), await rest.tables(), await rest.columns('Personnes')]);
  const config = JSON.parse((await rest.rows('GFS_Directories'))[0].Config);
  check('la définition dit `look.toggle` et `filterMode: bar` ; ni table, ni colonne, ni personne ne change', config.look.toggle === true && config.filterMode === 'bar' && before === after, [config.look, config.filterMode]);
}

// 3. La barre : l'interrupteur, les boutons, les points.
async function playBar(run) {
  const { page, frame } = run;
  say('--- 3. la barre : un interrupteur pour le télétravail, des boutons pour les autres, un point de teinte à chacun ---');
  const bar = frame.locator('.an-fbar');
  await bar.waitFor({ state: 'visible' });
  const switches = frame.locator('.an-fbar .an-fseg');
  const buttons = frame.locator('.an-fbar .an-fb');
  check('un interrupteur (Télétravail) et des boutons à menu : les trois niveaux de la hiérarchie, Contrat et Compétences', (await switches.count()) === 1 && (await buttons.count()) === 5
    && (await switches.first().getAttribute('aria-label')) === 'Teletravail', [await switches.count(), await buttons.count()]);
  const segments = switches.first().locator('.an-fseg-b');
  const labels = await segments.allInnerTexts();
  check('deux segments, « Oui » et « Non », aucun choisi', labels.length === 2 && [t('an.yes'), t('an.no')].every(word => labels.includes(word))
    && (await segments.evaluateAll(list => list.every(node => node.getAttribute('aria-pressed') === 'false'))), labels);
  const dots = await frame.locator('.an-fbar .an-fdot').evaluateAll(list => list.map(node => [node.dataset.tint, getComputedStyle(node).backgroundColor, node.getBoundingClientRect().width]));
  check('chaque filtre d’un champ de la carte porte le point de sa teinte (bleu, violet, orange), tous différents et visibles ; les niveaux de la hiérarchie n’en ont pas', dots.length === 3
    && dots.map(dot => dot[0]).join(',') === 'blue,purple,orange' && new Set(dots.map(dot => dot[1])).size === 3 && dots.every(dot => dot[2] >= 7), dots);
  const same = await frame.locator('.an-vc-sec').first().evaluate(node => node.dataset.tint);
  check('le point du premier filtre est de la teinte de la première section de la carte', same === dots[0][0], same);
  check('la barre tient dans la page de 700 × 400 (elle défile de côté quand elle est trop longue)', await inside(frame, bar), await bar.boundingBox());
  const high = await frame.locator('.an-fbar > .an-fseg, .an-fbar > .an-fb').evaluateAll(list => list.map(node => Math.round(node.getBoundingClientRect().height)));
  check('l’interrupteur a la hauteur des boutons à côté de lui', new Set(high).size === 1, high);
  await shot(frame, '3-barre');
  await page.waitForTimeout(100);
}

// 4 et 5. Les segments, à la souris puis au clavier.
async function playSwitch(run) {
  const { page, frame } = run;
  say('--- 4. à la vraie souris : choisir, remplacer, retirer ---');
  const people = (await rowsOf(run, 'Personnes')) || [];
  const yes = people.filter(person => person.Teletravail === true).length;
  const no = people.length - yes;
  const cards = () => frame.locator('.an-vcard').count();
  check('au départ toutes les personnes sont là', (await cards()) === people.length, [await cards(), people.length]);
  const segment = value => frame.locator(`[data-fk="fw:Teletravail:${value}"]`);
  const pressed = async () => [await segment('true').getAttribute('aria-pressed'), await segment('false').getAttribute('aria-pressed')].join(',');
  await segment('true').click();
  await page.waitForTimeout(400);
  check('« Oui » choisit : la liste ne garde que le télétravail, le segment est choisi', (await cards()) === yes && (await pressed()) === 'true,false', [await cards(), yes, await pressed()]);
  await shot(frame, '4-oui');
  await segment('false').click();
  await page.waitForTimeout(400);
  check('« Non » remplace « Oui » : un seul segment choisi, la liste suit', (await cards()) === no && (await pressed()) === 'false,true', [await cards(), no, await pressed()]);
  check('le pied dit la valeur choisie (une seule)', (await frame.locator('.an-foot-t').innerText()).includes(t('an.no')), await frame.locator('.an-foot-t').innerText());
  await segment('false').click();
  await page.waitForTimeout(400);
  check('« Non » une seconde fois le retire : plus rien de choisi, toutes les personnes reviennent', (await cards()) === people.length && (await pressed()) === 'false,false', [await cards(), await pressed()]);
  check('« Réinitialiser » reste grisé quand rien n’est choisi', (await frame.locator('.an-fb-reset').getAttribute('aria-disabled')) === 'true');

  say('--- 5. au vrai clavier : Tab atteint les segments, Espace choisit, le clavier reste sur le segment ---');
  await frame.locator('[data-fk="fb:Competences"]').focus();
  await page.keyboard.press('Tab');
  const found = await frame.evaluate(() => (document.activeElement && document.activeElement.dataset.fk) || '');
  check('Tab arrive du bouton « Compétences » sur le premier segment de l’interrupteur', found.startsWith('fw:Teletravail:'), found);
  await page.keyboard.press('Space');
  await page.waitForTimeout(400);
  const kept = await frame.evaluate(() => (document.activeElement && document.activeElement.dataset.fk) || '');
  check('Espace choisit la valeur du segment, et le clavier reste sur lui', (await cards()) < people.length && kept === found, [await cards(), kept, found]);
  await page.keyboard.press('Space');
  await page.waitForTimeout(400);
  check('Espace de nouveau le retire', (await cards()) === people.length && (await pressed()) === 'false,false');
  await page.keyboard.press('Tab');
  check('Tab passe au second segment', (await frame.evaluate(() => (document.activeElement && document.activeElement.dataset.fk) || '')).startsWith('fw:Teletravail:'));
}

// 7. La barre reste en haut, à large puis dans un cadre étroit.
async function playNarrow(run) {
  const { page, frame } = run;
  say('--- 7. la barre reste en haut : à 700 px, puis dans un cadre de 500 px ---');
  const bar = frame.locator('.an-fbar-row');
  const list = frame.locator('.an-list');
  const y0 = (await bar.boundingBox()).y;
  await list.evaluate(node => { node.scrollTop = 300; });
  await page.waitForTimeout(200);
  check('à 700 px, la barre ne bouge pas quand la liste défile', Math.abs((await bar.boundingBox()).y - y0) <= 1 && (await list.evaluate(node => node.scrollTop)) > 100, [y0, (await bar.boundingBox()).y]);
  await list.evaluate(node => { node.scrollTop = 0; });
  const box = await fitPanel(page, frame, 500, 400);
  check('le cadre fait 500 × 400', Math.abs(box.width - 500) <= 1 && Math.abs(box.height - 400) <= 1, box);
  await page.waitForTimeout(600);
  const main = frame.locator('.an-main');
  const shape = await frame.evaluate(() => ({ main: getComputedStyle(document.querySelector('.an-main')).overflowY, list: getComputedStyle(document.querySelector('.an-list')).overflowY,
    head: getComputedStyle(document.querySelector('.an-main-head')).position }));
  check('à 500 px, la colonne défile d’un bloc et le fil et la barre forment un bloc collant', shape.main === 'auto' && shape.list === 'visible' && shape.head === 'sticky', shape);
  await main.evaluate(node => { node.scrollTop = 500; });
  await page.waitForTimeout(300);
  const stuck = await frame.evaluate(() => {
    const column = document.querySelector('.an-main').getBoundingClientRect();
    const head = document.querySelector('.an-main-head').getBoundingClientRect();
    const fbar = document.querySelector('.an-fbar-row').getBoundingClientRect();
    return { scrolled: document.querySelector('.an-main').scrollTop, top: Math.round(head.top - column.top), bar: fbar.top >= head.top - 1 && fbar.bottom <= head.bottom + 1,
      visible: fbar.bottom <= column.bottom && fbar.top >= column.top };
  });
  check('la colonne a défilé, et le fil et la barre restent collés en haut, la barre visible', stuck.scrolled > 100 && Math.abs(stuck.top) <= 1 && stuck.bar && stuck.visible, stuck);
  await shot(frame, '7-etroit');
  const segment = frame.locator('[data-fk^="fw:Teletravail:"]').first();
  await segment.click();
  await page.waitForTimeout(400);
  check('un segment cliqué dans la colonne défilée choisit sa valeur, la barre reste en haut', (await segment.getAttribute('aria-pressed')) === 'true'
    && Math.abs((await frame.evaluate(() => Math.round(document.querySelector('.an-main-head').getBoundingClientRect().top - document.querySelector('.an-main').getBoundingClientRect().top)))) <= 1);
  await segment.click();
  await page.waitForTimeout(300);
  const low = await contrastAudit(frame, '.an-main-head');
  check('le fil et la barre se lisent (4,5:1) dans le cadre étroit', low.failures.length === 0, low.failures.slice(0, 4));
  await main.evaluate(node => { node.scrollTop = 0; });
  const back = await fitPanel(page, frame, 700, 400);
  check('le cadre revient à 700 × 400', Math.abs(back.width - 700) <= 1 && Math.abs(back.height - 400) <= 1, back);
  await page.waitForTimeout(500);
}

// 6. Le panneau : le même point sur le titre de chaque filtre.
async function playPanel(run) {
  const { page } = run;
  say('--- 6. en panneau : le titre de chaque filtre porte le même point ---');
  const row = ((await rowsOf(run, 'GFS_Directories')) || [])[0];
  const config = JSON.parse(row.Config);
  config.filterMode = 'panel';
  await patchRow(run, 'GFS_Directories', row.id, { Config: JSON.stringify(config) });
  await page.reload();
  run.frame = await gfsFrame(page);
  await openAnnuaire(run.frame, page);
  const { frame } = run;
  check('en panneau, pas de barre ni d’interrupteur', (await frame.locator('.an-fbar').count()) === 0);
  await frame.locator('[data-fk="filters"]').click();
  await frame.locator('.an-fpanel').waitFor({ state: 'visible' });
  const dots = await frame.locator('.an-fsec-h .an-fdot').evaluateAll(list => list.map(node => node.dataset.tint));
  check('chaque filtre du panneau a son point : bleu, violet, orange', dots.join(',') === 'blue,purple,orange', dots);
  await shot(frame, '6-panneau');
  const low = await contrastAudit(frame, '.an-fpanel');
  check('le panneau se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  await page.keyboard.press('Escape');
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
  await playSetup(run);
  await playBar(run);
  const low = await contrastAudit(run.frame, '.an-fbar-row');
  check('la barre (interrupteur, boutons, points) se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  await playSwitch(run);
  await playNarrow(run);
  await playPanel(run);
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
