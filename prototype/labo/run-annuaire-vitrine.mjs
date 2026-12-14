// L'apparence « Vitrine » de l'annuaire (module Annuaire ; demande du porteur du 04/12, maquette validée, lot 1), DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle,
// `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier, en clair et en sombre, en français et en anglais. On mesure :
// 1. sans rien choisir, les cartes restent celles d'aujourd'hui (aucune `.an-vcard`, la grille n'a pas `is-vitrine`) ;
// 2. l'onglet « Apparence » : deux vignettes (« Classique » choisie), les trois cases grisées avec leur raison ; la Vitrine les dégrise ;
// 3. « Champs de la fiche » : les colonnes « Carte » et « Teinte » (la teinte grisée tant que le champ n'est pas sur la carte), la phrase et son bouton qui allument ce qui manque ;
// 4. « Enregistrer » ne réécrit que la ligne de l'annuaire (`GFS_Directories`) : `look`, `card` et `tint` y sont, rien d'autre ne bouge dans le document ;
// 5. les cartes Vitrine : liseré, une section par champ « Carte », pastilles ; la couleur de chaque section est une teinte de la charte ; un clic de souris sur une pastille filtre et
//    un deuxième défiltre ; le nom ouvre la fiche ; le clavier (↓ depuis la recherche, ← →, Tab dans la carte) ;
// 6. la lisibilité (4,5:1) des cartes et des deux onglets ;
// 8. (lot 3) la ligne libre à côté de l'e-mail : le champ se choisit dans la liste avec recherche, la carte l'écrit juste à côté de l'adresse (grisée, avec sa raison, sans la Vitrine) ;
// 7. (lot 2) « Cartes larges » (la hiérarchie s'efface, la fiche s'ouvre dans le volet de droite à côté des cartes, 14/12) et l'en-tête de la Vitrine (titre, sous-titre, slogan, nombre).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-vitrine.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-vitrine-${lang}-${scheme}`;

// L'annuaire d'avant : aucune apparence, trois champs en filtre et un champ de texte.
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

// 1. Sans rien choisir.
async function playBefore(run) {
  const { page, frame } = run;
  say('--- 1. sans rien choisir ---');
  await frame.locator('[data-fk="v:cards"]').click();
  await page.waitForTimeout(400);
  const grid = frame.locator('.an-list.an-grid');
  check('les cartes sont celles d’aujourd’hui : des `.an-pcard`, aucune Vitrine, la grille sans `is-vitrine`', (await frame.locator('.an-pcard').count()) > 0
    && (await frame.locator('.an-vcard').count()) === 0 && !(await grid.getAttribute('class')).includes('is-vitrine'), await grid.getAttribute('class'));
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
  const vignettes = setup.locator('button.an-look[data-fk^="ls:"]');
  check('deux vignettes de style : « Classique » choisie, « Vitrine » non', (await vignettes.count()) === 2 && (await setup.locator('[data-fk="ls:classic"]').getAttribute('aria-pressed')) === 'true'
    && (await setup.locator('[data-fk="ls:vitrine"]').getAttribute('aria-pressed')) === 'false', await vignettes.allInnerTexts());
  const keys = ['colors', 'ribbon', 'pills'];
  const disabled = await Promise.all(keys.map(key => setup.locator(`[data-fk="lo:${key}"]`).getAttribute('aria-disabled')));
  check('les trois cases sont là, grisées (jamais masquées), avec leur raison', disabled.every(value => value === 'true') && (await setup.locator('.an-obs').innerText()).includes(t('an.look.needVitrine')), disabled);
  check('la ligne à côté de l’e-mail est là aussi, grisée, avec sa raison (jamais masquée)', (await setup.locator('[data-fk="la:aside"]').getAttribute('aria-disabled')) === 'true'
    && (await setup.locator('.an-set-row', { has: frame.locator('[data-fk="la:aside"]') }).innerText()).includes(t('an.look.needVitrine')));
  await shot(frame, '2-apparence-classique');
  await setup.locator('[data-fk="lo:colors"]').click({ force: true });
  await page.waitForTimeout(200);
  check('une case grisée ne change rien au clic', (await setup.locator('[data-fk="lo:colors"]').getAttribute('aria-checked')) === 'false');
  await setup.locator('[data-fk="ls:vitrine"]').click();
  await page.waitForTimeout(300);
  check('« Vitrine » choisie : la vignette est cochée, les cases se dégrisent (couleur éteinte, liseré et pastille allumés)', (await setup.locator('[data-fk="ls:vitrine"]').getAttribute('aria-pressed')) === 'true'
    && (await setup.locator('[data-fk="lo:colors"]').getAttribute('aria-disabled')) === null && (await setup.locator('[data-fk="lo:colors"]').getAttribute('aria-checked')) === 'false'
    && (await setup.locator('[data-fk="lo:ribbon"]').getAttribute('aria-checked')) === 'true' && (await setup.locator('[data-fk="lo:pills"]').getAttribute('aria-checked')) === 'true');
  check('« Vitrine » dégrise aussi la ligne à côté de l’e-mail, qui dit « Aucune ligne »', (await setup.locator('[data-fk="la:aside"]').getAttribute('aria-disabled')) === null
    && (await setup.locator('[data-fk="la:aside"]').innerText()).includes(t('an.look.asideNone')));
  check('le focus reste sur la vignette choisie', await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk) === 'ls:vitrine');
  await shot(frame, '3-apparence-vitrine');
}

