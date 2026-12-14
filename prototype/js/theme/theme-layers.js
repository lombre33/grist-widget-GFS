// Les trois couches du thème (décision du porteur, 14/12 : « le thème est celui de l'administrateur par défaut, chacun peut prendre le sien, le choix de chacun
// est rangé dans Grist, pas dans le navigateur, et la règle est la même pour toutes les apps »). Ce que la page montre : le choix PERSONNEL de la personne s'il
// y en a un, sinon le thème DU DOCUMENT (celui que l'administrateur a posé), sinon l'aspect d'origine. La règle vaut pour l'ambiance et pour la couleur ;
// l'accessibilité renforcée est un besoin et non un goût : elle reste à la personne seule (jamais dans le thème du document).
//
// Où cela s'écrit, dans la table du rangement (`GFS_Filing`, contrats 5.2 point 10 et 6.4) : le choix de la personne est son espace `gfs` de l'appel `stockage`
// (clés `theme`, `couleur`, `acces` : js/files/app-choices.js, js/broker/app-storage-sync.js) ; le thème du document est une ligne réservée, `@document` /
// `gfs` / `theme`, que tout le monde lit et que seuls les propriétaires écrivent (les règles de « Partagé », 11.4 point 2). Ce module ne touche pas à Grist :
// il garde les couches en mémoire et rend aux écrans les magasins de `ThemeSetting` ; `ThemeSync` (js/theme/theme-sync.js) les remplit et écrit.

import { AMBIANCES } from './ambiance.js';
import { isHex, parseHex } from './oklch.js';

export const THEME_SPACE = 'gfs';
// Les clés de l'espace personnel : l'ambiance (une ambiance, toujours écrite en toutes lettres : « Grist Factory » aussi, pour que celui qui la veut la garde
// quand le document en a une autre), la couleur (`#rrggbb`, ou `aucune` : la couleur de l'ambiance, choisie à dessein) et l'accessibilité (`renforcee`).
export const THEME_KEYS = Object.freeze({ ambiance: 'theme', color: 'couleur', access: 'acces' });
export const NO_COLOR = 'aucune';
export const DOCUMENT_ROW = Object.freeze({ User: '@document', App: 'gfs', File: 'theme' });

// Le thème du document tel que sa ligne le dit : { ambiance, color (`#rrggbb` ou null) }, ou null (ligne absente, illisible ou d'une ambiance qui n'existe
// plus).
export function readDocumentTheme(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !AMBIANCES.includes(raw.ambiance)) return null;
  const hex = typeof raw.couleur === 'string' ? parseHex(raw.couleur) : null;
  return { ambiance: raw.ambiance, color: hex || null };
}

// La valeur de la ligne du document pour un thème : `{ ambiance, couleur? }` ; la couleur n'y est que si elle a été choisie.
export const documentValue = theme => ({ ambiance: theme.ambiance, ...(theme.color ? { couleur: theme.color } : {}) });

const sameTheme = (a, b) => (a === null || b === null ? a === b : a.ambiance === b.ambiance && (a.color || null) === (b.color || null));

export class ThemeLayers {
  #own = {}; // l'espace personnel { theme, couleur, acces } tant que rien n'est branché (un essai, ou avant `connect`)
  #backend = null; // { read() → { clé: valeur }, write(clé, valeur | null) → retenu ? } : où vit l'espace personnel quand il est branché
  #document = null;
  #listeners = [];
  #unsaved = [];

  // Branche l'espace personnel sur son lieu (l'espace `gfs` de `AppStorage`, qui `StorageSync` remplit et écrit dans le document) : ce que la page avait en
  // mémoire y passe.
  connect(backend) {
    const pending = Object.entries(this.#own);
    this.#backend = backend;
    for (const [key, value] of pending) backend.write(key, value);
    this.#own = {};
    this.changed();
  }

  #space() { return this.#backend ? this.#backend.read() : this.#own; }

  // Le choix personnel d'une clé : une chaîne, ou undefined.
  own(key) {
    const value = this.#space()[key];
    return typeof value === 'string' ? value : undefined;
  }

  #put(key, value) {
    if (!this.#backend) {
      if (value === null) delete this.#own[key];
      else this.#own[key] = value;
      return true;
    }
    return this.#backend.write(key, value) !== false;
  }

  // Les magasins que `ThemeSetting` lit et écrit (`{ read(), write(valeur | null) → retenu ? }`) : le choix personnel d'abord, puis le thème du document.
  // L'ambiance et la couleur écrites sont toujours explicites (`null` ne retire que pour l'accessibilité : un choix absent est « comme le document »).
  stores() {
    const doc = () => this.#document;
    return {
      ambianceStore: { read: () => this.own(THEME_KEYS.ambiance) ?? (doc() ? doc().ambiance : null), write: value => this.#put(THEME_KEYS.ambiance, value) },
      colorStore: {
        read: () => {
          const own = this.own(THEME_KEYS.color);
          if (own === undefined) return doc() ? doc().color : null;
          return own === NO_COLOR || !isHex(own) ? null : own;
        },
        write: value => this.#put(THEME_KEYS.color, value),
      },
      accessStore: { read: () => this.own(THEME_KEYS.access) ?? null, write: value => this.#put(THEME_KEYS.access, value) },
    };
  }

  // Le thème du document, ou null.
  get document() { return this.#document; }

  // La personne a choisi son ambiance ou sa couleur : le thème du document ne la touche plus.
  get hasOwnLook() { return this.own(THEME_KEYS.ambiance) !== undefined || this.own(THEME_KEYS.color) !== undefined; }

  // Le thème du document est ce que la page montre en ce moment (ambiance et couleur).
  matchesDocument(ambiance, color) { return Boolean(this.#document) && sameTheme(this.#document, { ambiance, color }); }

  // Le thème du document vient d'être lu (ou posé, retiré : null) : les écrans se mettent à jour.
  setDocument(theme) {
    const next = theme ? { ambiance: theme.ambiance, color: theme.color || null } : null;
    if (sameTheme(next, this.#document)) return;
    this.#document = next;
    this.changed();
  }

  // La personne reprend le thème du document : son ambiance et sa couleur personnelles s'effacent (l'accessibilité n'est pas touchée). Rend true quand le
  // document a retenu le retrait.
  forgetLook() {
    const kept = [this.#put(THEME_KEYS.ambiance, null), this.#put(THEME_KEYS.color, null)].every(Boolean);
    this.changed();
    return kept;
  }

  // listener() : une couche a changé ; les écrans relisent.
  onChange(listener) {
    this.#listeners.push(listener);
    return () => { this.#listeners = this.#listeners.filter(item => item !== listener); };
  }

  changed() { for (const listener of [...this.#listeners]) listener(); }

  // listener() : un choix que la page croyait retenu n'a pas pu l'être (le document a refusé) : la fenêtre le dit.
  onUnsaved(listener) {
    this.#unsaved.push(listener);
    return () => { this.#unsaved = this.#unsaved.filter(item => item !== listener); };
  }

  unsaved() { for (const listener of [...this.#unsaved]) listener(); }
}
