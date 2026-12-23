// La fenêtre « Sécurité » des réglages (ancienne fenêtre « Dépendances » du 18/11, refaite d'après la maquette que le porteur a validée le 23/12 : « un lambda
// doit voir vite s'il y a une dépendance ou une faille dans ses choix »). Une rangée : le titre et ses onglets. « Aperçu » dit d'abord les points à régler et
// ce que les réglages font charger (js/apps/security-overview.js) ; un point s'ouvre sur son détail (js/apps/security-point.js), « Toutes les vérifications »
// sur le contrôle règle par règle (js/apps/dependencies-security-view.js). « Bibliothèques » est la liste de ce que GFS sert, avec l'audit d'une ligne et le
// choix de sa source (js/apps/dependencies-list.js, dependencies-detail.js, dependencies-source.js). Le pied offre l'export et, sur la liste, « Tout en copie
// figée » (js/apps/dependencies-foot.js). Elle n'écrit que sur un geste de la personne. Une fenêtre sur une seule base (js/ui/modal.js) : le titre et le pied
// restent en place, seul le contenu défile. Les versions, les avis et le contrôle viennent de fichiers datés que GFS commite : le navigateur n'appelle aucun
// service.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal, listKeys } from '../ui/modal.js';
import { tabList, replaceKeepingFocus } from '../ui/tabs.js';
import { normalize, words, matchesWords } from '../ui/search.js';
import { formatBytes } from '../weight/weight.js';
import { FILTERS, matchesFilter, summary, formatDate } from './dependencies-model.js';
import { sourceOf, planFor } from './dependencies-source.js';
import { carriedText } from './dependencies-carried.js';
import { buildList } from './dependencies-list.js';
import { buildFoot } from './dependencies-foot.js';
import { buildSecurity } from './dependencies-security-view.js';
import { securityPoints, loadedFunctions, onUseCount, certainty } from './security-points.js';
import { buildOverview } from './security-overview.js';
import { buildPoint, reportText, reportName } from './security-point.js';

const TABS = ['overview', 'libs'];
const searchText = row => normalize([row.paquet, row.version, row.licence, ...row.apps, ...row.functions,
  ...row.files.map(file => file.id)].filter(Boolean).join(' '));

// La rangée du haut : le bouton de retour (dans un détail) ou les onglets, à droite du titre ; puis, sur la liste, la recherche et les filtres.
// Rend { node, tabs (la rangée), indicator, back, search, chips, searchBar }.
function buildHead(t, state, { onFilter, onSearch, onTab, onBack }) {
  const search = h('input', { type: 'search', autocomplete: 'off', placeholder: t('dep.search'), 'aria-label': t('dep.search'),
    dataset: { fk: 'dep-search' } });
  search.addEventListener('input', onSearch);
  const chips = FILTERS.map(filter => h('button', { type: 'button', class: 'dp-filter', 'aria-pressed': 'false',
    dataset: { filter, fk: `dep-filter-${filter}` },
    on: { click: () => onFilter(filter) } }, t(`dep.filter.${filter}`), h('span', { class: 'dp-count' })));
  const tabs = tabList({ keys: TABS, selected: state.tab, label: t('secw.tabs'), prefix: 'dep-view', text: key => t(`secw.tab.${key}`), onSelect: onTab });
  const indicator = h('span', { class: 'sc-ind', 'aria-hidden': 'true' });
  const wrap = h('div', { class: 'sc-tabs' }, tabs, indicator);
  const back = h('button', { type: 'button', class: 'sc-back', hidden: true, dataset: { fk: 'sc-back' }, on: { click: onBack } }, icon('chev-left'),
    h('span', null, t('secw.tab.overview')));
  const searchBar = h('div', { class: 'dp-bar', hidden: true }, h('label', { class: 'inp-search dp-search' }, icon('search'), search),
    h('div', { class: 'dp-filters', role: 'group', 'aria-label': t('dep.filters') }, ...chips));
  const node = h('header', { class: 'mod-head dp-head' }, h('div', { class: 'sc-title-row' }, h('h2', { id: 'dp-title' }, t('secw.title')), wrap, back),
    searchBar);
  return { node, tabs, wrap, indicator, back, search, chips, searchBar };
}

