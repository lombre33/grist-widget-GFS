// Un fichier neuf, dès qu'il existe, est celui que la personne a sous les yeux (décision du porteur du 03/12, après un texte perdu dans un « Nouveau » jamais enregistré : « il faut absolument
// commencer à sauvegarder au premier caractère tapé » ; contrats 5.4, point 1 ; faits vérifiés 242), joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`) avec la vraie GFS et la vraie
// Publipostage+ (`bash build-mirror.sh` d'abord), à 700 × 400, à la vraie souris et au vrai clavier ; le rechargement est celui de la page de Grist :
//   1. le défaut du 03/12, rejoué : du texte tapé dans un « Nouveau » jamais enregistré n'est écrit nulle part dans Grist, et la page rechargée ramène à l'explorateur. VÉRIFIÉ depuis que
//      Publipostage+ écrit son fichier au premier geste (consigne 120, faite le 04/12) ; `PP_ECRIT_AU_PREMIER_GESTE=0` rejoue l'ancien constat (avant la 120) ;
//   2. « Nouveau » enregistré (un nom, « Enregistrer ») : le fichier entre dans « Ouverts » et le souvenir de l'onglet devient { lieu: fichier } ; la page rechargée rouvre CE fichier dans l'app,
//      avec son texte, sans phrase, l'explorateur fermé ;
//   3. depuis un dossier : le fichier est rangé dans ce dossier ET retenu comme fichier ouvert ; rechargé, il revient ;
//   4. console de GFS muette. (Le fichier retenu n'est pas pris quand la personne est partie ailleurs entre-temps, ni pour un import en coulisse, ni pour plusieurs fichiers : essais de
//      `test/created-files.test.mjs`.)
// REPO_DIR="$(realpath ../..)" node run-nouveau-reprise.mjs   (LAB_LANG=fr|en)
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check, constat } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { seedFiles } from './seed.mjs';
import { PAGE_PORT, openGfs, folders, names, goTo, waitFor } from './lab-pdf.mjs';

const lang = process.env.LAB_LANG || 'fr';
const { t } = createI18n(lang);
const MODELS = ['Publipostage_Templates', 'Publipostage_Modeles']; // les noms que l'app donne aujourd'hui, puis ceux d'avant (le document de labo les porte jusqu'à « Mettre à jour »)
// Publipostage+ écrit son fichier au premier geste depuis sa consigne 120 (faite le 04/12) : c'est le cas normal ; `PP_ECRIT_AU_PREMIER_GESTE=0` rejoue l'ancien constat.
const ATTENDU = process.env.PP_ECRIT_AU_PREMIER_GESTE !== '0';
const APP_URL = `http://127.0.0.1:${PAGE_PORT}/prototype/apps/publipostage/`;
const GFS_URL = `http://127.0.0.1:${PAGE_PORT}/prototype/`;
const exact = text => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
// Le labo seul : le contrôleur de GFS est posé sur `window` pour lire où il en est (le dépôt n'est pas touché).
const EXPOSE = { fichier: 'gfs.js', de: 'controller.start().catch(', vers: 'window.__gfs = controller;\ncontroller.start().catch(' };

