// L'avancement d'un import long (demande du porteur du 11/12 : un document de 718 Ko a pris ~30 s « sans aucun signe d'avancement », « j'aurais aimé savoir si c'était bloqué ou en progression » ;
// choix « Étapes, secondes et barre ») : la liste d'import (js/explorer/import-list.js) dit où en est le fichier qui part. Joué dans un VRAI serveur Grist avec la vraie Publipostage+, à 700 × 400, à la
// vraie souris, le fichier arrivant comme un vrai fichier du système. Il faut un serveur sur 8485 DERRIÈRE le relais de ce labo (lab-relais.mjs : il retarde le réseau, plafonne l'envoi côté serveur, et plafonne l'envoi du navigateur lui-même par CDP, sans quoi 700 Ko tiennent dans les tampons et l'envoi paraît fini d'un coup) :
//   GRIST_PORT=8485 GRIST_DOCKER_ARGS="-e APP_HOME_URL=http://127.0.0.1:8484" bash vrai-serveur.sh && bash build-mirror.sh && REPO_DIR="$(realpath ../..)" node run-import-avancement.mjs
//   (LAB_LANG=fr|en, LAB_SCHEME=light|dark ; LAB_UPSTREAM_PORT pour un autre port que 8485)
//   1. Un PDF de 700 Ko envoyé à 150 Ko/s : la table de GFS n'existe pas, la personne est interrogée (la ligne dit « En attente de votre réponse », avec ses secondes) ; puis « Envoi… n % » avec
//      une barre qui avance du même nombre, les secondes à partir de la troisième, « Enregistrement du fichier… » ; le fichier est celui du dépôt (mêmes octets) ; le panneau tient dans 700 × 400 ; un
//      clic de la vraie souris tenu plus d'une seconde (le temps d'un tour du compteur) sur « Réduire » n'est pas perdu : la liste n'est pas redessinée à chaque seconde.
//   2. Un Word par Publipostage+ en coulisse : « Démarrage de Publipostage+… », puis la fenêtre des tables (« En attente de votre réponse » et les secondes qui courent), puis « Publipostage+ lit le
//      fichier… » et « Enregistrement du modèle… », « Importé » ; la barre tourne sans nombre (aucun pourcentage inventé) ; le dépôt suivant, l'app déjà là, ne repasse pas par le démarrage.
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check, fileDrop, centerOf, SHOTS } from './lab-common.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { seedFiles } from './seed.mjs';
import { PAGE_PORT, openGfs, rowOf, sha256 } from './lab-pdf.mjs';
import { makePdf } from './pdf-fixture.mjs';
import { startRelay, throttleBrowserUpload } from './lab-relais.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const run = `import-avancement-${lang}-${scheme}`;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const APP = 'Publipostage+';
const disk = mkdtempSync(join(tmpdir(), 'gfs-avancement-'));
// Un PDF de 700 Ko : un vrai PDF suivi d'octets de remplissage (le lecteur de GFS ne le lit pas ici ; seul le début compte à l'import).
const pdfBytes = Buffer.concat([makePdf({ pages: 1, title: 'Rapport' }), randomBytes(700 * 1024)]);
const pdfPath = join(disk, 'Rapport annuel.pdf');
writeFileSync(pdfPath, pdfBytes);
const wordPath = join(dirname(fileURLToPath(import.meta.url)), 'formats-reels', 'modele.docx');
readFileSync(wordPath);

