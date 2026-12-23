// Le 5e bouton de la barre, « Fichiers ouverts », et le 6e, « LanguageTool » (12/11), sous Firefox (règle du 03/11 : toute nouvelle interface ajoute ses mesures à ce banc ; décision d'Antoine du 11/11). La vraie barre de index.html, le vrai `Dock` et le
// vrai `OpenedBar` (test/pages/barre-ouverts.js) sur des fichiers d'essai, avec les feuilles de style de index.html. Ce que l'essai mesure, à 700 × 400 (et la liste à 400 px de large), en français et en anglais, en clair
// et en sombre, à la vraie souris et au vrai clavier : les onze boutons dans l'ordre (23/12 : celui de la barre de l'explorateur) et la barre de 34 × 334 ; le bouton grisé sans fichier ouvert et son menu (titre, article grisé qui explique, « Ouvrir un autre
// fichier… ») ; la pastille et le nom qui portent le nombre ; chaque ligne (28 px, contenu dans la ligne, fichier affiché en gras avec son mot, indice de l'app, croix de 24 px au moins) ; un clic sur un fichier l'ouvre,
// sur le fichier affiché ne fait rien ; la croix retire la ligne et rouvre le menu ; le clavier (↓, →, ←, Suppr, Début, Fin, Échap) ; le menu sur les quatre bords, sans recouvrir la barre et dans la page ; un nom
// très long coupé par « … » avec son texte entier au survol ; la croix du fichier affiché, grisée (23/11) ; un clic dans le cadre d'une app, qui referme le menu (23/11 : un vrai cadre sandboxé sur la page d'essai ; le `blur` de la fenêtre,
// que Firefox sans écran ne donne jamais, est dans labo/run-menu-hors-widget.mjs) ; « Rechercher un fichier… » (23/11 : la fenêtre « Ouvrir un fichier », la recherche sans accent ni casse,
// l'ouverture dans l'onglet actif ou dans un nouvel onglet à la souris et au clavier) ; l'accessibilité renforcée (cibles de 36 px). Le contraste se mesure dans un vrai Grist (labo/run-ouverts-barre.mjs).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { Run } from './corbeille-firefox.mjs';

export const PAGE = '/essai-barre-ouverts.html';
const near = (a, b, tolerance = 0.6) => Math.abs(a - b) <= tolerance;
const overlaps = (a, b) => a[0] < b[2] - 0.5 && a[2] > b[0] + 0.5 && a[1] < b[3] - 0.5 && a[3] > b[1] + 0.5;
const inside = (box, [width, height]) => box[0] >= -0.5 && box[1] >= -0.5 && box[2] <= width + 0.5 && box[3] <= height + 0.5;
const SIDES = { gauche: 'à droite', haut: 'au-dessous', droite: 'à gauche', bas: 'au-dessus' };
// Les boutons de la barre, dans l'ordre de celle de l'explorateur (23/12) ; « LanguageTool », quand il est montré, vient juste avant « Réglages ».
const ORDER = ['back', 'forward', 'files', 'opened', 'work', 'apps', 'annuaire', 'guide', 'atelier', 'console', 'settings'].map(name => `floater-${name}`);

// La page d'essai : les feuilles de style et la carte d'importation de index.html (dans leur ordre), sa barre telle quelle, et la phrase d'état.
export function barrePages() {
  const index = readFileSync(join(ROOT, 'index.html'), 'utf8');
  const sheets = index.match(/<link rel="stylesheet"[^>]*>/g) || [];
  const importMap = (index.match(/<script type="importmap">[\s\S]*?<\/script>/) || [''])[0];
  const floaters = (index.match(/<div class="floaters"[\s\S]*?<\/div>/) || [''])[0];
  if (sheets.length < 3 || !importMap || !floaters) throw new Error('index.html : ses feuilles de style, sa carte d\'importation et sa barre');
  const page = `<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>essai</title>\n${sheets.join('\n')}\n${importMap}\n</head>\n`
    + `<body><main class="stage" id="stage"><div class="frames" id="frames"><iframe class="app-frame" id="app-cadre" title="app" sandbox="allow-scripts" srcdoc="<p>app</p>"></iframe></div>${floaters.replace(' hidden>', '>')}<p class="status toast" id="toast" role="status" hidden></p></main><script type="module" src="/test/pages/barre-ouverts.js"></script></body></html>`;
  return { [PAGE]: page };
}

// ---------- ce qui s'exécute dans la page (rien du module n'y est visible) ----------