// Le trait sous l'onglet choisi glisse de l'un à l'autre ; il se pose une fois la fenêtre dans la page.
function placeIndicator(head, tab) {
  const button = head.tabs.querySelector(`[data-fk="dep-view-tab-${tab}"]`);
  const view = head.node.ownerDocument.defaultView;
  view.requestAnimationFrame(() => {
    if (!button.offsetWidth) return;
    head.indicator.style.width = `${button.offsetWidth}px`;
    head.indicator.style.transform = `translateX(${button.offsetLeft}px)`;
    view.requestAnimationFrame(() => head.indicator.classList.add('is-ready'));
  });
}

// Le contenu qui arrive glisse d'un côté (la direction de l'onglet, ou l'entrée dans un détail et son retour).
function slide(node, from) {
  if (!from) return;
  node.classList.remove('sc-from-left', 'sc-from-right');
  void node.offsetWidth; // relance l'animation
  node.classList.add(`sc-from-${from}`);
}

// Ce qu'on voit : l'onglet, ou le détail ouvert par-dessus.
const viewOf = state => (state.drill ? state.drill.kind : state.tab);

// Les gestes de la navigation : changer d'onglet, ouvrir un détail, revenir, aller à la ligne d'une bibliothèque.
function navigation({ state, head, render, doc }) {
  const focus = selector => { const node = doc().querySelector(selector); if (node) node.focus({ preventScroll: true }); return node; };
  const tab = (next, { keep = false } = {}) => {
    const from = state.drill ? 'left' : (TABS.indexOf(next) > TABS.indexOf(state.tab) ? 'right' : 'left');
    const moved = next !== state.tab || state.drill;
    state.tab = next; state.drill = null;
    render(moved ? from : null);
    if (!keep) focus(`[data-fk="dep-view-tab-${next}"]`);
  };
  const drill = (next, back) => { state.drill = next; state.back = back; render('right'); };
  const back = () => {
    state.drill = null;
    render('left');
    if (!focus(`[data-fk="${state.back}"]`)) focus(`[data-fk="dep-view-tab-${state.tab}"]`);
  };
  const toRow = row => {
    const slot = `${row.uses[0].app}|${row.key}`;
    state.filter = 'all'; head.search.value = ''; state.open.add(slot);
    tab('libs', { keep: true });
    const node = focus(`[data-fk="dep-${slot}"]`);
    if (node) node.scrollIntoView({ block: 'nearest' });
  };
  return { tab, drill, back, toRow };
}

// La liste des bibliothèques (onglet « Bibliothèques ») : la recherche et les filtres de la rangée du haut, le compte, la liste et ce qui est vide. Rend {
// nodes, render(), items() }.
function libraries({ opts, state, head, date, section, pick }) {
  const { t, locale } = opts;
  const empty = h('p', { class: 'dp-empty', role: 'status', hidden: true }, t('dep.none'));
  const countLine = h('p', { class: 'mod-count dp-count-line' });
  const cols = h('div', { class: 'dp-cols', 'aria-hidden': 'true' }, ...['lib', 'users', 'gfs', 'latest'].map(key => h('span', null, t(`dep.col.${key}`))),
    h('span'));
  const appsNote = h('p', { class: 'dp-apps' }, t('dep.apps'));
  let needles = [];
  // Le vide : rien ne correspond, ou seul le panneau refermé (les apps non installées) a des lignes qui correspondent.
  const showEmpty = ({ shown, rest }) => {
    const { counts } = summary(state.rows);
    // La colonne « Aussi utilisée par » n'a de sens que lorsqu'une bibliothèque sert à plusieurs apps ; sinon elle ne dirait que « — » partout.
    section().classList.toggle('dp-solo', !state.rows.some(row => new Set(row.uses.map(use => use.app)).size > 1));
    empty.hidden = shown > 0 || (rest > 0 && state.more);
    empty.textContent = t(rest > 0 ? 'dep.none.installed' : 'dep.none');
    for (const chip of head.chips) {
      chip.setAttribute('aria-pressed', String(chip.dataset.filter === state.filter));
      chip.querySelector('.dp-count').textContent = String(counts[chip.dataset.filter]);
    }
  };
  // Ce que les apps déclarent n'a ni état, ni mise à jour, ni avis connus de GFS : il ne se montre que sous « Toutes ».
  const list = buildList({ t, locale, state, date, verify: opts.verify, blocked: () => opts.blocked(), pick, after: showEmpty,
    matches: row => matchesFilter(row, state.filter) && matchesWords(needles, searchText(row)),
    matchesCarried: entry => state.filter === 'all' && matchesWords(needles, carriedText(entry)), plain: () => state.filter === 'all' && !needles.length });
  const countText = () => {
    const declared = state.carried.reduce((total, group) => total + group.carried.length, 0);
    return t('dep.count', { n: state.rows.length, size: formatBytes(summary(state.rows).bytes, locale, t) }) +
      (declared ? ` · ${t('dep.count.carried', { n: declared })}` : '');
  };
  const nodes = [countLine, cols, list.node, empty, appsNote];
  const show = visible => {
    for (const node of [countLine, cols, list.node, appsNote]) node.hidden = !visible;
    empty.hidden = true;
    if (!visible) return;
    needles = words(head.search.value);
    countLine.textContent = countText();
    list.render();
  };
  return { nodes, node: list.node, show, items: () => list.items() };
}