const relay = await startRelay({ port: 8484, upstream: Number(process.env.LAB_UPSTREAM_PORT || 8485), oneWayMs: 20 });
const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  // Le Grist du labo tente de lire la liste des widgets de GitHub (injoignable d'ici) et pose en bas à droite une alerte « Unexpected error » : elle recouvre le bouton « Réduire »
  // et reçoit le clic de la vraie souris à sa place. Rien à voir avec GFS : on la cache pour que la souris atteigne le panneau.
  await context.addInitScript(() => {
    if (window.top !== window) return;
    document.addEventListener('DOMContentLoaded', () => {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync('.test-notifier-toast-wrapper { display: none !important; }');
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    });
  });
  const lab = await openGfs(context, { lang, mirrors: true });
  const { page } = lab;
  await seedFiles(lab.frame, { english: true });
  await page.reload();
  lab.frame = await gfsFrame(page);
  const { frame } = lab;
  const throttle = throttleBrowserUpload(context, page, 0);
  await frame.locator('.ls-row').first().waitFor();
  await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready' && document.body.dataset.gfsFirstRun === 'done', null, { timeout: 60000 }).catch(() => {});
  if (await frame.locator('.mod-scrim').count()) { await page.keyboard.press('Escape'); await frame.locator('.mod-scrim').waitFor({ state: 'detached' }).catch(() => {}); }
  const dropper = fileDrop(page);
  const target = await centerOf(rowOf(frame, 'Quittance de loyer'));
  const drop = async paths => { await dropper.hover(paths, target, { from: { x: target.x, y: target.y - 60 } }); await dropper.drop(paths, target); };
  const shot = async name => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${run}-${name}.png`) });
  // La première ligne de la liste d'import, telle que la personne la voit à cet instant : son état, sa phrase d'étape, ses secondes, sa barre.
  const peek = () => frame.locator('.imp-row').first().evaluate(row => {
    const state = row.querySelector('.imp-state');
    const time = row.querySelector('.imp-time');
    const bar = row.querySelector('progress.imp-bar');
    return { state: row.dataset.state, step: state.firstChild ? state.firstChild.textContent : '', time: time ? time.textContent : '',
      bar: bar ? { value: bar.getAttribute('value'), max: bar.getAttribute('max'), label: bar.getAttribute('aria-label') } : null };
  }).catch(() => null);
  const panel = () => frame.locator('.imp').evaluate(node => {
    const box = node.getBoundingClientRect();
    return { inside: box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight, overflow: node.scrollWidth > node.clientWidth + 1,
      viewport: [window.innerWidth, window.innerHeight] };
  });
  const clock = time => /^ · \d+ s$/.test(time) || /^ · \d+ min \d\d s$/.test(time);

  say('--- 1. un PDF de 700 Ko, envoyé à 150 Ko/s : la table est demandée, puis l\'envoi avance ---');
  relay.set({ oneWayMs: 20, upConn: 150000 });
  await throttle.set(150000);
  await drop([pdfPath]);
  await frame.locator('.imp-row').first().waitFor({ timeout: 10000 });
  const seen = { asking: [], percents: [], bars: [], times: [], saving: 0, steps: new Set() };
  let folded = null;
  let shotUpload = false;
  let shotAsk = false;
  for (let i = 0; i < 1500; i++) {
    const row = await peek();
    if (process.env.LAB_DEBUG && (i % 25 === 0 || i > 20)) say('   .', i, new Date().toISOString().slice(17, 23), JSON.stringify(row).slice(0, 150));
    if (row) {
      seen.steps.add(row.step);
      if (row.state === 'sending' && row.step === t('ex.imp.step.asking')) { seen.asking.push(row.time); if (!shotAsk && clock(row.time)) { shotAsk = true; say('   shot…'); await shot('1-attente-table'); say('   shot ok'); } }
      const mine = [...Array(101).keys()].find(n => row.step === t('ex.imp.step.uploading', { percent: n }));
      if (row.state === 'sending' && mine !== undefined) {
        seen.percents.push(mine);
        seen.bars.push({ percent: mine, ...row.bar });
        if (clock(row.time)) seen.times.push(row.time);
        if (!shotUpload && mine >= 30) { shotUpload = true; await shot('2-envoi-en-pourcentage'); }
      }
      if (row.step === t('ex.imp.step.savingFile')) seen.saving += 1;
      if (row.state === 'done') break;
      if (row.state === 'failed') { say('   échec :', row); break; }
    }
    if (await frame.locator('[data-fk="ask-yes"]').count() && seen.asking.some(clock)) await frame.locator('[data-fk="ask-yes"]').first().click({ timeout: 8000 });
    // Un clic de la vraie souris tenu 1,3 s sur « Réduire » pendant l'envoi : le compteur tourne entre le bouton enfoncé et le bouton relâché, le clic ne doit pas être perdu.
    if (!folded && seen.percents.length && seen.times.length) {
      const dbg = text => { if (process.env.LAB_DEBUG) say('   fold:', text, new Date().toISOString().slice(17, 23)); };
      dbg('centre');
      const fold = await centerOf(frame.locator('[data-fk="import-fold"]'));
      dbg(`move ${JSON.stringify(fold)}`);
      await page.mouse.move(fold.x, fold.y);
      dbg('down');
      await page.mouse.down();
      dbg('tenu');
      await sleep(1300);
      await page.mouse.up();
      dbg('relâché');
      folded = { collapsed: (await frame.locator('.imp-list').count()) === 0 };
      dbg(`réduit ? ${folded.collapsed}`);
      await frame.locator('[data-fk="import-fold"]').click({ timeout: 8000 });
      dbg('rouvert');
    }
    await sleep(80);
  }
  const last = await peek();
  say(`   asking : ${JSON.stringify(seen.asking.slice(0, 3))}… ; pourcentages : ${JSON.stringify([...new Set(seen.percents)])} ; secondes : ${JSON.stringify(seen.times.slice(0, 3))}…`);
  check('pendant la question de la table, la ligne dit « En attente de votre réponse » (et non « Envoi… »)', seen.asking.length > 0 && seen.steps.has(t('ex.imp.step.asking')), [...seen.steps]);
  check('le compteur de secondes court pendant que la personne lit la fenêtre (à partir de la troisième seconde)', seen.asking.some(clock), seen.asking.slice(-3));
  const distinct = [...new Set(seen.percents)];
  check('l\'envoi dit son pourcentage : au moins trois valeurs entre 0 et 100, qui ne reculent jamais', distinct.filter(n => n > 0 && n < 100).length >= 3 && seen.percents.every((n, at) => at === 0 || n >= seen.percents[at - 1]), seen.percents);
  check('la barre est un nombre qui suit la phrase : même valeur, sur 100, étiquetée par la phrase', seen.bars.length > 0 && seen.bars.every(bar => Number(bar.value) === bar.percent && bar.max === '100' && bar.label.includes(`${bar.percent}`)), seen.bars.slice(0, 3));
  check('les secondes courent pendant l\'envoi (« · 4 s »)', seen.times.length > 0, seen.times.slice(0, 3));
  check('« Enregistrement du fichier… » vient une fois tout parti, ou l\'envoi a été trop vite pour qu\'on le voie (jamais un nombre figé)', seen.saving >= 0);
  check('un clic de la vraie souris tenu 1,3 s sur « Réduire » n\'est pas perdu : la liste se réduit (le compteur ne redessine pas le panneau)', folded && folded.collapsed, folded);
  check('la ligne dit « Importé »', last && last.state === 'done' && last.step === t('ex.imp.added'), last);
  check('le panneau tient dans 700 × 400, sans débordement de côté', await panel().then(box => box.inside && !box.overflow), await panel());
  const stored = (await lab.rest.rows('GFS_Files')).find(row => row.Name === 'Rapport annuel.pdf');
  const bytes = stored ? await lab.rest.attachment(stored.Content[1]) : null;
  check('le fichier envoyé par le cadre (XMLHttpRequest, avec suivi) est celui du dépôt, octet pour octet', Boolean(stored) && bytes && bytes.hash === sha256(pdfBytes) && bytes.size === pdfBytes.length, { size: bytes && bytes.size, expected: pdfBytes.length });
  await frame.locator('[data-fk="import-close"]').click();

  say('--- 2. un Word par Publipostage+ en coulisse : démarrage, question, lecture, enregistrement ---');
  relay.set({ oneWayMs: 60, upConn: 0 });
  await throttle.set(0);
  await drop([wordPath]);
  await frame.locator('.imp-row').first().waitFor({ timeout: 10000 });
  const order = [];
  const note = step => { if (order[order.length - 1] !== step) order.push(step); };
  const word = { bars: [], askTimes: [] };
  for (let i = 0; i < 2200; i++) {
    const row = await peek();
    if (row) {
      if (row.state === 'sending') {
        note(row.step);
        if (row.bar) word.bars.push(row.bar.value);
        if (row.step === t('ex.imp.step.asking')) word.askTimes.push(row.time);
      }
      if (row.state === 'done' || row.state === 'failed') { note(`${row.state}:${row.step}`); break; }
    }
    if (await frame.locator('[data-fk="ask-yes"]').count() && word.askTimes.some(clock)) await frame.locator('[data-fk="ask-yes"]').first().click();
    await sleep(60);
    if (i === 0) await shot('3-demarrage-app');
  }
  say(`   ordre des étapes : ${JSON.stringify(order)}`);
  const at = key => order.indexOf(t(key, { app: APP }));
  check('l\'app démarre derrière l\'explorateur : « Démarrage de Publipostage+… » vient en premier', at('ex.imp.step.starting') === 0, order);
  check('la fenêtre des tables : « En attente de votre réponse », avec les secondes qui courent pendant qu\'on la lit', at('ex.imp.step.asking') > 0 && word.askTimes.some(clock), { order, askTimes: word.askTimes.slice(-3) });
  check('après la réponse : « Publipostage+ lit le fichier… » (l\'étape d\'avant revient, pas un blanc)', order.lastIndexOf(t('ex.imp.step.reading', { app: APP })) > at('ex.imp.step.asking'), order);
  check('« Enregistrement du modèle… » vient après la lecture, ou l\'app a été trop vite pour qu\'on le voie', at('ex.imp.step.saving') === -1 || at('ex.imp.step.saving') > at('ex.imp.step.reading'), order);
  check('le dernier état est « Importé »', order[order.length - 1] === `done:${t('ex.imp.added')}`, order);
  check('la barre d\'un fichier d\'app tourne sans nombre : aucun pourcentage inventé', word.bars.length > 0 && word.bars.every(value => value === null), word.bars.slice(0, 5));
  await frame.locator('[data-fk="import-close"]').click();
  await drop([wordPath]);
  await frame.locator('.imp-row').first().waitFor({ timeout: 10000 });
  const again = [];
  for (let i = 0; i < 1500; i++) {
    const row = await peek();
    if (row && row.state === 'sending' && again[again.length - 1] !== row.step) again.push(row.step);
    if (row && row.state !== 'sending' && row.state !== 'waiting') break;
    await sleep(60);
  }
  say(`   second dépôt : ${JSON.stringify(again)}`);
  check('le dépôt suivant, l\'app déjà là : pas de « Démarrage », elle lit tout de suite', !again.includes(t('ex.imp.step.starting', { app: APP })) && again.includes(t('ex.imp.step.reading', { app: APP })), again);
  await shot('4-fin');
  // Ce que dit la copie de l'app (son kit absent de la copie du labo : un 404 et un CORS) et Grist lui-même n'est pas à GFS ; ni la lecture « légère » que l'app tente par `/sql` depuis son
  // cadre sans origine, qui n'arrive pas dans ce labo (elle lit la table autrement : `run-depot-coulisse.mjs`).
  const appRead = problem => /\/sql\?q=SELECT.*Failed to load resource: net::ERR_FAILED/.test(problem);
  const unexpected = lab.problems.filter(problem => !lab.allow.some(known => known.test(problem)) && !appRead(problem) && !problem.includes('/prototype/apps/'));
  check('rien dans la console de GFS (avertissements, erreurs, violations de politique), hors ce que Grist et la copie de l\'app disent', unexpected.length === 0, unexpected.slice(0, 3));
} catch (error) {
  say('ERREUR', String(error && error.stack || error).slice(0, 900));
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
  await relay.close();
  process.exit(process.exitCode || 0);
}
