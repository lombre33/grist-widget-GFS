// Le bandeau de logos de la Vitrine (module Annuaire ; demande du porteur du 04/12, lot 2c), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à
// 700 × 400, à la vraie souris, en clair et en sombre, en français et en anglais. Les logos sont de vraies pièces jointes de Grist, lues par le cadre d'envoi de GFS. On mesure :
// 1. sans logo réglé (onglet « Personnes »), la case « Bandeau de logos » est grisée, jamais masquée, avec sa raison ; son bouton mène à « Personnes » (jamais d'impasse) ;
// 2. avec un logo réglé, la case se dégrise ; allumée puis « Enregistrer », la définition dit `look.logos` et rien d'autre ne bouge dans le document ;
// 3. en vue « Cartes », un bandeau à la fin de la liste : un logo par image (celle que deux structures partagent n'y est qu'une fois), le nom de la structure pour qui la lit,
//    posé sous la dernière carte, sans débordement ni recouvrement ; la recherche ne le change pas ; en vue « Liste » il n'y est pas ;
// 4. au-delà de 24 logos : 24 et « et N autres logos » (jamais une coupe sans le dire) ;
// 5. la lisibilité (4,5:1) du bandeau ;
// 6. (14/12) le logo d'une structure est un bouton qui filtre l'annuaire sur elle (carte et bandeau, souris et clavier), un second clic défiltre ;
// 7. (14/12) « Taille des logos » et « Cartes par ligne » de l'onglet « Apparence » : écrits au clic sur « Enregistrer », mesurés sur les cartes et le bandeau.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-vitrine-bandeau.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, fitPanel } from './lab-pdf.mjs';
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
  const tells = await logos.evaluateAll(nodes => nodes.map(node => [node.tagName, node.getAttribute('aria-label'), node.title, node.getAttribute('aria-hidden'), node.dataset.value]));
  check('chaque logo se dit à qui le lit : un bouton qui dit « Filtrer sur Direction : » et le nom de la structure (jamais caché), le même en infobulle',
    tells.every(([tag, label, title, hidden, value]) => tag === 'BUTTON' && label && label === title && hidden === null && label === t('an.vc.filterBy', { name: 'Direction', value }))
    && tells[0][4] === 'Direction des systèmes d’information', tells.slice(0, 3)); // l'ordre de la hiérarchie : le premier pôle, ses directions dans l'ordre alphabétique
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

// Les cartes qui portent un logo-bouton, et leurs valeurs.
const cardLogos = frame => frame.locator('.an-vcard .an-logo.is-btn:not(.is-wait)');
const valuesOf = locator => locator.evaluateAll(nodes => [...new Set(nodes.map(node => node.dataset.value))]);

