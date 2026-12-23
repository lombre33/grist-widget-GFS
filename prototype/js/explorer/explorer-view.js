// Le dessin de l'explorateur (maquette du 12/10, charte Grist Factory) : des fonctions qui construisent des nœuds à partir de l'état, sans
// jamais interpréter un nom de fichier comme du HTML. Les clics se lisent par délégation, d'après les attributs `data-*` posés ici.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { person, formatDate, pathParts, stampOf, authorOf, rowKey, searchesHere, FAMILY_NAMES } from './explorer-model.js';
import { folderName } from './explorer-scope.js';
import { SPACES_ROOT, folderLabel, isSpacePath } from '../sharing/spaces-filing.js';
import { formatBytes } from '../weight/weight.js';
import { folderIcon, lookColor, lookIn } from './folder-look-view.js';
import { lostHint, lostKind, lostSentence } from './explorer-lost.js';
import { favoriteKey } from './explorer-tree-favorites.js';
import { pjCrumbs, pjCaption, pjUnread, pjFacts, pjEmpty } from './explorer-pj-view.js';
import { markRisk, riskOf } from '../shell/risk-mark.js';

export const SORT_HEADERS = [['name', 'ex.name'], ['type', 'ex.type'], ['poids', 'ex.weight'], ['mod', 'ex.modified'], ['by', 'ex.by']];

