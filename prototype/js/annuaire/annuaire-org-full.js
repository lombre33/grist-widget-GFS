// Le plein écran de l'organigramme (module Annuaire, demande du porteur du 22/12 : « prévoir de pouvoir avoir l'organigramme en plein écran, au moins à 100 %
// de l'iframe »). La fenêtre de l'annuaire remplit tout le cadre de GFS, sans son en-tête ni son pied (`data-full` sur son voile, feuille de style
// css/annuaire.css) ; en plus, quand le navigateur le permet, la page entière passe en plein écran (l'API du navigateur : un cadre de Grist peut l'interdire,
// alors il ne reste que le cadre rempli). On en sort par le bouton de la barre de l'organigramme, par Échap, ou en quittant le plein écran du navigateur.

export class OrgFull {
  #o;
  #on = false;
  #real = false; // le navigateur a accepté de passer la page en plein écran
  #sync = () => this.#browserLeft();

  // opts : { root() -> le voile de la fenêtre (rien quand elle est fermée), onChange(on) -> le bouton de la barre se met à jour,
  //   around(change) -> fait le changement de place (l'organigramme s'y adapte) }
  constructor(opts) { this.#o = opts; }

  get on() { return this.#on; }

  toggle() { if (this.#on) this.exit(); else this.enter(); }

  enter() {
    const root = this.#o.root();
    if (!root || this.#on) return;
    this.#on = true;
    this.#o.around(() => { root.dataset.full = 'true'; this.#o.onChange(true); });
    this.#ask(root);
  }

  exit() {
    if (!this.#on) return;
    const root = this.#o.root();
    this.#on = false;
    const doc = root && root.ownerDocument;
    if (doc) doc.removeEventListener('fullscreenchange', this.#sync);
    if (doc && doc.fullscreenElement && this.#real) { try { Promise.resolve(doc.exitFullscreen()).catch(() => {}); } catch { /* déjà sorti */ } }
    this.#real = false;
    this.#o.around(() => { if (root) delete root.dataset.full; this.#o.onChange(false); });
  }

  // Demande le plein écran du navigateur (un geste de la personne vient de le déclencher) ; refusé ou absent, le cadre rempli suffit.
  #ask(root) {
    const doc = root.ownerDocument;
    if (!doc.fullscreenEnabled || typeof root.requestFullscreen !== 'function') return;
    try {
      Promise.resolve(root.requestFullscreen()).then(() => {
        if (!this.#on) return;
        this.#real = true;
        doc.addEventListener('fullscreenchange', this.#sync);
      }, () => {});
    } catch { /* refusé par le cadre : on garde le cadre rempli */ }
  }

  // Le navigateur est sorti du plein écran de lui-même (Échap) : la fenêtre en sort aussi, d'un seul geste.
  #browserLeft() {
    const root = this.#o.root();
    if (root && !root.ownerDocument.fullscreenElement) { this.#real = false; this.exit(); }
  }
}
