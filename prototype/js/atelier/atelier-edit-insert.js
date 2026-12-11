// Poser une image ou une signature sur la page (lot 4b de l'atelier PDF, demande du porteur du 09/12) : « Image » fait choisir un fichier, « Signature » ouvre
// le cadre où l'on dessine la sienne (js/atelier/atelier-sign-window.js). Dans les deux cas l'image passe par la réserve (js/atelier/atelier-pictures.js : le
// moteur la prépare, le brouillon la garde) puis se pose au milieu de la page comme n'importe quelle modification (`{ k: 'image', ref, x, y, w, h }`) : on la
// déplace, on la tire par un coin (ses proportions restent), on la retire, et « Annuler » la défait. Du code sans fenêtre à lui : il parle à la séance, à la
// scène et à la réserve.

import { pickFile } from '../files/import-file.js';
import { IMAGE_ACCEPT } from './atelier-images.js';
import { newEdit, describe, pictureBox } from './atelier-edits.js';
import { PictureError } from './atelier-pictures.js';
import { SIGN_SCALE } from './atelier-sign-model.js';
import { openSignWindow } from './atelier-sign-window.js';

const REASON = Object.freeze({ many: 'at.ed.image.many', size: 'at.ed.image.size', read: 'at.ed.image.read', engine: 'at.ed.image.engine' });

// Une signature est dessinée à SIGN_SCALE pixels par pixel d'écran : la moitié de sa largeur d'écran, en points, comme sur une feuille signée à la main.
const signWidth = made => made.w / SIGN_SCALE / 2;

export class Inserter {
  #o;
  #busy = false;

  // opts : { doc, container, inertTargets(), t, lang() (le sélecteur de couleur de la signature), session, stage (js/atelier/atelier-edit-stage.js), pictures,
  //   say(texte) (la phrase du pied), changed() (la
  //   fenêtre se
  //   redessine), open() -> la fenêtre est encore ouverte, askSign?(opts) (la fenêtre de la signature, que les essais remplacent), pick?(doc, accept) (le choix
  //   du fichier) }
  constructor(opts) { this.#o = { askSign: openSignWindow, pick: pickFile, ...opts }; }

  // « Image » : un fichier choisi sur l'ordinateur (JPEG, PNG, WebP, GIF, BMP, AVIF), posé au milieu de la page.
  async image() {
    if (this.#busy) return;
    this.#o.session.finishEditing();
    const file = await this.#o.pick(this.#o.doc, IMAGE_ACCEPT);
    if (file) await this.#put(() => this.#o.pictures.add(file, { name: file.name }), null);
  }

  // « Signature » : le dessin de la personne (ou celui qu'elle a déjà fait dans ce travail, qu'elle reprend sans le redessiner), posé au milieu de la page.
  async signature() {
    if (this.#busy) return;
    const { session, pictures, container, inertTargets, t, lang, askSign } = this.#o;
    session.finishEditing();
    const last = pictures.lastSignature();
    const got = await askSign({ container, inertTargets, t, lang, previous: Boolean(last) });
    if (!got) return;
    if (got.reuse && last) await this.#put(async () => ({ ref: last, ...pictures.meta(last) }), signWidth);
    else if (got.blob) await this.#put(() => pictures.add(got.blob, { name: 'signature', sign: true }), signWidth);
  }

  // `make()` rend { ref, w, h } (une image de la réserve) ; `width(image)` : la largeur voulue en points (sans elle, la moitié des pixels de l'image). L'image
  // se pose au milieu de la page montrée.
  async #put(make, width) {
    const { t, session, stage, say, changed, open } = this.#o;
    this.#busy = true;
    say(t('at.ed.image.reading'));
    try {
      const got = await make();
      const size = stage.size;
      if (!open() || !size || !session.page) return;
      const edit = session.add(newEdit('image', { ref: got.ref, ...pictureBox(size, got.w, got.h, width ? width(got) : 0) }));
      stage.render();
      say(t('at.ed.said.added', { what: describe(edit, t) }));
    } catch (error) {
      say(t(error instanceof PictureError ? REASON[error.kind] : REASON.engine));
    } finally {
      this.#busy = false;
      if (open()) changed();
    }
  }
}