// Ce que la personne voit : la barre, le bouton et sa pastille, le menu ouvert (ses lignes une à une), où est le clavier, la phrase d'état, ce que le menu a fait ouvrir.
function read() {
  const text = node => (node ? node.textContent.replace(/\s+/g, ' ').trim() : null);
  const box = node => { const at = node.getBoundingClientRect(); return [at.left, at.top, at.right, at.bottom]; };
  const button = document.getElementById('floater-opened');
  const bar = document.getElementById('floaters');
  const menu = document.querySelector('.menu-opened');
  const badge = button.querySelector('.badge');
  const lt = document.getElementById('floater-lt');
  const active = document.activeElement;
  const rowOf = row => {
    const [main, drop] = [...row.children];
    const label = main.querySelector('.menu-label');
    const hint = main.querySelector('.menu-hint');
    const here = box(row);
    return {
      name: text(label), hint: text(hint), height: Math.round(row.getBoundingClientRect().height), current: main.getAttribute('aria-current') === 'true', word: text(main.querySelector('.sr-only')),
      weight: Number(getComputedStyle(main).fontWeight), cut: label.scrollWidth > label.clientWidth + 1 && !main.title, title: main.title,
      contained: [label, hint, drop].every(node => !node || (box(node)[0] >= here[0] - 0.5 && box(node)[2] <= here[2] + 0.5 && box(node)[1] >= here[1] - 0.5 && box(node)[3] <= here[3] + 0.5)),
      drop: { w: drop.getBoundingClientRect().width, h: drop.getBoundingClientRect().height, label: drop.getAttribute('aria-label'), greyed: drop.getAttribute('aria-disabled') === 'true' },
    };
  };
  // La fenêtre « Ouvrir un fichier » (la recherche de la barre) : titre, recherche, lignes une à une (nom, indice, coche, second bouton), note, où est le clavier.
  const finderOf = () => {
    const win = document.querySelector('.pk');
    if (!win) return null;
    const search = win.querySelector('input[type="search"]');
    const rowOf = row => {
      const [main, alt] = [...row.children];
      const label = main.querySelector('.wk-name');
      const here = box(row);
      const altBox = alt ? box(alt) : null;
      return {
        name: text(label), hint: text(main.querySelector('.wk-reason')), current: main.getAttribute('aria-current') === 'true', title: main.title, height: Math.round(main.getBoundingClientRect().height),
        cut: label.scrollWidth > label.clientWidth + 1 && !main.title, inside: !altBox || (altBox[0] >= here[0] - 0.5 && altBox[2] <= here[2] + 0.5), alt: alt ? { w: altBox[2] - altBox[0], h: altBox[3] - altBox[1], label: alt.getAttribute('aria-label'), tab: alt.tabIndex } : null,
      };
    };
    return {
      box: box(win), title: text(win.querySelector('#pk-title')), text: text(win.querySelector('.wk-text')), note: text(win.querySelector('.mod-note')), rows: [...win.querySelectorAll('.wk-row')].map(rowOf),
      onSearch: document.activeElement === search, onRow: document.activeElement && document.activeElement.classList.contains('wk-item') ? text(document.activeElement.querySelector('.wk-name')) : null,
      onAlt: document.activeElement && document.activeElement.classList.contains('wk-alt') ? document.activeElement.getAttribute('aria-label') : null, onButton: document.activeElement && document.activeElement.id === 'floater-opened',
    };
  };
  return {
    finder: finderOf(), view: [document.documentElement.clientWidth, document.documentElement.clientHeight], ids: [...bar.querySelectorAll('.floater:not([hidden])')].map(node => node.id),
    sizes: [...bar.querySelectorAll('.floater:not([hidden])')].map(node => [Math.round(node.getBoundingClientRect().width), Math.round(node.getBoundingClientRect().height)]),
    bar: box(bar), button: box(button), name: button.getAttribute('aria-label'), title: button.title, empty: button.dataset.empty, expanded: button.getAttribute('aria-expanded'),
    badge: badge ? { text: text(badge), box: box(badge) } : null,
    lt: { hidden: lt.hidden, pressed: lt.getAttribute('aria-pressed'), name: lt.getAttribute('aria-label'), title: lt.title, box: box(lt), onButton: active === lt, clicks: window.__bar.ltClicks },
    menu: menu ? {
      box: box(menu), title: text(menu.querySelector('.menu-title')), rows: [...menu.querySelectorAll('.menu-row')].map(rowOf), separators: menu.querySelectorAll('hr').length,
      items: [...menu.querySelectorAll('.menu-item:not(.menu-drop)')].map(item => ({ name: text(item.querySelector('.menu-label')), greyed: item.getAttribute('aria-disabled') === 'true', height: Math.round(item.getBoundingClientRect().height) })),
      scrolls: menu.scrollHeight > menu.clientHeight + 1,
    } : null,
    focus: active ? { onButton: active.id === 'floater-opened', label: text(active.querySelector && active.querySelector('.menu-label')) || active.getAttribute('aria-label'), drop: active.classList.contains('menu-drop') } : null,
    toast: document.getElementById('toast').hidden ? null : text(document.getElementById('toast')), opens: window.__bar.opens, explorer: window.__bar.explorer, keys: window.__bar.keys(),
  };
}

const centerOf = selector => { const node = document.querySelector(selector); if (!node) return null; const box = node.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; };
// Le centre de la ligne (ou de sa croix) dont le nom est `name`.
const centerOfRow = (name, drop) => {
  const row = [...document.querySelectorAll('.menu-opened .menu-row')].find(node => node.querySelector('.menu-label').textContent.trim() === name);
  if (!row) return null;
  const box = row.children[drop ? 1 : 0].getBoundingClientRect();
  return [box.left + Math.min(drop ? box.width / 2 : 40, box.width / 2), box.top + box.height / 2];
};
// Un point du cadre de l'app, à droite et en bas, loin du menu et de la barre.
const centerOfFrame = () => { const box = document.getElementById('app-cadre').getBoundingClientRect(); return [box.right - 60, box.bottom - 40]; };
// Le centre de l'article du menu dont le nom est `name` ; celui de la ligne (ou de son second bouton) de la fenêtre de recherche dont le nom est `name`.
const centerOfItem = name => { const node = [...document.querySelectorAll('.menu-opened .menu-item')].find(item => (item.querySelector('.menu-label') || {}).textContent === name); if (!node) return null; const box = node.getBoundingClientRect(); return [box.left + 40, box.top + box.height / 2]; };
const centerOfFound = (name, alt) => {
  const row = [...document.querySelectorAll('.pk .wk-row')].find(node => node.querySelector('.wk-name').textContent.trim() === name);
  if (!row) return null;
  const box = row.children[alt ? 1 : 0].getBoundingClientRect();
  return [box.left + Math.min(alt ? box.width / 2 : 40, box.width / 2), box.top + box.height / 2];
};
const centerOfMore = () => { const node = [...document.querySelectorAll('.menu-opened .menu-item')].pop(); const box = node.getBoundingClientRect(); return [box.left + 40, box.top + box.height / 2]; };
const centerOfGreyed = () => { const node = document.querySelector('.menu-opened .menu-item[aria-disabled="true"]'); const box = node.getBoundingClientRect(); return [box.left + 40, box.top + box.height / 2]; };

// ---------- les gestes ----------

