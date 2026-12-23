// Les tailles et les formes communes (23/12, changement 7 de l'audit de l'interface ; css/controls.css, contrats 6.4 « Les tailles »), dans un vrai Grist : le tour des écrans et des fenêtres de GFS à 700 × 400, à la
// vraie souris, et sur chacun la même mesure (lab-formes.mjs) : trois tailles de bouton, trois largeurs de fenêtre, une seule forme d'onglet, un seul style de titre de section, une rangée = une hauteur, rien qui se
// clique sous 24 px, aucun texte coupé. Puis l'accessibilité renforcée : les mêmes boutons à 36 px.
// Usage (serveur Grist sur 8484) : LAB_PAGE_PORT=8941 REPO_DIR=/chemin/du/depot node run-tailles.mjs [LAB_LANG=en] [LAB_SCHEME=dark] [LAB_RELEVE=/tmp/formes.json]
// Tout le tour prend trois minutes ; LAB_TOUR=fichiers (ou modules, annuaire, guide, partages) n'en joue qu'une partie : quatre parties en même temps, chacune sur son port, prennent une minute.
import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, openRowMenu, closeModules, importPdf, pdfFile, waitForNames } from './lab-pdf.mjs';
import { showFiche, openLine } from './lab-gestes.mjs';
import { activateSharing } from './lab-dossier-moi.mjs';
import { seedFiles } from './seed.mjs';
import { ROW, clickSettingsRow } from './reglages-gestes.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { shapesOf } from './lab-formes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const SCREENS = { fichiers: 19, modules: 12, annuaire: 17, guide: 6, partages: 6 }; // le nombre d'écrans que chaque partie atteint au moins
const parts = (process.env.LAB_TOUR || Object.keys(SCREENS).join(',')).split(',');
const ANNUAIRE = { v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', lead: 'Chef', manager: 'Responsable', columns: ['email'], relations: [],
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }],
  fields: [{ col: 'Contrat', filter: true, list: true }, { col: 'Competences', filter: true }] };

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const context = await newContext(browser, server, { colorScheme: scheme });
const run = await openGfs(context, { lang });
const { page } = run;
let { frame } = run; // activer le partage recharge la page de Grist : le cadre change

// ---------- le tour ----------

