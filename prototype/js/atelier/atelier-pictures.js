// Les images posées sur les pages de l'atelier PDF (lot 4b, demande du porteur du 09/12 : images et signature simple). Une modification `{ k: 'image', ref, x,
// y, w, h }` (js/atelier/atelier-edits.js) ne porte jamais les octets de l'image : elle porte sa référence, et les octets vivent ici, une fois par image, quel
// que soit le nombre de pages qui la posent (la signature sur chaque page ne pèse qu'une fois). Ce module est la réserve : il fait préparer chaque image par le
// moteur (atelier/pictures.js : droite, 3000 pixels de côté au plus, PNG ou JPEG), garde ses octets pour le moteur (`provide`, que le cadre appelle avec la
// première demande qui nomme l'image), son aperçu pour la fenêtre (une adresse `data:` : la politique de GFS n'accepte pas `blob:` pour les images) et ses
// octets pour le brouillon du navigateur (`hold`). Sans navigateur ni moteur de lui-même : `frame()` rend le moteur (ou le fait démarrer), les essais lui
// donnent une doublure.

export const MAX_PICTURES = 40; // par travail
export const MAX_PICTURE_BYTES = 12 * 1024 * 1024; // une image, une fois préparée
export const MAX_TOTAL_BYTES = 60 * 1024 * 1024; // toutes ensemble (le moteur en prend 120 Mo au plus)
export const MAX_FILE_BYTES = 40 * 1024 * 1024; // le fichier choisi

// Pourquoi une image n'est pas prise : 'many' (trop d'images), 'size' (trop lourde), 'read' (le moteur ne la lit pas), 'engine' (le moteur ne répond pas).
export class PictureError extends Error {
  constructor(kind) {
    super(`image : ${kind}`);
    this.name = 'PictureError';
    this.kind = kind;
  }
}

let serial = 0;
const newRef = () => `p${Date.now().toString(36)}${(serial++).toString(36)}`;

// Les octets en adresse `data:` (par morceaux : une grande image ne tient pas dans les arguments d'un seul appel).
export function dataUrl(bytes, mime) {
  const view = new Uint8Array(bytes);
  let text = '';
  for (let at = 0; at < view.length; at += 0x8000) text += String.fromCharCode(...view.subarray(at, at + 0x8000));
  return `data:${mime};base64,${btoa(text)}`;
}

// L'empreinte des octets (SHA-256, en hexadécimal), ou '' quand le navigateur ne sait pas la calculer (alors deux images identiques restent deux images).
async function digestOf(bytes) {
  try {
    const sum = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
    return Array.from(sum, byte => byte.toString(16).padStart(2, '0')).join('');
  } catch (error) { return ''; }
}

export class Pictures {
  #o;
  #map = new Map(); // ref → { ref, name, mime, w, h, size, sign, bytes (ArrayBuffer), url, digest }

  // opts : { frame() -> Promise<AtelierFrame> (le moteur, démarré au besoin), hold(ref, blob, meta) (le brouillon garde les octets) }
  constructor(opts) { this.#o = opts; }

  get count() { return this.#map.size; }

  get total() { return [...this.#map.values()].reduce((sum, one) => sum + one.size, 0); }

  has(ref) { return this.#map.has(ref); }

  // Ce qu'on sait d'une image : { name, w, h, size, sign (vrai pour une signature dessinée) }, ou null.
  meta(ref) {
    const one = this.#map.get(ref);
    return one ? { name: one.name, w: one.w, h: one.h, size: one.size, sign: one.sign, mime: one.mime } : null;
  }

  // L'aperçu de la fenêtre : une adresse `data:`, ou null tant qu'il se prépare (ou si l'image est inconnue).
  url(ref) {
    const one = this.#map.get(ref);
    return one && one.url ? one.url : null;
  }

  // Ce que le moteur reçoit (`AtelierFrame.usePictures`) : { bytes, mime } ou null.
  provide = ref => {
    const one = this.#map.get(ref);
    return one ? { bytes: one.bytes, mime: one.mime } : null;
  };

  // La dernière signature dessinée de ce travail (pour la reposer sans la redessiner), ou ''.
  lastSignature() {
    let found = '';
    for (const [ref, one] of this.#map) if (one.sign) found = ref;
    return found;
  }

  // Prend une image (un fichier choisi, ou le tracé de la signature) : le moteur la prépare, la réserve la garde et le brouillon aussi. Rend { ref, w, h } ;
  // refuse avec `PictureError`.
  async add(blob, { name = '', sign = false } = {}) {
    if (this.#map.size >= MAX_PICTURES) throw new PictureError('many');
    if (!blob || blob.size === 0 || blob.size > MAX_FILE_BYTES) throw new PictureError('size');
    const made = await this.#prepare(await blob.arrayBuffer());
    const digest = await digestOf(made.bytes);
    // La même image choisie une seconde fois (le logo sur chaque page) est la même image : une seule fois dans la réserve, dans le brouillon et dans le PDF.
    const twin = digest && [...this.#map.values()].find(one => one.digest === digest && one.sign === sign);
    if (twin) return { ref: twin.ref, w: twin.w, h: twin.h };
    if (made.bytes.byteLength > MAX_PICTURE_BYTES || this.total + made.bytes.byteLength > MAX_TOTAL_BYTES) throw new PictureError('size');
    const ref = newRef();
    const entry = this.#entry(ref, made, { name, sign }, digest);
    this.#map.set(ref, entry);
    this.#o.hold(ref, new Blob([made.bytes], { type: made.mime }), { name, sign, w: made.w, h: made.h, mime: made.mime });
    return { ref, w: made.w, h: made.h };
  }

  // Reprend les images du brouillon : [{ ref, blob, meta }]. Rend les références qui ne se relisent plus (le moteur les refuse).
  async restore(list) {
    const lost = [];
    for (const { ref, blob, meta } of list) {
      try {
        const made = await this.#prepare(await blob.arrayBuffer());
        this.#map.set(ref, this.#entry(ref, made, { name: meta && typeof meta.name === 'string' ? meta.name : '', sign: Boolean(meta && meta.sign) },
          await digestOf(made.bytes)));
      } catch (error) {
        if (error instanceof PictureError && error.kind === 'engine') throw error;
        lost.push(ref);
      }
    }
    return lost;
  }

  async #prepare(buffer) {
    let frame;
    try { frame = await this.#o.frame(); } catch (error) { throw new PictureError('engine'); }
    try { return await frame.prepare(buffer); } catch (error) {
      throw new PictureError(error && error.kind === 'image' ? 'read' : 'engine');
    }
  }

  #entry(ref, made, { name, sign }, digest) {
    return { ref, name, sign, mime: made.mime, w: made.w, h: made.h, size: made.bytes.byteLength, bytes: made.bytes, digest,
      url: dataUrl(made.preview, made.previewMime) };
  }
}
