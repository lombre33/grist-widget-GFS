// La fenêtre « Sécurité » des réglages (ancienne fenêtre « Dépendances » du 18/11, refaite d'après la maquette que le porteur a validée le 23/12 : « un lambda
// doit voir vite s'il y a une dépendance ou une faille dans ses choix »). Une rangée : le titre et ses onglets. « Aperçu » dit d'abord les points à régler et
// ce que les réglages font charger (js/apps/security-overview.js) ; un point s'ouvre sur son détail (js/apps/security-point.js), « Toutes les vérifications »
// sur le contrôle règle par règle (js/apps/dependencies-security-view.js). « Bibliothèques » range ce que les réglages font charger, puis le reste en volets
// (js/apps/security-libs.js, security-shelf.js) ; une ligne ouvre son détail (js/apps/security-library.js). Le pied offre l'export et, sur la liste, « Tout en
// copie figée » (js/apps/dependencies-foot.js). Elle n'écrit que sur un geste de la personne. Une fenêtre sur une seule base (js/ui/modal.js) : le titre et
// le pied restent en place, seul le contenu défile. Les versions, les avis et le contrôle viennent de fichiers datés que GFS commite : le navigateur n'appelle
// aucun service.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal, listKeys } from '../ui/modal.js';
import { tabList, replaceKeepingFocus } from '../ui/tabs.js';
import { words } from '../ui/search.js';
import { formatBytes } from '../weight/weight.js';
import { copyBytes, formatDate } from './dependencies-model.js';
import { sourceOf, planFor } from './dependencies-source.js';
import { buildFoot } from './dependencies-foot.js';
import { buildSecurity } from './dependencies-security-view.js';
import { securityPoints, loadedFunctions, onUseCount, certainty } from './security-points.js';
import { buildOverview } from './security-overview.js';
import { buildPoint, reportText, reportName } from './security-point.js';
import { shelfOf, matchesShelf } from './security-shelf.js';
import { buildShelf, shelfItems } from './security-libs.js';
import { buildLibrary, buildOwn, runCheck } from './security-library.js';
import { buildAccess } from './security-access-view.js';
import { buildAudit } from './security-audit-view.js';

const TABS = ['overview', 'libs', 'audit', 'access'];
const DETAILS = ['point', 'lib', 'own'];