class Bar extends Run {
  constructor(page, language, tag, found) { super(page, tag, found, 'barre des fichiers ouverts'); this.t = createI18n(language).t; }

  state() { return this.page.run(read); }

  async expectState(kind, what, check) {
    const started = Date.now();
    let state = await this.state();
    while (!check(state) && Date.now() - started < 3000) { await new Promise(resolve => setTimeout(resolve, 60)); state = await this.state(); }
    if (!check(state)) this.note(kind, `${what} (état : ${JSON.stringify({ ...state, menu: state.menu && { ...state.menu, rows: state.menu.rows.map(row => row.name) } }).slice(0, 460)})`);
    return state;
  }

  async at(fn, ...args) { return this.page.run(fn, ...args); }

  // Un clic à la vraie souris sur ce que `fn` désigne.
  async clickAt(what, fn, ...args) {
    const point = await this.at(fn, ...args);
    if (!point) { this.note('geste impossible', `${what} est introuvable`); return false; }
    await this.page.click(...point);
    return true;
  }

  async setup(count, edge = 'gauche') {
    await this.page.run(() => { window.__bar.clear(); window.__bar.access(false); });
    await this.page.run(name => window.__bar.edge(name), edge);
    await this.page.run(n => window.__bar.fill(n), count);
    await new Promise(resolve => setTimeout(resolve, 120));
  }

  openMenu() { return this.clickAt('le bouton « Fichiers ouverts »', centerOf, '#floater-opened'); }
}

// La barre : onze boutons dans l'ordre de la barre de l'explorateur (23/12), 34 × 334 au bord gauche, le bouton de 28 px, grisé et sans pastille quand rien n'est ouvert.
async function layout(run) {
  await run.setup(0);
  const view = await run.state();
  const { t } = run;
  if (view.ids.join() !== ORDER.join()) run.note('les boutons', `l'ordre devait être Précédent, Suivant, Fichiers, Fichiers ouverts, Table de travail, Apps, Annuaire, Guide, Atelier PDF, Console, Réglages (${view.ids.join()})`);
  const [left, top, right, bottom] = view.bar;
  if (!near(right - left, 34) || !near(bottom - top, 334) || !near(left, 4) || !near((top + bottom) / 2, view.view[1] / 2, 1)) run.note('la barre', `la barre devait mesurer 34 × 334 px, à 4 px du bord gauche et centrée (${view.bar.map(Math.round)})`);
  if (view.sizes.some(([w, h]) => w !== 28 || h !== 28)) run.note('les boutons', `chaque bouton devait mesurer 28 × 28 px (${JSON.stringify(view.sizes)})`);
  if (view.name !== t('dock.opened') || view.title !== t('dock.opened') || view.empty !== 'true' || view.badge) run.note('le bouton vide', `grisé, nommé « ${t('dock.opened')} », sans pastille (${view.name}, ${view.empty}, ${JSON.stringify(view.badge)})`);
}

// Le 7e bouton, « LanguageTool » (demande du 12/11 ; le 6e est « Annuaire » depuis le 25/11) : caché tant que la personne ne l'a pas voulu (la barre garde ses onze boutons, 34 × 334) ; montré, il se met entre « Console » et « Réglages » (34 × 364), mesure
// 28 px, est enfoncé tant que LanguageTool travaille et relevé quand il est coupé, son nom dit l'état ; un clic à la souris le fait basculer (Espace et Entrée : labo/run-correcteurs.mjs) ; sur les quatre bords
// la barre tient dans la page ; l'accessibilité renforcée le met à 36 px.
async function langTool(run) {
  const { t } = run;
  await run.setup(0);
  await run.page.run(() => window.__bar.lt(false, false));
  await new Promise(resolve => setTimeout(resolve, 100));
  let view = await run.state();
  if (!view.lt.hidden || view.ids.length !== 11 || !near(view.bar[3] - view.bar[1], 334)) run.note('LanguageTool : caché', `sans le réglage le bouton devait rester caché et la barre à onze boutons de 334 px (${view.lt.hidden}, ${view.ids.length}, ${Math.round(view.bar[3] - view.bar[1])})`);
  await run.page.run(() => window.__bar.lt(true, false));
  await new Promise(resolve => setTimeout(resolve, 100));
  view = await run.state();
  if (view.ids.join() !== [...ORDER.slice(0, -1), 'floater-lt', ORDER.at(-1)].join()) run.note('LanguageTool : la place', `le bouton devait venir entre « Console » et « Réglages » (${view.ids.join()})`);
  if (!near(view.bar[2] - view.bar[0], 34) || !near(view.bar[3] - view.bar[1], 364)) run.note('LanguageTool : la barre', `la barre à douze boutons devait mesurer 34 × 364 px (${view.bar.map(Math.round)})`);
  if (view.sizes.some(([w, h]) => w !== 28 || h !== 28)) run.note('LanguageTool : la taille', `chaque bouton devait mesurer 28 × 28 px (${JSON.stringify(view.sizes)})`);
  if (view.lt.pressed !== 'true' || view.lt.name !== t('dock.ltOn') || view.lt.title !== t('dock.ltOn')) run.note('LanguageTool : enfoncé', `LanguageTool travaille : le bouton devait être enfoncé et dire « ${t('dock.ltOn')} » (${view.lt.pressed}, ${view.lt.name})`);
  if (!(await run.clickAt('le bouton « LanguageTool »', centerOf, '#floater-lt'))) return;
  view = await run.expectState('LanguageTool : le clic', 'un clic devait couper : bouton relevé, nom « coupé »', state => state.lt.clicks === 1 && state.lt.pressed === 'false' && state.lt.name === t('dock.ltOff'));
  // Espace et Entrée sur un bouton ne se jouent pas sous ce Firefox sans écran (voir conflictProblems) : ils se mesurent dans le labo (labo/run-correcteurs.mjs, Chromium).
  for (const edge of Object.keys(SIDES)) {
    await run.setup(0, edge);
    view = await run.state();
    const horizontal = edge === 'haut' || edge === 'bas';
    const [w, h] = [view.bar[2] - view.bar[0], view.bar[3] - view.bar[1]];
    if (!inside(view.bar, view.view) || !near(horizontal ? w : h, 364) || !near(horizontal ? h : w, 34) || view.lt.box[0] < view.bar[0] - 0.5 || view.lt.box[2] > view.bar[2] + 0.5) run.note(`LanguageTool : le bord ${edge}`, `la barre à douze boutons devait tenir dans la page, 34 × 364 px (${view.bar.map(Math.round)} / ${view.view})`);
  }
  await run.setup(0, 'gauche');
  await run.page.run(() => window.__bar.access(true));
  await new Promise(resolve => setTimeout(resolve, 150));
  view = await run.state();
  if (view.sizes.length !== 12 || view.sizes.some(([w, h]) => w < 36 || h < 36) || !inside(view.bar, view.view)) run.note('LanguageTool : accessibilité renforcée', `les douze boutons devaient mesurer 36 px au moins et tenir dans la page, sur deux rangées s'il le faut (${JSON.stringify(view.sizes)})`);
  await run.page.run(() => { window.__bar.access(false); window.__bar.lt(false, false); });
}