// L'aperçu et le détail d'un point (onglet « Aperçu ») : `renderOverview`, `renderPoint` et la liste des points. `flash` : un mot passager au pied ;
// `leave(app)` : ferme la fenêtre et ouvre la fiche.
function overviewViews({ opts, state, nav, flash, leave }) {
  const { t, locale } = opts;
  const overview = h('div', { class: 'sc-host' });
  const detail = h('div', { class: 'sc-host', hidden: true });
  const points = () => securityPoints({ rows: state.rows, security: state.security });
  const openPoint = () => points().find(each => each.key === state.drill.key);
  const onPoint = point => (point.kind === 'flaw' ? nav.toRow(point.row) : nav.drill({ kind: 'point', key: point.key }, `sc-point-${point.key}`));
  const renderOverview = () => replaceKeepingFocus(overview, buildOverview({ t, points: points(),
    certain: certainty({ security: state.security, surveyed: opts.surveyed }), loaded: loadedFunctions(state.rows), onUse: onUseCount(state.rows),
    onPoint, onLibs: () => nav.tab('libs'), onChecks: () => nav.drill({ kind: 'checks' }, 'dep-view-security') }));
  const save = point => {
    const name = reportName(point, opts.now().toISOString());
    try {
      opts.save(name, reportText({ t, point, controle: state.security && state.security.controle, locale }), 'text/plain');
      flash(t('secw.d.saved', { name }));
    } catch (error) {
      console.warn('GFS : le signalement ne s’enregistre pas', error);
      flash(t('secw.d.save.failed'));
    }
  };
  const renderPoint = () => detail.replaceChildren(buildPoint({ t, locale, point: openPoint(), onSave: save, canSheet: Boolean(opts.openSheet),
    onSheet: leave }));
  return { overview, detail, openPoint, renderOverview, renderPoint };
}

// La rangée du haut suit la vue : la recherche et les filtres ne parlent que de la liste ; dans un détail, le retour prend la place des onglets.
function showHead(head, state) {
  head.wrap.hidden = Boolean(state.drill);
  head.back.hidden = !state.drill;
  head.searchBar.hidden = viewOf(state) !== 'libs';
  for (const tab of head.tabs.children) {
    const chosen = tab.dataset.fk === `dep-view-tab-${state.tab}`;
    tab.setAttribute('aria-selected', String(chosen));
    tab.tabIndex = chosen ? 0 : -1;
  }
  if (!state.drill) placeIndicator(head, state.tab);
}

// Un choix de source : l'état de la fenêtre change tout de suite, l'écriture suit ; si elle échoue, l'état revient à ce que la table dit.
function sourcePicker(opts, refresh) {
  return async (row, mode) => {
    const plan = planFor(sourceOf(row).open, mode);
    if (!plan.length) return;
    const pending = opts.apply(plan, mode);
    refresh();
    await pending;
    refresh();
  };
}