// Le cadre fixe (23/12, « une rangée en haut, une ligne en bas ») : à gauche la barre des modules, sur toute la hauteur (« Fichiers », où l'on est, « Apps »,
// l'annuaire, le guide, l'Atelier PDF, et « Réglages » en bas) ; en haut une seule rangée (précédent / suivant, fil d'Ariane, recherche, filtre de type,
// cloche, « Nouveau ») ; le volet, la liste ; en bas une seule ligne (l'information, le total, liste / vignettes, « Ouvrir »). Ses textes sont posés par
// `relabel` : la même fonction les réécrit quand la personne change la langue de GFS.
export function buildShell(i18n) {
  const refs = {};
  const keep = (key, node) => { refs[key] = node; return node; };
  const toggle = (key, glyph) => keep(key, h('button', { type: 'button', class: 'tb', 'aria-pressed': 'false' }, icon(glyph)));
  // Un bouton de la barre des modules : son icône, son nom dessous (`relabel`) ; sous 600 px de large il ne garde que l'icône, son titre dit le nom.
  const railButton = (key, attrs) => keep(key, h('button', { type: 'button', class: 'tb tb-lbl', ...attrs }));
  const root = h('section', { class: 'ex', 'aria-labelledby': 'ex-title', hidden: true },
    keep('rail', h('nav', { class: 'ex-rail' },
      railButton('filesBtn', { 'aria-current': 'page' }),
      railButton('appsBtn', { 'aria-haspopup': 'dialog' }),
      railButton('annuaireBtn', {}), // un module à part entière : il prend la place de la liste (`module`, ci-dessous), ce n'est pas une fenêtre
      railButton('guideBtn', { 'aria-haspopup': 'dialog' }),
      railButton('atelierBtn', { 'aria-haspopup': 'dialog', dataset: { fk: 'atelier' } }),
      railButton('consoleBtn', { 'aria-haspopup': 'dialog', dataset: { fk: 'console' } }),
      h('span', { class: 'grow' }),
      railButton('settingsBtn', { 'aria-haspopup': 'menu', 'aria-expanded': 'false' }))),
    // La place d'un module (l'annuaire) : à côté de la barre, à la place de l'en-tête, de la liste et du pied (js/explorer/explorer-module.js).
    keep('module', h('div', { class: 'ex-module', hidden: true })),
    h('header', { class: 'ex-head' },
      // Le titre ne se montre que pendant le choix d'un fichier, où il dit l'app qui demande (css/explorer.css, `.ex--choose`) ; le reste du temps « Fichiers
      // », enfoncé dans la barre des modules, dit où l'on est, et le titre reste le nom de la région pour un lecteur d'écran.
      h('div', { class: 'ex-title-row' }, keep('title', h('h2', { class: 'ex-title', id: 'ex-title' }))),
      h('div', { class: 'ex-nav-row' },
        // Les flèches « précédent / suivant » (js/shell/place-steps.js) : grisées jusqu'à ce que l'historique ait un endroit avant ou après.
        keep('steps', h('div', { class: 'tb-group ex-steps', role: 'group' },
          keep('stepBack', h('button', { type: 'button', class: 'tb', 'data-empty': 'true', 'aria-disabled': 'true' }, icon('chev-left'))),
          keep('stepForward', h('button', { type: 'button', class: 'tb', 'data-empty': 'true', 'aria-disabled': 'true' }, icon('chev-right'))))),
        keep('crumbs', h('nav', { class: 'crumbs' })),
        // « Partout » (js/explorer/explorer-scope.js) : la recherche reste dans le dossier ouvert tant qu'on ne l'a pas enfoncé ; caché sans recherche ou à la
        // racine
        keep('scope', h('button', { type: 'button', class: 'btn sm scope', 'aria-pressed': 'false', hidden: true, dataset: { fk: 'scope' } })),
        h('label', { class: 'inp-search' }, icon('search'), keep('search', h('input', { type: 'search', autocomplete: 'off' }))),
        keep('typeBtn', h('button', { type: 'button', class: 'btn', 'aria-haspopup': 'menu', 'aria-expanded': 'false' })),
        keep('bellBtn', h('button', { type: 'button', class: 'tb tb-bell', 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, icon('bell'),
          keep('bellCount', h('span', { class: 'tb-badge', hidden: true })))),
        keep('newBtn', h('button', { type: 'button', class: 'btn primary', 'aria-haspopup': 'menu', 'aria-expanded': 'false' })))),
    keep('notices', h('div', { class: 'ex-notices' })),
    h('div', { class: 'ex-body' },
      keep('tree', h('nav', { class: 'ex-tree' })),
      keep('main', h('div', { class: 'ex-main' }, keep('scroll', h('div', { class: 'ex-scroll' },
        keep('list', h('div', { class: 'ex-list', role: 'grid', tabindex: '-1', 'aria-multiselectable': 'true' })),
        keep('empty', h('div', { class: 'empty', hidden: true }))))))),
    // La case « + pièces jointes » n'est plus ici : elle est dans la fenêtre « Poids du document », qu'un clic sur le total ouvre (js/weight/weight-pj.js).
    h('footer', { class: 'ex-foot' },
      keep('info', h('div', { class: 'ex-info', 'aria-live': 'polite' })),
      keep('total', h('button', { type: 'button', class: 'ex-total', id: 'ex-total', 'aria-haspopup': 'dialog' })),
      keep('display', h('div', { class: 'tb-group', role: 'group' }, toggle('viewList', 'list'), toggle('viewTiles', 'tiles'))),
      keep('openBtn', h('button', { type: 'button', class: 'btn' })),
      keep('closeBtn', h('button', { type: 'button', class: 'btn' }))));
  relabel(refs, i18n);
  return { root, refs };
}

// Les textes du cadre fixe, dans la langue de `i18n` : à la construction, puis à chaque changement de langue. Le contenu qui change au fil de l'usage (fil
// d'Ariane, volet, liste, bouton du filtre de type) est redessiné par l'explorateur.
export function relabel(refs, i18n) {
  const { t } = i18n;
  const describe = (node, text) => { node.setAttribute('title', text); node.setAttribute('aria-label', text); };
  refs.title.textContent = t('ex.title');
  // Les boutons de la barre des modules disent leur nom dans une étiquette que l'étroit cache (le titre reste leur nom).
  const labelled = (node, glyph, label, tip) => { node.title = tip; node.replaceChildren(icon(glyph), h('span', { class: 'tb-lbl-t' }, label)); };
  refs.rail.setAttribute('aria-label', t('ex.rail'));
  labelled(refs.filesBtn, 'folder', t('ex.files'), t('ex.title'));
  labelled(refs.appsBtn, 'modules', t('gfs.apps'), t('gfs.appsTip'));
  labelled(refs.annuaireBtn, 'annuaire', t('an.tip'), t('an.tipLong'));
  labelled(refs.guideBtn, 'guide', t('gd.tip'), t('gd.tipLong'));
  labelled(refs.atelierBtn, 'atelier', t('at.tip'), t('at.tipLong'));
  labelled(refs.consoleBtn, 'terminal', t('cs.tip'), t('cs.tipLong'));
  labelled(refs.settingsBtn, 'sliders', t('set.menu'), t('set.tip'));
  // Le nom entier (« Réglages de … », le mot visible en est le début), et le point rouge de la sécurité s'il y en avait un (js/shell/risk-mark.js).
  markRisk(refs.settingsBtn, riskOf(refs.settingsBtn), t);
  describe(refs.bellBtn, t('nt.tip'));
  refs.display.setAttribute('aria-label', t('ex.display'));
  describe(refs.viewList, t('ex.list'));
  describe(refs.viewTiles, t('ex.tiles'));
  refs.steps.setAttribute('aria-label', t('pl.list'));
  describe(refs.stepBack, t('pl.backTip'));
  describe(refs.stepForward, t('pl.forwardTip'));
  refs.crumbs.setAttribute('aria-label', t('ex.path'));
  refs.search.placeholder = t('ex.search');
  refs.search.setAttribute('aria-label', t('ex.searchLabel'));
  refs.typeBtn.title = t('ex.typeFilter');
  refs.newBtn.replaceChildren(icon('plus'), t('ex.new'));
  refs.tree.setAttribute('aria-label', t('ex.folders'));
  refs.list.setAttribute('aria-label', t('ex.title'));
  refs.total.title = `${t('weight.totalTip')} ${t('weight.detailTip')}`;
  refs.openBtn.textContent = t('ex.open');
  refs.closeBtn.textContent = t('ex.close');
}

// Où s'ouvre le menu « Réglages » : à droite de son bouton quand la barre des modules est à gauche (le menu ne la recouvre pas), sous lui, calé à droite, quand
// elle est couchée en haut (panneau étroit, ou trop bas pour la barre debout).
export const railMenuPlace = rail => (rail.offsetWidth > rail.offsetHeight ? { align: 'right' } : { side: 'right' });

// La cloche : le nombre de ce qui attend la personne (la pastille ne se montre qu'à partir d'un), dit aussi à la voix ; grisée pendant le choix d'un fichier,
// où la vue « Partagés avec moi » ne s'ouvre pas.
export function paintBell(refs, t, count, choosing) {
  const { bellBtn, bellCount } = refs;
  bellCount.hidden = count === 0;
  bellCount.textContent = count > 99 ? '99+' : String(count);
  const text = count > 0 ? t('nt.tipCount', { n: count }) : t('nt.tip');
  bellBtn.setAttribute('title', text);
  bellBtn.setAttribute('aria-label', text);
  bellBtn.setAttribute('aria-disabled', String(Boolean(choosing)));
}

const family = file => (FAMILY_NAMES.includes(file.family) ? file.family : null);

// Le poids d'une ligne, dans la langue de la personne (js/weight/weight.js).
const weightText = (ctx, bytes) => formatBytes(bytes, ctx.locale, ctx.t);
// Le poids d'un fichier ; un raccourci ne pèse rien (sa cible pèse déjà) : un tiret, pas « 0 o ».
// Une pièce jointe dont Grist ne donne pas le nom (règle d'accès) ne donne pas son poids non plus : un tiret.
const fileWeight = (ctx, file) => (file.shortcut || (file.pj && !file.pj.named) ? '—' : weightText(ctx, file.weight));

// Le fil d'Ariane : la racine (« Moi »), puis les dossiers ; « Résultats » quand une recherche ou un filtre est en cours.
export function crumbs(ctx) {
  const { t, state } = ctx;
  const sep = () => h('span', { class: 'sp' }, icon('chev-right'));
  // Le nom entier au survol : sur une seule rangée, un étage du milieu se serre (« … ») avant le dossier où l'on est (css/explorer.css).
  const link = (path, name) => h('button', { type: 'button', title: name, dataset: { path } }, name);
  // Récents et Favoris gardent le chemin du retour à « Moi » : en vue étroite, le volet des dossiers est replié.
  if (state.view === 'opened') return [link('', t('ex.me')), sep(), h('span', { class: 'here' }, icon('stack'), t('ex.opened'))];
  if (state.view === 'recent') return [link('', t('ex.me')), sep(), h('span', { class: 'here' }, icon('clock'), t('ex.recent'))];
  if (state.view === 'fav') return [link('', t('ex.me')), sep(), h('span', { class: 'here' }, icon('pin'), t('ex.fav'))];
  if (state.view === 'trash') return [link('', t('ex.me')), sep(), h('span', { class: 'here' }, icon('trash'), t('trash.view'))];
  if (state.view === 'pj') return pjCrumbs(ctx);
  if (state.view === 'shared' && state.group) return [link('', t('ex.me')), sep(), h('button', { type: 'button', dataset: { view: 'shared' } }, t('rx.view')),
    sep(), h('span', { class: 'here' }, icon('folder'), state.group.slice(state.group.indexOf(':') + 1))];
  if (state.view === 'shared') return [link('', t('ex.me')), sep(), h('span', { class: 'here' }, icon('users'), t('rx.view'))];
  if (ctx.filtering && !searchesHere(state)) return [link('', t('ex.me')), sep(), h('span', { class: 'here' }, t('ex.results'))];
  // Une recherche dans un dossier garde le chemin du dossier (chaque étage y ramène), puis « Résultats » : on voit où elle cherche.
  const results = ctx.filtering;
  const parts = pathParts(state.path);
  if (!parts.length) return [h('span', { class: 'here' }, icon('user'), t('ex.me'))];
  const last = parts.length - 1;
  const here = part => { const name = folderLabel(t, part.path, part.name); return h('span', { class: 'here', title: name }, name); };
  const crumb = (part, i) => (i === last && !results ? here(part) : link(part.path, folderLabel(t, part.path, part.name)));
  const tail = results ? [sep(), h('span', { class: 'here' }, t('ex.results'))] : [];
  // Les espaces partagés sont une racine à côté de « Moi » : leur fil d'Ariane ne passe pas par « Moi ».
  if (isSpacePath(state.path)) return [...parts.flatMap((part, i) => (i ? [sep(), crumb(part, i)] : [crumb(part, i)])), ...tail];
  return [link('', t('ex.me')), ...parts.flatMap((part, i) => [sep(), crumb(part, i)]), ...tail];
}

function treeRow({ label, glyph, data, current, depth = 0, caret = null, toggle = null, count = null, grey = false, look = null, title = null }) {
  // Le nom entier au survol : le volet est étroit, un nom long y est coupé (charte).
  return h('button', { type: 'button', class: 'tr-row', title: title || label, dataset: data, 'aria-current': String(Boolean(current)),
    'aria-disabled': grey ? 'true' : null, 'data-look': lookColor(look), vars: { '--d': depth } },
    h('span', { class: 'car-slot', dataset: toggle === null ? null : { toggle } }, caret ? icon('chev-right', caret === 'open' ? 'open' : '') : null),
    glyph === 'folder' ? folderIcon(look) : icon(glyph), h('span', { class: 'lbl' }, label),
      count === null ? null : h('span', { class: 'cnt' }, String(count)));
}

// Les dossiers en favori, avant « Moi » (js/explorer/explorer-tree-favorites.js) : le nom, et au survol le chemin entier (ou la phrase d'une épingle grisée) ;
// un trait les sépare de « Moi » quand il y en a.
function favoriteRows(ctx) {
  const { t, state } = ctx;
  const rows = (ctx.favRows || []).map(row => {
    const key = favoriteKey(row);
    const where = row.shared ? `${t('rx.view')} › ${row.name}` : folderLabel(t, row.path,
      row.name).concat(row.parent ? ` (${folderLabel(t, row.parent)})` : '');
    const current = !row.lost && (row.shared ? state.view === 'shared' && state.group === row.path : state.view === 'folder' && state.path === row.path);
    return h('div', { class: 'tr-folder' }, treeRow({ label: row.name, glyph: row.lost ? 'lock' : 'folder', data: { fav: key }, current,
      grey: Boolean(row.lost),
      look: row.shared || row.lost ? null : lookIn(ctx, row.path), title: row.lost ? lostSentence(t, row) : where }));
  });
  return rows.length ? [...rows, h('hr', { class: 'tr-sep' })] : [];
}

// Le volet : Récents et Favoris toujours en haut, puis les dossiers en favori, puis « Moi » et ses dossiers.
export function tree(ctx) {
  const { t, state } = ctx;
  const inFolders = state.view === 'folder';
  const pinned = h('div', { class: 'tr-pin' },
    // Les fichiers que GFS a ouverts dans une app depuis que la personne est là, en tête : on y revient d'un clic (js/explorer/opened-files.js).
    treeRow({ label: t('ex.opened'), glyph: 'stack', data: { view: 'opened' }, current: state.view === 'opened', count: ctx.openedCount || null }),
    treeRow({ label: t('ex.recent'), glyph: 'clock', data: { view: 'recent' }, current: state.view === 'recent' }),
    treeRow({ label: t('ex.fav'), glyph: 'pin', data: { view: 'fav' }, current: state.view === 'fav', count: ctx.favCount }),
    // Les arrivées d'un autre document, à accepter ou acceptées : le nombre à accepter, grisées pendant un choix (un fichier d'ailleurs ne se choisit pas).
    treeRow({ label: t('rx.view'), glyph: 'users', data: { view: 'shared' }, current: state.view === 'shared', count: ctx.sharedPending || null,
      grey: ctx.choosing }),
    // La corbeille garde son rang pendant le choix d'un fichier, grisée : un fichier supprimé ne se choisit pas.
    treeRow({ label: t('trash.view'), glyph: 'trash', data: { view: 'trash' }, current: state.view === 'trash', count: ctx.trashCount || null,
      grey: ctx.choosing }),
    // Les fichiers des colonnes « Pièces jointes » de Grist, à lire sans les ranger (js/explorer/pj-folder.js) ; grisé pendant un choix, comme la corbeille.
    ...(ctx.pjf && ctx.pjf.available ? [treeRow({ label: t('pj.view'), glyph: 'paperclip', data: { view: 'pj' }, current: state.view === 'pj',
      grey: ctx.choosing })] : []),
    h('hr', { class: 'tr-sep' }));
  // « Espaces » est une racine à côté de « Moi » : ses lignes viennent après celles de « Moi », au même niveau que lui.
  const row = (item, shift) => h('div', { class: 'tr-folder' }, treeRow({
    label: folderLabel(t, item.path, item.name), glyph: item.path === SPACES_ROOT ? 'users' : 'folder', look: lookIn(ctx, item.path), data: { path: item.path },
    current: inFolders &&
      state.path === item.path, depth: item.depth + shift,
    caret: item.hasChildren ? (item.open ? 'open' : 'closed') : null, toggle: item.hasChildren ? item.path : null,
  }));
  const mine = ctx.treeRows.filter(item => !isSpacePath(item.path)).map(item => row(item, 1));
  const spaces = ctx.treeRows.filter(item => isSpacePath(item.path)).map(item => row(item, 0));
  return [pinned, ...favoriteRows(ctx), h('div', { class: 'tr-folder' }, treeRow(
    { label: t('ex.me'), glyph: 'user', data: { path: '' }, current: inFolders && state.path === '' })),
    ...mine, ...spaces];
}

// À la corbeille, la colonne de date dit la date de la suppression, non celle de la dernière modification.
export function listHead(ctx) {
  const { t, sort } = ctx;
  const trash = ctx.state.view === 'trash';
  return h('div', { class: 'ls-head', role: 'row' }, ...SORT_HEADERS.map(([key, text]) => h('button', {
    type: 'button', class: 'hd', role: 'columnheader', dataset: { sort: key }, 'aria-sort': sort.key === key ? (sort.dir > 0 ? 'ascending' : 'descending') :
      null,
  }, t(trash && key === 'mod' ? 'trash.deleted' : text))), h('span'));
}

function fileCells(ctx, file, flat) {
  const { t } = ctx;
  const who = person(authorOf(file));
  return [
    nameCell(ctx, file, flat),
    h('div', { class: 'ty', role: 'gridcell' }, h('span', { class: 'pill' }, ctx.typeLabel(file))),
    h('div', { class: 'wt', role: 'gridcell' }, fileWeight(ctx, file)),
    h('div', { class: 'md', role: 'gridcell' }, formatDate(stampOf(file), ctx.now, ctx.locale, t)),
    h('div', { class: 'by', role: 'gridcell' }, who.initials ? h('span', { class: 'who', title: who.name }, who.initials) : null),
    actionsCell(ctx, file),
  ];
}

// Le nom du fichier, avec son cadenas quand un geste est grisé, son dossier d'origine (vues à plat) et, dans « Ouverts », le mot « affiché ».
function nameCell(ctx, file, flat) {
  const { t } = ctx;
  const lock = ctx.lockOf(file);
  const name = file.name || t('ex.untitled');
  return h('div', { class: 'nm', role: 'gridcell' }, icon(lock ? 'lock' : file.icon),
    h('span', { class: 't', title: lock ? `${name} · ${lock.text}` : name }, name),
    // Le fichier que la personne suit (js/files/watching.js) : l'œil, et son mot au survol et pour un lecteur d'écran.
    file.watched ? h('span', { class: 'wmark', title: t('wa.on'), role: 'img', 'aria-label': t('wa.on') }, icon('watch')) : null,
    // Le dossier d'origine, à côté du nom (vues à plat) ; son chemin entier au survol. À la corbeille c'est lui qui cède la place quand la ligne est étroite :
    // le nom d'abord (audit du 10/11 : « Convocatio… »).
    flat && file.folder ? h('span', { class: ctx.state.view === 'trash' ? 'hint yield' : 'hint', title: file.folder }, file.folder.split('/').pop()) : null,
    // Dans « Ouverts », le fichier que l'app affiche en ce moment : le mot, pas une couleur seule.
    ctx.state.view === 'opened' && ctx.shownKey === file.key ? h('span', { class: 'now' }, t('ex.shown')) : null,
    lock ? h('span', { class: 'sr-only' }, `, ${lock.text}`) : null);
}

// L'épingle d'une ligne (un fichier, ou un dossier de « Moi ») : allumée quand la ligne est en favori ; un clic l'allume ou l'éteint.
const pinButton = (t, key, pinned) => h('button', { type: 'button', class: `rb pin${pinned ? ' on' : ''}`, dataset: { pin: key },
  title: pinned ? t('ex.unpin') : t('ex.pin'), 'aria-label': pinned ? t('ex.unpin') : t('ex.pin'), 'aria-pressed': String(pinned) }, icon('pin'));

// Les boutons de la ligne : « Restaurer » à la corbeille, l'étoile d'un fichier qu'on épingle (rien dans « Partagés avec moi »), et « Plus d'actions ».
function actionsCell(ctx, file) {
  const { t } = ctx;
  return h('div', { class: 'acts', role: 'gridcell' }, ctx.state.view === 'trash' ? restoreButton(t, file.key)
    : (ctx.state.view === 'shared' || file.shortcut || file.pj ? null : pinButton(t, file.key, file.pinned)), moreButton(t, file.key));
}

// « Restaurer » d'une ligne de la corbeille : il prend la place de l'étoile (un fichier à la corbeille ne s'épingle pas).
const restoreButton = (t, key) => h('button', { type: 'button', class: 'rb rs', dataset: { restore: key }, title: t('trash.restore'),
  'aria-label': t('trash.restore') }, icon('restore'));

// « Plus d'actions » d'une ligne (fichier ou dossier) : le menu de js/explorer/explorer.js.
const moreButton = (t, key) => h('button', { type: 'button', class: 'rb mn', dataset: { menu: key }, title: t('ex.more'), 'aria-label': t('ex.more'),
  'aria-haspopup': 'menu', 'aria-expanded': 'false' }, icon('more'));

// La ligne `key` est-elle choisie ? Le choix peut compter plusieurs lignes (`ctx.picks`, js/explorer/explorer-selection.js) ; sans lui (les essais de la barre
// d'information seule), c'est la ligne du clavier.
const isPicked = (ctx, key) => (ctx.picks ? ctx.picks.has(key) : ctx.state.sel === key);

export function fileRow(ctx, file, flat) {
  const lock = ctx.lockOf(file);
  return h('div', {
    class: `ls-row${lock ? ' lk' : ''}`, role: 'row', tabindex: ctx.state.sel === file.key ? '0' : '-1', dataset: { key: file.key },
    'aria-selected': String(isPicked(ctx, file.key)), 'data-fam': lock ? null : family(file), title: lock ? lock.text : null,
  }, ...fileCells(ctx, file, flat));
}

// Ce que dit un dossier en plus de son nom : le nombre de fichiers, ou, pour un dossier reçu d'un autre document avec des fichiers à accepter, le mot « À
// accepter » avec leur nombre (le mot et la couleur vont ensemble).
const folderCaption = (ctx, folder) => (ctx.state.view === 'pj' ? pjCaption(ctx, folder) : (folder.lost ? ctx.t('ex.lost.pill') : (folder.pending ?
  ctx.t('rx.folder.pending', { n: folder.pending }) : ctx.t('ex.fileCount', { n: folder.count }))));

// Un dossier de « Moi », un espace et ses dossiers, un dossier reçu d'un autre document s'épinglent ; « Espaces » seul, non (l'article du menu reste grisé et
// le dit).
const pinnable = folder => folder.shared || folder.path !== SPACES_ROOT;

// Dans « Favoris », le dossier du dessus, à côté du nom (rien à la racine) ; son chemin entier au survol. Un dossier reçu dit « Partagés avec moi ».
const whereHint = (ctx, folder) => {
  const above = folder.shared ? ctx.t('rx.view') : folder.parent && folderLabel(ctx.t, folder.parent);
  return ctx.state.view === 'fav' && above ? h('span', { class: 'hint', title: above }, above) : null;
};

export function folderRow(ctx, folder) {
  const { t } = ctx;
  const key = rowKey(folder);
  const look = folder.shared || folder.lost ? null : lookIn(ctx, folder.path); // un dossier reçu d'un autre document garde son aspect d'origine
  const grey = Boolean(folder.pending || folder.lost); // « lost » : l'épingle grisée d'un espace qu'on ne lit plus (js/explorer/explorer-lost.js)
  return h('div', { class: `ls-row folder${grey ? ' lk' : ''}`, role: 'row', tabindex: ctx.state.sel === key ? '0' : '-1', dataset: { key },
    'aria-selected': String(isPicked(ctx, key)), 'data-look': lookColor(look), title: folder.lost ? lostSentence(t, folder) : null },
    h('div', { class: 'nm', role: 'gridcell' }, folder.lost ? icon('lock') : folderIcon(look),
      h('span', { class: 't', title: folderLabel(t, folder.path, folder.name) },
      folderLabel(t, folder.path, folder.name)), whereHint(ctx, folder)),
    h('div', { class: 'ty', role: 'gridcell' }, h('span', { class: 'pill' }, folderCaption(ctx, folder))),
    h('div', { class: 'wt', role: 'gridcell' }, folder.lost || (ctx.state.view === 'pj' && pjUnread(ctx, folder)) ? '—' : weightText(ctx, folder.weight)),
    h('div', { class: 'md', role: 'gridcell' }, formatDate(folder.ts, ctx.now, ctx.locale, t)),
    h('div', { class: 'by', role: 'gridcell' }),
    h('div', { class: 'acts', role: 'gridcell' }, pinnable(folder) && ctx.state.view !== 'pj' ? pinButton(t, key, Boolean(folder.pinned)) : null,
      moreButton(t, key)));
}

// Ce qu'une vignette montre : un dossier ou un fichier (grisé ou non).
function tileFacts(ctx, row) {
  const { t } = ctx;
  if (row.kind === 'folder') {
    return { folder: true, key: rowKey(row), lock: null, glyph: row.lost ? 'lock' : 'folder', name: row.name, caption: folderCaption(ctx, row),
      weight: row.lost ? '—' : weightText(ctx, row.weight), fam: null, grey: row.pending > 0 || Boolean(row.lost), look: row.shared ||
        row.lost ? null : lookIn(ctx, row.path) };
  }
  const file = row.file;
  const lock = ctx.lockOf(file);
  return { folder: false, key: file.key, lock, glyph: lock ? 'lock' : file.icon, name: file.name || t('ex.untitled'), caption: ctx.typeLabel(file),
    weight: fileWeight(ctx, file), fam: lock ? null : family(file) };
}

export function tile(ctx, row) {
  const { folder, key, lock, glyph, name, caption, weight, fam, grey, look } = tileFacts(ctx, row);
  const selected = isPicked(ctx, key);
  return h('div', {
    class: `th${folder ? ' folder' : ''}${lock || grey ? ' lk' : ''}`, role: 'row', tabindex: ctx.state.sel === key ? '0' : '-1', dataset: { key },
    'aria-selected': String(selected), 'data-fam': fam, 'data-look': lookColor(look), title: lock ? lock.text : null,
  },
  h('div', { class: 'th-pv' }, folder && glyph === 'folder' ? folderIcon(look) : icon(glyph)),
  h('span', { class: 'tn', title: lock ? `${name} · ${lock.text}` : name }, name),
  h('div', { class: 'tt' }, icon(glyph), caption),
  h('div', { class: 'tw' }, weight));
}

// Rien ne correspond à la recherche : « Lecture… » tant que « Partout » lit les tables des pièces jointes, sinon la phrase de ce dossier ou de tout le
// document.
function emptySearch(ctx) {
  const { t, state } = ctx;
  if (ctx.pjf && ctx.pjf.sweeping) return t('pj.sweeping');
  return searchesHere(state) ? t('ex.emptySearchHere', { folder: folderName(t, state.path) }) : t('ex.emptySearch');
}

// Le message d'une liste vide : jamais une page blanche.
export function emptyMessage(ctx) {
  const { t, state } = ctx;
  if (ctx.filtering) return emptySearch(ctx);
  if (ctx.choosing && ctx.totalFiles === 0) return t('ex.choose.empty');
  if (state.view === 'trash') return t('trash.emptyList');
  if (state.view === 'pj') return pjEmpty(ctx);
  if (state.view === 'shared') return t('rx.empty');
  if (state.view === 'fav') return t('ex.emptyFav');
  if (state.view === 'opened') return t('ex.emptyOpened');
  // « Aucun fichier » ne vaut qu'à la racine : un dossier (créé vide, ou vidé) est « vide » même quand le document n'a aucun fichier.
  if (state.view === 'recent' || (ctx.totalFiles === 0 && state.path === '')) return t('ex.emptyAll');
  return t('ex.emptyFolder');
}

// « Aucun fichier » (jamais d'impasse) : le bouton « Nouveau » à côté de la phrase, qui ouvre le même menu que celui de la barre.
export function emptyNewButton(t, open) {
  const button = h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'empty-new' } }, icon('plus'), t('ex.new'));
  button.addEventListener('click', open);
  return button;
}