// 6. Le logo d'une structure filtre l'annuaire sur elle.
async function playLogoFilter(run) {
  const { page, frame } = run;
  say('--- 6. un clic sur le logo filtre l’annuaire sur sa structure ---');
  await frame.locator('[data-fk="v:cards"]').click();
  await frame.locator('.an-vcard').first().waitFor({ timeout: 20000 });
  await cardLogos(frame).first().waitFor({ timeout: 25000 });
  const all = await frame.locator('.an-vcard').count();
  const first = cardLogos(frame).first();
  const value = await first.getAttribute('data-value');
  const title = t('an.vc.filterBy', { name: 'Direction', value });
  check('le logo d’une carte est un bouton qui dit sur quoi il filtre, non allumé', (await first.evaluate(node => node.tagName)) === 'BUTTON' && (await first.getAttribute('aria-label')) === title
    && (await first.getAttribute('title')) === title && (await first.getAttribute('aria-pressed')) === 'false', title);
  const same = await frame.locator(`.an-vcard .an-logo.is-btn[data-value="${value}"]`).count();
  await first.click();
  await page.waitForTimeout(500);
  const shown = await frame.locator('.an-vcard').count();
  check('un clic de souris sur le logo ne laisse que les personnes de cette structure (toutes portent le même logo)', shown === same && shown > 0 && shown < all
    && JSON.stringify(await valuesOf(cardLogos(frame))) === JSON.stringify([value]), [all, same, shown]);
  const footer = (await frame.locator('.mod.an .mod-foot, .mod.an .an-foot').first().innerText()).replace(/\s+/g, ' ');
  check('le pied dit le filtre choisi (le même que celui du menu « Direction »)', footer.includes(value), footer);
  check('le logo choisi est allumé', (await cardLogos(frame).first().getAttribute('aria-pressed')) === 'true' && (await cardLogos(frame).first().getAttribute('class')).includes('is-active'));
  await shot(frame, '6-logo-filtre-carte');
  await cardLogos(frame).first().click();
  await page.waitForTimeout(500);
  check('un second clic défiltre : toutes les cartes reviennent', (await frame.locator('.an-vcard').count()) === all, await frame.locator('.an-vcard').count());

  say('--- le bandeau : un clic, puis le clavier ---');
  const band = frame.locator('.an-vb button.an-vb-logo');
  await band.first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const stops = await band.evaluateAll(nodes => nodes.map(node => node.tabIndex));
  check('un seul logo du bandeau garde le Tab (le premier) : pas vingt-quatre arrêts', stops[0] === 0 && stops.slice(1).every(each => each === -1) && stops.length === 24, stops);
  const target = band.nth(1);
  const bandValue = await target.getAttribute('data-value');
  await target.click();
  await page.waitForTimeout(500);
  const afterBand = await frame.locator('.an-vcard').count();
  check('un clic sur un logo du bandeau filtre de même ; le bandeau, lui, montre toujours tout l’annuaire', afterBand > 0 && afterBand < all && (await band.count()) === 24
    && JSON.stringify(await valuesOf(cardLogos(frame))) === JSON.stringify([bandValue]) && (await band.nth(1).getAttribute('aria-pressed')) === 'true', [afterBand, bandValue]);
  await band.nth(1).click();
  await page.waitForTimeout(500);
  check('un second clic sur le logo du bandeau défiltre', (await frame.locator('.an-vcard').count()) === all);
  await band.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  const moved = await frame.evaluate(() => { const a = document.activeElement; return [a.classList.contains('an-vb-logo'), [...document.querySelectorAll('.an-vb button.an-vb-logo')].indexOf(a), a.tabIndex]; });
  check('→ passe au logo suivant du bandeau, qui prend le Tab', moved[0] && moved[1] === 1 && moved[2] === 0, moved);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  const keyed = await frame.locator('.an-vcard').count();
  check('Entrée sur un logo du bandeau filtre comme le clic', keyed > 0 && keyed < all, [keyed, all]);
  const text = await contrastAudit(frame, '.an-list');
  check('les logos filtrants (un est allumé) et le bandeau se lisent (4,5:1)', text.failures.length === 0, text.failures.slice(0, 4));
  await frame.locator('[data-fk="filters-reset"]').first().click();
  await page.waitForTimeout(400);
  check('« Réinitialiser » rend toutes les cartes', (await frame.locator('.an-vcard').count()) === all, await frame.locator('.an-vcard').count());
}

// 7. « Taille des logos » et « Cartes par ligne ».
async function playSize(run) {
  const { page, frame, rest } = run;
  say('--- 7. taille des logos et cartes par ligne ---');
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await setup.locator('[data-fk="tab:look"]').click();
  await page.waitForTimeout(300);
  const seg = (key, value) => setup.locator(`[data-fk="lp:${key}:${value}"]`);
  const pressed = async (key, values) => Promise.all(values.map(async value => (await seg(key, value).getAttribute('aria-pressed')) === 'true'));
  check('les trois tailles et les cinq nombres sont là ; au départ « Petite » et « Automatique » sont choisies', (await pressed('logoSize', ['s', 'm', 'l'])).join() === 'true,false,false'
    && (await pressed('cols', [0, 1, 2, 3, 4])).join() === 'true,false,false,false,false'
    && (await seg('logoSize', 's').innerText()) === t('an.look.logoS') && (await seg('cols', 0).innerText()) === t('an.look.colsAuto'));
  await seg('logoSize', 'l').scrollIntoViewIfNeeded();
  await seg('logoSize', 'l').click();
  await seg('cols', 2).click();
  await page.waitForTimeout(250);
  check('un clic choisit la taille et le nombre (un seul choisi à la fois) ; le clavier reste sur le dernier bouton', (await pressed('logoSize', ['s', 'm', 'l'])).join() === 'false,false,true'
    && (await pressed('cols', [0, 1, 2, 3, 4])).join() === 'false,false,true,false,false' && (await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk)) === 'lp:cols:2');
  await shot(frame, '7-apparence-taille');
  const before = JSON.stringify([await rest.rows('Personnes'), await rest.tables(), await rest.columns('Personnes')]);
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  const config = JSON.parse((await rest.rows('GFS_Directories'))[0].Config);
  check('« Enregistrer » écrit `logoSize` et `cols` dans la définition ; ni table, ni colonne, ni personne ne change', config.look.logoSize === 'l' && config.look.cols === 2
    && before === JSON.stringify([await rest.rows('Personnes'), await rest.tables(), await rest.columns('Personnes')]), config.look);
  await frame.locator('.an-vcard').first().waitFor({ timeout: 15000 });
  await cardLogos(frame).first().waitFor({ timeout: 25000 });
  const sizes = await cardLogos(frame).first().evaluate(node => { const box = node.getBoundingClientRect(); const open = node.closest('.an-vcard').querySelector('.an-vc-open').getBoundingClientRect(); return { w: box.width, h: box.height, open: open.height, top: box.top - node.closest('.an-vcard').getBoundingClientRect().top }; });
  check('grands : le logo d’une carte fait 88 × 56, et l’en-tête de la carte prend sa hauteur (l’adresse passe dessous)', Math.abs(sizes.w - 88) <= 1 && Math.abs(sizes.h - 56) <= 1 && sizes.open >= 55, sizes);
  const clear = await frame.evaluate(() => {
    const card = [...document.querySelectorAll('.an-vcard.has-logo')].find(each => each.querySelector('.an-vc-line'));
    const logo = card.querySelector('.an-logo').getBoundingClientRect();
    const line = card.querySelector('.an-vc-line').getBoundingClientRect();
    const name = card.querySelector('.an-pe-name').getBoundingClientRect();
    return { logoBottom: logo.bottom, lineTop: line.top, nameRight: name.right, logoLeft: logo.left };
  });
  check('le logo ne recouvre ni l’adresse, ni le nom', clear.lineTop >= clear.logoBottom - 1 && clear.nameRight <= clear.logoLeft + 1, clear);
  const bandSize = await frame.locator('.an-vb .an-vb-logo').first().evaluate(node => { const box = node.getBoundingClientRect(); return [box.width, box.height]; });
  check('grands : les logos du bandeau font 112 × 70', Math.abs(bandSize[0] - 112) <= 1 && Math.abs(bandSize[1] - 70) <= 1, bandSize);
  await shot(frame, '7-logos-grands');
}

