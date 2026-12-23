// L'explorateur sur une rangée en haut et une ligne en bas, les modules dans une barre à gauche avec leur nom (23/12, changement 1 de l'audit de l'interface du 22/12 : à 700 × 400, l'en-tête et le pied
// prenaient 141 px sur 400 et la liste montrait 8 fichiers). Joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à la vraie souris et au vrai clavier.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-explorateur-une-rangee.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. À 700 × 400 : la barre des modules à gauche (« Fichiers » enfoncé, Apps, Annuaire, Guide, Atelier PDF, Console, puis « Réglages » en bas), chaque nom écrit en entier ; l'en-tête sur une rangée, le pied sur
//      une ligne et sans case à cocher ; dix lignes de fichiers tiennent dans la liste ; le nom du fichier garde 116 px au moins ; rien ne déborde ni ne se coupe ; les textes se lisent (4,5:1).
//   2. La vraie souris : « Apps » ouvre sa fenêtre ; « Réglages » ouvre son menu à côté de la barre, dans le panneau, et Échap rend le clavier au bouton ; « Fichiers » donne le clavier à la liste.
//   3. La case des pièces jointes a quitté le pied : elle est dans la fenêtre « Poids du document », cochée, qu'un clic sur le total ouvre ; décochée, la phrase le dit.
//   4. Les autres largeurs : 640 (le portable du porteur : une rangée, les noms dans la barre, la liste sans « Par »), 600 (deux rangées en haut), 520 (la barre sans les noms), 400 (la barre passe en haut, le pied sur deux
//      lignes, les vues épinglées défilent : « Corbeille » s'atteint à la souris) ; à chacune, pas de défilement horizontal, les colonnes attendues, rien de coupé.
//   5. Un panneau bas (700 × 240) : la barre debout n'y tiendrait pas, elle se couche en haut avec ses noms ; « Réglages » reste dans le panneau et son menu s'atteint.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, fitPanel, shot, contrastProblems, closeModules } from './lab-pdf.mjs';
import { seedFiles } from './seed.mjs';
import { FOOT_LINE, ROW_HEIGHT, columnFaults, columnsAt, measureColumns } from './mesures-liste.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const HEAD_ROW = 48; // l'en-tête sur une rangée : 46 px (84 quand le titre et la barre d'outils avaient leur ligne)
const NAME_MIN = 116; // le nom d'un fichier à 700 px : 120 px en français, 117 en anglais (« Directory » et « workshop » élargissent la barre des modules de 4 px) ; 138 avant le 23/12
const NAME_LAPTOP = 118; // ce qu'il gardait à 640 px, le portable du porteur, avant le 23/12 : il n'y descend pas dessous (122 en français, 119 en anglais)
const RAIL_NAMES = ['ex.files', 'gfs.apps', 'an.tip', 'gd.tip', 'at.tip', 'cs.tip', 'set.menu'];

// Ce que l'écran montre du cadre de l'explorateur, à la largeur du moment.
const measure = frame => frame.evaluate(() => {
  const box = node => { const r = node.getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) }; };
  const shown = node => node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
  const rail = document.querySelector('nav.ex-rail');
  if (!rail) return null;
  const buttons = [...rail.querySelectorAll('.tb')].filter(shown);
  const hit = node => { const r = node.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return Boolean(top && node.contains(top)); };
  const scroll = document.querySelector('.ex-scroll');
  const listHead = document.querySelector('.ls-head');
  const name = document.querySelector('.ls-row .nm');
  const title = document.querySelector('.ex-title');
  const row = document.querySelector('.ex-nav-row');
  const rowItems = [...row.children].filter(shown).map(box);
  return {
    view: [innerWidth, innerHeight], overflow: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
    rail: box(rail), railLabel: rail.getAttribute('aria-label'),
    buttons: buttons.map(node => {
      const label = node.querySelector('.tb-lbl-t');
      return { text: node.textContent.trim(), named: Boolean(label) && shown(label), cut: Boolean(label) && shown(label) && label.scrollWidth > label.clientWidth + 1, inside: box(node).left >= box(rail).left && box(node).right <= box(rail).right + 1,
        tip: node.title, label: node.getAttribute('aria-label'), current: node.getAttribute('aria-current'), hit: hit(node), box: box(node) };
    }),
    head: box(document.querySelector('.ex-head')), rowTops: [Math.min(...rowItems.map(item => item.top)), Math.max(...rowItems.map(item => item.bottom))],
    rowCut: [...row.children].filter(shown).filter(node => !node.matches('.crumbs') && node.scrollWidth > node.clientWidth + 1).map(node => node.className),
    crumbs: box(document.querySelector('.crumbs')), foot: box(document.querySelector('.ex-foot')), footBoxes: document.querySelectorAll('.ex-foot input[type="checkbox"]').length,
    tree: box(document.querySelector('.ex-tree')), list: scroll ? box(scroll) : null, listHead: listHead ? box(listHead).height : 0, name: name ? Math.round(name.getBoundingClientRect().width) : null,
    title: { text: title.textContent.trim(), box: box(title.parentNode), names: document.querySelector('section.ex').getAttribute('aria-labelledby') === title.id },
  };
});

