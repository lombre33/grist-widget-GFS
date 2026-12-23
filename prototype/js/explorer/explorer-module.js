// La place d'un module dans le cadre de l'explorateur (23/12, changement 3 de l'audit de l'interface du 22/12, contrats 6.4 point 49) : l'annuaire se pose à la
// place de la liste des fichiers, à côté de la barre des modules, qui reste et sert de sortie (« Fichiers » rend la liste). Le cadre ne sait rien du module :
// il reçoit son nœud, enfonce son bouton dans la barre et le prévient quand la personne repart (`onLeave`). L'en-tête, le volet, la liste et le pied de
// l'explorateur sont cachés par la feuille de style tant qu'un module est posé (css/explorer.css, `.ex[data-module]`) : ni clic ni clavier ne les atteint.

export class ModuleSlot {
  #o;
  #placed = null; // { id, node, onLeave } : le module posé, ou rien

  // opts : { root (le cadre de l'explorateur), slot (la place, vide et cachée au départ), buttons ({ files, <module> } : les boutons de la barre),
  //   onFree() (la liste revient : elle se redessine) }
  constructor(opts) { this.#o = opts; }

  // Le module posé (`annuaire`), ou rien : la liste des fichiers est là.
  get id() { return this.#placed ? this.#placed.id : null; }

  // Pose `node` à la place de la liste ; `onLeave()` est appelée quand la personne repart d'elle-même (« Fichiers », l'explorateur qui se ferme).
  show({ id, node, onLeave }) {
    this.leave();
    const { root, slot } = this.#o;
    this.#placed = { id, node, onLeave };
    slot.append(node);
    slot.hidden = false;
    root.dataset.module = id;
    this.#press(id);
  }

  // Le module se retire de lui-même (Échap, un geste qui ouvre une app) : la liste revient. Sans effet quand un autre module, ou aucun, est posé.
  hide(id) {
    if (!this.#placed || this.#placed.id !== id) return;
    const { root, slot, onFree } = this.#o;
    this.#placed.node.remove();
    this.#placed = null;
    slot.hidden = true;
    delete root.dataset.module;
    this.#press('files');
    onFree();
  }

  // La personne repart (« Fichiers », l'explorateur qui se ferme) : le module est retiré, puis prévenu. Rend vrai quand un module était posé.
  leave() {
    const gone = this.#placed;
    if (!gone) return false;
    this.hide(gone.id);
    gone.onLeave();
    return true;
  }

  // Le bouton de la barre qui dit où l'on est.
  #press(id) {
    for (const [key, button] of Object.entries(this.#o.buttons)) {
      if (key === id) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
    }
  }
}
