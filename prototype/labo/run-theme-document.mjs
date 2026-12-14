// Le thème par défaut de l'administrateur (décision du porteur, 14/12 : « tout défini dans le kit : le thème de chacun, celui de l'admin par défaut, changeable » ; contrats 5.2, point 10),
// vu par un PROPRIÉTAIRE, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh` ; la personne d'essai en est propriétaire : `GET /webhooks` répond 200), à 700 × 400, à la
// vraie souris et au vrai clavier, en clair et en sombre, en français et en anglais. Ce que grist-static ne peut pas dire (pas d'API REST, donc aucun propriétaire prouvé) ; le côté « personne
// qui suit le thème » est mesuré dans run-theme.mjs, section 13. On mesure :
//   1. sans table, le premier choix d'ambiance demande l'accord de la personne pour créer la table du document (propriétaire : seul interrogé) ; accepté, son choix est écrit dans sa ligne
//      (`gfs-choix` / `gfs`, clé `theme`), et rien d'autre ;
//   2. la fenêtre « Thème du document… » (par-dessus la fenêtre « Thème ») : sans thème posé, « Prendre celui du document » et « Retirer » sont grisés avec leur raison, « En faire le thème du
//      document » est vivant (propriétaire : aucune phrase « seuls les administrateurs ») ;
//   3. « En faire le thème du document » écrit la ligne réservée `@document` / `gfs` / `theme` (ambiance et couleur, jamais l'accessibilité), efface le choix de la personne (elle suit à son tour),
//      dit « C'est maintenant le thème du document » ; « En faire… » se grise (déjà le sien), « Retirer » se dégrise ;
//   4. GFS rechargé : la page repart dans l'ambiance du document, posée dès que GFS est prêt ; rien n'est écrit pour la personne ;
//   5. un choix à soi passe devant : la ligne du document ne bouge pas, la fenêtre dit « Vous avez choisi le vôtre », « Prendre celui du document » le rend ; choisir « Grist Factory » à soi
//      passe aussi devant le thème du document (écrit en toutes lettres) ;
//   6. « Retirer le thème du document » supprime la ligne réservée, dit « Le thème du document est retiré » ;
//   7. la lisibilité (4,5:1) et la place (700 × 400) de la fenêtre.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-theme-document.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { quiet } from './lab-rest.mjs';
import { openThemeWindow } from './reglages-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `theme-document-${lang}-${scheme}`;
const ME = 'essai@example.com';

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const page_ = frame => frame.evaluate(() => document.documentElement.getAttribute('data-ambiance'));
const sleep = (page, ms) => page.waitForTimeout(ms);
// La personne n'a plus de choix d'ambiance ni de couleur : sa ligne a perdu ces clés, ou n'existe plus (Grist ne garde pas une ligne vide).
const noLook = mine => !mine || (!('theme' in mine) && !('couleur' in mine));

// Les lignes du rangement qui parlent du thème : celle de la personne (`gfs-choix` / `gfs`) et celle du document (`@document` / `gfs` / `theme`), relues quand le document ne bouge plus.
async function rows(run) {
  await quiet(run.page, run.docId);
  const all = (await run.rest.rows('GFS_Filing').catch(() => [])) || [];
  const mine = all.find(row => row.App === 'gfs-choix' && row.File === 'gfs' && String(row.User).toLowerCase() === ME);
  const doc = all.find(row => row.User === '@document' && row.App === 'gfs' && row.File === 'theme');
  return { mine: mine ? JSON.parse(mine.Value || '{}') : null, doc: doc ? JSON.parse(doc.Value || 'null') : null, count: all.length };
}

// L'état de la fenêtre « Thème du document », tel que la personne le voit.
const docState = frame => frame.evaluate(() => {
  const win = document.querySelector('.th-docwin');
  if (!win) return null;
  const box = win.getBoundingClientRect();
  const off = fk => win.querySelector(`[data-fk="${fk}"]`).getAttribute('aria-disabled');
  const why = win.querySelector('.th-doc-w');
  return { box: { x: box.x, y: box.y, w: box.width, h: box.height }, viewport: { w: innerWidth, h: innerHeight }, scrolls: win.querySelector('.mod-body').scrollHeight > win.querySelector('.mod-body').clientHeight + 1,
    state: win.querySelector('.th-doc-d').textContent, use: off('doc:use'), set: off('doc:set'), clear: off('doc:clear'), why: why.hidden ? '' : why.textContent,
    note: win.querySelector('.mod-note').textContent, useTip: win.querySelector('[data-fk="doc:use"]').title, setTip: win.querySelector('[data-fk="doc:set"]').title };
});
const openDoc = async (frame, page) => {
  await frame.locator('[data-fk="doc:open"]').click();
  await frame.locator('.th-docwin').waitFor();
  await sleep(page, 350);
};
const closeDoc = async (frame, page) => {
  await page.keyboard.press('Escape');
  await frame.locator('.th-docwin').waitFor({ state: 'detached' });
};
const tile = (frame, id) => frame.locator('.amb', { has: frame.locator(`input[value="${id}"]`) });

