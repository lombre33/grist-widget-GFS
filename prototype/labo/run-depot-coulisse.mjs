// « Importer » en coulisse (choix du porteur du 01/12, « Un modèle déjà fait » ; contrats 5.4, point 1 ; js/broker/quiet-import.js) : un fichier d'app déposé dans l'explorateur part vers l'app, qui reste
// CACHÉE derrière l'explorateur, et la liste d'import dit ce qui s'est passé. Joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`) avec la vraie Publipostage+ (`bash build-mirror.sh`), à 700 × 400,
// le fichier arrivant comme un vrai fichier du système (lab-common.mjs, `fileDrop`).
//   bash vrai-serveur.sh && bash build-mirror.sh && REPO_DIR="$(realpath ../..)" node run-depot-coulisse.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
// La Publipostage+ du dépôt ne sait pas encore faire ce modèle en coulisse (consigne 111) : le manifeste que cet essai sert à GFS déclare `enCoulisse` pour Markdown (le seul remplacement), ce qui mesure
// le cas « déclaré mais pas encore fait », et tout ce qui est du côté de GFS : l'app démarre sans rien montrer, l'explorateur reste là, aucune fenêtre ni question ne sort de l'app, la ligne dit l'échec avec
// la phrase du nom de l'app, rien n'est rangé ni écrit par GFS, le dépôt suivant repart. L'app qui démarre en coulisse veut créer ses tables : GFS ouvre une fenêtre pour que la personne le confirme (demande
// du porteur, 01/12) ; 1 et 2 l'acceptent, 3 la refuse à la touche Échap (dans un autre document, où l'app n'a encore aucune table). Le chemin qui réussit (le modèle écrit et rangé dans le dossier visé) se mesure avec la copie de Publipostage+ qui
// fait la consigne 111 (docs/contrats.md ; `consignes/publipostage/INDEX.md`) : cet essai y ajoutera alors sa section.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check, fileDrop, centerOf, SHOTS } from './lab-common.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { seedFiles } from './seed.mjs';
import { PAGE_PORT, openGfs, rowOf } from './lab-pdf.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const run = `depot-coulisse-${lang}-${scheme}`;
const APP_URL = `http://127.0.0.1:${PAGE_PORT}/prototype/apps/publipostage/`;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// Publipostage+ déclare l'import en coulisse du seul Markdown pour cet essai (le fichier du dépôt n'est pas touché).
const DECLARE = { chemin: '/prototype/manifestes/publipostage.json', de: '{ "valeur": "markdown", "type": "document",', vers: '{ "valeur": "markdown", "enCoulisse": true, "type": "document",' };

const disk = mkdtempSync(join(tmpdir(), 'gfs-coulisse-'));
const onDisk = (name, content) => { const path = join(disk, name); writeFileSync(path, content); return path; };
const files = { first: onDisk('Premier.md', '# Premier\n\nTexte du premier fichier déposé.'), second: onDisk('Second.md', '# Second\n\nTexte du second fichier déposé.'), csv: onDisk('donnees.csv', 'a,b\n1,2\n') };

const call = (page, method, path) => page.evaluate(async ([m, p]) => {
  const response = await fetch(p, { method: m, headers: { 'Content-Type': 'application/json' } });
  const text = await response.text();
  let json = null; try { json = JSON.parse(text); } catch { /* texte */ }
  return { status: response.status, json };
}, [method, path]);
const states = async lab => ((await call(lab.page, 'GET', `/api/docs/${lab.docId}/states`)).json || { states: [] }).states.length;
const appFrame = page => page.frames().find(each => each.url().startsWith(APP_URL) && !each.isDetached());
const listedOf = frame => frame.locator('.imp-row').evaluateAll(nodes => nodes.map(node => [node.querySelector('.imp-name').textContent, node.dataset.state, node.querySelector('.imp-state').textContent]));
// Ce que la personne voit de l'app : le cadre de l'app, dans GFS, est-il montré (sa visibilité) ?
const appShown = frame => frame.locator('iframe.app-frame').evaluateAll(nodes => nodes.some(node => getComputedStyle(node).visibility !== 'hidden' && node.getBoundingClientRect().width > 0));

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });

// Un document neuf avec GFS (et la vraie Publipostage+ qui déclare l'import en coulisse du Markdown), prêt à recevoir un dépôt ; avec ce que l'essai lit et pose dessus.
async function open(context) {
  const lab = await openGfs(context, { lang, mirrors: true, patches: [DECLARE] });
  const { page } = lab;
  await seedFiles(lab.frame);
  await page.reload();
  lab.frame = await gfsFrame(page);
  const { frame } = lab;
  await frame.locator('.ls-row').first().waitFor();
  await frame.waitForFunction(() => document.body.dataset.gfs === 'ready' && document.body.dataset.gfsFirstRun === 'done', null, { timeout: 60000 }).catch(() => {});
  if (await frame.locator('.mod-scrim').count()) { await page.keyboard.press('Escape'); await frame.locator('.mod-scrim').waitFor({ state: 'detached' }).catch(() => {}); }
  const dropper = fileDrop(page);
  const listed = () => listedOf(frame);
  const said = async () => ((await frame.locator('#toast').isVisible()) ? (await frame.locator('#toast').innerText()).trim() : '');
  const target = await centerOf(rowOf(frame, 'Quittance de loyer'));
  const drop = async paths => { await dropper.hover(paths, target, { from: { x: target.x, y: target.y - 60 } }); await dropper.drop(paths, target); };
  // Pendant qu'un fichier part : ce que la personne voit à chaque instant (l'app montrée ? l'explorateur parti ? une fenêtre de GFS autre que la question des tables ? une phrase ?).
  const watch = { stop: false, samples: 0, appSeen: 0, explorerGone: 0, windows: 0, toasts: 0, lastStates: new Set() };
  const watching = (async () => {
    while (!watch.stop) {
      watch.samples += 1;
      if (await appShown(frame).catch(() => false)) watch.appSeen += 1;
      if (!(await frame.locator('.ex').isVisible().catch(() => true))) watch.explorerGone += 1;
      if (await frame.locator('.mod:not(.ask)').count().catch(() => 0)) watch.windows += 1;
      if (await said().catch(() => '')) watch.toasts += 1;
      (await listed().catch(() => [])).forEach(row => watch.lastStates.add(row[1]));
      await sleep(120);
    }
  })();
  const shot = async name => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${run}-${name}.png`) });
  return { lab, page, frame, dropper, listed, said, drop, watch, watching, shot };
}
const context = await newContext(browser, pluginApi, { colorScheme: scheme });
// La fenêtre « Créer des tables… ? » : où elle est, ce qu'elle dit, qui a le clavier.
const windowOf = async frame => {
  const state = await frame.evaluate(() => {
    const box = document.querySelector('.mod.ask').getBoundingClientRect();
    return { inside: box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight, viewport: { width: window.innerWidth, height: window.innerHeight },
      focus: document.activeElement && document.activeElement.dataset.fk };
  });
  return { title: await frame.locator('#ask-title').innerText(), text: await frame.locator('#ask-text').innerText(), items: await frame.locator('.ask-items li').allTextContents(), ...state };
};
try {
  const { lab, page, frame, dropper, listed, said, drop, watch, watching, shot } = await open(context);
  say('--- 1. un format que l\'app déclare « en coulisse » : la ligne part, rien ne s\'ouvre ---');
  const before = await states(lab);
  const tablesBefore = await lab.rest.tables();
  check('le compte des états du document se lit', before > 0, before);
  await drop([files.first]);
  await frame.locator('.imp-row').first().waitFor({ timeout: 10000 });
  check('le fichier entre dans la liste d\'import (et pas en « refusé d\'avance » : l\'app le déclare)', (await listed())[0][0] === 'Premier.md' && (await listed())[0][1] !== 'failed', await listed());
  await shot('1-depart');
  // L'app, démarrée sans que la personne la voie, veut créer ses tables : GFS le demande dans une fenêtre, et rien n'est créé tant qu'on n'a pas répondu.
  await frame.locator('.mod.ask').waitFor({ timeout: 120000 });
  const asked = await windowOf(frame);
  say(`   fenêtre : ${JSON.stringify({ ...asked, text: undefined })}`);
  check('une fenêtre de GFS demande de créer les tables, avec le nom de l\'app et du fichier', asked.title === t('ex.imp.tables.title') && asked.text.includes('Publipostage+') && asked.text.includes('Premier.md'), asked);
  check('elle nomme les tables que l\'app veut créer (celles de l\'app, rien d\'autre)', asked.items.length >= 1 && asked.items.every(item => /Publipostage_/.test(item)), asked.items);
  check('le clavier commence sur « Refuser » (une table ne se crée pas d\'un Entrée distrait) et la fenêtre tient dans le panneau 700 × 400', asked.focus === 'ask-no' && asked.inside, asked);
  check('pendant la question : la ligne dit « Envoi… », aucune de ces tables n\'existe, l\'app reste cachée, l\'explorateur est là', same((await listed()).map(row => row.slice(0, 2)), [['Premier.md', 'sending']])
    && !(await lab.rest.tables()).some(name => asked.items.some(item => item.includes(name))) && !(await appShown(frame)) && await frame.locator('.ex').isVisible(), { tables: await lab.rest.tables(), listed: await listed() });
  await shot('1b-question-tables');
  await sleep(1500);
  check('un clic hors de la fenêtre ne la ferme pas (charte)', (await frame.locator('.mod.ask').count()) === 1 && (await frame.locator('.mod-scrim').last().click({ position: { x: 4, y: 4 } }), await sleep(300), (await frame.locator('.mod.ask').count()) === 1));
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.imp-row[data-state="failed"], .imp-row[data-state="done"]').first().waitFor({ timeout: 180000 });
  const first = await listed();
  say(`   ligne : ${JSON.stringify(first)}`);
  check('l\'app a démarré derrière l\'explorateur : son cadre existe', Boolean(appFrame(page)));
  check('la personne ne l\'a jamais vue : le cadre de l\'app est resté caché pendant tout l\'import', watch.appSeen === 0 && watch.samples > 3, { ...watch, lastStates: [...watch.lastStates] });
  check('l\'explorateur n\'est jamais parti', watch.explorerGone === 0, watch.explorerGone);
  check('aucune fenêtre de GFS, aucune phrase en bandeau : la liste dit tout', watch.windows === 0 && watch.toasts === 0, { windows: watch.windows, toasts: watch.toasts });
  const text = first[0][2];
  const phrases = ['noWrite', 'refused', 'unknown', 'noStart', 'silent', 'error'].map(key => t(`ex.imp.${key}`, { name: 'Premier.md', app: 'Publipostage+', reason: '' }));
  check('l\'app ancienne ne fait pas le modèle : la ligne est en échec et dit pourquoi, avec le nom du fichier et celui de l\'app', first[0][1] === 'failed' && phrases.some(phrase => text.startsWith(phrase.slice(0, 20))) && text.includes('Premier.md') && text.includes('Publipostage+'), first);
  check('le titre dit « 1 fichier traité » : plus rien ne tourne', (await frame.locator('.imp-title').innerText()) === t('ex.imp.finished', { n: 1 }), await frame.locator('.imp-title').innerText());
  const tablesNow = await lab.rest.tables();
  check('GFS n\'a créé aucune de ses tables (ni fichiers, ni rangement) pour un modèle qui n\'a pas été écrit', !tablesNow.some(name => name.startsWith('GFS_')), tablesNow);
  const posed = tablesNow.filter(name => !tablesBefore.includes(name));
  say(`   tables que l'app a posées après l'accord : ${JSON.stringify(posed)}`);
  check('accordé : l\'app a créé ses tables, celles que la fenêtre nommait', posed.length >= 1 && asked.items.every(item => posed.some(name => item.includes(name))), { posed, items: asked.items });
  check('l\'explorateur est toujours là, la liste de « Moi » n\'a pas changé de forme', await frame.locator('.ex').isVisible() && (await rowOf(frame, 'Quittance de loyer').count()) === 1);
  say(`   états du document : ${before} → ${await states(lab)} (ce que l'app a pu écrire d'elle-même est à elle)`);
  await shot('2-echec');

  say('--- 2. le dépôt suivant repart, avec l\'app déjà là ---');
  await frame.locator('[data-fk="import-close"]').click();
  watch.samples = 0;
  await drop([files.second, files.csv]);
  await frame.locator('.imp-row').nth(1).waitFor({ timeout: 10000 });
  const mixed = await listed();
  check('un second Markdown et un CSV : le CSV est refusé d\'avance (format que personne ne reçoit), le Markdown part', mixed[1][1] === 'failed' && mixed[1][2] === t('ex.drop.unknown', { name: 'donnees.csv' }) && mixed[0][0] === 'Second.md', mixed);
  await frame.locator('.imp-row[data-name], .imp-row').first().waitFor();
  for (let i = 0; i < 1800 && (await frame.locator('.imp-row[data-state="sending"], .imp-row[data-state="waiting"]').count()); i++) await sleep(100);
  const second = await listed();
  say(`   lignes : ${JSON.stringify(second)}`);
  check('l\'app est déjà là : le second fichier est traité à son tour et dit son échec', second[0][1] === 'failed' && second[0][2].includes('Second.md'), second);
  check('toujours rien montré : ni l\'app, ni une fenêtre, ni une phrase, l\'explorateur est resté', watch.appSeen === 0 && watch.explorerGone === 0 && watch.windows === 0 && watch.toasts === 0, { ...watch, lastStates: [...watch.lastStates] });
  check('la question des tables n\'est pas reposée : l\'app a déjà ses tables', (await frame.locator('.mod.ask').count()) === 0);
  check('le clavier peut fermer la liste : le bouton « Fermer » est offert', (await frame.locator('[data-fk="import-close"]').count()) === 1);
  await frame.locator('[data-fk="import-close"]').click();
  watch.stop = true;
  await watching;
  const problems = [...lab.problems];

  say('--- 3. la personne refuse (Échap), dans un document où l\'app n\'a encore aucune table ---');
  const again = await open(context);
  const tablesFresh = await again.lab.rest.tables();
  check('ce document n\'a pas les deux tables que l\'app pose en démarrant', !tablesFresh.some(name => /TableLinks|UserProbe/.test(name)), tablesFresh);
  await again.drop([files.first]);
  await again.frame.locator('.mod.ask').waitFor({ timeout: 120000 });
  check('la même question se pose', (await windowOf(again.frame)).title === t('ex.imp.tables.title'));
  await again.page.keyboard.press('Escape');
  await again.frame.locator('.imp-row[data-state="failed"], .imp-row[data-state="done"]').first().waitFor({ timeout: 180000 });
  const refusedRows = await again.listed();
  say(`   ligne : ${JSON.stringify(refusedRows)}`);
  check('Échap refuse : la ligne dit « vous avez refusé que Publipostage+ crée ses tables »', same(refusedRows, [['Premier.md', 'failed', t('ex.imp.noTables', { name: 'Premier.md', app: 'Publipostage+' })]]), refusedRows);
  await sleep(4000); // l'app finit son démarrage après la réponse de GFS (sa table de reconnaissance de la personne) : la fenêtre ne s'est pas rouverte, le refus tient
  const tablesAfterRefusal = await again.lab.rest.tables();
  check('refusé : aucune table n\'est créée, ni par l\'app (même après sa réponse) ni par GFS', same(tablesAfterRefusal, tablesFresh), tablesAfterRefusal);
  check('la question n\'est pas reposée, l\'app reste cachée, l\'explorateur est resté', (await again.frame.locator('.mod.ask').count()) === 0 && !(await appShown(again.frame)) && await again.frame.locator('.ex').isVisible());
  await again.shot('3-refus-tables');
  again.watch.stop = true;
  await again.watching;
  check('rien d\'autre ne s\'est montré dans ce document non plus (ni app, ni fenêtre hors la question, ni phrase)', again.watch.appSeen === 0 && again.watch.explorerGone === 0 && again.watch.windows === 0 && again.watch.toasts === 0, { ...again.watch, lastStates: [...again.watch.lastStates] });
  problems.push(...again.lab.problems);

  // Le refus de la personne est dit à la console comme tout appel refusé (c'est voulu) : deux fois au plus ici (la table, puis la table de reconnaissance de la personne).
  const refusals = problems.filter(problem => /GFS_ANNULE\) : La personne a refusé que cette app crée ces tables/.test(problem));
  check('le refus est le seul avertissement de la console, un par lot refusé', refusals.length >= 1 && refusals.length <= 2, refusals);
  const unexpected = problems.filter(problem => !refusals.includes(problem) && !lab.allow.some(known => known.test(problem)) && !problem.includes('/prototype/apps/'));
  if (unexpected.length) say(JSON.stringify(unexpected, null, 1).slice(0, 1500));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