// 3. « Champs de la fiche ».
async function playFields(run) {
  const { page, frame } = run;
  say('--- 3. « Champs de la fiche » ---');
  const setup = frame.locator('.mod.an-set');
  await setup.locator('[data-fk="tab:fields"]').click();
  await page.waitForTimeout(300);
  check('« Champs de la fiche » tient dans la page de 700 × 400', await inside(frame, setup), await setup.boundingBox());
  check('chaque champ a sa case « Carte » et son bouton « Teinte » ; la teinte est grisée tant que le champ n’est pas sur la carte',
    (await setup.locator('[data-fk^="fcd:"]').count()) === 4 && (await setup.locator('[data-fk="ft:0"]').getAttribute('aria-disabled')) === 'true');
  check('les lignes e-mail et téléphone ont leur case « Carte » allumée et grisée (elles y sont toujours)', (await setup.locator('[data-fk="lk-k:email"]').getAttribute('aria-checked')) === 'true'
    && (await setup.locator('[data-fk="lk-k:email"]').getAttribute('aria-disabled')) === 'true');
  const need = setup.locator('[data-fk="fld-need"]');
  check('« une couleur par champ » éteinte : une phrase et son bouton disent comment voir les teintes', (await need.count()) === 1, await setup.locator('.an-fld-need').innerText());
  await setup.locator('[data-fk="fcd:0"]').click();
  await setup.locator('[data-fk="fcd:1"]').click();
  await setup.locator('[data-fk="fcd:2"]').click();
  await page.waitForTimeout(300);
  check('trois champs sur la carte : leurs trois teintes ne sont plus grisées', (await setup.locator('[data-fk="ft:0"]').getAttribute('aria-disabled')) === null
    && (await setup.locator('[data-fk="ft:2"]').getAttribute('aria-disabled')) === null && (await setup.locator('[data-fk="ft:3"]').getAttribute('aria-disabled')) === 'true');
  await need.click();
  await page.waitForTimeout(300);
  check('le bouton de la phrase allume « une couleur par champ » et la phrase disparaît', (await setup.locator('[data-fk="fld-need"]').count()) === 0
    && (await setup.locator('[data-fk="ft:0"]').getAttribute('class')).includes('is-idle') === false);
  check('la teinte « Auto » du premier champ est le bleu, du deuxième le violet, du troisième l’orange', await setup.locator('[data-fk^="ft:"]').evaluateAll(buttons => buttons.slice(0, 3).map(button => button.dataset.tint).join(',')) === 'blue,purple,orange');
  await setup.locator('.mod-body').evaluate(node => { node.scrollTop = 0; });
  const heads = await setup.locator('.an-frow.is-head > *').evaluateAll(nodes => nodes.filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.textContent));
  check('les en-têtes de colonnes (Colonne, Liste, Filtre, Carte, Teinte) tiennent dans leur colonne', heads.length === 0, heads);
  const names = await setup.locator('.an-frow .an-f-name').evaluateAll(nodes => nodes.filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.textContent));
  check('les noms des champs tiennent dans leur colonne (rien de coupé à 700 px)', names.length === 0, names);
  await shot(frame, '4-champs');
  await setup.locator('[data-fk="ft:0"]').click();
  const pick = frame.locator('.mod.pk');
  await pick.waitFor({ state: 'visible' });
  check('la liste de teintes (avec recherche) offre « Auto » et les sept teintes de la charte', (await pick.locator('.wk-item').count()) === 8, await pick.locator('.wk-item').allInnerTexts());
  check('la liste tient dans la page de 700 × 400', await inside(frame, pick), await pick.boundingBox());
  await shot(frame, '5-teintes');
  await pick.locator('[data-fk="pick-green"]').click();
  await pick.waitFor({ state: 'detached' });
  await page.waitForTimeout(300);
  check('le premier champ prend le vert, les autres gardent leur « Auto » (violet, orange)', await setup.locator('[data-fk^="ft:"]').evaluateAll(buttons => buttons.slice(0, 3).map(button => button.dataset.tint).join(',')) === 'green,blue,purple',
    await setup.locator('[data-fk^="ft:"]').evaluateAll(buttons => buttons.map(button => button.dataset.tint)));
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
  const fields = Object.fromEntries(config.fields.map(field => [field.col, field]));
  check('la définition dit l’apparence : style Vitrine, couleur par champ, liseré et pastille ; trois champs « Carte », une teinte choisie',
    config.look.style === 'vitrine' && config.look.colors === true && config.look.ribbon === true && config.look.pills === true
    && fields.Contrat.card === true && fields.Contrat.tint === 'green' && fields.Competences.card === true && !('tint' in fields.Competences) && fields.Teletravail.card === true
    && !('card' in fields.Service) && !('tint' in fields.Service), config);
  check('la définition garde ce qui y était (niveaux, filtres)', config.levels.length === 3 && fields.Contrat.filter === true && fields.Competences.filter === true, config.levels.length);
}