async function play(run) {
  const { page } = run;
  let { frame } = run;
  say('--- 1. sans table : le premier choix demande l\'accord, puis s\'écrit dans la ligne de la personne ---');
  await openThemeWindow(frame);
  const before = await rows(run);
  check('au départ, ni ligne de la personne ni thème du document', before.mine === null && before.doc === null, before);
  await tile(frame, 'pop').click();
  await frame.locator('[data-fk="ask-yes"]').waitFor({ timeout: 15000 });
  await shot(frame, '1-accord-table');
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.ask').waitFor({ state: 'detached' });
  await sleep(page, 1200);
  let state = await rows(run);
  check('la page porte Pop tout de suite', (await page_(frame)) === 'pop');
  check('le choix est écrit dans la ligne de la personne (clé `theme`), rien d\'autre', state.mine && state.mine.theme === 'pop' && !('acces' in state.mine) && state.doc === null, state);

  say('--- 2. la fenêtre du thème du document, sans thème posé ---');
  await openDoc(frame, page);
  let doc = await docState(frame);
  say('fenêtre :', doc);
  check('elle dit qu\'aucun thème n\'est posé', doc.state === t('theme.doc.none'), doc.state);
  check('« Prendre celui du document » et « Retirer » sont grisés avec leur raison ; « En faire le thème du document » est vivant (propriétaire)', doc.use === 'true' && doc.clear === 'true' && doc.set === 'false'
    && doc.useTip === t('theme.doc.use.none'), doc);
  check('un propriétaire n\'a pas la phrase « seuls les administrateurs »', doc.why === '', doc.why);
  check('elle tient dans 700 × 400 sans défilement', doc.box.x >= 0 && doc.box.y >= 0 && doc.box.x + doc.box.w <= doc.viewport.w && doc.box.y + doc.box.h <= doc.viewport.h && !doc.scrolls, doc);
  const audit = await contrastAudit(frame, '.th-docwin');
  check('chaque texte de la fenêtre tient 4,5:1', audit.failures.length === 0 && audit.seen > 3, audit.failures.slice(0, 5));
  await shot(frame, '2-sans-theme');

  say('--- 3. « En faire le thème du document » ---');
  await frame.locator('[data-fk="doc:set"]').click();
  await sleep(page, 1500);
  state = await rows(run);
  doc = await docState(frame);
  check('la ligne réservée porte l\'ambiance de la page (Pop), sans accessibilité', state.doc && state.doc.ambiance === 'pop' && !('acces' in state.doc), state);
  check('le choix de la personne est effacé : elle suit le thème du document à son tour', noLook(state.mine), state.mine);
  check('la fenêtre le dit, « En faire… » se grise (déjà le sien), « Retirer » se dégrise', doc.note === t('theme.doc.set.ok') && doc.set === 'true' && doc.clear === 'false'
    && doc.state === t('theme.doc.following', { name: t('theme.amb.pop') }), doc);
  check('la page est toujours Pop', (await page_(frame)) === 'pop');
  await shot(frame, '3-pose');
  await closeDoc(frame, page);
  await frame.locator('[data-fk="close"]').click();
  await frame.locator('.th-win').waitFor({ state: 'detached' });

  say('--- 4. GFS rechargé : la page repart dans l\'ambiance du document ---');
  await page.reload();
  run.frame = frame = await gfsFrame(page);
  check('la page est prête dans l\'ambiance du document (Pop), sans passer par l\'aspect d\'origine', (await page_(frame)) === 'pop');
  state = await rows(run);
  check('lire le thème n\'a rien écrit de plus pour la personne', noLook(state.mine) && state.doc && state.doc.ambiance === 'pop', state);

  say('--- 5. un choix à soi passe devant ---');
  await openThemeWindow(frame);
  await tile(frame, 'papier').click();
  await sleep(page, 1500);
  state = await rows(run);
  check('la page est Papier, la ligne de la personne le dit, celle du document n\'a pas bougé', (await page_(frame)) === 'papier' && state.mine.theme === 'papier' && state.doc.ambiance === 'pop', state);
  await openDoc(frame, page);
  doc = await docState(frame);
  check('la fenêtre dit « le vôtre », « Prendre celui du document » est vivant', doc.state === t('theme.doc.own', { name: t('theme.amb.pop') }) && doc.use === 'false', doc);
  await shot(frame, '5-a-soi');
  await frame.locator('[data-fk="doc:use"]').click();
  await sleep(page, 1500);
  state = await rows(run);
  check('« Prendre celui du document » : la page reprend Pop, la ligne de la personne n\'a plus d\'ambiance', (await page_(frame)) === 'pop' && noLook(state.mine), state);
  await closeDoc(frame, page);
  await tile(frame, 'defaut').click();
  await sleep(page, 1500);
  state = await rows(run);
  check('« Grist Factory » choisi à soi passe devant le thème du document : page d\'origine, `theme: defaut` écrit en toutes lettres', (await page_(frame)) === null && state.mine.theme === 'defaut' && state.doc.ambiance === 'pop', state);

  say('--- 6. « Retirer le thème du document » ---');
  await openDoc(frame, page);
  await frame.locator('[data-fk="doc:clear"]').click();
  await sleep(page, 1500);
  state = await rows(run);
  doc = await docState(frame);
  check('la ligne réservée est supprimée', state.doc === null, state);
  check('la fenêtre le dit, « Retirer » se grise et « Prendre celui du document » aussi (rien à prendre)', doc.note === t('theme.doc.clear.ok') && doc.clear === 'true' && doc.use === 'true' && doc.state === t('theme.doc.none'), doc);
  await shot(frame, '6-retire');
  await closeDoc(frame, page);
  await frame.locator('[data-fk="close"]').click();
  await frame.locator('.th-win').waitFor({ state: 'detached' });
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await play(run);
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