const infoLine1 = (...nodes) => h('div', { class: 'l1' }, ...nodes);

// La barre d'information : le fichier choisi (l'app qui l'ouvre, la date, le grisé), sinon ce que fait la vue. Le rangement à la personne seule va de soi
// (c'est l'usage partout) et ne se dit plus ; seul le rangement COMMUN au document, tant que GFS ne sait pas qui est la personne, se dit (contrats 6.4,
// point 4) : c'est l'exception qui surprend. Ses lignes sont coupées quand la place manque : son texte entier est au survol (charte).
export function infoBar(ctx) {
  const info = infoContent(ctx);
  info.title = [...info.children].map(line => line.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
  return info;
}

// Le rappel du rangement d'un dossier : rien quand il est à la personne ; le mot du rangement commun sinon.
const filingHintOf = ctx => (ctx.personal ? '' : ctx.t('ex.hintShared'));

// Plusieurs lignes choisies (demande du porteur, 08/12) : combien, et ce qu'elles pèsent ; en dessous, ce que le clavier en fait.
function multiInfo(ctx) {
  const { t } = ctx;
  return h('div', { class: 'inf' }, infoLine1(icon('info'), h('b', null, t('multi.info', { n: ctx.multi.count })),
    h('span', { class: 'mu' }, `· ${weightText(ctx, ctx.multi.bytes)}`),
    // « Vider le choix » (comme la croix de la rangée du choix de Publipostage+) : le clic est écouté sur la barre (js/explorer/explorer-pick.js `bind`)
    h('button', { type: 'button', class: 'ex-clear', title: t('multi.clear'), 'aria-label': t('multi.clear'), dataset: { fk: 'clear-choice' } }, icon('x'))),
    h('div', { class: 'l2' }, h('span', { class: 'lt' }, t('multi.hint'))));
}

function infoContent(ctx) {
  const { selected } = ctx;
  if (ctx.multi) return multiInfo(ctx);
  if (!selected) return noSelectionInfo(ctx);
  return selected.kind === 'folder' ? folderInfo(ctx, selected) : fileInfo(ctx, selected.file);
}

// Ce que dit la barre quand rien n'est choisi : le choix d'un fichier, la corbeille, un dossier (le rangement commun, s'il l'est), ou l'invite à choisir.
function viewHint(ctx) {
  if (ctx.choosing) return ctx.t('ex.choose.hint');
  if (ctx.state.view === 'trash') return ctx.t('trash.hint');
  if (ctx.state.view === 'pj') return ctx.t('pj.hint');
  return ctx.state.view === 'folder' ? filingHintOf(ctx) : ctx.t('ex.hintSelect');
}

// Rien n'est choisi : ce que fait la vue, puis, pour un rangement commun seulement, le rappel des favoris communs. Dans un dossier à soi, rien : la barre
// reste vide (sa hauteur ne bouge pas quand on choisit une ligne).
function noSelectionInfo(ctx) {
  const { t } = ctx;
  const hint = viewHint(ctx);
  return h('div', { class: 'inf' }, hint ? infoLine1(icon('info'), h('span', { class: 'mu' }, hint)) : null,
    ctx.personal || ctx.state.view === 'pj' ? null : h('div', { class: 'l2' }, icon('pin'), h('span', { class: 'lt' }, t('ex.hintFavShared'))));
}

// L'épingle grisée d'un espace qu'on ne lit plus : le cadenas, ce qu'elle était et sa raison en une ligne.
function lostInfo(ctx, selected) {
  const { t } = ctx;
  return h('div', { class: 'inf' }, infoLine1(icon('lock'), h('b', null, selected.name), h('span', { class: 'mu' },
    `· ${lostKind(t, selected)} · ${t('ex.lost.pill').toLowerCase()}`)), h('div', { class: 'l2' }, h('span', { class: 'lt' }, lostHint(t, selected))));
}

function folderInfo(ctx, selected) {
  const { t } = ctx;
  if (selected.lost) return lostInfo(ctx, selected);
  const second = selected.shared ? t('rx.folder.hint') : filingHintOf(ctx);
  const look = selected.shared ? null : lookIn(ctx, selected.path);
  return h('div', { class: 'inf', 'data-look': lookColor(look) }, infoLine1(folderIcon(look, ''), h('b', null, folderLabel(t, selected.path, selected.name)),
    h('span', { class: 'mu' }, `· ${t('ex.fileCount', { n: selected.count })} · ${weightText(ctx, selected.weight)}`)),
    second ? h('div', { class: 'l2' }, h('span', { class: 'lt' }, second)) : null);
}

// Le fichier choisi : son nom, son type et son poids ; en dessous le grisé s'il y en a un, sinon ses faits.
function fileInfo(ctx, file) {
  const { t } = ctx;
  const lock = ctx.lockOf(file);
  const second = lock ? lock.text : fileFacts(ctx, file).filter(Boolean).join(' · ');
  return h('div', { class: 'inf', 'data-fam': lock ? null : family(file) },
    infoLine1(icon(lock ? 'lock' : file.icon), h('b', null, file.name || t('ex.untitled')),
      h('span', { class: 'mu' }, `· ${ctx.typeLabel(file)} · ${fileWeight(ctx, file)}`)),
    h('div', { class: 'l2' }, h('span', { class: 'lt' }, second)));
}

// À la corbeille : quand et par qui le fichier y est allé, et où il revient ; sinon : l'app qui l'ouvre, sa dernière modification et son auteur.
function fileFacts(ctx, file) {
  const { t } = ctx;
  const who = person(authorOf(file));
  const date = formatDate(stampOf(file), ctx.now, ctx.locale, t);
  const by = who.name ? t('ex.modifiedBy', { by: who.name }) : '';
  if (file.pj) return pjFacts(ctx, file);
  if (file.trashed) return [t('trash.deletedOn', { date }), by, file.folder ? t('trash.backTo', { folder: file.folder }) : ''];
  return [ctx.opensIn(file), file.ts === null ? '' : t('ex.modifiedOn', { date }), by];
}

// La barre de la corbeille, au-dessus de la liste : la règle (rien ne part seul) et « Vider la corbeille… ». Rien tant que la corbeille est vide. La barre d'un
// dossier reçu d'un autre document qui a des fichiers à accepter : un oui ou un non pour TOUS (js/sharing/received-control.js, `askFolder`) ; les autres gestes
// restent fichier par fichier.
export function groupBar(ctx, folder) {
  const { t } = ctx;
  const text = t('rx.folder.bar', { n: folder.pending });
  return h('div', { class: 'trash-bar' }, icon('lock'), h('span', { class: 'tb-text', title: text }, text),
    h('button', { type: 'button', class: 'btn', dataset: { answerFolder: folder.id } }, t('rx.folder.answer')));
}

export function trashBar(ctx) {
  const { t } = ctx;
  return h('div', { class: 'trash-bar' }, icon('trash'), h('span', { class: 'tb-text', title: t('trash.bar') }, t('trash.bar')),
    h('button', { type: 'button', class: 'btn', dataset: { emptyTrash: '' } }, t('trash.empty')));
}

// Le total du pied de fenêtre : ce que pèse ce que la liste montre, dossiers compris (`ctx.total`, en octets), et, case « + pièces jointes » cochée et lue
// (`ctx.pj`), les pièces jointes du document qui ne sont pas des fichiers de l'explorateur (js/weight/weight.js, `otherAttachments`). Le mot « Total » est dit
// aux lecteurs d'écran, avec la part de chacun ; l'infobulle dit ce qui est compté.
const pjCounted = ctx => ctx.pj.on && ctx.pj.ready;
// La part de chacun ne se dit que s'il y a des pièces jointes à ajouter : cochée de départ (25/11), la case ne dit pas « + 0 o pour 0 pièce jointe » à chaque
// document.
const pjAdds = ctx => pjCounted(ctx) && ctx.pj.count > 0;
const totalSplit = ctx => ctx.t('weight.totalSplit', { list: weightText(ctx, ctx.total), pj: weightText(ctx, ctx.pj.bytes), n: ctx.pj.count });

export function totalBar(ctx) {
  const counted = pjCounted(ctx);
  const parts = [h('span', { class: 'sr-only' }, `${ctx.t('weight.total')} : `),
    h('b', { class: 'tot-n' }, weightText(ctx, ctx.total + (counted ? ctx.pj.bytes : 0)))];
  if (pjAdds(ctx)) parts.push(h('span', { class: 'sr-only' }, `, ${totalSplit(ctx)}`));
  return parts;
}

// L'infobulle du total, et l'état du pied de fenêtre : occupé tant que les pièces jointes se lisent.
export function totalTip(ctx) {
  const { t, pj } = ctx;
  return [t('weight.totalTip'), pjAdds(ctx) ? totalSplit(ctx) : null, pj.on && pj.busy ? t('weight.pjLoading') : null,
    t('weight.detailTip')].filter(Boolean).join(' ');
}

// L'état du total : occupé tant que les pièces jointes se lisent, et son infobulle. La case « + pièces jointes » elle-même est dans la fenêtre « Poids du
// document » (js/weight/weight-pj.js) depuis le 23/12.
export function totalState(refs, ctx) {
  refs.total.setAttribute('aria-busy', String(ctx.pj.on && ctx.pj.busy));
  refs.total.title = totalTip(ctx);
}
