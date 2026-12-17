// Un module que l'annuaire charge au premier clic et que le CDN de GitHub Pages garde en 404 (retour du porteur, 30/11 : « l'annuaire ne s'ouvre pas », console « Loading module from
// …/annuaire-setup-table.js was blocked because of a disallowed MIME type (text/html) » ; js/shell/lazy-failure.js, faits vérifiés 194 et 206), dans un VRAI serveur Grist (l'image officielle,
// `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris, le propriétaire du document dans le vrai GFS. Le « CDN » est une route du navigateur : un 404 HTML pour le chemin simple du
// module, comme celui que Pages garde ; le chemin à barres doublées (`prototype//…`, que le CDN n'a jamais vu, le serveur du labo les fusionne comme Pages) passe.
//   1. Le clic sur « Annuaire » ouvre la question « GFS doit se recharger » (titre, texte, « Recharger GFS » et « Plus tard »), qui tient dans le panneau ; aucune phrase de la porte en plus.
//   2. « Plus tard » : la fenêtre se ferme, GFS n'a pas bougé (la page garde ce qu'elle tenait), rien ne se recharge tout seul.
//   3. Un second clic : le « CDN » rend le même refus (Chromium relit le fichier à chaque clic, Firefox retient l'échec pour toute la page : faits vérifiés 194), la même question revient.
//   4. « Recharger GFS » : le cadre repart sous `prototype//index.html` avec la requête de Grist intacte, GFS est prêt, et l'annuaire s'ouvre avec ses personnes ; le module est lu sous le chemin neuf.
//   5. La console ne dit que ce qu'elle doit dire (le refus du module, la phrase de la porte). Le guide a la même porte (test/lazy-failure.test.mjs).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-annuaire-charge-tardive.mjs        LAB_LANG=fr|en, LAB_SCHEME=light|dark
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-charge-tardive-${lang}-${scheme}`;
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', manager: 'Responsable', relations: [], columns: ['email'],
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true }],
};
// Ce que la console dit à bon droit : le refus du module (Chromium) et la phrase d'erreur de la porte (console.error, avec l'erreur du navigateur).
const EXPECTED = [/Failed to load module script/i, /disallowed MIME type/i, /status of 404/i, /GFS : l'annuaire ne s'ouvre pas/, /GFS : le guide ne s'ouvre pas/, /Failed to load resource/i];
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !EXPECTED.some(known => known.test(problem)));
const NOT_FOUND = '<!doctype html><title>404</title><p>There isn\'t a GitHub Pages site here.</p>';
const SETUP = /\/prototype\/js\/annuaire\/annuaire-setup-table\.js(\?|$)/;

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const gfsFrames = page => page.frames().filter(each => /127\.0\.0\.1:\d+\/prototype\/+index\.html/.test(each.url()) && /access=full/.test(each.url()));
const annuaireButton = frame => frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') });

// Le cadre de GFS prêt, sous son adresse du moment (avec ou sans barres de plus).
async function readyFrame(page) {
  for (let i = 0; i < 120; i++) {
    const [frame] = gfsFrames(page);
    if (frame && await frame.evaluate(() => document.body?.dataset.gfs === 'ready' && document.body.dataset.gfsFirstRun === 'done').catch(() => false)) { await page.waitForTimeout(600); return frame; }
    await page.waitForTimeout(500);
  }
  throw new Error('Le cadre de GFS n\'est pas prêt.');
}

async function play(run, plain) {
  const { page } = run;
  say('--- 0. le document réglé comme un annuaire, GFS rechargé ---');
  await seedAnnuaire(run.frame);
  await run.frame.evaluate(async config => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
  await page.reload();
  let frame = await readyFrame(page);
  const url0 = frame.url();
  await frame.evaluate(() => { window.__marker = 'avant'; });
  plain.asked.length = 0;

  say('--- 1. le clic sur « Annuaire » : le module est refusé, la question s\'ouvre ---');
  await annuaireButton(frame).click();
  await frame.locator('.mod.ask').waitFor({ state: 'visible', timeout: 25000 });
  const dialog = await frame.locator('.mod.ask').evaluate(node => {
    const box = node.getBoundingClientRect();
    return { title: node.querySelector('h2').textContent, text: node.querySelector('.ask-body p').textContent, yes: node.querySelector('[data-fk="ask-yes"]').textContent, no: node.querySelector('[data-fk="ask-no"]').textContent,
      inside: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight, wide: node.scrollWidth - node.clientWidth, feet: node.querySelector('.mod-foot').getBoundingClientRect().bottom <= innerHeight };
  });
  say('  la question :', JSON.stringify(dialog));
  check('le titre, le texte et les deux boutons sont ceux de GFS', dialog.title === t('lazy.title') && dialog.text === t('lazy.text') && dialog.yes === t('lazy.reload') && dialog.no === t('lazy.later'), dialog);
  check('la question tient dans le panneau de 700 × 400, ses boutons en bas, sans texte qui déborde', dialog.inside && dialog.feet && dialog.wide <= 1, dialog);
  check('la phrase « rechargez la page, puis réessayez » n\'est pas dite en plus', (await frame.locator('.notice, [role="status"]').filter({ hasText: t('an.loadFailed') }).count()) === 0);
  check('le module a été demandé une seule fois à son chemin simple (refusé)', plain.asked.length === 1, plain.asked);
  await shot(frame, '1-question');

  say('--- 2. « Plus tard » : rien ne se recharge ---');
  await frame.locator('[data-fk="ask-no"]').click();
  await frame.locator('.mod.ask').waitFor({ state: 'detached' });
  await page.waitForTimeout(1500);
  check('le cadre est toujours à la même adresse, la page n\'a pas été rechargée', frame.url() === url0 && await frame.evaluate(() => window.__marker) === 'avant', frame.url());

  say('--- 3. un second clic : le même refus, la même question (le « réessayez » d\'avant échouait aussi) ---');
  await annuaireButton(frame).click();
  await frame.locator('.mod.ask').waitFor({ state: 'visible', timeout: 25000 });
  say('  demandes du fichier après le second clic (Chromium le relit, Firefox non) :', plain.asked.length);
  check('le fichier, relu ou non, est toujours refusé : la même question revient', await frame.locator('.mod.ask').count() === 1);

  say('--- 4. « Recharger GFS » : la page repart sous « prototype//index.html » et l\'annuaire s\'ouvre ---');
  plain.asked.length = 0;
  await frame.locator('[data-fk="ask-yes"]').click();
  let moved = null;
  for (let i = 0; i < 80 && !moved; i++) {
    await page.waitForTimeout(500);
    moved = gfsFrames(page).find(each => /prototype\/\/index\.html/.test(each.url())) || null;
  }
  check('le cadre repart sous « prototype//index.html »', Boolean(moved), page.frames().map(each => each.url()));
  frame = await readyFrame(page);
  check('la requête de Grist est intacte', /access=full/.test(frame.url()) && new RegExp(`language=${lang}`).test(frame.url()), frame.url());
  check('la page est neuve (ce qu\'elle tenait est parti avec elle, d\'où la question)', await frame.evaluate(() => window.__marker) === undefined);
  await annuaireButton(frame).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible', timeout: 25000 });
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  check('l\'annuaire est ouvert et montre ses personnes', (await frame.locator('.an-person').count()) >= 5, await frame.locator('.an-person').count());
  check('le module est lu sous le chemin neuf, servi', plain.asked.some(path => path.includes('//js/annuaire/annuaire-setup-table.js')) && !plain.asked.includes('/prototype/js/annuaire/annuaire-setup-table.js'), plain.asked);
  check('aucune question n\'est restée ouverte', (await frame.locator('.mod.ask').count()) === 0);
  await shot(frame, '4-ouvert');
  await page.keyboard.press('Escape');
  await frame.locator('.mod.an').waitFor({ state: 'detached' }).catch(() => {});

  say('--- 5. la console ---');
  check('la console ne dit que ce qu\'elle doit dire', unexpected(run).length === 0, unexpected(run));
}

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  const plain = { asked: [] };
  // Le « CDN » : le 404 HTML de Pages pour le chemin simple du module de l'annuaire ; les chemins à barres doublées passent.
  context.on('request', request => { if (SETUP.test(request.url()) || /annuaire-setup-table\.js/.test(request.url())) plain.asked.push(new URL(request.url()).pathname); });
  await context.route(/\/prototype\/+js\/annuaire\/annuaire-setup-table\.js(\?|$)/, route => (SETUP.test(route.request().url())
    ? route.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: NOT_FOUND }) : route.continue()));
  const run = await openGfs(context, { lang });
  await play(run, plain);
} catch (error) {
  say('ÉCHEC de l\'essai :', String(error && error.message).slice(0, 400));
  for (const page of browser.contexts().flatMap(context => context.pages())) await page.screenshot({ path: join(SHOTS, `${TAG}-erreur.png`) }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
}
