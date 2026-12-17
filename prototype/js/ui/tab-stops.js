// Les arrêts de Tab d'une fenêtre ou d'un panneau (audit du 15/12, défaut n° 2 : « Tab n'atteint pas les zones de texte »). UNE seule liste de ce qui prend
// Tab, pour la base commune des fenêtres (js/ui/modal.js, qui la reprend), les fenêtres qui tiennent Tab elles-mêmes (« Apps et extensions », « Table de
// travail », « Depuis un modèle ») et les panneaux flottants (js/ui/menu.js) : une fenêtre n'en écrit pas la sienne. Un module à part, qui n'importe rien, pour
// que le menu la lise sans prendre la base des fenêtres.

// Ce qui prend Tab : les liens, les boutons, les champs (zones de texte et listes à choisir comprises), le titre d'un « détail » qui se déplie (`summary`),
// et ce que la fenêtre y met par `tabindex="0"`. Ni un champ grisé, ni un champ caché (`type="hidden"`) : le clavier n'y tient pas.
export const TAB_STOP = ['a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])', 'textarea:not([disabled])', 'summary', '[tabindex="0"]'].join(', ');

// Les arrêts de Tab d'après des éléments au clavier : un groupe de boutons radio n'en a qu'un, le coché (sinon le premier), comme dans le navigateur ; les
// flèches font le reste.
export function tabStops(nodes) {
  return nodes.filter(node => {
    if (node.type !== 'radio' || !node.name) return true;
    const group = nodes.filter(other => other.type === 'radio' && other.name === node.name && other.form === node.form);
    return node === (group.find(other => other.checked) || group[0]);
  });
}

// Ce que cache un « détail » fermé (`<details>` sans `open`) : tout sauf son titre (le premier `summary` de ses enfants). Mesuré dans Chromium 158 : ce qu'il
// cache garde une place à l'écran pour `getClientRects` (1 rectangle), et pourtant `focus()` n'y fait rien ; Tab restait sur le titre, Maj+Tab sur le bouton
// d'après. Les détails emboîtés comptent : un détail ouvert dans un détail fermé est caché aussi.
function folded(node) {
  for (let detail = node.closest('details:not([open])'); detail; detail = detail.parentElement && detail.parentElement.closest('details:not([open])')) {
    const title = detail.querySelector(':scope > summary');
    if (!title || !title.contains(node)) return true;
  }
  return false;
}

// Les arrêts de Tab sous `root`, dans l'ordre de la page : ce qui est caché (`hidden`, un volet que la fenêtre recouvre, un `display: none`, un détail fermé)
// n'en est pas un, le clavier ne s'y poserait pas (`focus()` ne fait rien et Tab resterait bloqué dessus) ; `tabindex="-1"` non plus (la fenêtre l'a mis hors
// du clavier). Le même filtre partout : celui de la mise en page, et du détail fermé.
export function windowStops(root) {
  return tabStops([...root.querySelectorAll(TAB_STOP)].filter(node => node.tabIndex >= 0 && !node.closest('[hidden]') && node.getClientRects().length > 0
    && !folded(node)));
}
