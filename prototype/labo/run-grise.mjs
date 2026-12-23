// Un seul grisé (23/12, changement 5 de l'audit de l'interface du 22/12, contrats 6.4 point 53). L'audit comptait quatre rendus d'un bouton indisponible (bleu pâle, gris transparent, pointillé,
// texte gris) et des textes jusqu'à 1,6:1. Ici, écran par écran, tout ce qui est grisé et visible : le contraste de son texte, l'opacité, le trait, le pointeur, sa raison.
// Joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à la vraie souris et au vrai clavier, à 700 × 400.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-grise.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. L'explorateur : « Ouvrir » sans fichier choisi dit au survol et au clic d'en choisir un ; Échap, sans rien d'ouvert, ne dit rien.
//   2. Le menu « Nouveau », la fenêtre « Thème », « Partager… » (« Prévenir par e-mail », 3,64:1 avant), « Depuis un modèle… » et un modèle grisé, la console, l'Atelier PDF vide.
//   3. L'annuaire : la phrase de la lecture (jamais « null »), la liste, « Modifier », « Régler l'annuaire » et ses sept onglets.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, openRowMenu } from './lab-pdf.mjs';
import { seedFiles } from './seed.mjs';
import { ROW, openSettings, clickSettingsRow } from './reglages-gestes.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);