const call = (page, method, path, body) => page.evaluate(async ([m, p, b]) => {
  const response = await fetch(p, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
  const text = await response.text();
  let json = null; try { json = JSON.parse(text); } catch { /* texte */ }
  return { status: response.status, json, text: text.slice(0, 400) };
}, [method, path, body]);
const rowsOf = async (run, table) => { const answer = await call(run.page, 'GET', `/api/docs/${run.docId}/tables/${table}/records`); return answer.status === 200 ? answer.json.records.map(row => ({ id: row.id, ...row.fields })) : null; };
// Les modèles du document, sous le nom de table que le document porte ; `Name`/`Nom` et `Content`/`Contenu` : les colonnes sous leurs deux noms.
const models = async run => {
  for (const table of MODELS) {
    const found = await rowsOf(run, table);
    if (found) return found.map(row => ({ ...row, Name: row.Name ?? row.Nom, Content: String(row.Content ?? row.Contenu ?? '') }));
  }
  return [];
};
const appFrame = page => page.frames().find(each => each.url().startsWith(APP_URL) && !each.isDetached());
const gfsFrame = async page => {
  for (let i = 0; i < 120; i++) {
    const frame = page.frames().find(each => each.url().startsWith(GFS_URL) && /access=full/.test(each.url()) && !each.isDetached());
    if (frame) return frame;
    await page.waitForTimeout(250);
  }
  return null;
};
const ready = frame => frame.waitForFunction(() => Boolean(document.body) && document.body?.dataset.gfs === 'ready', null, { timeout: 60000 });
const reload = async page => {
  await page.reload({ waitUntil: 'load' });
  const frame = await gfsFrame(page);
  await ready(frame);
  return frame;
};
const where = frame => frame.evaluate(() => ({
  open: window.__gfs.explorer.isOpen, session: window.__gfs.session ? window.__gfs.session.id : null, opened: window.__gfs.opened.keys(),
  toastShown: Boolean(document.getElementById('toast') && document.getElementById('toast').offsetParent),
}));
const memory = frame => frame.evaluate(() => { const key = Object.keys(sessionStorage).find(each => each.startsWith('gfs.rouvrir.')); return key ? JSON.parse(sessionStorage.getItem(key)) : null; });
const shown = page => { const frame = appFrame(page); return frame ? frame.evaluate(() => ({ id: String(Templates.getCurrentId()), name: (document.getElementById('template-name') || {}).value || '', text: document.querySelector('.ProseMirror') ? document.querySelector('.ProseMirror').textContent : '' })).catch(() => null) : Promise.resolve(null); };
const enter = async (frame, name) => {
  await frame.locator('.ls-row.folder', { has: frame.locator('.t', { hasText: exact(name) }) }).dblclick();
  await sleep(500);
};

// « Nouveau > Document » ; l'app s'ouvre sur un modèle vierge ; on y tape `text` à la vraie souris et au vrai clavier. `name` : on le nomme et on enregistre. Rend le cadre de l'app.
async function createDocument(run, { text, name = null }) {
  const { page, frame } = run;
  await frame.getByRole('button', { name: exact(t('ex.new')) }).click();
  await frame.getByRole('menuitem', { name: /^Document/ }).first().click();
  let app = null;
  for (let i = 0; i < 180 && !app; i++) { app = appFrame(page); if (!app) await sleep(500); }
  await app.waitForSelector('#btn-save', { timeout: 90000 });
  for (let i = 0; i < 40 && !(await app.locator('.ProseMirror p').count()); i++) {
    const create = app.getByRole('button', { name: lang === 'fr' ? /^Créer les tables$/ : /^Create the tables$/ });
    if (await create.count()) await create.click();
    await sleep(500);
  }
  await sleep(800);
  // une app déjà ouverte sur un fichier : le modèle vierge n'est là que quand plus aucune ligne n'est ouverte
  for (let i = 0; i < 60; i++) {
    const current = await app.evaluate(() => String(Templates.getCurrentId())).catch(() => 'x');
    if (current === 'null' || current === 'undefined') break;
    await sleep(500);
  }
  app = appFrame(page) || app;
  // la fenêtre « Mise à jour des noms de vos tables » que l'app pose sur un document aux noms d'avant : la personne l'accepte
  for (let i = 0; i < 5 && await app.locator('#nu-modal').count(); i++) {
    await app.locator('#nu-modal button:visible').first().click(); // « Mettre à jour » : la fenêtre n'a pas d'autre sortie ; GFS lit les deux jeux de noms
    await sleep(2500);
  }
  if (text === null) return app; // un « Nouveau » que la personne n'a pas touché
  await app.locator('.ProseMirror p').first().click(); // un vrai clic de souris au milieu du paragraphe
  await page.keyboard.type(text);
  await sleep(300);
  const typed = (await app.locator('.ProseMirror').first().textContent()) || '';
  if (!typed.includes(text)) say('  ! le texte tapé n\'est pas dans l\'éditeur :', JSON.stringify(typed.slice(0, 80)));
  if (name) {
    await app.locator('#btn-rename-template').click();
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
    await app.locator('#btn-save').click();
    for (let i = 0; i < 40 && !(await models(run)).some(row => row.Name === name); i++) await sleep(300);
  }
  return app;
}

// Un Grist de labo écoute sur 127.0.0.1 : Publipostage+ (`fixBaseUrl`, js/grist-api.js) y remplace l'adresse que Grist donne à l'API REST par l'origine de la page qui l'embarque (le `document.referrer`
// d'un sous-cadre est celle de GFS). Pour un Grist en ligne l'adresse n'est pas locale et rien ne change ; ici l'appel arriverait sur la page de GFS. Le labo le rend, tel quel, au vrai Grist (aucune réponse
// écrite par nous : seul l'en-tête qui autorise le cadre isolé est ajouté).
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
async function backToGrist(context) {
  await context.route(new RegExp(`^http://127\\.0\\.0\\.1:${PAGE_PORT}/o/`), async route => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const response = await route.fetch({ url: request.url().replace(`127.0.0.1:${PAGE_PORT}`, '127.0.0.1:8484') });
    return route.fulfill({ response, headers: { ...response.headers(), ...CORS } });
  });
}

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: 'light' });
  await backToGrist(context);
  const run = await openGfs(context, { lang, mirrors: true, patches: [EXPOSE] });
  const { page } = run;
  await seedFiles(run.frame);
  run.frame = await reload(page);
  await run.frame.locator('.ls-row').first().waitFor();

  say('--- 1. le défaut du 03/12 : du texte tapé dans un « Nouveau » jamais enregistré ---');
  const known1 = new Set((await models(run)).map(row => row.id));
  const fresh = async () => (await models(run)).filter(row => !known1.has(row.id));
  const check1 = ATTENDU ? check : constat;
  await createDocument(run, { text: 'T' }); // UN seul caractère
  await sleep(3000); // les trois secondes de la consigne 120
  const oneChar = await fresh();
  check1('un seul caractère tapé : le fichier existe déjà dans Grist, avec ce caractère, dans les trois secondes (consigne 120 de Publipostage+)', oneChar.length === 1 && oneChar[0].Content.includes('T'), { lignesAjoutees: oneChar.length, contenu: oneChar[0] && oneChar[0].Content });
  await page.keyboard.type('exte que personne ne doit perdre');
  await sleep(4000); // bien plus que le passage de l'enregistrement automatique (2,5 s)
  const all1 = await fresh();
  check1('la suite tapée est écrite dans la même ligne, sans autre fichier', all1.length === 1 && all1[0].Content.includes('Texte que personne ne doit perdre'), { lignesAjoutees: all1.length, contenu: all1[0] && all1[0].Content });
  const unsaved = await memory(run.frame);
  const first = (await models(run)).find(row => row.Content.includes('Texte que personne ne doit perdre'));
  if (ATTENDU) check('dès que la ligne existe, GFS la retient comme fichier ouvert : { lieu: fichier }', Boolean(first) && unsaved && unsaved.lieu === 'fichier' && unsaved.key === `publipostage:${first.id}`, { unsaved, first: first && first.id });
  else check('tant que rien n\'est écrit, GFS ne retient aucun fichier : { lieu: app }', unsaved && unsaved.lieu === 'app', unsaved);
  run.frame = await reload(page);
  if (ATTENDU) {
    const back1 = await waitFor(page, 'PP rouvre le fichier du premier caractère', async () => (((await shown(page)) || {}).text || '').includes('Texte que personne ne doit perdre'), 90000);
    check('la page rechargée rouvre CE fichier avec le texte tapé, sans passer par l\'explorateur (consigne 120, point 2)', back1, await shown(page));
    await run.frame.locator('#floater-files').click();
    await run.frame.locator('.ls-row').first().waitFor();
  } else {
    await sleep(1500);
    const lost = await where(run.frame);
    constat('la page rechargée rouvre le fichier neuf (PERDU aujourd\'hui : le texte tapé n\'a jamais été écrit, l\'explorateur revient)', !lost.open, lost);
  }

  say('--- 2. « Nouveau » enregistré : le fichier neuf est le fichier ouvert, la page rechargée le rouvre ---');
  if (!ATTENDU) {
    run.frame = await reload(page);
    await run.frame.locator('.ls-row').first().waitFor().catch(() => {});
  }
  const known = new Set((await models(run)).map(row => row.id));
  await createDocument(run, { text: 'Texte du fichier neuf', name: 'Neuf à la racine' });
  const made = (await models(run)).find(row => row.Name === 'Neuf à la racine' && !known.has(row.id));
  check('l\'app a écrit son fichier', Boolean(made), made);
  const key = made ? `publipostage:${made.id}` : '';
  const retained = await waitFor(page, 'le fichier neuf est dans « Ouverts »', async () => (await where(run.frame)).opened.includes(key), 20000);
  check('« Ouverts » compte le fichier neuf, comme après un double-clic', retained, await where(run.frame));
  await sleep(500);
  const mem = await memory(run.frame);
  check('le souvenir de l\'onglet est { lieu: fichier, key, name } (jamais dans le document)', mem && mem.lieu === 'fichier' && mem.key === key && Boolean(mem.name), mem);
  // Le nom du souvenir est celui de la liste que GFS tient : un fichier né « Document sans titre (2) » (consigne 120) puis renommé par la personne garde ce nom provisoire dans le
  // souvenir jusqu'à la prochaine lecture de la liste ; il ne sert qu'à la phrase « le fichier … n'existe plus » (js/broker/resume.js), la reprise passe par le numéro.
  constat('le souvenir porte le nom que la personne a donné (aujourd\'hui : le nom provisoire jusqu\'à la prochaine lecture de la liste)', mem && mem.name === 'Neuf à la racine', mem && mem.name);
  const t0 = performance.now();
  run.frame = await reload(page);
  const back = await waitFor(page, 'PP rouvre le fichier neuf', async () => ((await shown(page)) || {}).id === String(made && made.id), 90000);
  check('la page rechargée : Publipostage+ rouvre CE fichier neuf', back, await shown(page));
  const after = await where(run.frame);
  check('l\'explorateur est fermé derrière l\'app, sans phrase', !after.open && !after.toastShown && after.session === 'publipostage', after);
  check('le texte que la personne avait tapé est là', ((await shown(page)) || {}).text.includes('Texte du fichier neuf'), await shown(page));
  say('  temps :', { rouvertMs: Math.round(performance.now() - t0) });

  say('--- 3. depuis un dossier : rangé dans ce dossier ET retenu comme fichier ouvert ---');
  await run.frame.locator('#floater-files').click();
  await run.frame.locator('.ls-row').first().waitFor();
  await run.frame.getByRole('button', { name: exact(t('ex.new')) }).click();
  await run.frame.getByRole('menuitem', { name: new RegExp(`^${t('ex.newFolder')}`) }).click();
  await run.frame.locator('#nw-title').waitFor();
  await page.keyboard.type('Alpha');
  await page.keyboard.press('Enter');
  try { await run.frame.locator('[data-fk="ask-yes"]').click({ timeout: 3000 }); } catch { /* la table du rangement existe déjà */ }
  await sleep(1500);
  await goTo(run.frame, new RegExp(`^\\s*${t('ex.me')}\\s*\\d*\\s*$`));
  await enter(run.frame, 'Alpha');
  const known2 = new Set((await models(run)).map(row => row.id));
  await createDocument(run, { text: 'Texte rangé dans Alpha', name: 'Neuf dans Alpha' });
  const inAlpha = (await models(run)).find(row => row.Name === 'Neuf dans Alpha' && !known2.has(row.id));
  const key2 = inAlpha ? `publipostage:${inAlpha.id}` : '';
  check('« Ouverts » compte le fichier de « Alpha »', await waitFor(page, 'le fichier de Alpha est dans « Ouverts »', async () => (await where(run.frame)).opened.includes(key2), 20000), await where(run.frame));
  await sleep(2500); // GFS range derrière l'app
  run.frame = await reload(page);
  check('la page rechargée : le fichier de « Alpha » revient dans l\'app', await waitFor(page, 'PP rouvre le fichier de Alpha', async () => ((await shown(page)) || {}).id === String(inAlpha && inAlpha.id), 90000), await shown(page));
  await run.frame.locator('#floater-files').click();
  await run.frame.locator('.ls-row').first().waitFor();
  await goTo(run.frame, new RegExp(`^\\s*${t('ex.me')}\\s*\\d*\\s*$`));
  await enter(run.frame, 'Alpha');
  check('et il est bien rangé dans « Alpha »', (await names(run.frame)).includes('Neuf dans Alpha'), await names(run.frame));
  check('le dossier n\'a pas bougé de la racine : « Neuf à la racine » n\'y est pas', !(await names(run.frame)).includes('Neuf à la racine'), await names(run.frame));

  say('--- 4. « Nouveau » jamais touché, puis réglage « Enregistrement automatique » coupé ---');
  const rowsBefore4 = (await models(run)).length;
  const untouched = await createDocument(run, { text: null });
  await sleep(4000);
  check('un « Nouveau » que personne n\'a touché ne laisse aucune ligne (consigne 120, point 2)', (await models(run)).length === rowsBefore4, { lignes: (await models(run)).length, avant: rowsBefore4 });
  await untouched.locator('#btn-save').hover();
  await untouched.locator('#v2-btn-autosave').click();
  await sleep(500);
  const off = await untouched.locator('#v2-btn-autosave').getAttribute('aria-checked');
  check('le réglage est coupé par le menu d\'Enregistrer, à la vraie souris', off === 'false', { ariaChecked: off });
  await untouched.locator('.ProseMirror p').first().click();
  await page.keyboard.type('Texte tapé réglage coupé');
  await sleep(4000);
  const writtenOff = (await models(run)).some(row => row.Content.includes('Texte tapé réglage coupé'));
  const memoryOff = await memory(run.frame);
  // Décidé par le porteur le 03/12 : « dès que la personne fait une action, on enregistre, toujours » ; consigne 120, point 3 : un modèle neuf naît à son premier geste, réglage coupé ou non.
  constat('réglage coupé : un modèle neuf naît pourtant à son premier geste (consigne 120, point 3)', writtenOff, { ecrit: writtenOff, souvenir: memoryOff });
  await untouched.locator('#btn-save').hover();
  await untouched.locator('#v2-btn-autosave').click();
  await sleep(500);
  check('le réglage est rallumé, à la vraie souris', (await untouched.locator('#v2-btn-autosave').getAttribute('aria-checked')) === 'true', null);

  say('--- 5. la console de GFS ---');
  // La console de GFS : les avertissements et erreurs que l'app et son relais de labo font eux-mêmes (l'adresse locale du Grist de labo, ses appels REST de lecture) ne sont pas ceux de GFS.
  const own = problem => !/\/prototype\/apps\/|\/o\/docs\/api\/|\[GristAPI\]/.test(problem) && !run.allow.some(known => known.test(problem));
  const unexpected = run.problems.filter(own);
  check('aucun avertissement ni erreur de GFS', unexpected.length === 0, unexpected.slice(0, 5));
} finally {
  await browser.close();
  pages.close();
}
