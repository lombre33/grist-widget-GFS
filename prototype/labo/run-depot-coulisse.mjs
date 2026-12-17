// « Importer » en coulisse (choix du porteur du 01/12, « Un modèle déjà fait » ; contrats 5.4, point 1 ; js/broker/quiet-import.js) : un fichier d'app déposé dans l'explorateur part vers l'app, qui reste
// CACHÉE derrière l'explorateur, et la liste d'import dit ce qui s'est passé. Joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`) avec la vraie Publipostage+ (`bash build-mirror.sh`), à 700 × 400,
// le fichier arrivant comme un vrai fichier du système (lab-common.mjs, `fileDrop`).
//   bash vrai-serveur.sh && bash build-mirror.sh && REPO_DIR="$(realpath ../..)" node run-depot-coulisse.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
// Publipostage+ (la référence de GFS, à sa consigne 111 : `cd89e534`) fabrique le modèle en coulisse : le manifeste de GFS déclare `enCoulisse` pour ses six formats (Excel, Markdown, HTML, Word, OpenDocument et
// PowerPoint : l'article est grisé tant que l'extension « Diapositives » n'est pas active, et un dépôt est alors refusé avec la phrase de l'extension). Ce que l'essai mesure :
//   1. un document aux noms ANGLAIS (le cas normal depuis la 104) : un Markdown déposé fait démarrer l'app derrière l'explorateur ; elle veut créer ses tables, GFS le demande dans une fenêtre ; accordé, la ligne dit
//      « Importé », le modèle est écrit dans la table de l'app (nom sans la terminaison, texte du fichier), rien ne s'est montré (ni l'app, ni fenêtre, ni phrase), l'explorateur n'est jamais parti ;
//   2. le dépôt suivant repart avec l'app déjà là, sans reposer la question ; un CSV est refusé d'avance, un PowerPoint aussi tant que l'extension « Diapositives » n'est pas active (sa phrase) ; un nom déjà pris devient « nom (2) » ;
//   3. la personne refuse (Échap) la table que l'app veut poser en démarrant : aucune table n'est créée ; l'import, qui n'en a pas besoin, réussit (« Importé ») ;
//   4. un document aux noms d'AVANT (la table `Publipostage_Modeles`) : depuis la consigne 117 (`b17a3372`) l'app ne l'ouvre plus en coulisse, sa fenêtre « Mise à jour des noms de vos tables » que personne ne verrait :
//      elle répond `{ ouvert: false }` au bout de quelques secondes, la ligne dit « n'a pas pu lire ce fichier » et GFS ne range ni n'écrit rien (avant la 117 : l'import ne finissait pas, « n'a pas répondu »).
//      Le cas du document NEUF (aucune table de l'app) est dans `run-depot-coulisse-neuf.mjs`.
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
const disk = mkdtempSync(join(tmpdir(), 'gfs-coulisse-'));
const onDisk = (name, content) => { const path = join(disk, name); writeFileSync(path, content); return path; };
const files = { first: onDisk('Premier.md', '# Premier\n\nTexte du premier fichier déposé.'), second: onDisk('Second.md', '# Second\n\nTexte du second fichier déposé.'), csv: onDisk('donnees.csv', 'a,b\n1,2\n'), pptx: onDisk('Presentation.pptx', 'pas une vraie présentation') };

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

