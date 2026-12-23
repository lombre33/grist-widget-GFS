// Un seul écran vide (23/12, changement 6 de l'audit de l'interface du 22/12, contrats 6.4 point 54). L'audit comptait cinq formes d'écran vide, dont une qui écrivait un chemin de menus à
// suivre à la main. Ici, écran par écran : une icône, un titre, une phrase, un bouton, aux mesures du kit, au milieu de la place, sans rien à défiler ; et chaque bouton fait son geste.
// Joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à la vraie souris et au vrai clavier, à 700 × 400, dans un document sans aucun fichier.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-ecran-vide.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Les vues de l'explorateur : leur écran vide, leur nom seul dans le fil d'Ariane, « Nouveau », « Recevoir d'un autre document… ».
//   2. La recherche sans résultat : « Chercher partout », puis « Effacer la recherche ».
//   3. Dans une vue étroite, « Moi › » revient devant le nom d'une vue (le volet replié n'a plus cette ligne).
//   4. Les modules : l'annuaire, le guide, l'Atelier PDF, la galerie des modèles.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, fitPanel } from './lab-pdf.mjs';
import { seedFiles } from './seed.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);

// L'écran vide visible dans `scope` : ses textes, ses mesures, sa place dans celle qu'on lui laisse (`within`), et si quelque chose dépasse.
const emptyIn = (frame, scope, within) => frame.evaluate(([scope, within]) => {
  const root = [...document.querySelectorAll(`${scope} .gf-empty`)].find(node => node.getClientRects().length);
  if (!root) return null;
  const place = root.closest(within).getBoundingClientRect();
  const box = root.getBoundingClientRect();
  const icon = root.querySelector('.gf-empty-icon').getBoundingClientRect();
  const style = selector => { const node = root.querySelector(selector); if (!node) return null; const css = getComputedStyle(node); return `${css.fontSize} ${css.fontWeight}`; };
  const text = selector => { const node = root.querySelector(selector); return node ? node.textContent.trim() : ''; };
  const scroll = root.closest(within);
  return { title: text('.gf-empty-title'), text: text('.gf-empty-text'), icon: `${icon.width} × ${icon.height}`, titleFont: style('.gf-empty-title'), textFont: style('.gf-empty-text'),
    buttons: [...root.querySelectorAll('button')].map(node => ({ label: node.textContent.trim(), height: Math.round(node.getBoundingClientRect().height), off: node.getAttribute('aria-disabled') })),
    aside: Math.round(Math.abs((box.left + box.right) / 2 - (place.left + place.right) / 2)), above: Math.round(icon.top - place.top), below: Math.round(place.bottom - Math.max(...[...root.children].map(node => node.getBoundingClientRect().bottom))),
    overflow: scroll.scrollHeight - scroll.clientHeight };
}, [scope, within]);

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  run = await openGfs(context, { lang });
  const { page, frame } = run;
  check(`GFS est à 700 × 400 dans le vrai Grist (${lang}, ${scheme})`, Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await frame.locator('section.ex:not([hidden]) .empty .gf-empty').waitFor({ timeout: 30000 });
  await page.waitForTimeout(600);
  const shot = name => page.screenshot({ path: new URL(`shots/vide-${lang}-${scheme}-${name}.png`, import.meta.url).pathname });
  const escape = async () => { await page.keyboard.press('Escape'); await frame.locator('.mod').first().waitFor({ state: 'detached' }); };
  const crumbs = async () => (await frame.locator('.crumbs').innerText()).replace(/\s+/g, ' ').trim();
  // Une forme : icône de 32 px, titre 14/600, phrase 13, au milieu de la place (en largeur à 2 px près ; en hauteur, autant de vide dessus que dessous à 14 px près), rien à défiler.
  async function screen(name, key, { scope = '.ex-scroll', within = '.ex-scroll', text = `${key}.text`, buttons = [], middle = true, vars } = {}) {
    await page.waitForTimeout(250);
    const seen = await emptyIn(frame, scope, within);
    const shape = seen && seen.icon === '32 × 32' && seen.titleFont === '14px 600' && (!text || seen.textFont === '13px 400') && seen.aside <= 8 && seen.overflow <= 0 && (!middle || Math.abs(seen.above - seen.below) <= 28);
    check(`${name} : « ${seen ? seen.title : 'rien'} », la forme commune`, Boolean(shape) && seen.title === t(key, vars) && (!text || seen.text === t(text)) &&
      JSON.stringify(seen.buttons.map(each => each.label)) === JSON.stringify(buttons), seen);
    return seen;
  }

  say('--- 1. les vues de l\'explorateur ---');
  await screen('« Moi »', 'ex.emptyAll', { buttons: [t('ex.new')] });
  await shot('moi');
  await frame.locator('[data-fk="empty-new"]').click();
  await frame.locator('.menu .menu-item').first().waitFor();
  check('« Nouveau » de l\'écran vide ouvre le menu de la barre', (await frame.locator('.menu .menu-item').first().innerText()).includes(t('ex.newFolder')));
  await page.keyboard.press('Escape');
  await frame.locator('.menu').waitFor({ state: 'detached' });
  const views = [['opened', 'ex.opened', 'ex.emptyOpened', []], ['recent', 'ex.recent', 'ex.emptyAll', [t('ex.new')]], ['fav', 'ex.fav', 'ex.emptyFav', []], ['shared', 'rx.view', 'rx.empty', [t('rx.empty.go')]],
    ['trash', 'trash.view', 'trash.emptyList', []], ['pj', 'pj.view', 'pj.none', []]];
  for (const [view, label, key, buttons] of views) {
    await frame.locator(`.tr-row[data-view="${view}"]`).first().click();
    await screen(`« ${t(label)} »`, key, { buttons });
    check('… son nom seul dans le fil d\'Ariane, sans « Moi »', await crumbs() === t(label), await crumbs());
    await shot(view);
  }
  await frame.locator('.tr-row[data-view="shared"]').first().click();
  await frame.locator('[data-fk="empty-receive"]').click();
  await frame.locator('.mod', { hasText: t('sr.title') }).first().waitFor({ timeout: 15000 });
  check('« Recevoir d\'un autre document… » ouvre la fenêtre que « Nouveau > Importer » ouvrait', true);
  await shot('recevoir');
  await escape();

  say('--- 2. la recherche sans résultat ---');
  await seedFiles(frame);
  await frame.evaluate(() => location.reload());
  await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready', null, { timeout: 60000 });
  await frame.locator('section.ex:not([hidden]) .tr-row[data-path=""]').first().click(); // GFS rouvre la dernière vue
  await frame.locator('section.ex:not([hidden]) .ls-row').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  const count = await frame.locator('.ls-row').count();
  const folder = frame.locator('.ls-row.folder').first();
  const inside = await folder.count() ? (await folder.locator('.nm .t').innerText()).trim() : '';
  if (inside) await folder.dblclick();
  await frame.locator('.inp-search input').click();
  await page.keyboard.type('zzzz');
  if (inside) {
    await screen(`« zzzz » dans « ${inside} »`, 'ex.emptySearchHere', { text: '', buttons: [t('ex.scope.searchAll')], vars: { folder: inside } });
    await shot('recherche-dossier');
    await frame.locator('[data-fk="empty-everywhere"]').click();
  }
  await screen('« zzzz » partout', 'ex.emptySearch', { buttons: [t('ex.emptySearch.clear')] });
  await shot('recherche');
  await frame.locator('[data-fk="empty-clear"]').click();
  await page.waitForTimeout(300);
  check('« Effacer la recherche » : la liste revient, le champ est vide et garde le clavier', await frame.locator('.ls-row').count() >= 1 && await frame.locator('.inp-search input').inputValue() === '' &&
    await frame.evaluate(() => document.activeElement.type) === 'search', { avant: count, apres: await frame.locator('.ls-row').count() });

  say('--- 3. dans une vue étroite (480 × 400) ---');
  await frame.locator('.tr-row[data-view="fav"]').first().click();
  await fitPanel(page, frame, 480, 400);
  await page.waitForTimeout(400);
  check('le volet replié n\'a plus « Moi » : le fil d\'Ariane le garde devant la vue', await crumbs() === `${t('ex.me')} ${t('ex.fav')}` && !await frame.locator('.tr-row[data-path=""]').first().isVisible(), await crumbs());
  await shot('etroit');
  await frame.locator('.crumbs button', { hasText: t('ex.me') }).click();
  check('… et y ramène', await crumbs() === t('ex.me'), await crumbs());
  await fitPanel(page, frame);
  await page.waitForTimeout(400);

  say('--- 4. les modules ---');
  await frame.locator('.ex-rail .tb').nth(2).click();
  await frame.locator('.an-state .btn.primary').waitFor({ timeout: 30000 });
  await screen('l\'annuaire', 'an.none.title', { scope: '.an-state', within: '.an-body', text: 'an.none.text', buttons: [t('an.new')] });
  await shot('annuaire');
  await frame.locator('.ex-rail .tb').nth(0).click();
  await frame.locator('.ex-rail .tb').nth(3).click();
  await frame.locator('.gd-state .btn.primary').waitFor({ timeout: 30000 });
  await screen('le guide', 'gd.none.title', { scope: '.gd-state', within: '.gd-body', text: 'gd.none.text', buttons: [t('gd.new')] });
  await shot('guide');
  await escape();
  await frame.locator('.ex-rail .tb').nth(4).click();
  await frame.locator('.mod.at [data-fk="at-from-doc"]').waitFor({ timeout: 30000 });
  const atelier = await screen('l\'Atelier PDF', 'at.empty.title', { scope: '.at-empty', within: '.at-body', text: 'at.empty.text', buttons: ['fromDoc', 'fromComputer', 'fromImages'].map(key => t(`at.empty.${key}`)) });
  check('… ses trois départs', atelier.buttons.length === 3);
  await shot('atelier');
  await escape();
  await frame.locator('.ex-nav-row .btn.primary').click();
  await frame.locator('.menu .menu-item', { hasText: t('ex.templates') }).first().click();
  await frame.locator('.mod.tp .tp-card').first().waitFor({ timeout: 20000 });
  await frame.locator('.mod.tp input[type="search"]').click();
  await page.keyboard.type('zzzz');
  await screen('la galerie des modèles, sans résultat', 'tp.none', { scope: '.tp-none', within: '.tp-body', text: '', middle: false });
  await shot('modeles');
  await escape();

  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) { say('Ce que GFS a dit dans la console :', run.problems); await run.page.screenshot({ path: new URL(`shots/vide-${lang}-${scheme}-erreur.png`, import.meta.url).pathname }).catch(() => {}); }
  throw error;
} finally {
  await browser.close();
  pages.close();
}
