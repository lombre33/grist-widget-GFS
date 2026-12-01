// Un fichier de l'ordinateur déposé dans l'explorateur entre dans la liste d'import (demande du porteur, 30/11 : « quand je glisse un fichier dans
// l'explorateur, ça doit lancer son import », « bien liste d'import comme sur Gdrive », « ça ne doit pas les ouvrir, juste les importer dans l'explorateur »).
// C'est « Nouveau > Importer » avec les fichiers déjà choisis, sans rien ouvrir : le même format reconnu (js/broker/entries.js, `importTypes`), le même grisé
// et la même phrase, le même rangement. Les fichiers vont dans le dossier ouvert, ou dans le dossier sur lequel on les dépose (une ligne ou une vignette de
// dossier, le volet, le fil d'Ariane : les cibles du glisser-déposer des lignes, js/explorer/explorer-drag.js) ; la liste (js/files/import-queue.js) les envoie
// un par un. Un module à part de `Dragging` : celui-ci ne tient que ses propres lignes (type `application/x-gfs-ligne`), un glissement venu de l'ordinateur ne
// porte que `Files`. Les deux écoutent la même racine sans se croiser. Le format se reconnaît à l'extension, comme le sélecteur de fichier : le nom n'est
// lisible qu'au dépôt, pas pendant le survol, qui s'éclaire donc pour tout fichier.

import { targetOf } from './explorer-drag.js';
import { acceptsFile } from '../files/import-file.js';
import { FILES_APP } from '../files/gfs-files.js';
import { folderLabel } from '../sharing/spaces-filing.js';
import { ImportList } from './import-list.js';

const FILES = 'Files'; // ce que `dataTransfer.types` dit d'un glissement venu de l'ordinateur

// Le glissement porte-t-il des fichiers de l'ordinateur (et non une ligne de l'explorateur, un texte ou un lien) ?
export const carriesFiles = event => Boolean(event.dataTransfer) && Array.prototype.includes.call(event.dataTransfer.types || [], FILES);

// Les articles du sous-menu « Importer » qui reçoivent un fichier de ce nom : par l'extension, comme le sélecteur de fichier (js/files/import-file.js,
// `acceptsFile`). « D'un autre document Grist… » n'a pas d'extension : il n'en est pas.
export const importersOf = (entries, name) => entries.filter(entry => Array.isArray(entry.extensions) && acceptsFile(name, entry.extensions));

// Ce que le dépôt apporte : [{ file, directory }], lu pendant l'événement (le navigateur ne rend la nature d'un élément déposé que là). Un dossier arrive comme
// un `File` sans contenu : seule l'entrée du système de fichiers dit qu'il en est un.
export function droppedOf(dataTransfer) {
  const items = Array.from(dataTransfer.items || []).filter(item => item.kind === 'file');
  return Array.from(dataTransfer.files || []).map((file, at) => {
    const entry = items[at] && typeof items[at].webkitGetAsEntry === 'function' ? items[at].webkitGetAsEntry() : null;
    return { file, directory: Boolean(entry && entry.isDirectory) };
  });
}

export class FileDrop {
  #opts;
  #lit = null; // le dossier éclairé : { element, path } de `targetOf`