const seen = {};
const missed = [];
const settle = (ms = 350) => page.waitForTimeout(ms);
const mod = () => frame.locator('.mod');
const RAIL = ['files', 'apps', 'annuaire', 'guide', 'atelier', 'console'];
const rail = key => frame.locator('.ex-rail .tb').nth(RAIL.indexOf(key));
async function screen(name) {
  await page.mouse.move(6, 6);
  await settle();
  seen[name] = await shapesOf(frame);
  const file = `${parts.length === 1 ? parts[0] : 'tout'}-${String(Object.keys(seen).length).padStart(2, '0')}-${name.normalize('NFD').replace(/[^a-z0-9]+/gi, '-').slice(0, 30)}`;
  await page.screenshot({ path: new URL(`shots/tailles-${lang}-${scheme}-${file}.png`, import.meta.url).pathname, clip: { x: 992, y: 102, width: 700, height: 400 } });
}
// Un écran qu'on n'atteint pas est un échec dit à la fin ; le tour continue.
async function step(name, visit) {
  try { await visit(); } catch (error) {
    missed.push(`${name} : ${String(error.message).split('\n')[0].slice(0, 160)}`);
    for (let i = 0; i < 2; i += 1) { await page.keyboard.press('Escape'); await settle(300); }
  }
}
const escape = async (left = 0) => { await page.keyboard.press('Escape'); await mod().nth(left).waitFor({ state: 'detached', timeout: 6000 }); };
const settings = async row => { await clickSettingsRow(frame, row); await mod().first().waitFor(); };
const menuItem = key => frame.locator('.menu .menu-item', { hasText: t(key) }).first();
const rowMenu = async (key, file = 'Quittance de loyer') => { await openRowMenu(frame, file); await menuItem(key).click(); await mod().first().waitFor({ timeout: 15000 }); };
const fromNew = async key => { await frame.locator('.ex-nav-row .btn.primary').click(); if (key === 'rp.menu') await openLine(frame, 'annuaire'); await menuItem(key).click(); await mod().first().waitFor({ timeout: 15000 }); };
const eachTab = async (name, scope = '.mod') => {
  const tabs = frame.locator(`${scope} [role="tab"]`);
  await tabs.first().waitFor({ timeout: 20000 });
  for (let at = 0; at < await tabs.count(); at += 1) { await tabs.nth(at).click(); await screen(`${name} ${at + 1}`); }
};
const reload = async () => { await frame.evaluate(() => location.reload()); await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready', null, { timeout: 60000 }); await settle(1200); };

async function filesTour() {
  await step('explorateur', async () => { await screen('explorateur'); await frame.locator('.ls-row:not(.folder)').first().click(); await screen('fichier choisi'); });
  await step('corbeille', async () => { await frame.locator('.tr-row[data-view="trash"]').first().click(); await screen('corbeille'); await frame.locator('.tr-row[data-path=""]').first().click(); });
  await step('thème', async () => { await settings(ROW.theme); await screen('thème'); await escape(); });
  await step('partages', async () => { await settings(ROW.manage); await screen('partages pas activés'); await escape(); });
  await step('sécurité', async () => { await settings(ROW.security); await eachTab('sécurité'); await escape(); });
  await step('index des noms', async () => { await settings(ROW.index); await screen('index des noms'); await escape(); });
  await step('adresses', async () => { await settings(ROW.addresses); await screen('adresses à autoriser'); await escape(); });
  await step('poids', async () => { await frame.locator('#ex-total').click(); await mod().first().waitFor(); await screen('poids'); await escape(); });
  for (const [name, key] of [['partager', 'share.menu'], ['renommer', 'ex.rename'], ['déplacer', 'ex.move']]) await step(name, async () => { await rowMenu(key); await screen(name); await escape(); });
  await step('modèle', async () => { await fromNew('ex.templates'); await screen('modèle'); await escape(); });
  await step('nouveau dossier', async () => { await fromNew('ex.newFolder'); await screen('nouveau dossier'); await escape(); });
  await step('répertoire', async () => { await fromNew('rp.menu'); await screen('répertoire'); await frame.locator('.mod.rp-wiz [data-fk="wz-advanced"]').click(); await screen('champs du répertoire'); await escape(); });
}

async function modulesTour() {
  await step('apps', async () => {
    await rail('apps').click(); await mod().first().waitFor(); await screen('apps'); await showFiche(frame, 'publipostage'); await screen('fiche');
    await frame.locator('.fp-ext').first().scrollIntoViewIfNeeded(); await screen('fiche, extensions'); await closeModules(page, frame);
  });
  await step('console', async () => {
    await rail('console').click(); await frame.locator('.mod.cs').waitFor({ timeout: 20000 });
    for (let at = 0; at < 3; at += 1) { await frame.locator('.mod.cs .cs-seg-b').nth(at).click(); await screen(`console ${at + 1}`); }
    await escape();
  });
  await step('atelier vide', async () => { await rail('atelier').click(); await frame.locator('.mod.at [data-fk="at-from-doc"]').waitFor({ timeout: 30000 }); await screen('atelier vide'); await escape(); });
  await step('atelier', async () => {
    await importPdf(page, frame, pdfFile('Rapport.pdf', 3, 'Rapport').file);
    await frame.locator('[data-fk="ask-yes"]').click();
    await waitForNames(frame, ['Contrat de prestation', 'Quittance de loyer', 'Rapport.pdf', 'Support de séance']);
    await openRowMenu(frame, 'Rapport.pdf'); await menuItem('at.menu').click();
    await frame.locator('.mod.at .at-page').first().waitFor({ timeout: 30000 }); await settle(1200); await screen('atelier');
    for (const key of ['decor', 'edit', 'retext', 'compress']) await step(`atelier ${key}`, async () => {
      if (key !== 'compress') await frame.locator('.at-page').first().click();
      await frame.locator(`.mod.at [data-fk="at-${key}"]`).click(); await mod().nth(1).waitFor({ timeout: 15000 }); await settle(900); await screen(`atelier ${key}`); await escape(1);
    });
    await escape();
  });
}

async function annuaireTour() {
  await seedAnnuaire(frame);
  await frame.evaluate(async config => {
    const { AnnuaireStore } = await import(new URL('js/annuaire/annuaire-store.js', location.href).href);
    await new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true }).create({ name: 'Essai', table: 'Personnes', config });
  }, ANNUAIRE);
  await step('annuaire', async () => {
    await rail('annuaire').click(); await frame.locator('.an-list .an-person').first().waitFor({ timeout: 30000 }); await screen('annuaire, liste');
    await frame.locator('.an-list .an-person').nth(3).click(); await screen('annuaire, fiche');
    await step('modifier', async () => { await frame.locator('[data-act="edit"]').first().click(); await mod().nth(1).waitFor(); await screen('annuaire, modifier'); await escape(1); });
    for (const view of ['cards', 'org']) { await frame.locator(`[data-fk="v:${view}"]`).click(); await screen(`annuaire, ${view}`); }
    await frame.locator('[data-fk="v:list"]').click();
    await step('filtres', async () => { await frame.locator('.an-fbtn').first().click(); await screen('annuaire, filtres'); await page.keyboard.press('Escape'); });
    for (const [name, act] of [['ajouter', 'add'], ['groupe', 'group'], ['listes', 'mail'], ['à vérifier', 'check']]) await step(name, async () => {
      await frame.locator(`.mod.an [data-act="${act}"]`).first().click(); await mod().nth(1).waitFor({ timeout: 8000 }); await screen(`annuaire, ${name}`); await escape(1); });
    await step('régler', async () => { await frame.locator('[data-act="configure"]').first().click(); await frame.locator('.mod.an-set [role="tab"]').first().waitFor({ timeout: 15000 }); await eachTab('régler l’annuaire', '.mod.an-set'); });
  });
  await reload();
}