// Sans fichier ouvert : le menu dit pourquoi (un article grisé dont le clic explique) et garde « Ouvrir un autre fichier… » ; Échap rend le clavier au bouton.
async function emptyMenu(run) {
  const { t } = run;
  await run.setup(0);
  await run.openMenu();
  const menu = await run.expectState('le menu vide', 'le menu devait s\'ouvrir avec son titre, l\'article grisé, « Rechercher un fichier… » et « Ouvrir un autre fichier… »', state => state.menu && state.menu.items.length === 3);
  const names = menu.menu ? menu.menu.items.map(item => item.name).join('|') : '';
  if (menu.menu && (menu.menu.title !== t('dock.opened') || names !== `${t('dock.openedNone')}|${t('dock.openedFind')}|${t('dock.openedMore')}` || !menu.menu.items[0].greyed || menu.menu.separators !== 1 || menu.expanded !== 'true')) run.note('le menu vide', `titre, article grisé, séparateur et « ${t('dock.openedMore')} » attendus (${names})`);
  await run.clickAt('l\'article grisé', centerOfGreyed);
  await run.expectState('l\'article grisé', 'un clic sur l\'article grisé devait dire pourquoi', state => state.toast === t('dock.openedWhy'));
  await run.page.press('Escape');
  await run.expectState('Échap', 'Échap devait refermer le menu et rendre le clavier au bouton', state => !state.menu && state.focus && state.focus.onButton && state.expanded === 'false');
}

// Trois fichiers ouverts : la pastille, le nom du bouton, les lignes (28 px, dans la ligne), le fichier affiché en gras avec son mot, l'indice de l'app, la croix de 24 px au moins.
async function filled(run) {
  const { t } = run;
  await run.setup(3);
  const view = await run.state();
  const badge = view.badge;
  if (!badge || badge.text !== '3' || badge.box[2] > view.button[2] + 4 || badge.box[1] < view.button[1] - 4 || badge.box[0] < view.button[0] || view.name !== t('dock.openedCount', { n: 3 }) || view.empty !== 'false') run.note('la pastille', `la pastille devait dire 3 au coin du bouton, et le nom « ${t('dock.openedCount', { n: 3 })} » (${JSON.stringify(badge)}, ${view.name})`);
  await run.openMenu();
  const open = await run.expectState('le menu', 'le menu devait s\'ouvrir avec trois lignes', state => state.menu && state.menu.rows.length === 3);
  if (!open.menu) return;
  const names = open.menu.rows.map(row => row.name).join('|');
  if (names !== 'Inscription à la formation|Émargement|Convocation') run.note('l\'ordre', `du plus récent au plus ancien : « Inscription à la formation », « Émargement », « Convocation » (${names})`);
  for (const row of open.menu.rows) {
    if (row.height !== 28 || !row.contained) run.note('une ligne', `« ${row.name} » devait mesurer 28 px et garder son contenu dans la ligne (${row.height} px, dans la ligne : ${row.contained})`);
    if (row.cut) run.note('nom coupé', `« ${row.name} » est coupé sans son texte entier au survol`);
    if (row.drop.w < 24 || row.drop.h < 24 || row.drop.label !== t('dock.openedDropName', { name: row.name })) run.note('la croix', `la croix de « ${row.name} » devait mesurer 24 px au moins et se nommer « ${t('dock.openedDropName', { name: row.name })} » (${row.drop.w} × ${row.drop.h}, ${row.drop.label})`);
    if (!row.hint) run.note('l\'indice', `« ${row.name} » devait dire son app`);
  }
  const [shown, other] = open.menu.rows;
  if (!shown.current || other.current || !(shown.word || '').includes(t('ex.shown')) || shown.weight < 600 || other.weight >= 600) run.note('le fichier affiché', `seul le dernier fichier ouvert devait être marqué (gras, mot « ${t('ex.shown')} », aria-current) : ${JSON.stringify([shown, other].map(row => [row.name, row.current, row.word, row.weight]))}`);
  if (overlaps(open.menu.box, open.bar) || !inside(open.menu.box, open.view)) run.note('la place du menu', `le menu devait tenir dans la page sans recouvrir la barre (${open.menu.box.map(Math.round)} / ${open.bar.map(Math.round)})`);
  await run.page.press('Escape');
}