// 5. Les cartes.
async function playCards(run) {
  const { page, frame } = run;
  say('--- 5. les cartes Vitrine ---');
  await frame.locator('.an-vcard').first().waitFor({ timeout: 15000 });
  const grid = frame.locator('.an-list.an-grid.is-vitrine');
  check('la liste est la grille de la Vitrine', (await grid.count()) === 1 && (await frame.locator('.an-pcard').count()) === 0, await frame.locator('.an-list').getAttribute('class'));
  const cards = frame.locator('.an-vcard');
  const total = await cards.count();
  check('une carte par personne (18)', total === 18, total);
  const overlap = await cards.evaluateAll(nodes => nodes.slice(0, -1).filter((node, i) => node.getBoundingClientRect().bottom > nodes[i + 1].getBoundingClientRect().top + 0.5
    && node.getBoundingClientRect().left === nodes[i + 1].getBoundingClientRect().left).length);
  check('aucune carte ne recouvre la suivante', overlap === 0, overlap);
  const squashed = await cards.evaluateAll(nodes => nodes.filter(node => node.scrollHeight > node.clientHeight + 1 || node.getBoundingClientRect().height < 60).length);
  check('aucune carte n’est écrasée : chacune montre tout son contenu (la grille a une hauteur fixée, la carte garde sa hauteur de contenu)', squashed === 0, squashed);
  const card = cards.filter({ hasText: 'Camille Durand' });
  await card.scrollIntoViewIfNeeded();
  check('la carte a son liseré, son nom, son poste, son adresse et trois sections (Contrat, Compétences, Télétravail)', (await card.locator('.an-vc-rib').count()) === 1
    && (await card.locator('.an-pe-name').innerText()) === 'Camille Durand' && (await card.locator('.an-vc-post').count()) === 1 && (await card.locator('a.an-vc-line').count()) >= 1
    && (await card.locator('.an-vc-sec').count()) === 3, await card.innerText());
  check('chaque section a la teinte réglée : vert, bleu, violet (celle du champ, jamais une couleur en dur)', (await card.locator('.an-vc-sec').evaluateAll(nodes => nodes.map(node => node.dataset.tint).join(','))) === 'green,blue,purple');
  check('le liseré est un dégradé des trois teintes', (await card.evaluate(node => getComputedStyle(node.querySelector('.an-vc-rib')).backgroundImage)).includes('gradient'));
  const colors = await card.locator('.an-vc-pill').first().evaluate(node => { const style = getComputedStyle(node); return [style.backgroundColor, style.color]; });
  check('les pastilles ont un fond et un texte différents (4,5:1 au contrôle des couleurs plus bas)', colors[0] !== colors[1], colors);
  await shot(frame, '6-cartes');
  const inbox = await Promise.all([card.boundingBox(), (await frame.frameElement()).boundingBox()]);
  check('une carte entre dans la largeur de la page', inbox[0].x >= inbox[1].x - 1 && inbox[0].x + inbox[0].width <= inbox[1].x + inbox[1].width + 1, inbox);
  // le clic sur une pastille : filtre, deuxième clic : défiltre
  const count = () => frame.locator('.an-vcard').count();
  const pill = card.locator('button.an-vc-pill', { hasText: 'Titulaire' });
  check('une pastille d’un champ « Filtre » est un bouton', (await pill.count()) === 1 && (await pill.getAttribute('aria-pressed')) === 'false', await card.locator('.an-vc-pill').allInnerTexts());
  await pill.click();
  await page.waitForTimeout(500);
  const some = await count();
  check('un clic de souris sur la pastille filtre l’annuaire (moins de cartes, toutes « Titulaire »)', some > 0 && some < total
    && (await frame.locator('.an-vcard .an-vc-pill.is-active').count()) >= some, { total, some });
  check('la pastille du filtre choisi se montre enfoncée', (await frame.locator('.an-vcard').first().locator('button.an-vc-pill.is-active').first().getAttribute('aria-pressed')) === 'true');
  await shot(frame, '7-filtre');
  await frame.locator('.an-vcard').first().locator('button.an-vc-pill.is-active').first().click();
  await page.waitForTimeout(500);
  check('un deuxième clic défiltre : les 18 cartes reviennent', (await count()) === total, await count());
  // les filtres du bandeau suivent : le panneau des filtres dit le même choix
  // le nom ouvre la fiche
  await card.locator('.an-vc-open').click();
  await page.waitForTimeout(400);
  check('le nom ouvre la fiche de la personne (carte choisie)', (await frame.locator('.an-vcard.is-selected').count()) === 1 && (await frame.locator('.an-side').innerText()).includes('Camille Durand'));
}

