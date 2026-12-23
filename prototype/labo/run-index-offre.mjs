// La proposition de l'index des noms (23/12, étude « Première ouverture de GFS », lot B ; js/explorer/index-offer.js ; contrats 2.4 point 5), dans un VRAI serveur Grist
// (Docker 1.7.19, `vrai-serveur.sh`), sous Chromium. Le pare-feu de la DINUM est joué par un refus de `/sql` (la requête échoue sans réponse, comme un 403 sans en-tête CORS) :
// GFS lit alors chaque table de fichiers en entier. Un document de 14 Mo de modèles (4 × 3,5 Mo : au-dessus des 10 Mo où l'on propose) :
//   1. la liste se lit en entier (`stats.refused`), le bandeau « Créer l'index des noms… » paraît, avec sa phrase en secondes et ses deux boutons ;
//   2. à 700 × 400 le bandeau tient (le texte passe à la ligne, les boutons restent visibles) ; en clair et en sombre, en français et en anglais ;
//   3. « Plus tard » le retire, et il ne revient pas à la page rechargée du même onglet ;
//   4. un onglet neuf le montre de nouveau ; « Créer l'index des noms… » ouvre la fenêtre d'accord du geste ; « Annuler » la ferme et le bandeau reste ;
//   5. « Créer » écrit l'index (Grist recharge le cadre, ou non) : la liste vient de l'index (`stats.indexed`), le bandeau est parti, et la liste n'a plus lu le contenu des modèles ;
//   6. quand la lecture légère PASSE (rien n'est refusé), le même document n'a pas de bandeau (l'index est déjà là, mais le refus n'a plus lieu d'être de toute façon).
//   REPO_DIR="$(realpath ../..)" node run-index-offre.mjs        (Grist sur 8484 : `bash vrai-serveur.sh`)
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { seedFiles } from './seed.mjs';

const REPO = process.env.REPO_DIR || new URL('../..', import.meta.url).pathname;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const gfsFrame = page => page.frames().find(each => /prototype\/index\.html/.test(each.url()) && /access=full/.test(each.url()) && !each.isDetached());
const statsOf = frame => frame.evaluate(() => { try { return JSON.parse(document.body.dataset.explorerStats || 'null'); } catch (error) { return null; } });