// Un clic sur un fichier l'ouvre, sur le fichier affiché ne fait rien ; la croix retire la ligne et rouvre le menu.
async function mouse(run) {
  const { t } = run;
  await run.setup(3);
  await run.openMenu();
  await run.clickAt('le fichier affiché', centerOfRow, 'Inscription à la formation', false);
  const same = await run.expectState('le fichier affiché', 'un clic sur le fichier affiché devait refermer le menu sans rien ouvrir', state => !state.menu);
  if (same.opens.length !== 0) run.note('le fichier affiché', `un clic sur le fichier affiché ne devait rien ouvrir (${same.opens.join()})`);
  await run.openMenu();
  await run.clickAt('« Émargement »', centerOfRow, 'Émargement', false);
  const other = await run.expectState('un autre fichier', 'un clic sur un autre fichier devait le faire ouvrir et refermer le menu', state => !state.menu && state.opens.join() === 'pp:2');
  if (other.opens.join() !== 'pp:2') run.note('un autre fichier', `« Émargement » devait être ouvert (${other.opens.join()})`);
  await run.openMenu();
  await run.clickAt('la croix de « Émargement »', centerOfRow, 'Émargement', true);
  const dropped = await run.expectState('la croix', 'la croix devait retirer « Émargement » : le menu se rouvre avec deux lignes, la pastille passe à 2', state => state.menu && state.menu.rows.length === 2 && state.badge && state.badge.text === '2');
  if (dropped.menu && dropped.menu.rows.some(row => row.name === 'Émargement')) run.note('la croix', '« Émargement » devait avoir quitté la liste');
  if (dropped.keys.join() !== 'pp:1,form:3') run.note('la croix', `la liste devait garder « Convocation » puis « Inscription » (${dropped.keys.join()})`);
  await run.clickAt('« Ouvrir un autre fichier… »', centerOfMore);
  await run.expectState('« Ouvrir un autre fichier… »', `« ${t('dock.openedMore')} » devait montrer l'explorateur`, state => !state.menu && state.explorer === 1);
}

// « Rechercher un fichier… » (demande du porteur, 23/11) : la fenêtre « Ouvrir un fichier » se lit sans repasser par l'explorateur. Elle liste les huit fichiers (nom, app en indice, coche sur celui qui est affiché,
// un second bouton « nouvel onglet » à icône seule, hors de Tab), la recherche prend le clavier et ignore accents et casse ; un clic ouvre le fichier à la place de celui qui est affiché (celui-ci sort de la liste
// des ouverts), le « + » dans un nouvel onglet (il y reste) ; Entrée ouvre le premier, Ctrl+Entrée le premier dans un nouvel onglet ; → ← ↓ ; Échap rend le clavier au bouton de la barre ; aucun fichier ne porte ce nom.
async function openFinder(run) {
  await run.openMenu();
  if (!(await run.clickAt('« Rechercher un fichier… »', centerOfItem, run.t('dock.openedFind')))) return null;
  return run.expectState('la recherche', 'la fenêtre « Ouvrir un fichier » devait s\'ouvrir, la recherche au clavier', state => state.finder && state.finder.onSearch && !state.menu);
}

async function finderWindow(run) {
  const { t } = run;
  await run.setup(3);
  await run.page.run(() => window.__bar.real(true));
  const open = await openFinder(run);
  if (!open || !open.finder) return;
  const win = open.finder;
  if (win.title !== t('dock.findTitle') || win.text !== t('dock.findText')) run.note('la fenêtre', `titre et phrase attendus (${win.title} / ${win.text})`);
  if (!inside(win.box, open.view)) run.note('la fenêtre', `la fenêtre devait tenir dans la page (${win.box.map(Math.round)} / ${open.view})`);
  if (win.rows.length !== 8 || win.rows.some(row => !row.hint)) run.note('la liste', `les huit fichiers, chacun avec son app en indice (${win.rows.length})`);
  const shown = win.rows.filter(row => row.current).map(row => row.name).join();
  if (shown !== 'Inscription à la formation') run.note('le fichier affiché', `seul le fichier affiché devait porter la coche (${shown})`);
  for (const row of win.rows) {
    if (row.cut) run.note('nom coupé', `« ${row.name} » est coupé sans son texte entier au survol`);
    if (!row.alt || row.alt.label !== t('dock.findNewTab', { name: row.name }) || row.alt.tab !== -1 || row.alt.w < 24 || row.alt.h < 24 || !row.inside) run.note('le second bouton', `« ${row.name} » devait avoir un bouton « nouvel onglet » de 24 px au moins, dans la ligne, hors de Tab (${JSON.stringify(row.alt)})`);
    if (row.height < 32) run.note('une ligne', `« ${row.name} » devait mesurer 32 px au moins (${row.height})`);
  }
  await run.page.press('Escape');
  await run.expectState('Échap', 'Échap devait fermer la fenêtre', state => !state.finder);
}

// Chercher « gril » ou « emarg » (sans accent ni majuscule) ne laisse que le fichier qui porte ce nom ; aucun nom, aucune ligne et la phrase qui le dit.
async function finderSearch(run) {
  const { t } = run;
  await run.setup(3);
  if (!(await openFinder(run))) return;
  await run.page.press(...'gril'.split(''));
  const grille = await run.expectState('chercher', 'chercher « gril » devait ne laisser que « Grille de suivi »', state => state.finder && state.finder.rows.length === 1);
  if (grille.finder && grille.finder.rows[0].name !== 'Grille de suivi') run.note('chercher', `« gril » devait donner « Grille de suivi » (${grille.finder.rows.map(row => row.name)})`);
  await run.page.press('Backspace', 'Backspace', 'Backspace', 'Backspace');
  await run.page.press(...'emarg'.split(''));
  const accent = await run.expectState('chercher sans accent', '« emarg » devait trouver « Émargement »', state => state.finder && state.finder.rows.length === 1);
  if (accent.finder && accent.finder.rows[0].name !== 'Émargement') run.note('chercher sans accent', `« emarg » devait donner « Émargement » (${accent.finder.rows.map(row => row.name)})`);
  await run.page.press('Backspace', 'Backspace', 'Backspace', 'Backspace', 'Backspace');
  await run.page.press(...'zzz'.split(''));
  const none = await run.expectState('aucun résultat', 'chercher « zzz » devait ne laisser aucune ligne et le dire', state => state.finder && state.finder.rows.length === 0 && state.finder.note === t('dock.findNone'));
  if (!none.finder) return;
  await run.page.press('Escape');
  await run.expectState('Échap', 'Échap devait fermer la fenêtre et rendre le clavier au bouton de la barre', state => !state.finder && state.focus && state.focus.onButton);
}

