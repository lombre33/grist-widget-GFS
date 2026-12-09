// Le bandeau de logos de la Vitrine (module Annuaire ; demande du porteur du 04/12, lot 2c), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à
// 700 × 400, à la vraie souris, en clair et en sombre, en français et en anglais. Les logos sont de vraies pièces jointes de Grist, lues par le cadre d'envoi de GFS. On mesure :
// 1. sans logo réglé (onglet « Personnes »), la case « Bandeau de logos » est grisée, jamais masquée, avec sa raison ; son bouton mène à « Personnes » (jamais d'impasse) ;
// 2. avec un logo réglé, la case se dégrise ; allumée puis « Enregistrer », la définition dit `look.logos` et rien d'autre ne bouge dans le document ;
// 3. en vue « Cartes », un bandeau à la fin de la liste : un logo par image (celle que deux structures partagent n'y est qu'une fois), le nom de la structure pour qui la lit,
//    posé sous la dernière carte, sans débordement ni recouvrement ; la recherche ne le change pas ; en vue « Liste » il n'y est pas ;
// 4. au-delà de 24 logos : 24 et « et N autres logos » (jamais une coupe sans le dire) ;
// 5. la lisibilité (4,5:1) du bandeau.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-vitrine-bandeau.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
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

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-bandeau-${lang}-${scheme}`;

// L'annuaire : la Vitrine déjà choisie, le logo pas encore réglé.
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', manager: 'Responsable', relations: [], columns: ['email'], look: { style: 'vitrine' },
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true }],
};
const DIRECTIONS = [4, 5, 6, 7, 8, 9]; // les directions de `Structures` ; les sports (8) et la vie étudiante (9) partagent le même logo
const EXTRA = 22; // des directions de plus (une personne chacune) : 5 logos + 22 = 27, au-delà des 24 du bandeau

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const inside = async (frame, locator) => {
  const box = await locator.boundingBox();
  const panel = await (await frame.frameElement()).boundingBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};

// Une image dessinée dans la page de Grist, envoyée par l'API REST (une pièce jointe d'avant GFS) : le numéro de la pièce jointe.
const seedImage = (run, name, hue) => run.page.evaluate(async ([docId, fileName, tint]) => {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 120;
  const context = canvas.getContext('2d');
  context.fillStyle = `hsl(${tint} 60% 45%)`;
  context.fillRect(0, 0, 240, 120);
  context.fillStyle = '#ffffff';
  context.beginPath();
  context.arc(120, 60, 34, 0, 7);
  context.fill();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  const form = new FormData();
  form.append('upload', blob, fileName);
  const response = await fetch(`/api/docs/${docId}/attachments`, { method: 'POST', body: form, headers: { 'X-Requested-With': 'XMLHttpRequest' } });
  return (await response.json())[0];
}, [run.docId, name, hue]);

async function seed(run) {
  await seedAnnuaire(run.frame);
  const added = await apply(run, [['AddColumn', 'Structures', 'Logo', { type: 'Attachments', isFormula: false }]]);
  check('la colonne « Pièces jointes » des structures est créée', added.status === 200, added.text);
  const ids = [];
  for (let at = 0; at < DIRECTIONS.length - 1 + EXTRA; at += 1) ids.push(await seedImage(run, `logo-${at + 1}.png`, (at * 37) % 360));
  check('les logos sont dans Grist (des pièces jointes distinctes)', ids.every(Number.isInteger) && new Set(ids).size === ids.length, ids);
  // les directions : un logo chacune (sauf que les sports et la vie étudiante partagent le même)
  const given = DIRECTIONS.map((row, at) => [row, ids[row === 9 ? at - 1 : at]]);
  await apply(run, given.map(([row, id]) => ['UpdateRecord', 'Structures', row, { Logo: ['L', id] }]));
  // des directions de plus, chacune avec une personne : des identifiants qui se suivent (le document est neuf)
  const first = 11;
  const extra = Array.from({ length: EXTRA }, (_, at) => first + at);
  await apply(run, [['BulkAddRecord', 'Structures', extra.map(() => null), { Nom: extra.map((row, at) => `Direction annexe ${at + 1}`), Niveau: extra.map(() => 'Direction'),
    Pole: extra.map(() => 1), Direction: extra }]]);
  const rows = (await rowsOf(run, 'Structures')) || [];
  check('les directions de plus sont aux numéros attendus', rows.length === 10 + EXTRA && rows[10].id === first, rows.map(row => row.id).slice(8, 14));
  await apply(run, [...extra.map((row, at) => ['UpdateRecord', 'Structures', row, { Logo: ['L', ids[DIRECTIONS.length - 1 + at]] }]),
    ['BulkAddRecord', 'Personnes', extra.map(() => null), { Nom: extra.map((row, at) => `Personne annexe ${at + 1}`), Poste: extra.map(() => 'Chargée de mission'),
      Email: extra.map((row, at) => `annexe${at + 1}@exemple.fr`), Structure: extra }]]);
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

// 1. Sans logo réglé : la case est grisée, sa phrase et son bouton disent quoi faire.
async function playNeed(run) {
  const { page, frame } = run;
  say('--- 1. sans logo réglé : la case est grisée, jamais masquée, et son bouton mène à « Personnes » ---');
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await setup.locator('[data-fk="tab:look"]').click();
  await page.waitForTimeout(300);
  const row = setup.locator('[data-fk="lo:logos"]');
  check('la case « Bandeau de logos » est là, éteinte et grisée', (await row.count()) === 1 && (await row.getAttribute('aria-disabled')) === 'true' && (await row.getAttribute('aria-checked')) === 'false');
  const line = setup.locator('.an-ob-row', { has: frame.locator('[data-fk="lo:logos"]') });
  const text = (await line.innerText()).replace(/\s+/g, ' ');
  check('sa phrase dit pourquoi (il faut un logo) et porte le bouton « Régler le logo »', text.includes(t('an.look.logosNeed')) && text.includes(t('an.look.logosNeedBtn')), text);
  await row.click({ force: true });
  await page.waitForTimeout(200);
  check('une case grisée ne change rien au clic', (await row.getAttribute('aria-checked')) === 'false');
  await shot(frame, '1-case-grisee');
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
  config.logo = 'Structure › Direction › Logo';
  const done = await patchRow(run, 'GFS_Directories', row.id, { Config: JSON.stringify(config) });
  check('le logo est réglé dans la définition', done.status === 200, done.text);
  await page.reload();
  run.frame = await gfsFrame(page);
  await openAnnuaire(run.frame, page);
}

// 2. Avec un logo : la case se dégrise, s'allume, « Enregistrer ».
async function playSwitch(run) {
  const { page, frame, rest } = run;
  say('--- 2. avec un logo réglé : la case se dégrise, on l’allume, « Enregistrer » ---');
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await setup.locator('[data-fk="tab:look"]').click();
  await page.waitForTimeout(300);
  check('l’onglet « Apparence » tient dans la page de 700 × 400', await inside(frame, setup), await setup.boundingBox());
  const row = setup.locator('[data-fk="lo:logos"]');
  check('la case est dégrisée, éteinte, et sa phrase dit ce qu’elle fait', (await row.getAttribute('aria-disabled')) === null && (await row.getAttribute('aria-checked')) === 'false'
    && (await setup.locator('.an-ob-row', { has: frame.locator('[data-fk="lo:logos"]') }).innerText()).includes(t('an.look.logosSub')));
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await page.waitForTimeout(250);
  check('un clic l’allume ; le clavier reste sur elle', (await row.getAttribute('aria-checked')) === 'true' && (await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk)) === 'lo:logos');
  await shot(frame, '2-case-allumee');
  const before = JSON.stringify([await rest.rows('Personnes'), await rest.tables(), await rest.columns('Personnes')]);
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  const after = JSON.stringify([await rest.rows('Personnes'), await rest.tables(), await rest.columns('Personnes')]);
  const config = JSON.parse((await rest.rows('GFS_Directories'))[0].Config);
  check('la définition dit `look.logos` ; ni table, ni colonne, ni personne ne change', config.look.logos === true && config.look.style === 'vitrine' && before === after, config.look);
}

// Les logos du bandeau qui montrent une image.
const loaded = frame => frame.locator('.an-vb .an-vb-logo:not(.is-wait) img').count();

// 3. Le bandeau.
async function playBand(run) {
  const { page, frame } = run;
  say('--- 3. le bandeau, en vue « Cartes » ---');
  await frame.locator('[data-fk="v:cards"]').click();
  await frame.locator('.an-vcard').first().waitFor({ timeout: 20000 });
  const band = frame.locator('.an-vb');
  check('un seul bandeau, après la dernière carte, dans la liste', (await band.count()) === 1 && await frame.evaluate(() => {
    const list = document.querySelector('.an-list');
    return list.lastElementChild.classList.contains('an-vb') || list.lastElementChild.previousElementSibling.classList.contains('an-vb');
  }));
  await band.scrollIntoViewIfNeeded();
  await frame.locator('.an-vb .an-vb-logo:not(.is-wait) img').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(1500);
  const logos = frame.locator('.an-vb .an-vb-logo');
  const count = await logos.count();
  check('24 logos au plus, chacun avec son image', count === 24 && (await loaded(frame)) === 24, [count, await loaded(frame)]);
  const more = frame.locator('.an-vb-more');
  check('« et N autres logos » dit ce qui n’est pas montré (27 logos au total, 3 de plus)', (await more.count()) === 1 && (await more.innerText()) === t('an.look.logosMore', { n: 3 }), await more.allInnerTexts());
  const tells = await logos.evaluateAll(nodes => nodes.map(node => [node.getAttribute('role'), node.getAttribute('aria-label'), node.title, node.getAttribute('aria-hidden')]));
  check('chaque logo se dit à qui le lit : une image, le nom de la structure (jamais caché), le même en infobulle', tells.every(([role, label, title, hidden]) => role === 'img' && label && label === title && hidden === null)
    && tells[0][1] === 'Direction des systèmes d’information', tells.slice(0, 3)); // l'ordre de la hiérarchie : le premier pôle, ses directions dans l'ordre alphabétique
  check('le bandeau est un groupe nommé', (await band.getAttribute('role')) === 'group' && (await band.getAttribute('aria-label')) === t('an.look.logosLabel'));
  const geometry = await frame.evaluate(() => {
    const list = document.querySelector('.an-list');
    const band = list.querySelector('.an-vb');
    const frameBox = band.getBoundingClientRect();
    const boxes = [...band.querySelectorAll('.an-vb-logo')].map(node => node.getBoundingClientRect());
    const overlap = boxes.filter((box, at) => boxes.some((other, to) => to > at && box.left < other.right - 1 && other.left < box.right - 1 && box.top < other.bottom - 1 && other.top < box.bottom - 1)).length;
    const last = list.querySelector('.an-vcard:last-of-type') || [...list.querySelectorAll('.an-vcard')].pop();
    return { overlap, out: boxes.filter(box => box.right > frameBox.right + 1 || box.left < frameBox.left - 1).length, scroll: list.scrollWidth - list.clientWidth, rows: new Set(boxes.map(box => Math.round(box.top))).size,
      after: frameBox.top >= last.getBoundingClientRect().bottom - 1, wide: Math.abs(frameBox.width - (list.clientWidth - 20)) <= 24 };
  });
  check('les logos se suivent sans se recouvrir ni sortir du bandeau, sur plusieurs lignes, sans défilement de côté', geometry.overlap === 0 && geometry.out === 0 && geometry.scroll <= 1 && geometry.rows > 1, geometry);
  check('le bandeau est sous la dernière carte, sur toute la largeur de la liste', geometry.after && geometry.wide, geometry);
  await shot(frame, '3-bandeau');

  say('--- la recherche ne change pas le bandeau ; la vue « Liste » n’en a pas ---');
  await frame.locator('[data-fk="search"]').fill('Camille');
  await page.waitForTimeout(500);
  check('quand la recherche ne laisse qu’une carte, le bandeau est le même', (await frame.locator('.an-vcard').count()) === 1 && (await frame.locator('.an-vb .an-vb-logo').count()) === 24
    && (await frame.locator('.an-vb-more').innerText()) === t('an.look.logosMore', { n: 3 }));
  await frame.locator('[data-fk="search"]').fill('');
  await page.waitForTimeout(400);
  await frame.locator('[data-fk="v:list"]').click();
  await page.waitForTimeout(400);
  check('en vue « Liste », pas de bandeau', (await frame.locator('.an-vb').count()) === 0);
  await frame.locator('[data-fk="v:cards"]').click();
  await page.waitForTimeout(400);
}

// 4. Moins de 24 logos : tous, sans « et N autres ».
async function playFew(run) {
  const { page, frame } = run;
  say('--- 4. une annuaire de cinq logos : tous, sans « autres » ---');
  const row = ((await rowsOf(run, 'GFS_Directories')) || [])[0];
  const config = JSON.parse(row.Config);
  config.levels = [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }];
  await patchRow(run, 'GFS_Directories', row.id, { Config: JSON.stringify(config) });
  await apply(run, [['BulkRemoveRecord', 'Personnes', (((await rowsOf(run, 'Personnes')) || []).filter(person => person.Nom.startsWith('Personne annexe'))).map(person => person.id)]]);
  await page.reload();
  run.frame = await gfsFrame(page);
  await openAnnuaire(run.frame, page);
  const { frame: fresh } = run;
  await fresh.locator('[data-fk="v:cards"]').click();
  await fresh.locator('.an-vcard').first().waitFor({ timeout: 20000 });
  await fresh.locator('.an-vb').scrollIntoViewIfNeeded();
  await fresh.locator('.an-vb .an-vb-logo:not(.is-wait) img').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(1200);
  const names = await fresh.locator('.an-vb .an-vb-logo').evaluateAll(nodes => nodes.map(node => node.title));
  check('cinq logos (les sports et la vie étudiante partagent le leur : une seule fois), pas de « et N autres »', names.length === 5 && (await fresh.locator('.an-vb-more').count()) === 0, names);
  check('l’image partagée porte le nom de la première structure qui la porte (dans l’ordre de la hiérarchie)', names.includes('Direction de la vie étudiante') && !names.includes('Direction des sports'), names);
  await shot(fresh, '4-cinq-logos');
  const text = await contrastAudit(fresh, '.an-list');
  check('le bandeau se lit (4,5:1)', text.failures.length === 0, text.failures.slice(0, 4));
  void frame;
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
  await playSwitch(run);
  await playBand(run);
  await playFew(run);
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
