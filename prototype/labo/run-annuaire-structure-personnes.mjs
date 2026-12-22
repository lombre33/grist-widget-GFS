// La fiche d'une structure montre ses personnes d'emblée (module Annuaire, retour du porteur du 22/12 : « le bouton "Voir les personnes" n'a pas de sens, les afficher par défaut »)
// et le volet de droite suit la largeur du cadre (« un peu plus large pour faciliter la lecture »), DEPUIS L'ÉCRAN, dans un VRAI Grist (grist-static, Chromium), à 700 × 400 puis
// à 1 400 × 700, à la vraie souris. Le document est celui de `jeu-annuaire.mjs` ; l'annuaire est créé par le magasin. On mesure :
// 1. la fiche de « Pôle Ressources » (un clic sur sa carte de l'organigramme) liste ses personnes, autant que son nombre, et n'a plus de bouton « Voir les personnes » ;
// 2. un clic sur une ligne ouvre la fiche de la personne, en haut du volet ; « Fermer la fiche » rend l'organigramme ;
// 3. à 700 px le volet de droite ne dépasse pas 250 px ; à 1 400 px il en mesure 300 à 360 et la liste du milieu garde sa place ;
// 4. rien dans la console.
//   REPO_DIR="$(realpath ../..)" node lab-server.mjs & REPO_DIR="$(realpath ../..)" node run-annuaire-structure-personnes.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { closeModules } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `annuaire-structure-personnes-${lang}-${scheme}`;
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', lead: 'Chef', manager: 'Responsable', relations: [], columns: ['email'],
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true, list: true }],
};
const lab = await startLab({ lang, colorScheme: scheme });
const { page } = lab;
const problems = [];
page.on('console', m => { if ((m.type() === 'warning' || m.type() === 'error') && /^GFS|Refused|CSP|Content Security/.test(m.text())) problems.push(m.text()); });
page.on('pageerror', error => problems.push(error.message));
await lab.fitPanel(undefined, 700, 400);
const frame = lab.frame;
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await closeModules(page, frame);
await seedAnnuaire(frame);
await frame.evaluate(async config => {
  const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
  const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
  await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
}, CONFIG);
const win = frame.locator('.mod.an');
const side = win.locator('.an-side');
const openAnnuaire = async () => {
  await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await win.waitFor({ state: 'visible' });
  await page.waitForTimeout(1800);
};
await openAnnuaire(); // la première ouverture relit la liste des annuaires : on mesure à partir de la seconde
await page.keyboard.press('Escape');
await win.waitFor({ state: 'detached' }).catch(() => {});
await page.waitForTimeout(400);
await openAnnuaire();
await win.locator('[data-fk="v:org"]').click();
await page.waitForTimeout(600);
await win.locator('[data-fk="org-fit"]').click();
await win.locator('.an-oc:not(.is-person)', { hasText: 'Pôle Ressources' }).first().click();
await side.waitFor({ state: 'visible' });
await page.waitForTimeout(300);

// 1. La liste des personnes de la structure.
const count = Number.parseInt(await side.locator('.an-fiche-levels .an-pill').first().innerText(), 10);
const rows = await side.locator('.an-node-people .an-person .an-pe-name').allInnerTexts();
check('la fiche d\'une structure liste ses personnes, autant que son nombre', count > 1 && rows.length === count, { count, rows });
check('plus de bouton « Voir les personnes »', (await side.locator('[data-act="node-list"]').count()) === 0 && !/Voir les personnes|See the people/.test(await side.innerText()), await side.innerText());
const narrow = (await side.boundingBox()).width;
check('à 700 px le volet de droite ne dépasse pas 250 px', narrow <= 251, narrow);

// 2. Un clic sur une ligne ouvre la fiche de la personne, en haut du volet ; « Fermer la fiche » rend l'organigramme.
const last = side.locator('.an-node-people .an-person').last();
await last.scrollIntoViewIfNeeded();
await last.click();
await page.waitForTimeout(300);
check('un clic sur la dernière ligne ouvre la fiche de cette personne', (await side.locator('.an-fiche-card h3').innerText()) === rows.at(-1), await side.locator('.an-fiche-card h3').innerText());
check('la fiche s\'ouvre en haut du volet', (await side.evaluate(node => node.scrollTop)) === 0, await side.evaluate(node => node.scrollTop));
await side.locator('.an-side-x').click();
await page.waitForTimeout(300);
check('« Fermer la fiche » rend l\'organigramme', (await side.isHidden()) && (await win.locator('.an-org').isVisible()));

// 3. Un grand cadre : le volet s'élargit, la liste du milieu garde sa place.
await lab.fitPanel(undefined, 1400, 700);
await page.waitForTimeout(500);
await win.locator('.an-oc:not(.is-person)', { hasText: 'Pôle Ressources' }).first().click();
await side.waitFor({ state: 'visible' });
await page.waitForTimeout(300);
const wide = (await side.boundingBox()).width;
const main = (await win.locator('.an-main').boundingBox()).width;
check('à 1 400 px le volet de droite mesure 300 à 360 px, le milieu garde 600 px au moins', wide >= 300 && wide <= 361 && main >= 600, { wide, main });
check('la liste de la fiche tient dans le volet élargi', (await side.evaluate(node => node.scrollWidth - node.clientWidth)) <= 1);

check('aucun avertissement ni erreur de GFS ou de politique de sécurité', problems.length === 0, problems);
say('fin :', run);
await lab.browser.close();