// Un clic sur le fichier trouvé l'ouvre à la place de celui qui est affiché ; le « + » l'ouvre dans un nouvel onglet (le fichier affiché reste) ; le fichier déjà affiché ne se rouvre pas.
async function finderOpen(run) {
  await run.setup(3);
  await run.page.run(() => window.__bar.real(true));
  if (!(await openFinder(run))) return;
  await run.page.press(...'gril'.split(''));
  await run.expectState('chercher', 'chercher « gril » devait ne laisser qu\'une ligne', state => state.finder && state.finder.rows.length === 1);
  await run.clickAt('« Grille de suivi »', centerOfFound, 'Grille de suivi', false);
  const replaced = await run.expectState('dans l\'onglet actif', 'un clic devait ouvrir « Grille de suivi » à la place du fichier affiché (« Inscription » sort des ouverts)', state => !state.finder && state.opens.join() === 'pp:4');
  if (replaced.keys.join() !== 'pp:1,pp:2,pp:4') run.note('dans l\'onglet actif', `les ouverts devaient être « Convocation », « Émargement », « Grille » (${replaced.keys.join()})`);
  if (!replaced.finder && replaced.focus && !replaced.focus.onButton) run.note('dans l\'onglet actif', 'le clavier devait revenir au bouton de la barre');
  if (!(await openFinder(run))) return;
  await run.page.press(...'attest'.split(''));
  await run.expectState('chercher', 'chercher « attest » devait ne laisser qu\'une ligne', state => state.finder && state.finder.rows.length === 1);
  await run.clickAt('le « + » d\'« Attestation »', centerOfFound, 'Attestation', true);
  const added = await run.expectState('dans un nouvel onglet', 'le « + » devait ouvrir « Attestation » en gardant « Grille de suivi » dans les ouverts', state => !state.finder && state.opens.join() === 'pp:4,pp:5');
  if (added.keys.join() !== 'pp:1,pp:2,pp:4,pp:5') run.note('dans un nouvel onglet', `les ouverts devaient garder « Grille de suivi » (${added.keys.join()})`);
  if (!(await openFinder(run))) return;
  await run.page.press(...'attest'.split(''));
  await run.clickAt('« Attestation » (déjà affiché)', centerOfFound, 'Attestation', false);
  const same = await run.expectState('le fichier affiché', 'un clic sur le fichier affiché devait fermer la fenêtre sans rien ouvrir', state => !state.finder);
  if (same.opens.join() !== 'pp:4,pp:5' || same.keys.join() !== 'pp:1,pp:2,pp:4,pp:5') run.note('le fichier affiché', `rien ne devait être ouvert ni retiré (${same.opens.join()} / ${same.keys.join()})`);
  await run.page.run(() => window.__bar.real(false));
}

// Au clavier : Entrée ouvre le premier fichier trouvé à la place du fichier affiché, Ctrl+Entrée le premier dans un nouvel onglet ; ↓ va de la recherche à la liste, → au second bouton, ← en revient, ↓ depuis lui passe à
// la ligne d'après.
async function finderKeys(run) {
  const { t } = run;
  await run.setup(3);
  await run.page.run(() => window.__bar.real(true));
  if (!(await openFinder(run))) return;
  await run.page.press(...'progr'.split(''));
  await run.expectState('chercher', 'chercher « progr » devait ne laisser qu\'une ligne', state => state.finder && state.finder.rows.length === 1);
  await run.page.press('Enter');
  const entered = await run.expectState('Entrée', 'Entrée devait ouvrir « Programme » à la place du fichier affiché', state => !state.finder && state.opens.join() === 'pp:6');
  if (entered.keys.join() !== 'pp:1,pp:2,pp:6') run.note('Entrée', `les ouverts devaient être « Convocation », « Émargement », « Programme » (${entered.keys.join()})`);
  if (!(await openFinder(run))) return;
  await run.page.press(...'liste'.split(''));
  await run.expectState('chercher', 'chercher « liste » devait ne laisser qu\'une ligne', state => state.finder && state.finder.rows.length === 1);
  await run.page.chord('Control', 'Enter');
  const added = await run.expectState('Ctrl+Entrée', 'Ctrl+Entrée devait ouvrir « Liste des présents » dans un nouvel onglet (« Programme » reste)', state => !state.finder && state.opens.join() === 'pp:6,pp:7');
  if (added.keys.join() !== 'pp:1,pp:2,pp:6,pp:7') run.note('Ctrl+Entrée', `les ouverts devaient garder « Programme » (${added.keys.join()})`);
  if (!(await openFinder(run))) return;
  await run.page.press('ArrowDown');
  await run.expectState('↓', '↓ devait aller du champ de recherche à la première ligne, « Convocation »', state => state.finder && state.finder.onRow === 'Convocation');
  await run.page.press('ArrowRight');
  await run.expectState('→', '→ devait aller au second bouton de « Convocation »', state => state.finder && state.finder.onAlt === t('dock.findNewTab', { name: 'Convocation' }));
  await run.page.press('ArrowDown');
  await run.expectState('↓ depuis le second bouton', '↓ depuis le second bouton devait passer à « Émargement »', state => state.finder && state.finder.onRow === 'Émargement');
  await run.page.press('ArrowRight');
  await run.page.press('ArrowLeft');
  await run.expectState('←', '← devait revenir à « Émargement »', state => state.finder && state.finder.onRow === 'Émargement');
  await run.page.press('Escape');
  await run.expectState('Échap', 'Échap devait fermer la fenêtre', state => !state.finder);
  await run.page.run(() => window.__bar.real(false));
}

