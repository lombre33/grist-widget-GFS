// Le choix de plusieurs lignes de l'explorateur (demande du porteur, 08/12 : Ctrl+clic, Maj+clic, Maj+flèches, Ctrl+A ; choisi sur carte : « Ctrl+clic choisit
// »). Du code sans effet de bord ni DOM : le modèle du choix. `Picks` retient les lignes choisies (par leur clé : un fichier, « dir:chemin », « grp:identifiant
// »), la ligne du clavier (`cursor`, qui est aussi `state.sel` de l'explorateur : tout ce qui lisait `state.sel` continue de marcher pour un choix d'une ligne)
// et le point de départ des plages (`anchor`). Ce que l'explorateur en fait (peindre, dire le poids, viser un geste) est dans js/explorer/explorer-pick.js.
//
// Les règles sont celles d'un explorateur de fichiers : un clic choisit une ligne et lui seule ; Ctrl+clic (⌘ sur Mac) ajoute ou retire une ligne ; Maj+clic
// choisit de la ligne de départ à celle-ci (Ctrl+Maj+clic l'ajoute au choix) ; Maj+flèche étend ; Ctrl+A choisit tout ce que la liste montre ; Échap vide le
// choix. Une ligne qu'on vient de retirer garde le clavier mais n'est pas choisie : Suppr ou Entrée n'y touchent pas (`cleared`), alors qu'à l'ouverture, avant
// tout choix, la ligne qui a le clavier répond encore (c'est l'ancien comportement : Entrée dès l'ouverture).

export class Picks {
  #keys = new Set();
  cursor = null; // la ligne du clavier (`state.sel`)
  anchor = null; // d'où part une plage (Maj+clic, Maj+flèche) : la dernière ligne choisie seule ou ajoutée
  cleared = false; // la personne a vidé le choix (Échap, Ctrl+clic sur la dernière ligne) : aucun geste ne vise la ligne du clavier

  get size() { return this.#keys.size; }

  has(key) { return this.#keys.has(key); }

  // La clé de la seule ligne choisie, ou null quand il y en a zéro ou plusieurs.
  get only() { return this.#keys.size === 1 ? [...this.#keys][0] : null; }

  // Une ligne, et elle seule (un clic, une flèche, une ligne qu'on pose à la main : `state.sel = clé`).
  choose(key) {
    this.#keys = key === null ? new Set() : new Set([key]);
    this.cursor = key;
    this.anchor = key;
    this.cleared = false;
  }

  // Ces lignes, et elles seules (ce qu'un collage ou un déplacement vient de ranger) ; `cursor` : la ligne qui prend le clavier, la dernière par défaut.
  set(keys, cursor = keys[keys.length - 1] ?? null) {
    this.#keys = new Set(keys);
    this.cursor = cursor;
    this.anchor = cursor;
    this.cleared = keys.length === 0;
  }

  // Rien n'est choisi et le clavier n'est nulle part (changer de dossier, chercher, filtrer).
  clear() {
    this.#keys = new Set();
    this.cursor = null;
    this.anchor = null;
    this.cleared = false;
  }

  // Ctrl+clic : la ligne s'ajoute au choix, ou en sort si elle y était. Elle prend le clavier et devient le départ des plages.
  toggle(key) {
    if (this.#keys.has(key)) this.#keys.delete(key); else this.#keys.add(key);
    this.cursor = key;
    this.anchor = key;
    this.cleared = this.#keys.size === 0;
  }

  // Maj+clic ou Maj+flèche : de la ligne de départ à `to` (dans l'ordre de `keys`, les lignes de la liste). `add` (Ctrl+Maj+clic) garde le choix d'avant et y
  // ajoute la plage ; sinon la plage remplace le choix. Sans ligne de départ, la plage commence à `to` : une seule ligne.
  range(keys, to, add = false) {
    const end = keys.indexOf(to);
    if (end < 0) return;
    const start = this.anchor !== null && keys.includes(this.anchor) ? keys.indexOf(this.anchor) : end;
    const span = keys.slice(Math.min(start, end), Math.max(start, end) + 1);
    this.#keys = add ? new Set([...this.#keys, ...span]) : new Set(span);
    this.cursor = to;
    this.anchor = keys[start];
    this.cleared = false;
  }

  // Ctrl+A : tout ce que la liste montre. Le clavier et le départ des plages ne bougent pas (le premier, sans clavier nulle part).
  all(keys) {
    this.#keys = new Set(keys);
    if (this.cursor === null) this.cursor = keys[0] ?? null;
    if (this.anchor === null) this.anchor = this.cursor;
    this.cleared = keys.length === 0;
  }

  // Échap : le choix se vide, la ligne du clavier reste où elle est.
  deselect() {
    this.#keys = new Set();
    this.cleared = true;
  }

  // La liste a changé (relue, filtrée) : ce qui n'y est plus sort du choix. La ligne du clavier disparue passe à une ligne encore choisie, sinon à rien.
  // Rend vrai quand quelque chose a bougé.
  prune(keys) {
    const here = new Set(keys);
    const before = this.#keys.size;
    this.#keys = new Set([...this.#keys].filter(key => here.has(key)));
    const moved = this.#keys.size !== before;
    if (this.anchor !== null && !here.has(this.anchor)) this.anchor = null;
    if (this.cursor !== null && !here.has(this.cursor)) {
      this.cursor = this.#keys.size ? [...this.#keys][0] : null;
      if (this.anchor === null) this.anchor = this.cursor;
      return true;
    }
    return moved;
  }

  // Les lignes choisies, dans l'ordre de la liste (`keys`).
  ordered(keys) { return keys.filter(key => this.#keys.has(key)); }

  // Sur quelles lignes agit un geste du clavier (Suppr, Ctrl+X, F2…) : sur le choix, s'il y en a un ; sinon sur la ligne du clavier (`fallback`), sauf si la
  // personne vient de vider le choix : alors sur aucune.
  actors(keys, fallback) {
    if (this.#keys.size) return this.ordered(keys);
    return !this.cleared && fallback ? [fallback] : [];
  }

  // Sur quelles lignes agit un geste d'une ligne (son menu, un glissement) : sur tout le choix quand la ligne en fait partie, sinon sur elle seule.
  forRow(keys, key) {
    return this.#keys.size > 1 && this.#keys.has(key) ? this.ordered(keys) : [key];
  }
}

// Les fichiers que couvrent les lignes choisies, ceux des dossiers compris, chacun une fois : de quoi faire la somme du poids (js/weight/weight.js,
// `sumWeights` : une pièce jointe citée par deux fichiers n'y compte qu'une fois).
export function pickedFiles(rows) {
  const seen = new Set();
  const files = [];
  for (const row of rows) {
    for (const file of row.kind === 'file' ? [row.file] : (row.files || [])) {
      if (!file || seen.has(file) || typeof file.weight !== 'number') continue;
      seen.add(file);
      files.push({ ...file, pieces: file.pieces || [] });
    }
  }
  return files;
}
