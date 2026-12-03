// Le clic droit dans le vide de la liste de l'explorateur (js/explorer/explorer.js) : il ouvre le menu « Nouveau », sous le pointeur, au lieu du menu du
// navigateur. Ici, seulement la question « est-ce le vide ? » et « où ouvrir ? » ; le menu et ses articles sont ceux du bouton « Nouveau »
// (js/explorer/explorer-menus.js, `newItems`). Sorti de l'explorateur pour qu'il reste sous les 600 lignes de code de l'outil d'audit.

// Ce qui n'est pas du vide : une ligne (fichier, dossier), un titre de colonne, un bouton, un lien, un champ. Un clic droit dessus garde son menu (celui de la
// ligne, ou celui du navigateur).
const NOT_BLANK = '[data-key], [data-sort], button, a, input, label, select, textarea';

// Le point où ouvrir le menu « Nouveau » : { x, y } (coordonnées du cadre) quand le clic droit tombe dans le vide de la zone de la liste (`scroll`) : sous les
// dernières lignes, entre les vignettes, sur la phrase d'une liste vide. `null` ailleurs : sur une ligne, un titre de colonne, un bouton, la barre de
// défilement, ou quand le navigateur ne donne pas de point dans la zone (le menu du navigateur s'affiche alors, comme avant).
export function blankPoint(event, scroll) {
  const { target, clientX: x, clientY: y } = event;
  if (!target || typeof target.closest !== 'function' || target.closest(NOT_BLANK)) return null;
  const box = scroll.getBoundingClientRect();
  const inside = Number.isFinite(x) && Number.isFinite(y) && x >= box.left && x < box.left + scroll.clientWidth && y >= box.top &&
    y < box.top + scroll.clientHeight;
  return inside ? { x, y } : null;
}