// 5 bis. Le clavier.
async function playKeys(run) {
  const { page, frame } = run;
  say('--- 5 bis. le clavier ---');
  await frame.locator('.an-search input').click();
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(200);
  const isOpen = () => frame.evaluate(() => Boolean(document.activeElement && document.activeElement.classList.contains('an-vc-open')));
  check('↓ depuis la recherche va au nom de la première carte', await isOpen());
  const first = await frame.evaluate(() => document.activeElement.closest('.an-vcard').querySelector('.an-pe-name').textContent);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  const second = await frame.evaluate(() => document.activeElement.closest('.an-vcard') && document.activeElement.closest('.an-vcard').querySelector('.an-pe-name').textContent);
  check('→ passe à la carte suivante', Boolean(second) && second !== first, [first, second]);
  await page.keyboard.press('ArrowLeft');
  await page.waitForTimeout(150);
  check('← revient à la précédente', (await frame.evaluate(() => document.activeElement.closest('.an-vcard').querySelector('.an-pe-name').textContent)) === first);
  const stops = await frame.locator('.an-vcard [tabindex="0"]').evaluateAll(nodes => new Set(nodes.map(node => node.closest('.an-vcard').querySelector('.an-pe-name').textContent)).size);
  check('une seule carte garde le Tab (celle où est le clavier)', stops === 1, stops);
  await page.keyboard.press('Tab');
  await page.waitForTimeout(150);
  check('Tab va d’un bouton à l’autre dans la carte (le lien « Écrire », une pastille), sans sortir', await frame.evaluate(() => document.activeElement && Boolean(document.activeElement.closest('.an-vcard'))
    && !document.activeElement.classList.contains('an-vc-open')), await frame.evaluate(() => document.activeElement && document.activeElement.className));
  await frame.locator('.an-vcard').nth(0).locator('.an-vc-open').focus();
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  check('Entrée sur le nom ouvre la fiche', (await frame.locator('.an-vcard.is-selected').count()) === 1);
  await frame.locator('.an-search input').click();
  await page.keyboard.press('ArrowUp');
  await frame.locator('.an-vcard .an-vc-open').first().focus();
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(150);
  check('↑ sur la première carte rend la recherche', await frame.evaluate(() => document.activeElement && document.activeElement.closest('.an-search') !== null));
}

