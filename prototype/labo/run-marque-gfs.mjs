// La marque blanche de GFS (décision du porteur, 04/12 : « tout disparaît, sauf la licence, rien n'est mis à la place »), dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris
// (Playwright : événements du pointeur du navigateur, jamais dispatchEvent). LAB_LANG=fr|en, LAB_SCHEME=light|dark. Avec `?marque=0` dans l'adresse du widget :
//   1. chaque écran de GFS (l'explorateur, le menu « Réglages », « À propos », la fenêtre « Thème », « Apps et extensions », le menu « Nouveau » avec ses lignes grisées) est lu en entier : le
//      texte affiché, les `title`, `aria-label`, `placeholder` et `alt`, le titre de la page : ni « Grist Factory », ni « grist-factory », ni le sigle « GFS » nulle part ;
//   2. « À propos » : la version et la licence, ni auteur, ni site, ni phrase ; la fenêtre tient dans 700 × 400 ; Échap la ferme ;
//   3. la fenêtre « Thème » : la première ambiance est « Par défaut » (et plus « Grist Factory ») ; le bouton de retour dit « thème par défaut » ;
//   4. une app ouverte par GFS (Automation+) reçoit `marque=0` dans l'adresse de son cadre isolé ;
//   et la passe témoin, sans le paramètre : les mêmes écrans disent « Grist Factory » (la mesure sait le voir), l'adresse du cadre de l'app n'a pas `marque`.
//   REPO_DIR="$(realpath ../..)" node lab-server.mjs &   puis   REPO_DIR="$(realpath ../..)" node run-marque-gfs.mjs
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { ROW, openSettings, clickSettingsRow, openThemeWindow, settingsRows } from './reglages-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
// La marque : « Grist Factory », l'adresse du site, et le sigle « GFS » (hors identifiants comme GFS_Files) : plus aucun ne se voit avec `marque=0` (le nom de GFS devient « Explorateur+ »).
const BRAND = /Grist Factory|grist-factory|\bGFS\b(?![_\w])/;
const WORDS = {
  fr: { about: 'À propos', version: /^Version : /, license: /^Licence : GNU GPL v3\.0$/, first: 'Par défaut', reset: 'Revenir au thème par défaut', settings: 'Réglages', newMenu: 'Nouveau' },
  en: { about: 'About', version: /^Version: /, license: /^License: GNU GPL v3\.0$/, first: 'Default', reset: 'Back to the default theme', settings: 'Settings', newMenu: 'New' },
}[lang];

// Tout ce qu'un écran de GFS dit : le texte affiché, les attributs lus par les lecteurs d'écran et les info-bulles, le titre de la page.
const everything = frame => frame.evaluate(() => {
  const found = [document.title, document.body.innerText];
  for (const node of document.querySelectorAll('[title], [aria-label], [placeholder], [alt]')) {
    for (const name of ['title', 'aria-label', 'placeholder', 'alt']) if (node.getAttribute(name)) found.push(`${name}=${node.getAttribute(name)}`);
  }
  return found.join('\n');
});
const brands = async frame => ((await everything(frame)).match(new RegExp(BRAND.source, 'g')) || []).length;
const fits = async (frame, selector) => frame.evaluate(selector => {
  const box = document.querySelector(selector).getBoundingClientRect();
  return box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
}, selector);

