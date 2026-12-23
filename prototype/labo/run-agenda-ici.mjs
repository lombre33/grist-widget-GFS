// Un agenda de Calendrier+ créé par « Nouveau > Agenda » se montre dans l'explorateur, là où la personne l'a créé (demande du porteur du 11/12 : « j'ai créé un calendrier et j'ai
// l'impression qu'il n'apparaît pas dans l'explorateur »), joué dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`) avec la vraie Calendrier+ que GFS référence, à 700 × 400, à la
// vraie souris et au vrai clavier. Chromium seulement.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-agenda-ici.mjs        (LAB_LANG=fr|en)
//   1. Le tout premier agenda, créé depuis un sous-dossier (l'app démarre, les deux tables naissent dans le même lot) : il est dans ce sous-dossier, pas à la racine.
//   2. Un second agenda depuis le même sous-dossier, l'app étant DÉJÀ ouverte (elle ne répond à `ouvrir` qu'une fois l'agenda écrit : le cas de la demande du 11/12) : dans le sous-dossier.
//   3. Un agenda depuis la racine : à la racine, pas dans le sous-dossier.
//   4. Depuis le sous-dossier, la personne annule la fenêtre « Nouvel agenda » : rien n'est créé, rien ne bouge.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check, constat } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, folders, names, goTo } from './lab-pdf.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { openLine } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const { t } = createI18n(lang);
const ME = 'essai@example.com';
const APP_URL = `http://127.0.0.1:${PAGE_PORT}/prototype/apps/calendrier/`;
const exact = text => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
const call = (page, method, path, body) => page.evaluate(async ([m, p, b]) => {
  const response = await fetch(p, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
  const text = await response.text();
  let json = null; try { json = JSON.parse(text); } catch { /* texte */ }
  return { status: response.status, json, text: text.slice(0, 400) };
}, [method, path, body]);
const rows = async (run, table) => { const answer = await call(run.page, 'GET', `/api/docs/${run.docId}/tables/${table}/records`); return answer.status === 200 ? answer.json.records.map(row => ({ id: row.id, ...row.fields })) : []; };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const crumbs = async frame => (await frame.locator('nav.crumbs').innerText()).replace(/\s+/g, ' ');
const WORDS = lang === 'fr' ? { agenda: /^Agenda/, cancel: 'Annuler' } : { agenda: /^Calendar/, cancel: 'Cancel' };

async function shows(frame, wanted, timeout = 20000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const found = await names(frame);
    if (wanted(found)) return found;
    await sleep(300);
  }
  return names(frame);
}
const goHome = frame => goTo(frame, new RegExp(`^\\s*${t('ex.me')}\\s*\\d*\\s*$`));
const folderRow = (frame, name) => frame.locator('.ls-row.folder', { has: frame.locator('.t', { hasText: exact(name) }) });
async function enter(frame, ...path) {
  for (const part of path) { await folderRow(frame, part).dblclick(); await sleep(400); }
}
async function newFolder(run, name) {
  const { frame, page } = run;
  await frame.locator('header .btn.primary').click();
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('ex.newFolder')}`) }).click();
  await frame.locator('#nw-title').waitFor();
  await page.keyboard.type(name);
  await page.keyboard.press('Enter');
  try { await frame.locator('[data-fk="ask-yes"]').click({ timeout: 3000 }); } catch { /* la table du rangement existe déjà */ }
  await sleep(1200);
}

const appFrame = page => page.frames().find(each => each.url().startsWith(APP_URL) && !each.isDetached());
// Calendrier+ s'installe par la fenêtre « Apps et extensions » ; GFS demande, une fois, de créer la table du document (l'accord de la personne).
async function installCalendar(run) {
  const { frame, page } = run;
  if (await frame.locator('#floater-apps').isVisible()) await frame.locator('#floater-apps').click();
  else await frame.locator('.ex-rail .tb', { hasText: /Apps/ }).click();
  await frame.locator('.mod').waitFor();
  const button = frame.locator('[data-fk="app:calendrier"]');
  if (await button.count()) await button.click();
  for (let i = 0; i < 100; i++) {
    if (await frame.locator('.ask').count()) await frame.locator('[data-fk="ask-yes"]').click();
    else if (await frame.evaluate(() => document.body.dataset.registry !== 'busy')) break;
    await sleep(100);
  }
  await page.keyboard.press('Escape');
  await frame.locator('.mod').waitFor({ state: 'hidden' });
}
// « Nouveau > Agenda » depuis l'endroit où la personne est ; la fenêtre « Nouvel agenda » de l'app ; « Créer l'agenda » (ou « Annuler » avec `cancel`) ; revient à l'explorateur.
async function createAgenda(run, name, { cancel = false } = {}) {
  const { page, frame } = run;
  await frame.locator('header .btn.primary').click();
  await openLine(frame, 'modules');
  await frame.getByRole('menuitem', { name: WORDS.agenda }).first().click();
  let app = null;
  for (let i = 0; i < 180 && !app; i++) { app = appFrame(page); if (!app) await sleep(500); }
  const win = app.locator('#app-agenda-window');
  await win.waitFor({ state: 'visible', timeout: 60000 });
  if (cancel) {
    await win.getByRole('button', { name: WORDS.cancel }).click();
    await win.waitFor({ state: 'hidden' });
    await sleep(1500);
  } else {
    await win.locator('#agenda-name').fill(name);
    await win.locator('.pp-modal-primary').click();
    for (let i = 0; i < 60 && !(await rows(run, 'Calendrier_Agendas')).some(row => row.Name === name); i++) await sleep(300);
    await sleep(2500); // GFS range derrière l'app
  }
  const made = (await rows(run, 'Calendrier_Agendas')).find(row => row.Name === name);
  await frame.locator('#floater-files').click();
  await sleep(1200);
  return made || null;
}

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: 'light' });
  const run = await openGfs(context, { lang });
  const { page } = run;
  let { frame } = run;
  await installCalendar(run);
  await page.reload();
  run.frame = await gfsFrame(page);
  frame = run.frame;
  await frame.locator('.ls-row, .ex-empty, .empty').first().waitFor({ timeout: 30000 }).catch(() => {});

  const here = async name => (await shows(frame, found => found.includes(name), 6000)).includes(name);

  say('--- 1. le tout premier agenda, depuis un sous-dossier (l\'app démarre) ---');
  await newFolder(run, 'Alpha');
  await enter(frame, 'Alpha');
  const first = await createAgenda(run, 'Premier');
  check('l\'agenda est né, de type `agenda`', Boolean(first) && first.Kind === 'agenda', first);
  say('lignes de rangement :', JSON.stringify((await rows(run, 'GFS_Filing')).filter(row => row.App === 'calendrier')));
  check('il est dans « Alpha » (où la personne était), l\'app ayant démarré pour lui', await here('Premier'), { liste: await names(frame), fil: await crumbs(frame) });
  await goHome(frame);
  check('il n\'est pas à la racine', !(await here('Premier')), await names(frame));

  say('--- 2. un second agenda depuis « Alpha », l\'app étant déjà ouverte ---');
  await enter(frame, 'Alpha');
  const second = await createAgenda(run, 'Deuxième');
  check('l\'agenda est né', Boolean(second), second);
  check('il est dans « Alpha » (la demande du 11/12 : il restait à la racine, le dossier paraissait vide)', await here('Deuxième'), { liste: await names(frame), fil: await crumbs(frame) });
  check('« Alpha » montre les deux agendas', (await names(frame)).includes('Premier') && (await names(frame)).includes('Deuxième'), await names(frame));
  await goHome(frame);
  check('le second n\'est pas à la racine', !(await here('Deuxième')), await names(frame));

  say('--- 3. un agenda depuis la racine ---');
  const third = await createAgenda(run, 'Racine');
  check('l\'agenda est né', Boolean(third), third);
  check('il est à la racine de « Moi »', await here('Racine'), { liste: await names(frame), fil: await crumbs(frame) });
  await enter(frame, 'Alpha');
  check('il n\'est pas dans « Alpha »', !(await here('Racine')), await names(frame));

  say('--- 4. la personne annule la fenêtre « Nouvel agenda » depuis « Alpha » ---');
  const count = (await rows(run, 'Calendrier_Agendas')).length;
  await createAgenda(run, 'Annulé', { cancel: true });
  check('rien n\'est créé', (await rows(run, 'Calendrier_Agendas')).length === count, await rows(run, 'Calendrier_Agendas'));
  check('« Alpha » montre toujours ses deux agendas', (await names(frame)).length === 2, await names(frame));
  const fourth = await createAgenda(run, 'Après annulation');
  check('un agenda créé ensuite, depuis « Alpha », y va aussi', Boolean(fourth) && await here('Après annulation'), await names(frame));

  // Les lectures de `_grist_Views_section` et `_grist_Pages` : l'app tente son propre rangement des pages, que GFS fait lui-même (consigne 011, contrats 6.2 point 5) ; dites à part (CONSTAT).
  const PAGES_TRY = /Lecture de _grist_(Views_section|Pages) non déclarée/;
  const pagesTried = run.problems.filter(problem => PAGES_TRY.test(problem));
  const unexpected = run.problems.filter(problem => !PAGES_TRY.test(problem) && !run.allow.some(known => known.test(problem)) && !problem.includes('/prototype/apps/'));
  if (unexpected.length) say(JSON.stringify(unexpected, null, 1).slice(0, 1500));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
  constat('l\'app ne tente plus de ranger elle-même ses pages quand GFS le fait (consigne 011 : lectures de `_grist_Views_section` et `_grist_Pages` refusées)', pagesTried.length === 0, pagesTried.length + ' refus');
} finally {
  await browser.close();
  pages.close();
}