// 7. « Cartes larges » et l'en-tête (lot 2).
const HEAD = { title: 'Collectif Horizon', subtitle: 'Le réseau des acteurs du numérique responsable', slogan: '« Faire ensemble, c’est faire mieux »' };

async function playWide(run) {
  const { page, frame, rest } = run;
  say('--- 7. « Cartes larges » et l’en-tête ---');
  if (await frame.locator('.an-side').isVisible()) await frame.locator('.an-side-x').click(); // la fiche ouverte plus haut
  await page.waitForTimeout(300);
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await setup.locator('[data-fk="tab:look"]').click();
  await page.waitForTimeout(300);
  const tile = value => setup.locator(`[data-fk="ly:${value}"]`);
  check('deux vignettes de disposition : « Avec fiche » choisie, « Cartes larges » non', (await tile('side').getAttribute('aria-pressed')) === 'true'
    && (await tile('wide').getAttribute('aria-pressed')) === 'false', await setup.locator('.an-look-grid').nth(1).innerText());
  const field = key => setup.locator(`[data-fk="lt:${key}"]`);
  check('l’en-tête : trois textes libres et la case du nombre, actifs (le style Vitrine est choisi)', (await field('title').isEnabled()) && (await field('subtitle').isEnabled())
    && (await field('slogan').isEnabled()) && (await setup.locator('[data-fk="lo:count"]').getAttribute('aria-disabled')) === null);
  await tile('wide').click();
  await page.waitForTimeout(250);
  check('« Cartes larges » choisie : la vignette est cochée et le focus y reste', (await tile('wide').getAttribute('aria-pressed')) === 'true'
    && await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk) === 'ly:wide');
  for (const [key, text] of Object.entries(HEAD)) {
    await field(key).click();
    await page.keyboard.type(text);
  }
  await setup.locator('[data-fk="lo:count"]').click();
  await page.waitForTimeout(200);
  check('les trois textes tapés sont dans les champs, la pastille du nombre est allumée', (await field('title').inputValue()) === HEAD.title && (await field('slogan').inputValue()) === HEAD.slogan
    && (await setup.locator('[data-fk="lo:count"]').getAttribute('aria-checked')) === 'true');
  await field('slogan').scrollIntoViewIfNeeded();
  await shot(frame, '8-apparence-en-tete');
  const before = await snap(rest);
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  const after = await snap(rest);
  const config = JSON.parse(after.annuaires[0].Config);
  check('« Enregistrer » ne réécrit que la ligne de l’annuaire : disposition « wide », les trois textes, la pastille', others(before, after).length === 0 && config.look.layout === 'wide'
    && config.look.title === HEAD.title && config.look.subtitle === HEAD.subtitle && config.look.slogan === HEAD.slogan && config.look.count === true, config.look);
  await frame.locator('.an-vcard').first().waitFor({ timeout: 15000 });
  const body = frame.locator('.an-body');
  check('la fenêtre est en « Cartes larges » : la hiérarchie n’est plus là, le volet du milieu a toute la largeur', (await body.getAttribute('data-layout')) === 'wide'
    && (await frame.locator('.an-tree').evaluate(node => getComputedStyle(node).display)) === 'none'
    && Math.abs((await frame.locator('.an-main').boundingBox()).width - ((await body.boundingBox()).width - 20)) <= 2, await body.getAttribute('data-layout'));
  const head = frame.locator('.an-vh');
  check('l’en-tête : le titre, le sous-titre, le slogan et le nombre de personnes en pastille', (await head.count()) === 1 && (await head.locator('.an-vh-title').innerText()) === HEAD.title
    && (await head.locator('.an-vh-sub').innerText()) === HEAD.subtitle && (await head.locator('.an-vh-slogan').innerText()) === HEAD.slogan
    && (await head.locator('.an-vh-count').innerText()) === t('an.count', { n: 18 }), await head.innerText());
  const box = await head.boundingBox();
  check('cadre de 400 px : l’en-tête tient sur une ligne (rien n’est retiré, rien ne déborde)', box.height <= 44 && await head.evaluate(node => node.scrollWidth <= node.clientWidth + 1), box);
  const overlaps = await head.evaluate(node => {
    const parts = ['.an-vh-title', '.an-vh-count', '.an-vh-sub', '.an-vh-slogan'].map(sel => node.querySelector(sel)).filter(Boolean).map(each => each.getBoundingClientRect());
    return parts.slice(1).filter((box, i) => parts[i].right > box.left + 1).length;
  });
  check('cadre de 400 px : le titre, la pastille, le sous-titre et le slogan se suivent sans se recouvrir', overlaps === 0, overlaps);
  await shot(frame, '9-cartes-larges');
  const list = frame.locator('.an-list');
  await list.evaluate(node => { node.scrollTop = 0; });
  await list.evaluate(node => { node.scrollTop = 220; });
  const scrolled = await list.evaluate(node => node.scrollTop);
  check('l’en-tête défile avec les cartes (il ne prend pas de place à demeure)', scrolled > 100 && (await head.boundingBox()).y + (await head.boundingBox()).height < (await list.boundingBox()).y + 4, scrolled);
  const open = frame.locator('.an-vcard').nth(6).locator('.an-vc-open');
  await open.scrollIntoViewIfNeeded();
  const keep = await list.evaluate(node => node.scrollTop);
  await open.click();
  await page.waitForTimeout(400);
  const side = frame.locator('.an-side');
  const mainBox = await frame.locator('.an-main').boundingBox();
  const sideBox = await side.boundingBox();
  check('le nom ouvre la fiche dans le volet de droite, à côté des cartes : les cartes restent visibles, la fiche est à leur droite, sans recouvrement',
    (await side.isVisible()) && (await frame.locator('.an-main').evaluate(node => getComputedStyle(node).visibility)) === 'visible'
    && sideBox.x >= mainBox.x + mainBox.width - 1 && sideBox.width >= 190 && sideBox.width <= 390 && mainBox.width >= 240
    && await inside(frame, side) && await inside(frame, frame.locator('.an-main')), { mainBox, sideBox });
  check('en « Cartes larges », la fiche ouverte laisse au moins une carte entière à côté d’elle', (await frame.locator('.an-vcard').first().boundingBox()).width >= 240
    && (await frame.locator('.an-vcard').first().boundingBox()).x + 240 <= sideBox.x + 1);
  await shot(frame, '10-fiche-large');
  await side.locator('.an-side-x').click();
  await page.waitForTimeout(400);
  const wide = await frame.locator('.an-main').boundingBox();
  check('« Fermer la fiche » rend toute la largeur aux cartes, au même endroit, et le clavier revient sur le nom de la carte', wide.width >= mainBox.width + 150
    && Math.abs((await list.evaluate(node => node.scrollTop)) - keep) <= 2 && await frame.evaluate(() => Boolean(document.activeElement && document.activeElement.classList.contains('an-vc-open'))),
    [keep, await list.evaluate(node => node.scrollTop), wide, mainBox]);
  await frame.locator('[data-fk="v:list"]').click();
  await page.waitForTimeout(400);
  check('en vue Liste, la disposition large vaut aussi (pas de hiérarchie) mais l’en-tête reste aux cartes', (await frame.locator('.an-person').count()) > 0
    && (await frame.locator('.an-tree').evaluate(node => getComputedStyle(node).display)) === 'none' && (await frame.locator('.an-vh').count()) === 0);
  await frame.locator('[data-fk="v:cards"]').click();
  await page.waitForTimeout(400);
  const text = await contrastAudit(frame, '.an-list');
  check('l’en-tête (titre, sous-titre, slogan, pastille) et les cartes se lisent (4,5:1)', text.failures.length === 0, text.failures.slice(0, 4));
}