async function pass(white) {
  const label = white ? 'marque=0' : 'témoin, sans le paramètre';
  const lab = await startLab({ query: white ? 'marque=0' : '', live: false, lang, colorScheme: scheme });
  const frame = lab.frame;
  try {
    say(`--- ${label} (${lang}, ${scheme}) ---`);
    await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
    // 1a. « Apps et extensions » : la première fenêtre que GFS ouvre.
    const apps = await brands(frame);
    check(white ? 'la fenêtre « Apps et extensions » : aucune marque' : 'témoin : la fenêtre « Apps et extensions » dit déjà « Grist Factory » dans ses info-bulles ou non (compté, sans verdict)', white ? apps === 0 : true, apps);
    await lab.page.keyboard.press('Escape');
    await lab.page.waitForTimeout(600);
    const title = await frame.evaluate(() => document.title);
    check(white ? `le titre de la page : « ${title} », sans marque` : `témoin : le titre de la page dit « ${title} »`, white ? !BRAND.test(title) && title.length > 0 : /Grist Factory/.test(title), title);
    const dock = await frame.evaluate(() => [...document.querySelectorAll('[aria-label]')].map(node => node.getAttribute('aria-label')).join('|'));
    check(white ? 'les noms accessibles de la barre : sans marque' : 'témoin : les noms accessibles de la barre disent « Grist Factory Suite »', white ? !BRAND.test(dock) : BRAND.test(dock), dock);
    // 1b. l'explorateur, 700 × 400.
    await lab.fitPanel(frame, 700, 400);
    const explorer = await brands(frame);
    check(white ? 'l\'explorateur : aucune marque' : 'témoin : l\'explorateur nomme déjà la marque dans ses info-bulles', white ? explorer === 0 : explorer >= 1, explorer);
    // 1c. le menu « Nouveau » (lignes grisées des apps pas installées : « Demande l'app … »).
    await frame.getByRole('button', { name: new RegExp(`^\\s*${WORDS.newMenu}`) }).first().click();
    await frame.locator('.menu').first().waitFor();
    const locked = await frame.locator('.menu [aria-disabled="true"]').evaluateAll(nodes => nodes.map(node => `${node.textContent}|${node.getAttribute('title') || ''}`).join('\n'));
    const newMenu = await brands(frame);
    say(`  lignes grisées du menu « Nouveau » : ${locked.split('\n').length}, marque comptée : ${newMenu}`);
    check(white ? 'le menu « Nouveau » et ses lignes grisées : aucune marque' : 'témoin : une ligne grisée du menu « Nouveau » dit « (Grist Factory Suite) »', white ? newMenu === 0 : BRAND.test(locked), locked.slice(0, 200));
    await lab.page.keyboard.press('Escape');
    await frame.locator('.menu').first().waitFor({ state: 'detached' }).catch(() => {});
    // 1d. le menu « Réglages » : le nom du bouton et les lignes.
    await openSettings(frame);
    const settingsButton = await frame.locator('.ex-title-row .tb:not(.tb-bell)[aria-haspopup="menu"]').getAttribute('aria-label');
    check(white ? `le bouton des réglages s'appelle « ${settingsButton} »` : `témoin : le bouton des réglages s'appelle « ${settingsButton} »`, white ? settingsButton === WORDS.settings : BRAND.test(settingsButton), settingsButton);
    check(white ? 'le menu « Réglages » : aucune marque' : 'témoin : le menu « Réglages » nomme la marque', white ? (await brands(frame)) === 0 : (await brands(frame)) >= 1);
    await lab.page.keyboard.press('Escape');
    await frame.locator('.menu').first().waitFor({ state: 'detached' }).catch(() => {});
    // 2. « À propos ».
    await clickSettingsRow(frame, ROW.about);
    await frame.locator('.mod.ask').waitFor();
    const aboutTitle = await frame.locator('#ask-title').textContent();
    const items = await frame.locator('.ask-items li').allTextContents();
    const paragraphs = await frame.locator('.ask-body p').count();
    say(`  « À propos » : ${aboutTitle} | ${items.join(' | ')} | ${paragraphs} paragraphe(s)`);
    if (white) {
      check(`« À propos » : le titre est « ${WORDS.about} »`, aboutTitle === WORDS.about, aboutTitle);
      check('« À propos » : la version et la licence, rien d\'autre', items.length === 2 && WORDS.version.test(items[0]) && WORDS.license.test(items[1]), items);
      check('« À propos » : aucune phrase d\'introduction (ni paragraphe vide), aucun `aria-describedby` vers rien', paragraphs === 0 && (await frame.locator('.mod.ask').getAttribute('aria-describedby')) === null);
      check('« À propos » : aucune marque dans la fenêtre', (await brands(frame)) === 0);
    } else {
      check('témoin : « À propos de Grist Factory Suite », l\'auteur, le site, la phrase', /Grist Factory Suite/.test(aboutTitle) && items.length === 4 && paragraphs === 1, [aboutTitle, items]);
    }
    check('« À propos » tient dans 700 × 400', await fits(frame, '.mod.ask'));
    await lab.shotPanel(`marque-gfs-${white ? 'blanche' : 'temoin'}-${lang}-${scheme}`, 'a-propos', frame);
    await lab.page.keyboard.press('Escape');
    await frame.locator('.mod.ask').waitFor({ state: 'detached' });
    // 3. la fenêtre « Thème ».
    await openThemeWindow(frame);
    const names = await frame.locator('.th-win .amb .amb-name').allTextContents();
    const reset = await frame.locator('.th-win [data-fk="reset"]').textContent();
    say(`  « Thème » : ${names.join(' | ')} ; retour : ${reset.trim()}`);
    check(white ? `la fenêtre « Thème » : la première ambiance est « ${WORDS.first} », le retour dit « ${WORDS.reset} »` : 'témoin : la première ambiance s\'appelle « Grist Factory »',
      white ? names[0] === WORDS.first && reset.trim() === WORDS.reset : names[0] === 'Grist Factory' && /Grist Factory/.test(reset), [names[0], reset]);
    check(white ? 'la fenêtre « Thème » : aucune marque' : 'témoin : la fenêtre « Thème » nomme la marque', white ? (await brands(frame)) === 0 : (await brands(frame)) >= 1);
    check('la fenêtre « Thème » tient dans 700 × 400', await fits(frame, '.th-win'));
    await lab.shotPanel(`marque-gfs-${white ? 'blanche' : 'temoin'}-${lang}-${scheme}`, 'theme', frame);
    await frame.locator('.th-win [data-fk="close"]').click();
    await frame.locator('.th-win').waitFor({ state: 'detached' });
    // 3 bis. « Sécurité », onglet « Bibliothèques » : la fenêtre qui nomme le plus GFS (une quarantaine de phrases) : le nom vient du kit, « Explorateur+ » avec la marque blanche.
    await openSettings(frame);
    await clickSettingsRow(frame, ROW.security);
    await frame.locator('.dp').waitFor();
    await frame.locator('[data-fk="dep-view-tab-libs"]').click();
    await lab.page.waitForTimeout(400);
    const dependencies = await everything(frame);
    const host = lang === 'en' ? 'Explorer+' : 'Explorateur+';
    check(white ? `la fenêtre « Sécurité » : aucune marque, et GFS s'y appelle « ${host} »` : 'témoin : la fenêtre « Sécurité » dit « GFS »',
      white ? (await brands(frame)) === 0 && dependencies.includes(host) : /\bGFS\b/.test(dependencies));
    check('la fenêtre « Sécurité » tient dans 700 × 400', await fits(frame, '.dp'));
    await lab.shotPanel(`marque-gfs-${white ? 'blanche' : 'temoin'}-${lang}-${scheme}`, 'dependances', frame);
    await frame.locator('[data-fk="dep-close"]').click();
    await frame.locator('.dp').waitFor({ state: 'hidden' });
    // 4. une app ouverte par GFS.
    const app = await lab.openApp('automation', /automation/);
    const search = await app.evaluate(() => location.search);
    const marque = new URLSearchParams(search).get('marque');
    say(`  adresse du cadre de l'app : ${search}`);
    check(white ? 'Automation+ ouverte par GFS reçoit marque=0 dans l\'adresse de son cadre' : 'témoin : l\'adresse du cadre de l\'app n\'a pas « marque »', white ? marque === '0' : marque === null, search);
    check('le cadre de l\'app reste isolé (sans allow-same-origin)', !/allow-same-origin/.test(await (await app.frameElement()).getAttribute('sandbox')));
  } finally {
    await lab.browser.close();
  }
}

await pass(true);
if (lang === 'fr' && scheme === 'light') await pass(false);