// L'accessibilité renforcée : les lignes et le second bouton mesurent 36 px au moins.
async function finderAccess(run) {
  await run.setup(3);
  await run.page.run(() => window.__bar.access(true));
  await new Promise(resolve => setTimeout(resolve, 150));
  const open = await openFinder(run);
  if (open && open.finder) {
    const small = open.finder.rows.filter(row => row.height < 36 || !row.alt || row.alt.w < 36 || row.alt.h < 36).map(row => row.name);
    if (small.length) run.note('l\'accessibilité renforcée', `les lignes et leur second bouton devaient mesurer 36 px au moins (${small.join(', ')})`);
    await run.page.press('Escape');
  }
  await run.page.run(() => window.__bar.access(false));
}

// La croix du fichier que l'app affiche est grisée (retirer de la liste le fichier que l'app montre n'a pas de sens) : elle garde sa place et son nom, un clic explique sans rien retirer, Suppr de
// même ; les croix des autres fichiers retirent toujours.
async function shownCross(run) {
  const { t } = run;
  await run.setup(3);
  await run.openMenu();
  const open = await run.expectState('la croix du fichier affiché', 'le menu devait s\'ouvrir avec trois lignes', state => state.menu && state.menu.rows.length === 3);
  if (!open.menu) return;
  const [shown, ...others] = open.menu.rows;
  if (!shown.drop.greyed || others.some(row => row.drop.greyed)) run.note('la croix du fichier affiché', `seule la croix du fichier affiché devait être grisée (${JSON.stringify(open.menu.rows.map(row => [row.name, row.drop.greyed]))})`);
  if (shown.drop.w < 24 || shown.drop.h < 24) run.note('la croix du fichier affiché', `la croix grisée devait garder sa place (${shown.drop.w} × ${shown.drop.h})`);
  await run.clickAt('la croix du fichier affiché', centerOfRow, 'Inscription à la formation', true);
  const after = await run.expectState('la croix du fichier affiché', 'un clic sur la croix grisée devait dire pourquoi, sans retirer le fichier', state => state.toast === t('dock.openedShownWhy'));
  if (after.keys.join() !== 'pp:1,pp:2,form:3') run.note('la croix du fichier affiché', `la liste ne devait pas changer (${after.keys.join()})`);
  await run.setup(3);
  await run.openMenu();
  await run.expectState('Suppr sur le fichier affiché', 'le menu devait s\'ouvrir, le clavier sur le fichier affiché', state => state.menu && state.focus && state.focus.label === 'Inscription à la formation');
  await run.page.press('Delete');
  const kept = await run.expectState('Suppr sur le fichier affiché', 'Suppr sur le fichier affiché devait dire pourquoi, sans le retirer', state => state.toast === t('dock.openedShownWhy'));
  if (kept.keys.join() !== 'pp:1,pp:2,form:3') run.note('Suppr sur le fichier affiché', `la liste ne devait pas changer (${kept.keys.join()})`);
}

// Un clic ailleurs referme le menu, y compris dans le cadre d'une app : un clic dans un sous-cadre ne remonte pas à la page (pas de `pointerdown` pour elle), seul le focus quitte la page. Vrai
// cadre sandboxé de la page d'essai, vraie souris ; le menu doit pouvoir se rouvrir ensuite, et son bouton garder son état.
async function clickElsewhere(run) {
  await run.setup(3);
  await run.openMenu();
  await run.expectState('un clic dans le cadre', 'le menu devait s\'ouvrir', state => state.menu && state.expanded === 'true');
  await run.clickAt('le cadre de l\'app', centerOfFrame);
  await run.expectState('un clic dans le cadre', 'un clic dans le cadre de l\'app devait refermer le menu (et le bouton ne plus être « ouvert »)', state => !state.menu && state.expanded === 'false');
  await run.openMenu();
  await run.expectState('un clic dans le cadre', 'le menu devait se rouvrir après un clic dans le cadre', state => state.menu && state.menu.rows.length === 3);
  await run.page.press('Escape');
  await run.expectState('un clic dans le cadre', 'Échap devait refermer le menu rouvert', state => !state.menu);
}

// Le clavier : le menu ouvert prend le fichier affiché, ↓ passe à la ligne suivante, → à sa croix, ← revient, ↓ depuis la croix saute à la ligne d'après, Suppr retire, Début et Fin, Échap.
async function keyboard(run) {
  const { t } = run;
  await run.setup(3);
  // Entrée et Espace sur un bouton ne se jouent pas sous ce Firefox sans écran (voir conflictProblems) : le menu s'ouvre à la souris, le clavier se mesure dedans ; « Entrée ouvre le menu » est dans le labo (Chromium).
  await run.openMenu();
  const first = await run.expectState('l\'ouverture', 'le menu devait s\'ouvrir, le clavier sur le fichier affiché', state => state.menu && state.focus && state.focus.label === 'Inscription à la formation');
  if (!first.menu) return;
  await run.page.press('ArrowDown');
  await run.expectState('↓', '↓ devait passer à « Émargement »', state => state.focus.label === 'Émargement');
  await run.page.press('ArrowRight');
  await run.expectState('→', '→ devait aller à la croix de « Émargement »', state => state.focus.drop && state.focus.label === t('dock.openedDropName', { name: 'Émargement' }));
  await run.page.press('ArrowLeft');
  await run.expectState('←', '← devait revenir à « Émargement »', state => !state.focus.drop && state.focus.label === 'Émargement');
  await run.page.press('ArrowRight');
  await run.page.press('ArrowDown');
  await run.expectState('↓ depuis la croix', '↓ depuis la croix devait aller à « Convocation » (la croix n\'est pas un arrêt de plus)', state => state.focus.label === 'Convocation');
  await run.page.press('ArrowUp');
  await run.page.press('Delete');
  const gone = await run.expectState('Suppr', 'Suppr devait retirer « Émargement » : le menu se rouvre, le clavier sur « Convocation » (la ligne qui prend sa place)', state => state.menu && state.menu.rows.length === 2 && state.focus.label === 'Convocation');
  if (gone.keys.join() !== 'pp:1,form:3') run.note('Suppr', `la liste devait garder « Convocation » puis « Inscription » (${gone.keys.join()})`);
  await run.page.press('End');
  await run.expectState('Fin', 'Fin devait aller à « Ouvrir un autre fichier… »', state => state.focus.label === t('dock.openedMore'));
  await run.page.press('Home');
  await run.expectState('Début', 'Début devait aller au premier fichier', state => state.focus.label === 'Inscription à la formation');
  await run.page.press('Escape');
  await run.expectState('Échap', 'Échap devait refermer le menu et rendre le clavier au bouton', state => !state.menu && state.focus.onButton);
}