// opts : { container, inertTargets(), t, locale, lang, rows() (js/apps/dependencies-model.js : relues à chaque changement), surveyed (la date du relevé en
//   ISO, ou null), security() (le tableau de bord de sécurité : js/apps/dependencies-security.js, ou null sans contrôle), checkCarried(entrée) (ce que GFS a
//   retrouvé d'une
//   bibliothèque déclarée : `carriedCheck`, ou absent sans contrôle), carried(rows) (ce que les apps déclarent charger elles-mêmes :
//   js/apps/dependencies-carried.js), verify(row) -> Promise<résultats>,
//   blocked() (la raison pour laquelle rien ne s'écrit, ou null), units() (js/apps/dependencies-source.js),
//   apply(plan, mode) -> Promise (l'écriture des choix), ask(opts) -> Promise<booléen>, now() -> Date, uuid() -> texte, save(nom, texte, type),
//   openSheet(app) (la fiche d'une app, après fermeture ; absent : pas de bouton) }.
// Rend la promesse de la fermeture.
export function openDependencies(opts) {
  const { t, locale } = opts;
  const rows = opts.rows();
  const state = { tab: 'overview', drill: null, back: null, filter: 'all', open: new Set(), more: false, checks: new Map(), details: new Map(), rows,
    carried: opts.carried(rows), security: opts.security ? opts.security() : null, checkCarried: opts.checkCarried || null, locale };
  const date = opts.surveyed ? formatDate(opts.surveyed, locale) : '';
  let done = () => {};
  let foot = null;
  let section = null;
  let after = null; // ce qui se fait une fois la fenêtre fermée (ouvrir la fiche d'une app)
  const head = buildHead(t, state, { onFilter: filter => { state.filter = filter; render(); }, onSearch: () => render(),
    onTab: next => nav.tab(next, { keep: true }), onBack: () => nav.back() });
  const security = buildSecurity({ t, locale });
  const nav = navigation({ state, head, render: from => render(from), doc: () => section });
  const libs = libraries({ opts, state, head, date, section: () => section, pick: sourcePicker(opts, () => refresh()) });
  const views = overviewViews({ opts, state, nav, flash: text => foot.flash(text), leave: app => { after = () => opts.openSheet(app); done(); } });

  function render(from = null) {
    if (viewOf(state) === 'point' && !views.openPoint()) state.drill = null; // le point n'est plus : retour à l'aperçu
    const view = viewOf(state);
    showHead(head, state);
    libs.show(view === 'libs');
    security.node.hidden = view !== 'checks';
    views.overview.hidden = view !== 'overview';
    views.detail.hidden = view !== 'point';
    if (view === 'overview') views.renderOverview();
    if (view === 'point') views.renderPoint();
    if (view === 'checks') security.render(state.security);
    foot.setView(view);
    slide({ overview: views.overview, point: views.detail, checks: security.node, libs: libs.node }[view], from);
    if (from === 'right' && state.drill) (views.detail.querySelector('#sc-point-title') || head.back).focus({ preventScroll: true });
  }
  // Les lignes se relisent d'après les apps (un choix change l'état d'une bibliothèque) ; le clavier reste sur le même élément, retrouvé par sa clé.
  function refresh() {
    const doc = head.node.ownerDocument;
    const kept = doc.activeElement && section.contains(doc.activeElement) ? doc.activeElement.dataset.fk : null;
    state.rows = opts.rows();
    state.carried = opts.carried(state.rows);
    state.security = opts.security ? opts.security() : null;
    render();
    foot.update();
    const again = kept && [...section.querySelectorAll('[data-fk]')].find(node => node.dataset.fk === kept && !node.disabled);
    if (again) again.focus({ preventScroll: true });
  }

  foot = buildFoot({ opts, state, date, refresh, close: () => done() });
  section = h('section', { class: 'mod dp', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dp-title' }, head.node,
    h('div', { class: 'mod-body dp-body' }, views.overview, views.detail, ...libs.nodes, security.node), foot.node);
  section.addEventListener('keydown', event => { if (viewOf(state) === 'libs') listKeys(event, { search: head.search, items: libs.items() }); });
  render();
  foot.update();
  const modal = openModal({ container: opts.container, section, inertTargets: opts.inertTargets,
    first: head.tabs.querySelector('[aria-selected="true"]'),
    keepOpen: () => { if (!state.drill) return false; nav.back(); return true; } });
  done = modal.done;
  return modal.result.then(value => { if (after) after(); return value; });
}