// Le nombre de colonnes de la grille des cartes, mesuré sur les positions des cartes.
const columnsOf = frame => frame.evaluate(() => new Set([...document.querySelectorAll('.an-grid.is-vitrine > .an-vcard')].map(card => Math.round(card.getBoundingClientRect().left))).size);

// 7b. Cartes par ligne, dans un cadre large (à 700 px, la place ne donne que deux colonnes).
async function playColumns(run) {
  const { page } = run;
  say('--- 7b. cartes par ligne, dans un cadre de 1300 × 700 en « Cartes larges » ---');
  const row = ((await rowsOf(run, 'GFS_Directories')) || [])[0];
  const config = JSON.parse(row.Config);
  config.look.layout = 'wide';
  config.look.logos = false;
  const seen = {};
  for (const cols of [0, 1, 2, 3, 4]) {
    config.look.cols = cols;
    await patchRow(run, 'GFS_Directories', row.id, { Config: JSON.stringify(config) });
    await page.reload();
    run.frame = await gfsFrame(page);
    await fitPanel(page, run.frame, 1300, 700);
    await openAnnuaire(run.frame, page);
    await run.frame.locator('[data-fk="v:cards"]').click();
    await run.frame.locator('.an-vcard').first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(500);
    seen[cols] = await columnsOf(run.frame);
    if (cols === 2) await shot(run.frame, '7b-deux-par-ligne');
  }
  check('« Automatique » remplit la ligne (4 colonnes ou plus à 1300 px) ; 1, 2, 3 donnent exactement ce nombre ; 4 en donne au plus 4', seen[0] >= 4 && seen[1] === 1 && seen[2] === 2
    && seen[3] === 3 && seen[4] <= 4 && seen[4] >= 3, seen);
  await fitPanel(page, run.frame, 700, 400);
  await page.waitForTimeout(500);
  const narrow = await columnsOf(run.frame);
  config.look.layout = 'side';
  config.look.logos = true;
  config.look.cols = 0;
  await patchRow(run, 'GFS_Directories', row.id, { Config: JSON.stringify(config) });
  check('revenu à 700 × 400, « 4 cartes par ligne » n’écrase aucune carte : deux colonnes au plus, chacune d’au moins 250 px', narrow <= 2 && await run.frame.evaluate(() => [...document.querySelectorAll('.an-grid.is-vitrine > .an-vcard')]
    .every(card => card.getBoundingClientRect().width >= 249)), narrow);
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
  const names = await fresh.locator('.an-vb .an-vb-logo').evaluateAll(nodes => nodes.map(node => node.dataset.value));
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
  await playLogoFilter(run);
  await playSize(run);
  await playColumns(run);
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