// La rangée du haut : le bouton de retour (dans un détail) ou les onglets, à droite du titre ; puis, sur la liste, la recherche et « Toutes | En retard ».
// Rend { node, tabs (la rangée), indicator, back, backText, search, seg, chips, searchBar }.
function buildHead(t, state, { onLate, onSearch, onTab, onBack }) {
  const search = h('input', { type: 'search', autocomplete: 'off', placeholder: t('secw.libs.search'), 'aria-label': t('secw.libs.search'),
    dataset: { fk: 'dep-search' } });
  search.addEventListener('input', onSearch);
  const chips = ['all', 'late'].map(key => h('button', { type: 'button', class: 'sc-seg-btn', 'aria-pressed': 'false', dataset: { fk: `dep-filter-${key}` },
    on: { click: () => onLate(key === 'late') } }, t(`secw.libs.${key}`)));
  const seg = h('div', { class: 'sc-seg', role: 'group', 'aria-label': t('dep.filters') }, h('span', { class: 'sc-seg-thumb', 'aria-hidden': 'true' }),
    ...chips);
  const tabs = tabList({ keys: TABS, selected: state.tab, label: t('secw.tabs'), prefix: 'dep-view', text: key => t(`secw.tab.${key}`), onSelect: onTab });
  const indicator = h('span', { class: 'sc-ind', 'aria-hidden': 'true' });
  const wrap = h('div', { class: 'sc-tabs' }, tabs, indicator);
  const backText = h('span');
  const back = h('button', { type: 'button', class: 'sc-back', hidden: true, dataset: { fk: 'sc-back' }, on: { click: onBack } }, icon('chev-left'), backText);
  const searchBar = h('div', { class: 'dp-bar', hidden: true }, h('label', { class: 'inp-search dp-search' }, icon('search'), search), seg);
  const node = h('header', { class: 'mod-head dp-head' }, h('div', { class: 'sc-title-row' }, h('h2', { id: 'dp-title' }, t('secw.title')), wrap, back),
    searchBar);
  return { node, tabs, wrap, indicator, back, backText, search, seg, chips, searchBar };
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

// La fenêtre n'a qu'un ascenseur pour toutes ses vues : un onglet retrouve sa place (au retour d'un détail aussi), un détail commence en haut. `leave` se
// dit avant que le contenu change (sa hauteur bornerait la place), `enter` après.
function scroller() {
  const places = new Map();
  let shown = null;
  return { leave: body => { if (shown) places.set(shown, body.scrollTop); },
    enter: (body, view, detail) => { if (view !== shown) body.scrollTop = detail ? 0 : places.get(view) || 0; shown = view; } };
}

// Les gestes de la navigation : changer d'onglet, ouvrir un détail, revenir.
function navigation({ state, render, doc }) {
  const focus = selector => { const node = doc().querySelector(selector); if (node) node.focus({ preventScroll: true }); return node; };
  const tab = (next, { keep = false } = {}) => {
    const from = state.drill ? 'left' : (TABS.indexOf(next) > TABS.indexOf(state.tab) ? 'right' : 'left');
    const moved = next !== state.tab || state.drill;
    state.tab = next; state.drill = null;
    render(moved ? from : null);
    if (!keep) focus(`[data-fk="dep-view-tab-${next}"]`);
  };
  const drill = (next, back) => { state.drill = next; state.back = back; state.tech = false; render('right'); };
  const back = () => {
    state.drill = null;
    render('left');
    if (!focus(`[data-fk="${state.back}"]`)) focus(`[data-fk="dep-view-tab-${state.tab}"]`);
  };
  return { tab, drill, back };
}

const shelfAll = (opts, state) => shelfOf({ rows: state.rows, carried: state.carried, surveyed: Boolean(opts.surveyed),
  check: state.checkCarried || undefined });

// La liste (onglet « Bibliothèques ») : la recherche et le segment de la rangée du haut, les groupes et leurs volets. Rend { host, render() }.
function libraries({ opts, state, head, nav }) {
  const { t, locale } = opts;
  const host = h('div', { class: 'sc-host', hidden: true });
  const countText = () => {
    const declared = state.carried.reduce((total, group) => total + group.carried.length, 0);
    return t('dep.count', { n: state.rows.length, size: formatBytes(copyBytes(state.rows), locale, t) }) +
      (declared ? ` · ${t('dep.count.carried', { n: declared })}` : '');
  };
  const onItem = item => nav.drill({ kind: item.kind === 'own' ? 'own' : 'lib', key: item.id }, `sc-lib-${item.id}`);
  const onVolet = (key, open, node) => {
    if (open) state.volets.add(key); else state.volets.delete(key);
    if (open) node.ownerDocument.defaultView.setTimeout(() => node.scrollIntoView({ block: 'nearest' }), 250);
  };
  const render = () => {
    const needles = words(head.search.value);
    const shelf = Object.fromEntries(Object.entries(shelfAll(opts, state)).map(([key, list]) => [key,
      list.filter(item => matchesShelf(item, needles, state.late))]));
    replaceKeepingFocus(host, buildShelf({ t, shelf, open: state.volets, filtering: needles.length > 0 || state.late, surveyed: Boolean(opts.surveyed),
      checked: Boolean(state.checkCarried), note: countText(), onItem, onVolet }));
    head.seg.classList.toggle('is-late', state.late);
    head.chips.forEach((chip, at) => chip.setAttribute('aria-pressed', String(state.late === (at === 1))));
  };
  return { host, render };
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

// Désactiver ou activer une fonction depuis le détail d'une bibliothèque : écrit comme la fiche de l'app, avec « Annuler » au pied.
function switcher({ opts, foot, refresh, section }) {
  const { t } = opts;
  const flip = async (sw, on, mode) => {
    const pending = opts.toggle(sw.app, sw.id, on, mode);
    refresh();
    const undo = () => {
      void flip(sw, !on, sw.mode);
      const button = section().querySelector(`[data-fk="sc-switch-${sw.app}-${sw.id}"]`);
      if (button) button.focus({ preventScroll: true });
    };
    foot().flash(t(on ? 'secw.lib.enabled' : 'secw.lib.disabled', { what: sw.what }), { label: t('secw.lib.undo'), run: undo });
    await pending;
    refresh();
  };
  return flip;
}

// Les détails (point à régler, bibliothèque, bibliothèque déclarée) et l'export d'un signalement. `flash` : un mot passager au pied ; `leave(app)` : ferme la
// fenêtre et ouvre la fiche. Rend { host, points(), exists(), render(vue), save(point) }.
function details({ opts, state, date, flash, leave, pick, flip }) {
  const { t, locale } = opts;
  const host = h('div', { class: 'sc-host', hidden: true });
  const points = () => securityPoints({ rows: state.rows, security: state.security });
  const openPoint = () => points().find(each => each.key === state.drill.key);
  const openRow = () => state.rows.find(row => row.key === state.drill.key);
  const openOwn = () => Object.values(shelfAll(opts, state)).flat().find(item => item.id === state.drill.key);
  const find = { point: openPoint, lib: openRow, own: openOwn };
  let shown = null; // { key, setIntegrity } de la bibliothèque ouverte : la vérification s'y montre tout de suite
  const save = point => {
    const name = reportName(point, opts.now().toISOString());
    try {
      opts.save(name, reportText({ t, point, controle: state.security && state.security.controle, surveyed: opts.surveyed, locale }), 'text/plain');
      flash(t('secw.d.saved', { name }));
    } catch (error) {
      console.warn('GFS : le signalement ne s’enregistre pas', error);
      flash(t('secw.d.save.failed'));
    }
  };
  const library = row => {
    const view = buildLibrary({ t, locale, row, surveyed: date, state: state.checks.get(row.key) || null, tech: state.tech,
      onTech: open => { state.tech = open; }, blocked: opts.blocked(), pick: mode => pick(row, mode), onSwitch: flip, onBlocked: flash,
      verify: () => void runCheck({ checks: state.checks, row, verify: opts.verify,
        show: (key, next) => { if (shown && shown.key === key) shown.setIntegrity(next); } }),
      onSave: () => save({ key: `flaw:${row.key}`, kind: 'flaw', row }) });
    shown = { key: row.key, setIntegrity: view.setIntegrity };
    return view.node;
  };
  const build = {
    point: () => buildPoint({ t, locale, point: openPoint(), onSave: save, canSheet: Boolean(opts.openSheet), onSheet: leave }),
    lib: () => library(openRow()),
    own: () => { const item = openOwn(); return buildOwn({ t, locale, item, check: state.checkCarried ? state.checkCarried(item.entry) : null,
      checked: Boolean(state.checkCarried) }); },
  };
  const exists = () => !find[state.drill.kind] || Boolean(find[state.drill.kind]());
  const render = kind => replaceKeepingFocus(host, build[kind]());
  return { host, points, exists, render, save };
}

// L'aperçu (onglet « Aperçu ») : les points à régler, puis ce que les réglages font charger.
function overviewView({ opts, state, head, nav, points }) {
  const { t } = opts;
  const host = h('div', { class: 'sc-host' });
  const onPoint = point => nav.drill(point.kind === 'flaw' ? { kind: 'lib', key: point.row.key } : { kind: 'point', key: point.key }, `sc-point-${point.key}`);
  // Une fonction d'une seule bibliothèque mène à son détail ; de plusieurs, à la liste, cherchée sur le nom de la fonction.
  const onTile = entry => {
    if (entry.rows.length === 1) { nav.drill({ kind: 'lib', key: entry.rows[0].key }, `sc-tile-${entry.key}`); return; }
    head.search.value = entry.what;
    state.late = false;
    nav.tab('libs', { keep: true });
    head.search.focus({ preventScroll: true });
  };
  const onLibs = () => { state.volets.add('onuse'); nav.tab('libs'); };
  const render = () => replaceKeepingFocus(host, buildOverview({ t, points: points(),
    certain: certainty({ security: state.security, surveyed: opts.surveyed }), loaded: loadedFunctions(state.rows), onUse: onUseCount(state.rows),
    onPoint, onTile, onLibs, onChecks: () => nav.drill({ kind: 'checks' }, 'dep-view-security') }));
  return { host, render };
}

// L'onglet « Accès » : ce que les apps peuvent sur le document, puis une carte à la fois.
function accessView({ opts, state }) {
  const host = h('div', { class: 'sc-host', hidden: true });
  const render = () => replaceKeepingFocus(host, buildAccess({ t: opts.t, access: opts.access(), open: state.card, onOpen: id => { state.card = id; } }));
  return { host, render };
}

// L'onglet « Audit » : les notes de GW Audit. `back` rend la note d'une partie ouverte (Échap aussi) et remet le clavier sur elle.
function auditView({ opts, state }) {
  const { t, locale } = opts;
  const host = h('div', { class: 'sc-host', hidden: true });
  const chosen = state.audit;
  const focus = fk => { const node = host.querySelector(`[data-fk="${fk}"]`); if (node) node.focus({ preventScroll: true }); };
  let from = null;
  const render = () => {
    replaceKeepingFocus(host, buildAudit({ t, locale, audit: opts.audit(), state: chosen, from,
      onApp: id => { Object.assign(chosen, { app: id, part: null, finding: null }); render(); },
      onPart: part => { Object.assign(chosen, { part, finding: null }); from = 'right'; render(); from = null; focus('sc-aud-back'); },
      onBack: () => back(), onFinding: rule => { chosen.finding = rule; } }));
  };
  function back() {
    const { part } = chosen;
    Object.assign(chosen, { part: null, finding: null });
    from = 'left';
    render();
    from = null;
    focus(`sc-aud-part-${part}`);
  }
  return { host, render, back, isOpen: () => chosen.part !== null };
}

// La rangée du haut suit la vue : la recherche et le segment ne parlent que de la liste ; dans un détail, le retour prend la place des onglets.
function showHead(head, state, t) {
  head.wrap.hidden = Boolean(state.drill);
  head.back.hidden = !state.drill;
  head.backText.textContent = t(`secw.tab.${state.tab}`);
  head.searchBar.hidden = viewOf(state) !== 'libs';
  for (const tab of head.tabs.children) {
    const chosen = tab.dataset.fk === `dep-view-tab-${state.tab}`;
    tab.setAttribute('aria-selected', String(chosen));
    tab.tabIndex = chosen ? 0 : -1;
  }
  if (!state.drill) placeIndicator(head, state.tab);
}

// opts : { container, inertTargets(), t, locale, lang, rows() (js/apps/dependencies-model.js : relues à chaque changement), surveyed (la date du relevé en
//   ISO, ou null), security() (le tableau de bord de sécurité : js/apps/dependencies-security.js, ou null sans contrôle), checkCarried(entrée) (ce que GFS a
//   retrouvé d'une
//   bibliothèque déclarée : `carriedCheck`, ou absent sans contrôle), carried(rows) (ce que les apps déclarent charger elles-mêmes :
//   js/apps/dependencies-carried.js), verify(row) -> Promise<résultats>,
//   blocked() (la raison pour laquelle rien ne s'écrit, ou null), units() (js/apps/dependencies-source.js),
//   apply(plan, mode) -> Promise (l'écriture des choix), toggle(app, extension, ajouter, mode à remettre) -> Promise (l'écriture d'une fonction ajoutée ou
//   retirée),
//   ask(opts) -> Promise<booléen>, now() -> Date, uuid() -> texte, save(nom, texte, type),
//   openSheet(app) (la fiche d'une app, après fermeture ; absent : pas de bouton), access() (js/apps/security-access.js, `appsAccessOf`), person() ->
//   { why, open() } (« Accès d'une personne », après fermeture ; `why` : pourquoi il ne s'ouvre pas, ou null ; absent : pas de bouton),
//   audit() (les notes de GW Audit : js/apps/security-audit.js, `auditOf`) }.
// Rend la promesse de la fermeture.
export function openDependencies(opts) {
  const { t, locale } = opts;
  const rows = opts.rows();
  const state = { tab: 'overview', drill: null, back: null, late: false, volets: new Set(), tech: false, card: null,
    audit: { app: 'gfs', part: null, finding: null },
    checks: new Map(), rows,
    carried: opts.carried(rows), security: opts.security ? opts.security() : null, checkCarried: opts.checkCarried || null, locale };
  const date = opts.surveyed ? formatDate(opts.surveyed, locale) : '';
  let done = () => {};
  let foot = null;
  let section = null;
  let after = null; // ce qui se fait une fois la fenêtre fermée (ouvrir la fiche d'une app)
  const head = buildHead(t, state, { onLate: late => { state.late = late; render(); }, onSearch: () => render(),
    onTab: next => nav.tab(next, { keep: true }), onBack: () => nav.back() });
  const security = buildSecurity({ t, locale });
  const scroll = scroller();
  const body = h('div', { class: 'mod-body dp-body' });
  const nav = navigation({ state, render: from => render(from), doc: () => section });
  const libs = libraries({ opts, state, head, nav });
  const sheet = details({ opts, state, date, flash: text => foot.flash(text), leave: app => { after = () => opts.openSheet(app); done(); },
    pick: sourcePicker(opts, () => refresh()), flip: switcher({ opts, foot: () => foot, refresh: () => refresh(), section: () => section }) });
  const overview = overviewView({ opts, state, head, nav, points: sheet.points });
  const access = accessView({ opts, state });
  const audit = auditView({ opts, state });
  const hosts = { overview: overview.host, libs: libs.host, audit: audit.host, access: access.host, point: sheet.host, lib: sheet.host, own: sheet.host,
    checks: security.node };

  function render(from = null) {
    if (state.drill && !sheet.exists()) state.drill = null; // ce qu'on regardait n'est plus : retour à l'onglet
    const view = viewOf(state);
    scroll.leave(body);
    showHead(head, state, t);
    for (const host of new Set(Object.values(hosts))) host.hidden = host !== hosts[view];
    if (view === 'libs') libs.render();
    if (view === 'overview') overview.render();
    if (view === 'access') access.render();
    if (view === 'audit') audit.render();
    if (DETAILS.includes(view)) sheet.render(view);
    if (view === 'checks') security.render(state.security);
    foot.setView(view);
    scroll.enter(body, view, Boolean(state.drill));
    slide(hosts[view], from);
    if (from === 'right' && state.drill) (sheet.host.querySelector('#sc-point-title') || head.back).focus({ preventScroll: true });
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

  const onPerson = () => { after = () => opts.person().open(); done(); };
  foot = buildFoot({ opts, state, date, refresh, close: () => done(), onPerson });
  body.append(...new Set(Object.values(hosts)));
  section = h('section', { class: 'mod dp', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dp-title' }, head.node, body, foot.node);
  section.addEventListener('keydown', event => { if (viewOf(state) === 'libs') listKeys(event, { search: head.search, items: shelfItems(libs.host) }); });
  render();
  foot.update();
  const modal = openModal({ container: opts.container, section, inertTargets: opts.inertTargets,
    first: head.tabs.querySelector('[aria-selected="true"]'),
    keepOpen: () => {
      if (state.drill) { nav.back(); return true; }
      if (viewOf(state) === 'audit' && audit.isOpen()) { audit.back(); return true; }
      return false;
    } });
  done = modal.done;
  return modal.result.then(value => { if (after) after(); return value; });
}