const pluginApi = await requireServer();
createServer(serve(REPO, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let failed = false;
try {
  const context = await newContext(browser, pluginApi, { colorScheme: 'light' });
  context.setDefaultTimeout(120000);
  const refuse = route => route.abort('failed');
  const lab = await openGfs(context, { lang: 'fr', mirrors: true });
  const { page } = lab;
  await seedFiles(lab.frame, { english: true, heavy: { rows: 4, bytes: 3500000 } });
  say('document semé : 4 modèles lourds');
  await context.route(/\/api\/docs\/[^/]+\/sql/, refuse);

  // Une page neuve de l'onglet : le souvenir du poids de GFS (navigateur) et « plus tard » (onglet) sont effacés ; rend le cadre de GFS quand la liste est affichée.
  async function reopen({ clear = true } = {}) {
    const before = gfsFrame(page);
    if (before && clear) await before.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (error) { /* rien */ } }).catch(() => {});
    await page.reload();
    let frame = null;
    for (let k = 0; k < 600 && !frame; k++) { frame = gfsFrame(page); await sleep(100); }
    await frame.waitForFunction(() => document.body && document.body.dataset.gfs === 'ready', null, { timeout: 120000 });
    if (await frame.locator('.mod-scrim').count()) { await page.keyboard.press('Escape'); await frame.locator('.mod-scrim').waitFor({ state: 'detached' }).catch(() => {}); }
    await frame.locator('.ls-row').first().waitFor({ timeout: 120000 });
    return frame;
  }
  const bannerOf = frame => frame.locator('[data-index-offer]');
  const settle = async frame => { for (let k = 0; k < 100 && !(await bannerOf(frame).count()); k++) await sleep(100); };

  // ----- 1 et 2. La lecture légère refusée : tout se lit en entier, le bandeau propose l'index.
  let frame = await reopen();
  await settle(frame);
  const stats = await statsOf(frame);
  say('lecture :', JSON.stringify({ light: stats && stats.light, refused: stats && stats.refused, indexed: stats && stats.indexed, bytes: stats && stats.bytes, ms: stats && stats.ms }));
  check('la lecture légère est refusée : la liste a lu les tables en entier', stats && stats.refused === true && stats.light === false && stats.indexed === false, stats);
  check('le document pèse plus de 10 Mo de fichiers', stats && stats.bytes >= 10 * 1024 * 1024, stats && stats.bytes);
  check('le bandeau de l\'index paraît', (await bannerOf(frame).count()) === 1);
  const text = await bannerOf(frame).innerText();
  say('bandeau :', text.replace(/\s+/g, ' '));
  check('sa phrase dit le refus et les secondes de la lecture', /refusée/.test(text) && /environ \d+ s/.test(text), text);
  check('ses deux boutons : « Créer l\'index des noms… » et « Plus tard »', await bannerOf(frame).getByRole('button', { name: 'Créer l’index des noms…' }).count() === 1
    && await bannerOf(frame).getByRole('button', { name: 'Plus tard' }).count() === 1);
  await page.setViewportSize({ width: 700, height: 400 });
  await sleep(300);
  const box = await bannerOf(frame).boundingBox();
  const create = await bannerOf(frame).getByRole('button', { name: 'Créer l’index des noms…' }).boundingBox();
  say('bandeau à 700 × 400 :', JSON.stringify({ h: Math.round(box.height), w: Math.round(box.width), bouton: create && { x: Math.round(create.x), w: Math.round(create.width) } }));
  check('à 700 × 400 le bandeau tient (moins de 90 px de haut, bouton dans la largeur)', box.height < 90 && create && create.x + create.width <= box.x + box.width + 1, box);
  await (await frame.frameElement()).screenshot({ path: process.env.SHOT || '/tmp/index-offre-clair.png' });
  await page.emulateMedia({ colorScheme: 'dark' });
  await sleep(300);
  await (await frame.frameElement()).screenshot({ path: '/tmp/index-offre-sombre.png' });
  await page.emulateMedia({ colorScheme: 'light' });

  // ----- 3. « Plus tard » : parti, et il ne revient pas à la page rechargée du même onglet.
  await bannerOf(frame).getByRole('button', { name: 'Plus tard' }).click();
  await sleep(300);
  check('« Plus tard » retire le bandeau', (await bannerOf(frame).count()) === 0);
  frame = await reopen({ clear: false });
  await sleep(3000);
  check('rechargée dans le même onglet, la page ne le remontre pas', (await bannerOf(frame).count()) === 0);

  // ----- 4. Un onglet neuf le montre ; « Créer » ouvre la fenêtre d'accord, « Annuler » la ferme et le bandeau reste.
  frame = await reopen();
  await settle(frame);
  check('un onglet neuf remontre le bandeau', (await bannerOf(frame).count()) === 1);
  await bannerOf(frame).getByRole('button', { name: 'Créer l’index des noms…' }).click();
  await frame.locator('.mod.ask').waitFor({ timeout: 30000 });
  const question = (await frame.locator('.mod.ask').innerText()).replace(/\s+/g, ' ');
  say('fenêtre d\'accord :', question.slice(0, 260));
  check('la fenêtre d\'accord de l\'index s\'ouvre (elle dit ce que Grist ajoute)', /index/i.test(question), question);
  await frame.locator('[data-fk="ask-no"], .mod.ask .btn:has-text("Annuler")').first().click();
  await frame.locator('.mod.ask').waitFor({ state: 'detached' });
  check('« Annuler » : rien n\'est créé, le bandeau reste', (await bannerOf(frame).count()) === 1);

  // ----- 5. « Créer » : l'index s'écrit, Grist recharge le cadre, la liste vient de l'index et le bandeau s'en va.
  await bannerOf(frame).getByRole('button', { name: 'Créer l’index des noms…' }).click();
  await frame.locator('.mod.ask').waitFor({ timeout: 30000 });
  // Grist recharge parfois le cadre sur place (le même objet de Playwright), parfois non : un repère posé dans l'ancien document dit s'il l'a fait ; ce qui compte
  // est la fin, une liste qui vient de l'index.
  await frame.evaluate(() => { window.__avantIndex = true; });
  const t0 = Date.now();
  await frame.locator('[data-fk="ask-yes"]').click();
  let again = null;
  for (let k = 0; k < 480 && !again; k++) {
    await sleep(250);
    const candidate = gfsFrame(page);
    const done = candidate && await candidate.evaluate(() => {
      try { return Boolean(JSON.parse(document.body.dataset.explorerStats || 'null').indexed); } catch (error) { return false; }
    }).catch(() => false);
    if (done) again = candidate;
  }
  check('l\'index s\'écrit et la liste en vient', Boolean(again));
  const reloaded = again ? await again.evaluate(() => !window.__avantIndex).catch(() => null) : null;
  say(`index créé, liste depuis l'index après ${Date.now() - t0} ms ; cadre rechargé par Grist : ${reloaded}`);
  frame = again || gfsFrame(page);
  await frame.locator('.ls-row').first().waitFor({ timeout: 120000 });
  await sleep(4000);
  const indexed = await statsOf(frame);
  say('lecture avec l\'index :', JSON.stringify({ refused: indexed && indexed.refused, indexed: indexed && indexed.indexed, ms: indexed && indexed.ms }));
  check('la liste vient de l\'index (sans lire le contenu des modèles)', indexed && indexed.indexed === true, indexed);
  check('le bandeau s\'en est allé', (await bannerOf(frame).count()) === 0);

  // ----- 6. La lecture légère passe : le même document, sans refus de `/sql`, n'a pas de bandeau.
  await context.unroute(/\/api\/docs\/[^/]+\/sql/, refuse);
  frame = await reopen();
  await sleep(3000);
  const open = await statsOf(frame);
  check('sans refus de `/sql`, la lecture n\'est pas « refusée » et le bandeau ne paraît pas', open && open.refused === false && (await bannerOf(frame).count()) === 0, open);
} catch (error) {
  failed = true;
  say('ERREUR', error && error.stack || error);
}
await browser.close().catch(() => {});
process.exit(failed ? 1 : (process.exitCode || 0));