// Le menu sur les quatre bords : à côté de la barre sans la recouvrir, du bon côté, dans la page, les huit fichiers lisibles (la liste défile au besoin).
async function edges(run) {
  for (const edge of Object.keys(SIDES)) {
    await run.setup(8, edge);
    await run.openMenu();
    const state = await run.expectState(`le bord ${edge}`, `le menu devait s'ouvrir pour le bord ${edge}`, current => current.menu && current.menu.rows.length === 8);
    if (!state.menu) continue;
    const [m, b] = [state.menu.box, state.bar];
    const sideOk = { gauche: m[0] >= b[2] - 0.5, droite: m[2] <= b[0] + 0.5, haut: m[1] >= b[3] - 0.5, bas: m[3] <= b[1] + 0.5 }[edge];
    if (overlaps(m, b) || !sideOk || !inside(m, state.view)) run.note(`le bord ${edge}`, `le menu devait s'ouvrir ${SIDES[edge]} de la barre, sans la recouvrir, dans la page (${m.map(Math.round)} / ${b.map(Math.round)} / ${state.view})`);
    await run.page.press('Escape');
  }
  await run.setup(0, 'gauche');
}

// Un nom très long : coupé par « … », son texte entier au survol, le menu reste dans la page (même à 400 px de large) et ne dépasse pas 340 px.
async function longName(run) {
  await run.setup(8);
  await run.openMenu();
  const state = await run.expectState('un nom long', 'le menu devait s\'ouvrir avec huit lignes', current => current.menu && current.menu.rows.length === 8);
  if (!state.menu) return;
  const long = state.menu.rows.find(row => row.name.startsWith('Convocation à la session'));
  const width = state.menu.box[2] - state.menu.box[0];
  if (!long || !long.title || !long.title.includes('direction régionale') || long.cut) run.note('un nom long', `le nom long devait garder son texte entier au survol (${long && long.title})`);
  if (width > 340.5 || !inside(state.menu.box, state.view) || overlaps(state.menu.box, state.bar)) run.note('un nom long', `le menu devait rester dans la page et tenir en 340 px (${Math.round(width)} px, ${state.menu.box.map(Math.round)} / ${state.view})`);
  await run.page.press('Escape');
}

// L'accessibilité renforcée : les six boutons mesurent 36 px, les lignes et les croix aussi ; le menu tient dans la page, « Ouvrir un autre fichier… » reste atteignable au clavier.
async function access(run) {
  const { t } = run;
  await run.setup(8);
  await run.page.run(() => window.__bar.access(true));
  await new Promise(resolve => setTimeout(resolve, 150));
  const view = await run.state();
  if (view.sizes.some(([w, h]) => w < 36 || h < 36)) run.note('l\'accessibilité renforcée', `les six boutons devaient mesurer 36 px au moins (${JSON.stringify(view.sizes)})`);
  await run.openMenu();
  const state = await run.expectState('l\'accessibilité renforcée', 'le menu devait s\'ouvrir', current => current.menu && current.menu.rows.length === 8);
  if (state.menu) {
    if (state.menu.items.some(item => item.height < 36) || state.menu.rows.some(row => row.drop.w < 36 || row.drop.h < 36)) run.note('l\'accessibilité renforcée', 'les lignes et les croix devaient mesurer 36 px au moins');
    if (!inside(state.menu.box, state.view) || overlaps(state.menu.box, state.bar)) run.note('l\'accessibilité renforcée', `le menu devait tenir dans la page sans recouvrir la barre (menu ${state.menu.box.map(Math.round)}, barre ${state.bar.map(Math.round)}, page ${state.view})`);
  }
  await run.page.press('End');
  await run.expectState('Fin', `Fin devait atteindre « ${t('dock.openedMore')} » même quand la liste défile`, current => current.focus.label === t('dock.openedMore'));
  await run.page.press('Escape');
  await run.page.run(() => window.__bar.access(false));
}

// Les mesures de la barre, dans la langue de la page (`language`) et le mode déjà posé ; rend les écarts { kind, text }.
export async function barreProblems(page, site, language, mode, width = 700) {
  const found = [];
  await page.goto(`${site.url}${PAGE}?lang=${language}`);
  await page.run(() => window.__ready);
  await page.view({ width, height: 400, scale: 1, mode });
  await page.activate();
  const run = new Bar(page, language, `${width} px, ${mode === 'dark' ? 'sombre' : 'clair'}, ${language}`, found);
  const steps = width === 700 ? [layout, emptyMenu, filled, mouse, shownCross, finderWindow, finderSearch, finderOpen, finderKeys, finderAccess, clickElsewhere, keyboard, edges, longName, access, langTool]
    : [longName, edges, clickElsewhere, finderWindow, finderOpen];
  for (const step of steps) {
    try {
      await step(run);
    } catch (error) {
      run.note('geste impossible', `${step.name} : ${String(error.message).slice(0, 200)}`);
      await page.press('Escape').catch(() => {});
    }
  }
  return found;
}