  // opts : { root (le cadre de l'explorateur), zone (la liste : elle porte le cadre et la phrase quand aucun dossier n'est visé), may() -> bool (un dépôt
  //   s'accepte : pas à la corbeille, ni dans « Partagés avec moi », ni pendant un choix de fichier), here() -> le dossier ouvert ('' : la racine, quand la
  //   vue n'est pas un dossier), entries() -> les articles de « Importer » (js/broker/entries.js), onDrop([{ file, entry?, reason? }], folder) (un fichier
  //   reçu a son article `entry` ; un fichier refusé d'avance a la phrase `reason`), t(clé, variables) }
  constructor(opts) {
    this.#opts = opts;
    const { root } = opts;
    root.addEventListener('dragenter', event => this.#over(event));
    root.addEventListener('dragover', event => this.#over(event));
    root.addEventListener('dragleave', event => this.#leave(event));
    root.addEventListener('drop', event => this.#drop(event));
  }

  // On ne survole plus rien : la fermeture de l'explorateur, la sortie du glissement, un dépôt.
  reset() {
    this.#light(null);
    const { zone } = this.#opts;
    zone.classList.remove('is-drop');
    delete zone.dataset.drop;
  }

  // Survol : le curseur dit « copier » et la cible s'éclaire (le dossier visé, ou toute la liste), avec la phrase qui dit où le fichier ira. Ce que la page
  // n'accepte pas (la corbeille, un choix de fichier) reste « interdit », sans que le navigateur ouvre le fichier à la place de la page.
  #over(event) {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    if (!this.#opts.may()) { event.dataTransfer.dropEffect = 'none'; this.reset(); return; }
    event.dataTransfer.dropEffect = 'copy';
    const target = targetOf(event.target);
    this.#light(target);
    const { zone, t, here } = this.#opts;
    const path = target ? target.path : here();
    const text = t('ex.drop.into', { folder: path ? folderLabel(t, path) : t('ex.me') });
    if (zone.dataset.drop !== text) zone.dataset.drop = text;
    if (target) zone.classList.remove('is-drop'); else zone.classList.add('is-drop');
  }

  // Le glissement sort de l'explorateur : plus rien ne s'éclaire. Entre deux éléments de l'explorateur, le survol suivant rallume la cible.
  #leave(event) {
    if (!carriesFiles(event)) return;
    const { root } = this.#opts;
    if (!event.relatedTarget || !root.contains(event.relatedTarget)) this.reset();
  }

  #drop(event) {
    if (!carriesFiles(event)) return;
    event.preventDefault();
    const target = targetOf(event.target);
    const folder = target ? target.path : this.#opts.here();
    const dropped = droppedOf(event.dataTransfer);
    const allowed = this.#opts.may();
    this.reset();
    if (allowed && dropped.length) this.#opts.onDrop(this.#plan(dropped), folder);
  }

  // Ce que chaque fichier deviendra dans la liste : un article d'import qui le reçoit (grisé : la même phrase qu'au clic dans le menu « Importer »), ou la
  // phrase qui dit pourquoi il est refusé : un dossier, un format que personne ne reçoit, un format d'app que la liste ne garde pas encore.
  #plan(dropped) {
    const { t, entries } = this.#opts;
    const all = entries();
    return dropped.map(({ file, directory }) => {
      if (directory) return { file, reason: t('ex.drop.folder', { name: file.name }) };
      const found = importersOf(all, file.name);
      if (!found.length) return { file, reason: t('ex.drop.unknown', { name: file.name }) };
      const quiet = found.filter(entry => entry.quiet);
      const taker = found.find(entry => entry.app === FILES_APP) || quiet.find(entry => !entry.greyed) || quiet[0];
      if (!taker) return { file, reason: t('ex.drop.later', { name: file.name }) };
      return taker.greyed ? { file, reason: taker.reason || taker.hint } : { file, entry: taker };
    });
  }

  // Le dossier éclairé : le même cadre bleu que pour une ligne tenue (`.is-drop`).
  #light(target) {
    const element = target ? target.element : null;
    if ((this.#lit ? this.#lit.element : null) === element) return;
    if (this.#lit) this.#lit.element.classList.remove('is-drop');
    this.#lit = target;
    if (element) element.classList.add('is-drop');
  }
}

// Le dépôt et la liste d'import, montés ensemble par l'explorateur : `refs.main` porte le cadre et le panneau, `opts` est celui de l'explorateur
// (`importTypes`, `onDrop`, `imports`, `i18n`), `may` et `here` disent où un dépôt s'accepte et quel dossier est ouvert, `list` est la liste des fichiers (le
// clavier lui revient quand le panneau se ferme). Rend le `FileDrop`, que l'explorateur remet à zéro quand il se ferme.
export function mountImports({ root, refs, opts, may, here, list }) {
  const drop = new FileDrop({ root, zone: refs.main, may, here, entries: () => opts.importTypes(), t: opts.i18n.t,
    onDrop: (planned, folder) => opts.onDrop(planned, folder) });
  if (opts.imports) void new ImportList({ host: refs.main, queue: opts.imports, t: opts.i18n.t, focus: () => list.focus() });
  return drop;
}