async function guideTour() {
  await step('guide', async () => {
    await fromNew('ex.templates'); await frame.locator('.tp-card', { hasText: t('gd.demo.name') }).click(); await frame.locator('.mod.tp .mod-foot .btn.primary').click(); await settle(600);
    await mod().last().locator('.mod-foot .btn.primary').click(); await frame.locator('.mod.gd .gd-tile').first().waitFor({ timeout: 60000 }); await settle(800);
    for (let at = 0; at < await frame.locator('.gd-seg-b').count(); at += 1) { await frame.locator('.gd-seg-b').nth(at).click(); await screen(`guide ${at + 1}`); }
    await frame.locator('.mod.gd [data-act="configure"]').first().click(); await mod().nth(1).waitFor({ timeout: 8000 }); await screen('régler le guide'); await escape(1); await escape();
  });
}

// Le partage activé : les six onglets de « Gérer les partages » (sans lui, un seul écran). En dernier : les règles d'accès restent dans le document.
async function sharingTour() {
  await step('partages', async () => {
    frame = await activateSharing(run, 'Quittance de loyer');
    await frame.locator('section.ex:not([hidden])').waitFor({ timeout: 30000 });
    await settle(600);
    await settings(ROW.manage); await eachTab('partages'); await escape();
  });
}

// ---------- ce que le tour dit ----------

const each = pick => Object.entries(seen).flatMap(([name, one]) => pick(one).map(found => ({ écran: name, ...found })));
const SHAPES = ['30 13/600', '26 13/600', '24 12/600'];
const BLUE = { light: 'rgb(27, 36, 48)' };

