// Ce que dit une liste sans ligne, vue par vue (23/12, changement 6 de l'audit de l'interface du 22/12, contrats 6.4 point 54) : une icône, un titre, une
// phrase et, quand un geste sort de là, un bouton (jamais un chemin écrit à suivre à la main). La forme est commune à tout GFS (js/ui/empty.js).
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { emptyState } from '../ui/empty.js';
import { searchesHere } from './explorer-model.js';
import { folderName } from './explorer-scope.js';
import { pjEmpty } from './explorer-pj-view.js';

// Rien ne correspond à la recherche : « Lecture… » tant que « Partout » lit les tables des pièces jointes ; dans un dossier, le bouton cherche partout ;
// partout, il efface la recherche.
function emptySearch({ t, state, pjf }) {
  if (pjf && pjf.sweeping) return { glyph: 'clock', title: t('pj.sweeping') };
  if (searchesHere(state)) return { glyph: 'search', title: t('ex.emptySearchHere', { folder: folderName(t, state.path) }), action: 'everywhere' };
  return { glyph: 'search', title: t('ex.emptySearch'), text: t('ex.emptySearch.text'), action: 'clear' };
}

const VIEWS = {
  trash: t => ({ glyph: 'trash', title: t('trash.emptyList'), text: t('trash.emptyList.text') }),
  shared: t => ({ glyph: 'users', title: t('rx.empty'), text: t('rx.empty.text'), action: 'receive' }),
  fav: t => ({ glyph: 'pin', title: t('ex.emptyFav'), text: t('ex.emptyFav.text') }),
  opened: t => ({ glyph: 'stack', title: t('ex.emptyOpened'), text: t('ex.emptyOpened.text') }),
};

// Ce que la liste vide dit : { glyph, title, text?, action? } ou `null` (une lecture des pièces jointes qui a échoué le dit par sa barre). `action` : 'new' (le
// menu « Nouveau »), 'everywhere' (« Chercher partout »), 'clear' (effacer la recherche), 'receive' (un autre document Grist).
export function emptyFacts(ctx, { loading = false, restricted = false } = {}) {
  const { t, state } = ctx;
  if (loading) return { glyph: 'clock', title: t('ex.loading') };
  if (restricted) return { glyph: 'lock', title: t('ex.emptyNoAccess'), text: t('ex.emptyNoAccess.text') };
  if (ctx.filtering) return emptySearch(ctx);
  if (ctx.choosing && ctx.totalFiles === 0) return { glyph: 'folder', title: t('ex.choose.empty') };
  if (state.view === 'pj') return pjEmpty(ctx);
  if (VIEWS[state.view]) return VIEWS[state.view](t);
  // « Aucun fichier » ne vaut qu'à la racine : un dossier (créé vide, ou vidé) est « vide » même quand le document n'a aucun fichier.
  const all = state.view === 'recent' || (ctx.totalFiles === 0 && state.path === '');
  if (ctx.choosing) return { glyph: 'folder', title: t('ex.emptyFolder') }; // pendant un choix, « Nouveau » ne crée rien
  return { glyph: 'folder', title: t(all ? 'ex.emptyAll' : 'ex.emptyFolder'), text: t(all ? 'ex.emptyAll.text' : 'ex.emptyFolder.text'), action: 'new' };
}

const BUTTONS = { new: ['plus', 'ex.new'], everywhere: ['search', 'ex.scope.searchAll'], clear: ['x', 'ex.emptySearch.clear'],
  receive: ['download', 'rx.empty.go'] };

// Le bouton de la liste vide. `gestures` : { new(), everywhere(), clear(), receive() } ; `off` : { receive: la raison } quand le geste ne peut pas servir (le
// clic la redit).
export function emptyAction(t, action, gestures, off = {}) {
  if (!action || !gestures[action]) return null;
  const [glyph, label] = BUTTONS[action];
  const why = off[action] || '';
  const button = h('button', { type: 'button', class: 'btn', 'aria-disabled': why ? 'true' : null, title: why || null, dataset: { fk: `empty-${action}` } },
    icon(glyph), t(label));
  button.addEventListener('click', () => gestures[action]());
  return button;
}

// Écrit la liste vide dans sa place (`node`, le `.empty` de l'explorateur), ou la cache quand `facts` est `null`.
export function paintEmpty(node, facts, t, gestures, off) {
  node.hidden = !facts;
  node.replaceChildren(...(facts ? [emptyState({ ...facts, actions: emptyAction(t, facts.action, gestures, off) })] : []));
}