// La barre des modules : sept boutons dans l'ordre, chacun sous le doigt (rien ne le couvre), avec son info-bulle ; `named` : les noms sont écrits (dès 600 px), entiers.
function railFaults(seen, named) {
  const faults = [];
  const wanted = RAIL_NAMES.map(key => t(key));
  const texts = seen.buttons.map(button => button.text);
  if (texts.join('|') !== wanted.join('|')) faults.push(`les boutons sont ${texts.join(', ')} au lieu de ${wanted.join(', ')}`);
  if (seen.buttons[0] && seen.buttons[0].current !== 'page') faults.push('« Fichiers » devait être marqué comme l\'endroit où l\'on est');
  for (const button of seen.buttons) {
    if (!button.hit) faults.push(`« ${button.text} » est couvert`);
    if (!button.inside) faults.push(`« ${button.text} » sort de la barre`);
    if (!button.tip) faults.push(`« ${button.text} » n'a pas d'info-bulle`);
    if (named && (!button.named || button.cut)) faults.push(`le nom « ${button.text} » devait être écrit en entier (écrit : ${button.named}, coupé : ${button.cut})`);
    if (!named && button.named) faults.push(`à cette largeur « ${button.text} » ne devait garder que son icône`);
  }
  return faults;
}

// Le fil d'Ariane dans un sous-dossier (« Moi › Formation › Archives 2025 ») : sa largeur, « Moi » entier, le dossier où l'on est entier ou dit par son info-bulle. Laisse l'explorateur dans « Formation ».
async function deepCrumbs(page, frame) {
  const exact = text => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`);
  const folder = name => frame.locator('.ls-row.folder', { has: frame.locator('.t', { hasText: exact(name) }) });
  const up = frame.locator('nav.crumbs button').first(); // à la racine, le fil d'Ariane n'a pas de bouton
  if (await up.count()) await up.click();
  await folder('Formation').dblclick();
  await folder('Archives 2025').dblclick();
  await page.waitForTimeout(300);
  const found = await frame.evaluate(() => {
    const crumbs = document.querySelector('.crumbs');
    const root = crumbs.querySelector('button');
    const here = crumbs.querySelector('.here');
    return { width: Math.round(crumbs.getBoundingClientRect().width), text: crumbs.textContent.replace(/\s+/g, ' ').trim(), rootCut: root.scrollWidth > root.clientWidth + 1,
      here: here.textContent.trim(), hereCut: here.scrollWidth > here.clientWidth + 1, hereTip: here.title, hereWidth: Math.round(here.getBoundingClientRect().width) };
  });
  await frame.locator('nav.crumbs button', { hasText: exact('Formation') }).click();
  await frame.locator('.ls-row:not(.folder)').first().waitFor();
  await page.waitForTimeout(300);
  return found;
}
const crumbsFine = found => found.width >= 120 && !found.rootCut && found.here === 'Archives 2025' && found.hereWidth >= 60 && (!found.hereCut || found.hereTip === found.here);

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  run = await openGfs(context, { lang });
  const { page, frame } = run;
  check(`GFS est à 700 × 400 dans le vrai Grist (${lang}, ${scheme})`, Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seedFiles(frame, { heavy: { rows: 6, bytes: 2000 } }); // six fichiers de plus à la racine : treize lignes, plus que la liste n'en montre
  await frame.evaluate(() => location.reload());
  await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready', null, { timeout: 60000 });
  await frame.locator('section.ex:not([hidden]) .ls-row').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  const settings = frame.locator('.ex-rail .tb[aria-haspopup="menu"]');

  say('--- 1. à 700 × 400 : la barre des modules, une rangée, une ligne ---');
  let seen = await measure(frame);
  say('mesures :', seen);
  check('la barre des modules est là, à gauche, sur toute la hauteur, et porte son nom (« Modules »)', Boolean(seen) && seen.rail.left <= 12 && seen.rail.width >= 52 && seen.rail.width <= 72 && seen.rail.height >= 360 && seen.railLabel === t('ex.rail'), seen && seen.rail);
  check('ses boutons : Fichiers (où l\'on est), Apps, Annuaire, Guide, Atelier PDF, Console, puis Réglages ; chaque nom écrit en entier, chaque bouton sous le doigt', railFaults(seen, true).length === 0, railFaults(seen, true));
  check('« Réglages » est en bas de la barre, sous un vide ; son nom accessible reste entier', seen.buttons.at(-1).box.bottom >= seen.rail.bottom - 12 && seen.buttons.at(-1).box.top - seen.buttons.at(-2).box.bottom >= 40
    && seen.buttons.at(-1).label === t('set.tip'), seen.buttons.slice(-2));
  check(`l'en-tête tient sur une rangée (${HEAD_ROW} px au plus ; 84 avant) : flèches, fil d'Ariane, recherche, type, cloche et « Nouveau » sur la même ligne, rien de coupé`,
    seen.head.height <= HEAD_ROW && seen.rowTops[1] - seen.rowTops[0] <= 34 && seen.rowCut.length === 0, [seen.head, seen.rowTops, seen.rowCut]);
  check('le titre ne prend plus de ligne (1 px, hors de la vue), mais nomme toujours l\'explorateur pour un lecteur d\'écran', seen.title.box.height <= 1 && seen.title.box.width <= 1 && seen.title.text === t('ex.title') && seen.title.names, seen.title);
  check(`le pied tient sur une ligne (${FOOT_LINE} px au plus ; 57 avant) et n'a plus de case à cocher`, seen.foot.height <= FOOT_LINE && seen.footBoxes === 0, [seen.foot, seen.footBoxes]);
  const capacity = Math.floor((seen.list.height - seen.listHead) / ROW_HEIGHT);
  check('dix lignes de fichiers tiennent dans la liste (8 avant)', capacity >= 10, { liste: seen.list.height, entete: seen.listHead, lignes: capacity });
  check(`le nom d'un fichier garde ${NAME_MIN} px au moins, le volet des dossiers 150`, seen.name >= NAME_MIN && seen.tree.width >= 150, [seen.name, seen.tree.width]);
  check('le panneau ne défile ni en large ni en haut', seen.overflow[0] <= 0 && seen.overflow[1] <= 0, seen.overflow);
  let faults = columnFaults(await frame.evaluate(measureColumns), 700, '700 px');
  check(`la liste a ses colonnes (${columnsAt(700).join(', ')}), aucune cellule coupée, le total entier`, faults.length === 0, faults.map(item => item.text));
  const visible = await frame.evaluate(() => {
    const zone = document.querySelector('.ex-scroll').getBoundingClientRect();
    const rows = [...document.querySelectorAll('.ls-row')];
    return { rows: rows.length, whole: rows.filter(row => { const r = row.getBoundingClientRect(); return r.top >= zone.top - 0.5 && r.bottom <= zone.bottom + 0.5; }).length };
  });
  check('à la racine (treize lignes), dix se lisent en entier sans défiler', visible.rows >= 13 && visible.whole >= 10, visible);
  let deep = await deepCrumbs(page, frame);
  check('dans un sous-dossier, le fil d\'Ariane garde 120 px au moins, « Moi » entier, et le dossier où l\'on est se lit (entier, ou dit par son info-bulle)', crumbsFine(deep), deep);
  // Un fichier choisi : « Ouvrir » est actif. Grisé, il est à 3,64:1 : c'est le défaut des boutons grisés de l'audit du 22/12, traité avec « un seul grisé » (lot 2), pas ici.
  const choose = async () => { await frame.locator('.ls-row:not(.folder)').first().click(); await page.waitForTimeout(200); };
  await choose();
  for (const part of ['.ex-rail', '.ex-head', '.ex-foot', '.ex-tree']) check(`${part} : les textes se lisent (4,5:1)`, (await contrastProblems(frame, part)).length === 0, await contrastProblems(frame, part));
  await shot(frame, `une-rangee-${lang}-${scheme}-700`);

  say('--- 2. la vraie souris sur la barre des modules ---');
  await frame.locator('.ex-rail .tb', { hasText: t('gfs.apps') }).click();
  await frame.locator('.mod').first().waitFor({ timeout: 10000 });
  check('« Apps » ouvre sa fenêtre', (await frame.locator('.mod').count()) >= 1);
  await closeModules(page, frame);
  await settings.click();
  await frame.locator('.menu').first().waitFor();
  const menu = await frame.evaluate(() => {
    const r = document.querySelector('.menu').getBoundingClientRect();
    const rail = document.querySelector('.ex-rail').getBoundingClientRect();
    return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), rail: Math.round(rail.right), items: document.querySelectorAll('.menu:not(.menu-sub) .menu-item').length,
      view: [innerWidth, innerHeight], expanded: document.querySelector('.ex-rail .tb[aria-haspopup="menu"]').getAttribute('aria-expanded') };
  });
  check('« Réglages » ouvre son menu à côté de la barre (pas dessus), entier dans le panneau', menu.left >= menu.rail - 1 && menu.top >= 0 && menu.right <= menu.view[0] && menu.bottom <= menu.view[1] && menu.items >= 5 && menu.expanded === 'true', menu);
  await shot(frame, `une-rangee-${lang}-${scheme}-reglages`);
  await page.keyboard.press('Escape');
  await frame.locator('.menu').waitFor({ state: 'detached' });
  check('Échap ferme le menu et rend le clavier à « Réglages »', await settings.evaluate(node => document.activeElement === node && node.getAttribute('aria-expanded') === 'false'));
  await frame.locator('.ex-rail .tb[aria-current="page"]').click();
  check('« Fichiers » donne le clavier à la liste', await frame.evaluate(() => Boolean(document.activeElement && document.activeElement.closest('.ex-list'))));

  say('--- 3. la case des pièces jointes est dans « Poids du document » ---');
  await frame.locator('#ex-total').click();
  await frame.locator('.wd-pj input').waitFor({ timeout: 10000 });
  const sentence = () => frame.locator('.wd-pj-state').innerText().then(text => text.trim());
  check('un clic sur le total ouvre la fenêtre, avec la case cochée de départ', await frame.locator('.wd-pj input').isChecked(), await sentence());
  await frame.locator('.wd-pj input').click();
  check('décochée à la souris, la phrase dit que le total ne compte pas les pièces jointes', !(await frame.locator('.wd-pj input').isChecked()) && (await sentence()) === t('wd.pjOff'), await sentence());
  await frame.locator('.wd-pj input').click();
  await page.waitForTimeout(600);
  check('recochée, la phrase redonne le total avec les pièces jointes', (await frame.locator('.wd-pj input').isChecked()) && (await sentence()) !== t('wd.pjOff'), await sentence());
  check('la fenêtre se lit (4,5:1)', (await contrastProblems(frame, '.mod')).length === 0, await contrastProblems(frame, '.mod'));
  await shot(frame, `une-rangee-${lang}-${scheme}-poids`);
  await frame.locator('[data-fk="weight-close"]').click();
  await frame.locator('.mod').waitFor({ state: 'detached' });

  say('--- 4. les autres largeurs ---');
  for (const width of [640, 600, 520, 400]) {
    await fitPanel(page, frame, width, 400);
    await page.waitForTimeout(400);
    const tag = `${width} px`;
    deep = await deepCrumbs(page, frame);
    check(`${tag} : dans un sous-dossier, le fil d'Ariane garde 120 px au moins, « Moi » entier, le dossier où l'on est lisible`, crumbsFine(deep), deep);
    seen = await measure(frame);
    say(`${tag} :`, { rail: seen.rail, head: seen.head, foot: seen.foot, tree: seen.tree, crumbs: seen.crumbs, name: seen.name, overflow: seen.overflow });
    check(`${tag} : le panneau ne défile pas en large`, seen.overflow[0] <= 0, seen.overflow);
    check(`${tag} : la barre des modules ${width >= 600 ? 'garde ses noms, entiers' : 'ne garde que ses icônes'}, chaque bouton sous le doigt`, railFaults(seen, width >= 600).length === 0, railFaults(seen, width >= 600));
    if (width >= 640) check(`${tag} : l'en-tête reste sur une rangée, rien de coupé`, seen.head.height <= HEAD_ROW && seen.rowCut.length === 0, [seen.head, seen.crumbs, seen.rowCut]);
    else check(`${tag} : l'en-tête passe sur deux rangées, rien de coupé`, seen.head.height <= 2 * HEAD_ROW && seen.rowCut.length === 0, [seen.head, seen.rowCut]);
    if (width === 640) check(`${tag} (le portable du porteur) : le nom d'un fichier garde ${NAME_LAPTOP} px au moins, autant qu'avant`, seen.name >= NAME_LAPTOP, seen.name);
    if (width >= 520) check(`${tag} : la barre reste à gauche`, seen.rail.height > seen.rail.width && seen.rail.left <= 12, seen.rail);
    else check(`${tag} : la barre passe en haut, sur une rangée`, seen.rail.width > seen.rail.height && seen.rail.top <= 12 && seen.rail.height <= 44, seen.rail);
    faults = columnFaults(await frame.evaluate(measureColumns), width, tag);
    check(`${tag} : les colonnes sont ${columnsAt(width).join(', ')}, aucune cellule coupée, le pied ${width >= 520 ? 'sur une ligne' : 'entier'}`, faults.length === 0, faults.map(item => item.text));
    await choose();
    for (const part of ['.ex-rail', '.ex-head', '.ex-foot']) check(`${tag}, ${part} : les textes se lisent (4,5:1)`, (await contrastProblems(frame, part)).length === 0, await contrastProblems(frame, part));
    await shot(frame, `une-rangee-${lang}-${scheme}-${width}`);
  }
  // À 400 px les vues épinglées tiennent sur une rangée qui défile : la dernière s'atteint à la vraie souris (avant le 23/12 elle sortait du panneau, qui défilait en large).
  const trash = frame.locator('.tr-row[data-view="trash"]');
  await trash.scrollIntoViewIfNeeded();
  await trash.click();
  await page.waitForTimeout(400);
  const there = await frame.evaluate(() => ({ crumbs: document.querySelector('.crumbs').textContent.trim(), overflow: document.documentElement.scrollWidth - innerWidth }));
  check('400 px : « Corbeille », la dernière vue épinglée, s\'atteint à la souris sans que le panneau défile en large', there.crumbs.includes(t('trash.view')) && there.overflow <= 0, there);
  await settings.click();
  await frame.locator('.menu').first().waitFor();
  const narrowMenu = await frame.evaluate(() => { const r = document.querySelector('.menu').getBoundingClientRect(); const rail = document.querySelector('.ex-rail').getBoundingClientRect(); return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), rail: Math.round(rail.bottom), view: [innerWidth, innerHeight] }; });
  check('400 px : le menu « Réglages » s\'ouvre sous la barre, entier dans le panneau', narrowMenu.top >= narrowMenu.rail - 1 && narrowMenu.left >= 0 && narrowMenu.right <= narrowMenu.view[0] && narrowMenu.bottom <= narrowMenu.view[1], narrowMenu);
  await page.keyboard.press('Escape');

  say('--- 5. un panneau bas : la barre debout n\'y tiendrait pas (ses sept boutons demandent 336 px) ---');
  await fitPanel(page, frame, 700, 240);
  await page.waitForTimeout(400);
  seen = await measure(frame);
  say('700 × 240 :', { rail: seen.rail, head: seen.head, foot: seen.foot, overflow: seen.overflow });
  check('700 × 240 : la barre se couche en haut, ses sept boutons gardent leur nom, à côté de l\'icône, et restent sous le doigt', seen.rail.width > seen.rail.height && seen.rail.height <= 44 && railFaults(seen, true).length === 0,
    [seen.rail, railFaults(seen, true)]);
  check('700 × 240 : « Réglages » est dans le panneau, rien ne défile', seen.buttons.at(-1).box.bottom <= seen.view[1] && seen.buttons.at(-1).box.right <= seen.view[0] && seen.overflow[0] <= 0 && seen.overflow[1] <= 0,
    [seen.buttons.at(-1).box, seen.overflow]);
  check('700 × 240 : l\'en-tête reste sur une rangée, le pied sur une ligne', seen.head.height <= HEAD_ROW && seen.foot.height <= FOOT_LINE, [seen.head, seen.foot]);
  await settings.click();
  await frame.locator('.menu .menu-item').first().click(); // « Langue », la première ligne : elle doit s'atteindre à la souris (un sous-menu s'ouvre)
  check('700 × 240 : la première ligne du menu « Réglages » s\'atteint à la souris', (await frame.locator('.menu-sub').count()) === 1);
  await shot(frame, `une-rangee-${lang}-${scheme}-bas`);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await frame.locator('.menu').waitFor({ state: 'detached' });
  await fitPanel(page, frame, 700, 400);

  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}