// Un document neuf avec GFS et la vraie Publipostage+ (qui déclare l'import en coulisse), prêt à recevoir un dépôt ; avec ce que l'essai lit et pose dessus. `english` : les tables de l'app
// aux noms anglais (le cas normal), sinon aux noms d'avant.
async function open(context, { english = true } = {}) {
  const lab = await openGfs(context, { lang, mirrors: true });
  const { page } = lab;
  await seedFiles(lab.frame, { english });
  await page.reload();
  lab.frame = await gfsFrame(page);
  const { frame } = lab;
  await frame.locator('.ls-row').first().waitFor();
  await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready' && document.body.dataset.gfsFirstRun === 'done', null, { timeout: 60000 }).catch(() => {});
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
  say('--- 1. un format que l\'app déclare « en coulisse » : la ligne part, rien ne s\'ouvre, le modèle est écrit ---');
  const before = await states(lab);
  const tablesBefore = await lab.rest.tables();
  check('le compte des états du document se lit', before > 0, before);
  check('le document est aux noms anglais : la table des modèles de l\'app est « Publipostage_Templates »', tablesBefore.includes('Publipostage_Templates') && !tablesBefore.includes('Publipostage_Modeles'), tablesBefore);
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
  check('aucune fenêtre de GFS autre que la question, aucune phrase en bandeau : la liste dit tout', watch.windows === 0 && watch.toasts === 0, { windows: watch.windows, toasts: watch.toasts });
  check('la ligne dit « Importé »', first.length === 1 && first[0][0] === 'Premier.md' && first[0][1] === 'done' && first[0][2] === t('ex.imp.added'), first);
  check('le titre dit « 1 fichier traité » : plus rien ne tourne', (await frame.locator('.imp-title').innerText()) === t('ex.imp.finished', { n: 1 }), await frame.locator('.imp-title').innerText());
  const written = (await lab.rest.rows('Publipostage_Templates')).filter(row => row.Name === 'Premier');
  check('le modèle est écrit dans la table de l\'app, sous le nom du fichier sans sa terminaison, du type « document », avec le texte du fichier', written.length === 1 && written[0].TemplateType === 'document'
    && String(written[0].Content).includes('Texte du premier fichier déposé'), written.map(row => ({ ...row, Content: String(row.Content).slice(0, 120) })));
  const tablesNow = await lab.rest.tables();
  check('GFS n\'a créé aucune de ses tables (ni fichiers, ni rangement) pour un modèle que l\'app range elle-même', !tablesNow.some(name => name.startsWith('GFS_')), tablesNow);
  const posed = tablesNow.filter(name => !tablesBefore.includes(name));
  say(`   tables que l'app a posées après l'accord : ${JSON.stringify(posed)}`);
  check('accordé : l\'app a créé ses tables, celles que la fenêtre nommait', posed.length >= 1 && asked.items.every(item => posed.some(name => item.includes(name))), { posed, items: asked.items });
  check('l\'explorateur est toujours là, la liste de « Moi » n\'a pas changé de forme', await frame.locator('.ex').isVisible() && (await rowOf(frame, 'Quittance de loyer').count()) === 1);
  await shot('2-importe');

  say('--- 2. le dépôt suivant repart, avec l\'app déjà là ---');
  await frame.locator('[data-fk="import-close"]').click();
  watch.samples = 0;
  await drop([files.second, files.csv, files.pptx]);
  await frame.locator('.imp-row').nth(2).waitFor({ timeout: 10000 });
  const mixed = await listed();
  check('un CSV est refusé d\'avance (format que personne ne reçoit)', mixed.some(row => row[0] === 'donnees.csv' && row[1] === 'failed' && row[2] === t('ex.drop.unknown', { name: 'donnees.csv' })), mixed);
  check('un PowerPoint aussi, tant que l\'extension « Diapositives » n\'est pas active : l\'article est grisé, le fichier refusé avec la phrase de l\'extension (la même qu\'au clic dans « Importer »)',
    mixed.some(row => row[0] === 'Presentation.pptx' && row[1] === 'failed' && row[2] === t('ex.lockedExtension', { name: lang === 'fr' ? 'Diapositives' : 'Slides' })), mixed);
  for (let i = 0; i < 1800 && (await frame.locator('.imp-row[data-state="sending"], .imp-row[data-state="waiting"]').count()); i++) await sleep(100);
  const second = await listed();
  say(`   lignes : ${JSON.stringify(second)}`);
  check('l\'app est déjà là : le second Markdown est importé à son tour', second.some(row => row[0] === 'Second.md' && row[1] === 'done' && row[2] === t('ex.imp.added')), second);
  check('le modèle « Second » est écrit', (await lab.rest.rows('Publipostage_Templates')).some(row => row.Name === 'Second' && String(row.Content).includes('Texte du second fichier déposé')));
  check('toujours rien montré : ni l\'app, ni une fenêtre, ni une phrase, l\'explorateur est resté', watch.appSeen === 0 && watch.explorerGone === 0 && watch.windows === 0 && watch.toasts === 0, { ...watch, lastStates: [...watch.lastStates] });
  check('la question des tables n\'est pas reposée : l\'app a déjà ses tables', (await frame.locator('.mod.ask').count()) === 0);
  await frame.locator('[data-fk="import-close"]').click();
  await drop([files.first]);
  await frame.locator('.imp-row').first().waitFor({ timeout: 10000 });
  for (let i = 0; i < 600 && (await frame.locator('.imp-row[data-state="sending"], .imp-row[data-state="waiting"]').count()); i++) await sleep(100);
  const names = (await lab.rest.rows('Publipostage_Templates')).map(row => row.Name);
  check('le même fichier déposé une seconde fois garde son nom pris : « Premier (2) », sans toucher au premier', names.includes('Premier') && names.includes('Premier (2)'), names);
  check('la liste d\'import dit « Importé » pour ce second dépôt', (await listed())[0][1] === 'done', await listed());
  await frame.locator('[data-fk="import-close"]').click();
  await shot('2b-apres-depôts');
  watch.stop = true;
  await watching;
  const problems = [...lab.problems];

  say('--- 3. la personne refuse (Échap) la table que l\'app veut poser en démarrant : l\'import, lui, n\'en a pas besoin ---');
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
  await sleep(4000); // l'app finit son démarrage après la réponse de GFS (sa table de reconnaissance de la personne) : la fenêtre ne s'est pas rouverte, le refus tient
  const tablesAfterRefusal = await again.lab.rest.tables();
  check('refusé : aucune table n\'est créée, ni par l\'app (même après sa réponse) ni par GFS', same(tablesAfterRefusal, tablesFresh), tablesAfterRefusal);
  // Le modèle, lui, n'a besoin que des tables de modèles, déjà là : l'import réussit sans la table refusée, et la ligne dit la vérité (le contrat 5.4 disait « pas importé » : relevé corrigé).
  check('l\'import n\'avait pas besoin de la table refusée : la ligne dit « Importé » (le modèle est écrit dans la table déjà là)', same(refusedRows, [['Premier.md', 'done', t('ex.imp.added')]]), refusedRows);
  check('le modèle « Premier » est dans la table de l\'app', (await again.lab.rest.rows('Publipostage_Templates')).some(row => row.Name === 'Premier' && String(row.Content).includes('Texte du premier fichier déposé')));
  check('la question n\'est pas reposée, l\'app reste cachée, l\'explorateur est resté', (await again.frame.locator('.mod.ask').count()) === 0 && !(await appShown(again.frame)) && await again.frame.locator('.ex').isVisible());
  await again.shot('3-refus-tables');
  again.watch.stop = true;
  await again.watching;
  check('rien d\'autre ne s\'est montré dans ce document non plus (ni app, ni fenêtre hors la question, ni phrase)', again.watch.appSeen === 0 && again.watch.explorerGone === 0 && again.watch.windows === 0 && again.watch.toasts === 0, { ...again.watch, lastStates: [...again.watch.lastStates] });
  problems.push(...again.lab.problems);

  say('--- 4. un document aux noms d\'avant : l\'app ouvre une fenêtre que personne ne voit ---');
  const old = await open(context, { english: false });
  await old.drop([files.first]);
  const started = Date.now();
  let oldRow = [];
  for (let i = 0; i < 2400; i++) {
    oldRow = await old.listed();
    if (oldRow.length && oldRow[0][1] !== 'sending') break;
    if (await old.frame.locator('.mod.ask').count()) { await old.frame.locator('[data-fk="ask-yes"]').click(); await sleep(500); }
    await sleep(100);
  }
  const hiddenWindow = await appFrame(old.page).evaluate(() => /noms de vos tables|names of your tables/i.test(document.body.innerText)).catch(() => false);
  say(`   CONSTAT : après ${Math.round((Date.now() - started) / 1000)} s la ligne dit ${JSON.stringify(oldRow)} ; la fenêtre des noms est dans le cadre caché de l'app : ${hiddenWindow}`);
  check('GFS ne reste pas bloqué : la ligne finit (en échec, avec le nom de l\'app) et rien n\'est rangé ni écrit par GFS', oldRow.length === 1 && oldRow[0][1] === 'failed' && oldRow[0][2].includes('Publipostage+') && !(await old.lab.rest.tables()).some(name => name.startsWith('GFS_')), oldRow);
  check('l\'app est restée cachée, l\'explorateur est resté', !(await appShown(old.frame)) && await old.frame.locator('.ex').isVisible());
  await old.shot('4-noms-d-avant');
  old.watch.stop = true;
  await old.watching;
  problems.push(...old.lab.problems);

  // Le refus de la personne est dit à la console comme tout appel refusé (c'est voulu) : deux fois au plus ici (la table, puis la table de reconnaissance de la personne).
  const refusals = problems.filter(problem => /GFS_ANNULE\) : La personne a refusé que cette app crée ces tables/.test(problem));
  check('le refus est le seul avertissement de la console, un par lot refusé', refusals.length >= 1 && refusals.length <= 2, refusals);
  // La lecture « légère » que l'app fait elle-même par `/sql` (son jeton de lecture, depuis son cadre sans origine) n'arrive pas dans ce labo : elle le dit sur la console du navigateur et lit la table autrement (`lightGet`, « réseau »).
  const appRead = problem => /\/sql\?q=SELECT.*Failed to load resource: net::ERR_FAILED/.test(problem);
  const unexpected = problems.filter(problem => !refusals.includes(problem) && !appRead(problem) && !lab.allow.some(known => known.test(problem)) && !problem.includes('/prototype/apps/'));
  if (unexpected.length) say(JSON.stringify(unexpected, null, 1).slice(0, 1500));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} finally {
  await browser.close();
  pages.close();
}