// 8. La ligne libre à côté de l'e-mail.
async function playAside(run) {
  const { page, frame, rest } = run;
  say('--- 8. la ligne à côté de l’e-mail ---');
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  await setup.locator('[data-fk="tab:look"]').click();
  await page.waitForTimeout(300);
  const button = setup.locator('[data-fk="la:aside"]');
  await button.scrollIntoViewIfNeeded();
  await button.click();
  const pick = frame.locator('.mod.pk');
  await pick.waitFor({ state: 'visible' });
  check('la liste (avec recherche) offre « Aucune ligne » puis les quatre champs de l’annuaire', (await pick.locator('.wk-item').count()) === 5
    && (await pick.locator('.wk-item').first().innerText()).includes(t('an.look.asideNone')), await pick.locator('.wk-item').allInnerTexts());
  check('la liste tient dans la page de 700 × 400', await inside(frame, pick), await pick.boundingBox());
  await shot(frame, '11-ligne-liste');
  await pick.locator('[data-fk="pick-Service"]').click();
  await pick.waitFor({ state: 'detached' });
  await page.waitForTimeout(300);
  check('le choix est écrit sur le bouton, et le clavier y revient', (await button.innerText()).includes('Service') && (await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk)) === 'la:aside');
  await shot(frame, '12-ligne-choisie');
  await setup.locator('[data-fk="set-save"]').click();
  await setup.waitFor({ state: 'detached', timeout: 15000 });
  await page.waitForTimeout(1200);
  const config = JSON.parse((await rest.rows('GFS_Directories'))[0].Config);
  check('la définition dit `look.aside` = « Service »', config.look.aside === 'Service', config.look);
  await frame.locator('.an-vcard').first().waitFor({ timeout: 15000 });
  const cards = await frame.locator('.an-vcard').evaluateAll(list => list.map(card => ({ name: card.querySelector('.an-pe-name').textContent, aside: card.querySelector('.an-vc-aside')
    ? card.querySelector('.an-vc-aside').textContent : null })));
  const withLine = cards.filter(card => card.aside);
  check('seules les personnes qui ont un service ont la ligne (« Service : Budget »)', withLine.length > 0 && withLine.length < cards.length && withLine.every(card => card.aside === 'Service : Budget'), withLine);
  const place = await frame.locator('.an-vcard', { has: frame.locator('.an-vc-aside') }).first().evaluate(card => {
    const mail = card.querySelector('.an-vc-contact a[href^="mailto"]').getBoundingClientRect();
    const aside = card.querySelector('.an-vc-aside').getBoundingClientRect();
    const box = card.getBoundingClientRect();
    return { next: aside.left >= mail.right - 1 || aside.top >= mail.bottom - 1, inside: aside.right <= box.right + 1 && aside.left >= box.left - 1,
      muted: getComputedStyle(card.querySelector('.an-vc-aside')).color !== getComputedStyle(card.querySelector('.an-vc-contact a')).color, link: card.querySelector('.an-vc-aside').tagName };
  });
  check('la ligne est à côté de l’adresse (à droite, ou dessous quand la carte est étroite), dans la carte, en texte discret et sans lien', place.next && place.inside && place.muted && place.link === 'SPAN', place);
  await frame.locator('.an-vcard', { has: frame.locator('.an-vc-aside') }).first().scrollIntoViewIfNeeded();
  await shot(frame, '13-ligne-carte');
}

// 6. La lisibilité.
async function playContrast(run) {
  const { page, frame } = run;
  say('--- 6. la lisibilité ---');
  const grid = await contrastAudit(frame, '.an-list');
  check('les textes des cartes Vitrine se lisent (4,5:1), liseré, pastilles et liens compris', grid.failures.length === 0, grid.failures.slice(0, 4));
  await frame.locator('[data-fk="configure"]').click();
  const setup = frame.locator('.mod.an-set');
  await setup.waitFor({ state: 'visible' });
  for (const [tab, what] of [['look', '« Apparence »'], ['fields', '« Champs de la fiche »']]) {
    await setup.locator(`[data-fk="tab:${tab}"]`).click();
    await page.waitForTimeout(250);
    const low = await contrastAudit(frame, '.mod.an-set');
    check(`les textes de ${what} se lisent (4,5:1)`, low.failures.length === 0, low.failures.slice(0, 4));
  }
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
  await playFields(run);
  await playSave(run);
  await playCards(run);
  await playKeys(run);
  await playWide(run);
  await playAside(run);
  await playContrast(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