function verdict() {
  check('tous les écrans du tour ont été atteints', missed.length === 0, missed);
  const least = parts.reduce((sum, part) => sum + SCREENS[part], 0);
  check(`au moins ${least} écrans mesurés`, Object.keys(seen).length >= least, Object.keys(seen).length);
  const windows = each(one => (one.window ? [one.window] : [])).filter(one => !/\bmod an\b/.test(one.class));
  check('trois largeurs de fenêtre : 400, 480 et toute la place (688 px)', windows.every(one => [400, 480, 688].includes(one.w)), windows.filter(one => ![400, 480, 688].includes(one.w)));
  check('aucune fenêtre ne déborde de côté', windows.every(one => one.over <= 0), windows.filter(one => one.over > 0));
  const buttons = each(one => one.buttons).filter(one => !one.free);
  const plain = buttons.filter(one => /(^| )btn( |$)/.test(one.class));
  const shape = one => `${one.h} ${one.type}`;
  check('trois tailles de bouton, une graisse : 30, 26 et 24 px', plain.length > 0 && plain.every(one => (one.icon ? [30, 26, 24].includes(one.h) : SHAPES.includes(shape(one)))), plain.filter(one => !SHAPES.includes(shape(one))));
  const others = buttons.filter(one => !/(^| )btn( |$)/.test(one.class));
  check('les autres commandes (icônes, groupes, pastilles, champs à liste) prennent les mêmes hauteurs', others.every(one => [24, 26, 30].includes(one.h)), others.filter(one => ![24, 26, 30].includes(one.h)));
  check('un groupe de boutons collés est écrit comme un bouton', buttons.filter(one => one.grouped && !one.icon).every(one => one.type === '13/600'), buttons.filter(one => one.grouped && !one.icon && one.type !== '13/600'));
  check('une rangée, une hauteur', each(one => one.uneven).length === 0, each(one => one.uneven));
  check('rien ne se clique sous 24 px (les liens dans une phrase font la hauteur de leur ligne)', each(one => one.small).every(one => /an-link-b|fp-chip-link|sc-undo/.test(one.class)), each(one => one.small).filter(one => !/an-link-b|fp-chip-link|sc-undo/.test(one.class)));
  check('aucun texte de bouton n’est coupé', buttons.every(one => !one.cut), buttons.filter(one => one.cut));
  const tabs = each(one => one.tabs);
  check('une seule forme d’onglet : 30 px, 13 px demi-gras, un trait de 2 px', tabs.every(one => one.h === 30 && one.type === '13/600' && one.line === '2px'), tabs.filter(one => one.h !== 30 || one.type !== '13/600'));
  const titles = each(one => one.titles);
  check('un titre de section : 13 px demi-gras sans capitales ; un titre de fiche ou d’écran : 15 px gras', titles.every(one => ['13/600', '15/700'].includes(one.type) && one.caps === 'none'), titles.filter(one => !['13/600', '15/700'].includes(one.type) || one.caps !== 'none'));
  if (BLUE[scheme]) check('un titre de section est écrit dans la couleur du texte', titles.every(one => one.ink === BLUE[scheme]), titles.filter(one => one.ink !== BLUE[scheme]));
}

// L'accessibilité renforcée : la même page, l'attribut que pose la fenêtre « Thème ».
async function largeTargets() {
  await frame.evaluate(() => { document.documentElement.dataset.ambiance = 'renforcee'; });
  await settle();
  const shapes = await shapesOf(frame);
  const low = shapes.buttons.filter(one => !one.free && one.own < 36);
  check('accessibilité renforcée : tous les boutons de l’explorateur font 36 px', shapes.buttons.length > 5 && low.length === 0, low);
}

try {
  await seedFiles(frame);
  await reload();
  await frame.locator('section.ex:not([hidden]) .ls-row').first().waitFor({ timeout: 30000 });
  const tours = { fichiers: filesTour, modules: modulesTour, annuaire: annuaireTour, guide: guideTour, partages: sharingTour };
  for (const part of parts) await tours[part]();
  verdict();
  if (parts.includes('fichiers')) await largeTargets();
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
  if (process.env.LAB_RELEVE) writeFileSync(process.env.LAB_RELEVE, JSON.stringify(seen, null, 1));
  say('écrans mesurés', Object.keys(seen).length);
} finally {
  await browser.close();
  pages.close();
}