// Ce qui est grisé et visible, au-dessus de tout : le plus faible contraste de ses textes et de ses icônes sur le fond peint, l'opacité (celle des parents comprise), le trait, le pointeur, la raison.
const greyedNow = frame => frame.evaluate(() => {
  const parse = value => {
    const modern = value.match(/color\(srgb ([^)]+)\)/);
    const [r, g, b, a = 1] = (modern ? modern[1] : (value.match(/rgba?\(([^)]+)\)/) || ['', '0 0 0 0'])[1]).split(/[\s,/]+/).filter(Boolean).map(Number);
    return modern ? { r: r * 255, g: g * 255, b: b * 255, a } : { r, g, b, a };
  };
  const over = (top, under) => ({ r: top.r * top.a + under.r * (1 - top.a), g: top.g * top.a + under.g * (1 - top.a), b: top.b * top.a + under.b * (1 - top.a), a: 1 });
  const channel = value => { const c = value / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const light = ({ r, g, b }) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  const ratio = (a, b) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);
  const chain = node => { const all = []; for (let each = node; each; each = each.parentElement) all.push(each); return all; };
  const behind = node => chain(node).reverse().reduce((under, each) => over(parse(getComputedStyle(each).backgroundColor), under), { r: 255, g: 255, b: 255, a: 1 });
  const opacity = node => chain(node).reduce((product, each) => product * Number(getComputedStyle(each).opacity), 1);
  const written = node => node.tagName === 'svg' || [...node.childNodes].some(child => child.nodeType === 3 && child.textContent.trim());
  const found = [];
  for (const node of document.querySelectorAll('[aria-disabled="true"], button:disabled, .an-set-input:disabled')) {
    const box = node.getBoundingClientRect();
    if (box.width < 3 || box.bottom <= 0 || box.top >= innerHeight || getComputedStyle(node).visibility === 'hidden') continue;
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    if (!top || !(node.contains(top) || top.contains(node))) continue;
    const style = getComputedStyle(node);
    const inks = [node, ...node.querySelectorAll('*')].filter(written).concat(node.tagName === 'INPUT' ? [node] : []);
    const alpha = opacity(node);
    found.push({ name: (node.getAttribute('aria-label') || node.textContent || node.value || '').trim().slice(0, 40), class: String(node.className).slice(0, 40), alpha, cursor: style.cursor,
      contrast: inks.length ? Math.round(100 * Math.min(...inks.map(each => { const ink = parse(getComputedStyle(each).color); return ratio(over({ ...ink, a: ink.a * alpha }, behind(each)), behind(each)); }))) / 100 : null,
      // la raison : l'info-bulle, ou la phrase écrite dans la ligne d'un menu
      why: Boolean(node.title || node.dataset.reason || (node.classList.contains('menu-item') && node.children.length > 2)) });
  }
  return found;
});
const faults = list => list.filter(each => each.alpha !== 1 || each.cursor !== 'help' || !each.why || (each.contrast !== null && each.contrast < 4.5));
const seenAll = [];
async function screen(frame, name, { least = 1 } = {}) {
  const list = await greyedNow(frame);
  seenAll.push(...list);
  check(`${name} : ${list.length} contrôle(s) grisé(s), tous lisibles (4,5:1), opaques, avec leur raison`, list.length >= least && faults(list).length === 0, faults(list).length ? faults(list) : list.map(each => each.name));
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  run = await openGfs(context, { lang });
  const { page, frame } = run;
  check(`GFS est à 700 × 400 dans le vrai Grist (${lang}, ${scheme})`, Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seedFiles(frame);
  await frame.evaluate(() => location.reload());
  await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready', null, { timeout: 60000 });
  await frame.locator('section.ex:not([hidden]) .ls-row').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  const escape = async () => { await page.keyboard.press('Escape'); await frame.locator('.mod').first().waitFor({ state: 'detached' }); };
  const notice = () => frame.evaluate(() => [...document.querySelectorAll('.status')].filter(node => node.getClientRects().length).map(node => node.textContent.trim()).join());
  const shot = name => page.screenshot({ path: new URL(`shots/grise-${lang}-${scheme}-${name}.png`, import.meta.url).pathname });
  // Au vrai clic : `click()` de Playwright attend qu'un bouton grisé ne le soit plus.
  const press = async locator => { const box = await locator.boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(300); };

  say('--- 1. l\'explorateur ---');
  await screen(frame, 'l\'explorateur', { least: 3 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  check('Échap, sans rien d\'ouvert : aucun message', await notice() === '', await notice());
  const open = frame.locator('.ex-foot .btn', { hasText: t('ex.open') }).first();
  check('« Ouvrir » sans fichier choisi : la raison au survol', await open.getAttribute('title') === t('ex.openNone'), await open.getAttribute('title'));
  await press(open);
  check('… et au clic', (await notice()).includes(t('ex.openNone')), await notice());
  await frame.locator('.ls-row').last().click();
  check('un fichier choisi : « Ouvrir » n\'a plus de raison', !(await open.getAttribute('title')), await open.getAttribute('title'));

  say('--- 2. les menus et les fenêtres ---');
  await frame.locator('.ex-nav-row .btn.primary').click();
  await frame.locator('.menu .menu-item').first().waitFor();
  await screen(frame, 'le menu « Nouveau »');
  await frame.locator('.menu .menu-item', { hasText: t('ex.templates') }).first().click();
  await frame.locator('.mod.tp .tp-card').first().waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
  await screen(frame, '« Depuis un modèle… »');
  const locked = frame.locator('.tp-card[aria-disabled="true"]').first();
  await locked.scrollIntoViewIfNeeded();
  await press(locked);
  await screen(frame, 'un modèle grisé, choisi', { least: 2 });
  await shot('modele');
  await escape();
  await openSettings(frame);
  await clickSettingsRow(frame, ROW.theme);
  await frame.locator('.mod').first().waitFor();
  await page.waitForTimeout(400);
  await screen(frame, '« Thème »');
  await escape();
  await openRowMenu(frame, 'Quittance de loyer');
  await frame.locator('.menu .menu-item', { hasText: t('share.menu') }).first().click();
  await frame.locator('.mod.sh [data-fk="share-mail"]').waitFor({ timeout: 15000 });
  await page.waitForTimeout(500);
  await screen(frame, '« Partager… » (« Prévenir par e-mail »)');
  await shot('partager');
  await escape();
  await frame.locator('.ex-rail .tb').nth(5).click();
  await frame.locator('.mod.cs').waitFor({ timeout: 20000 });
  await page.waitForTimeout(500);
  await screen(frame, 'la console', { least: 4 });
  await escape();
  await frame.locator('.ex-rail .tb').nth(4).click();
  await frame.locator('.mod.at [data-fk="at-from-doc"]').waitFor({ timeout: 30000 });
  await page.waitForTimeout(400);
  await screen(frame, 'l\'Atelier PDF vide', { least: 10 });
  await shot('atelier');
  await escape();

  say('--- 3. l\'annuaire ---');
  await seedAnnuaire(frame);
  await frame.evaluate(async config => {
    const { AnnuaireStore } = await import(new URL('js/annuaire/annuaire-store.js', location.href).href);
    await new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true }).create({ name: 'Essai', table: 'Personnes', config });
    // ce que dit la fenêtre pendant qu'elle lit : relevé à chaque changement
    window.saidWhileReading = [];
    new MutationObserver(() => { const state = document.querySelector('.an-state .gf-empty-title'); if (state) window.saidWhileReading.push(state.parentElement.textContent); }).observe(document.body, { childList: true, subtree: true });
  }, { v: 1, name: 'Nom', title: 'Poste', email: 'Email', levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }], fields: [{ col: 'Contrat', filter: true, list: false }], columns: ['email'], relations: [] });
  await frame.locator('.ex-rail .tb').nth(2).click();
  await frame.locator('.an-list .an-person').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(500);
  const said = await frame.evaluate(() => window.saidWhileReading);
  check('pendant la lecture : « Lecture de l’annuaire… », jamais « null »', said.some(text => text.includes(t('an.loading'))) && said.every(text => !/null/.test(text)), said);
  await screen(frame, 'l\'annuaire', { least: 2 });
  await frame.locator('.an-list .an-person').nth(1).click();
  await frame.locator('[data-act="edit"]').first().click();
  await frame.locator('.mod:not(.an) .mod-foot .btn.primary').waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
  await screen(frame, '« Modifier la fiche »');
  await page.keyboard.press('Escape');
  await frame.locator('.mod:not(.an)').first().waitFor({ state: 'detached' });
  await frame.locator('[data-act="configure"]').first().click();
  await frame.locator('.mod:not(.an) [role="tab"]').first().waitFor({ timeout: 15000 });
  const tabs = frame.locator('.mod:not(.an) [role="tab"]');
  for (let at = 0; at < await tabs.count(); at += 1) {
    await tabs.nth(at).click();
    await page.waitForTimeout(300);
    await screen(frame, `« Régler l'annuaire », ${(await tabs.nth(at).textContent()).trim()}`, { least: 0 });
    if (at === 3) await shot('regler-champs');
  }
  check(`en tout, ${seenAll.length} contrôles grisés mesurés`, seenAll.length >= 40, seenAll.length);

  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}
