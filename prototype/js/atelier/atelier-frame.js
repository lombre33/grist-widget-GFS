// Le moteur de l'atelier PDF dans la page (demande du porteur du 08/12) : pdf-lib et pdf.js ne se chargent jamais dans la page de GFS (sa politique de sécurité
// n'accepte aucune adresse de bibliothèque : le courtier reste sans bibliothèque), ils tournent dans un cadre de GFS (atelier/index.html), isolé : `sandbox`
// sans `allow-same-origin`, donc une origine opaque, et sa propre politique (la page de GFS n'en impose aucune à un sous-cadre : elle est écrite dans sa page).
// Le cadre est invisible et ne parle qu'à GFS, par un canal privé (`MessageChannel`) remis à chaque chargement du cadre : aucun message de la page ne le
// traverse, le routeur de GFS (js/broker/router.js) n'en voit aucun. Comme le cadre de la carte (js/annuaire/annuaire-geo-frame.js).
//
// Ce que GFS lui demande : lire un PDF (`open`), dessiner la vignette d'une page (`thumb`), dessiner une page avec ses repères (`preview`), fabriquer le PDF
// d'un plan (`build`), mesurer le poids de ce PDF compressé (`measure`), rendre une page en image (`render`), mettre des images en PDF (`images`), lire les
// lignes de texte d'une page (`lines`, lot 4d), préparer une image à poser sur une page (`prepare`, lot 4b), écrire le PDF en fichier Word (`document`,
// js/atelier/atelier-document.js),
// oublier un PDF (`forget`). Ce que le cadre rend
// est contrôlé ici, jamais pris tel quel. Les octets passent par
// transfert : aucune copie de plus.

export const FRAME_PAGE = '../../atelier/index.html';
const READY_TIMEOUT_MS = 30 * 1000; // pdf-lib se charge d'un CDN (ou de la copie) et pdf.js de la copie : au-delà, ils ne viendront pas
const REFUSALS = new Set(['password', 'damaged', 'big']);
// pourquoi une ligne ne se réécrit pas (atelier/retext-lines.js)
const REASONS = new Set(['empty', 'invisible', 'type3', 'vertical', 'codes', 'overlap', 'angle']);
const STATUSES = new Set(['ok', 'skipped']);
const WARNS = new Set(['font', 'chars', 'edge', 'below']);
const SKIPS = new Set(['changed', 'shared', 'empty', 'nothing', 'codes', 'invisible', 'type3', 'vertical', 'overlap', 'angle']);
const finite = value => typeof value === 'number' && Number.isFinite(value);

// La boîte d'une ligne rendue par le moteur, contrôlée : { x, y, w, h } en points, ou null.
const boxOf = raw => (raw && [raw.x, raw.y, raw.w, raw.h].every(finite) && raw.w >= 0 && raw.h >= 0 ? { x: raw.x, y: raw.y, w: raw.w, h: raw.h } : null);

// Une ligne de texte rendue par le moteur, contrôlée : { key, text, size, color, editable, reason, oneOp, box: { x, y, w, h } | null }, ou null.
function lineOf(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.key !== 'string' || raw.key.length > 40 || typeof raw.text !== 'string' ||
    raw.text.length > 3000) return null;
  const box = boxOf(raw.box);
  const editable = raw.editable === true && Boolean(box);
  const reason = editable ? '' : (REASONS.has(raw.reason) ? raw.reason : 'codes');
  return { key: raw.key, text: raw.text, size: finite(raw.size) ? raw.size : 12, color: /^#[0-9a-f]{6}$/.test(raw.color) ? raw.color : '#000000', editable,
    reason, oneOp: raw.oneOp === true, box };
}

// Un paragraphe rendu par le moteur (atelier/retext-para.js `describePara`), contrôlé : { key ('p/' + la clé de sa première ligne), text, lineKeys, box, size,
// color, editable: true, reason: '', oneOp: false, justified, count, para: true }, ou null.
const hexOf = raw => (/^#[0-9a-f]{6}$/.test(raw) ? raw : '#000000');
const paraShaped = raw => Boolean(raw) && typeof raw === 'object' && typeof raw.key === 'string' && raw.key.startsWith('p/') && raw.key.length <= 40 &&
  typeof raw.text === 'string' && raw.text.length <= 3000 && Array.isArray(raw.lineKeys) && raw.lineKeys.length >= 2 && raw.lineKeys.length <= 200;

function paraOf(raw) {
  if (!paraShaped(raw)) return null;
  const box = boxOf(raw.box);
  if (!box || !raw.lineKeys.every(key => typeof key === 'string' && key.length <= 40)) return null;
  return { key: raw.key, text: raw.text, lineKeys: raw.lineKeys.slice(), size: finite(raw.size) ? raw.size : 12, color: hexOf(raw.color),
    editable: true, reason: '', oneOp: false, justified: raw.justified === true, count: raw.lineKeys.length, pitch: finite(raw.pitch) &&
      raw.pitch > 0 ? raw.pitch : 0,
    para: true, box };
}

// Le rapport du moteur sur les retouches du texte d'une page : [{ key, status, reason, warns }], ce qui n'est pas valable est écarté.
function reportOf(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 300).filter(each => each && typeof each.key === 'string' && STATUSES.has(each.status)).map(each => ({ key: each.key, status: each.status,
    reason: SKIPS.has(each.reason) ? each.reason : '', warns: Array.isArray(each.warns) ? each.warns.filter(name => WARNS.has(name)) : [] }));
}

// Une demande que le moteur n'a pas pu servir : `kind` dit pourquoi ('library' : une bibliothèque ne se charge pas, `which` laquelle ; 'frame' : le cadre ne
// répond pas ; 'password', 'damaged', 'big' : le PDF est refusé ; 'build' : la fabrication a échoué ;
// 'render' : une page n'a pas pu devenir une image ; 'image' : une image n'a pas pu être lue, `which` est son rang ; 'closed' : l'atelier s'est fermé
//   entre-temps).
export class AtelierError extends Error {
  constructor(kind, which = '') {
    super(`atelier : ${kind}${which ? ` (${which})` : ''}`);
    this.name = 'AtelierError';
    this.kind = kind;
    this.which = which;
  }
}

// Le cadre dans la page : un `iframe` hors de vue, isolé, sans rien d'autre que `allow-scripts`. `title` : son nom pour les lecteurs d'écran (il n'a rien à
// dire, il est caché).
export function buildFrame(doc, url) {
  const frame = doc.createElement('iframe');
  frame.className = 'at-frame';
  frame.setAttribute('sandbox', 'allow-scripts');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.src = url;
  return frame;
}

const MAX_DOCUMENT_BYTES = 64 * 1024 * 1024; // le fichier Word d'un PDF : au-delà, le moteur est tenu pour fautif
const isBuffer = value => Boolean(value) && Object.prototype.toString.call(value) === '[object ArrayBuffer]';

export class AtelierFrame {
  #frame;
  #channel;
  #port = null;
  #open = false;
  #serial = 0;
  #waiting = new Map(); // les demandes en cours : clé → { resolve, reject }
  #ready;
  #settle = null;
  #timer = null;
  #pictures = null; // d'où viennent les images posées sur les pages : ref → { bytes, mime } | null (js/atelier/atelier-pictures.js)
  #sent = new Set(); // les images que CE moteur a déjà reçues (un moteur neuf repart de zéro, sans rien à refaire)

  // opts : { doc, url (l'adresse de la page du cadre), channel() -> MessageChannel, timeout (ms) }
  constructor({ doc = globalThis.document, url, channel = () => new MessageChannel(), timeout = READY_TIMEOUT_MS }) {
    this.#channel = channel;
    this.#ready = new Promise((resolve, reject) => { this.#settle = { resolve, reject }; });
    this.#ready.catch(() => {}); // une promesse que personne n'attend (encore) ne doit pas se plaindre
    this.#frame = buildFrame(doc, url);
    this.#frame.addEventListener('load', () => this.#connect());
    this.#timer = setTimeout(() => this.#fail(new AtelierError('frame')), timeout);
  }

  get element() { return this.#frame; }

  // Les images que les pages posent (`{ k: 'image', ref }`) : le moteur ne les connaît que par leur référence ; chacune part avec la première demande qui la
  // nomme. `provider(ref)` rend { bytes (un ArrayBuffer), mime } ou null.
  usePictures(provider) { this.#pictures = provider; }

  // Le message, avec en plus (`pics`) les images que ses pages posent et que ce moteur n'a pas encore reçues.
  #withPictures(message) {
    if (!this.#pictures || !Array.isArray(message.pages)) return message;
    const pics = [];
    for (const page of message.pages) {
      for (const edit of page.edits || []) {
        if (edit.k !== 'image' || this.#sent.has(edit.ref)) continue;
        const one = this.#pictures(edit.ref);
        if (!one || !isBuffer(one.bytes)) continue;
        this.#sent.add(edit.ref);
        pics.push({ ref: edit.ref, mime: one.mime, bytes: one.bytes });
      }
    }
    return pics.length ? { ...message, pics } : message;
  }

  // Le moteur est prêt (ses deux bibliothèques sont chargées), ou la promesse refuse avec un `AtelierError`.
  get ready() { return this.#ready; }

  // Lit un PDF (`buffer` : un ArrayBuffer, transféré : l'appelant n'en dispose plus). Rend { pages, w, h } ; refuse avec un `AtelierError` ('password',
  // 'damaged', 'big').
  async open(src, buffer) {
    await this.#ready;
    if (!this.#port) throw new AtelierError('closed');
    return new Promise((resolve, reject) => {
      this.#waiting.set(`open:${src}`, { resolve, reject });
      this.#port.postMessage({ type: 'open', src, bytes: buffer }, [buffer]);
    });
  }

  // La vignette de la page `page` (à partir de 0) du PDF `src`, tournée de `rot` en plus de la sienne, large de `width` pixels. Rend { promise, cancel } : la
  // promesse vaut { bitmap, w, h } (l'appelant ferme le bitmap), ou null quand la vignette n'a pas pu être dessinée ou qu'elle a été annulée.
  thumb(src, page, rot, width) {
    return this.#picture('thumb', req => ({ type: 'thumb', req, src, page, rot, width: Math.round(width) }));
  }

  // Une image que le moteur dessine : `ask(req)` est le message à lui envoyer. Rend { promise, cancel } (la demande annulée avant son tour ne se dessine pas).
  #picture(kind, ask) {
    const req = ++this.#serial;
    let cancelled = false;
    const promise = this.#ready.then(() => new Promise(resolve => {
      if (cancelled || !this.#port) { resolve(null); return; }
      this.#waiting.set(`${kind}:${req}`, { resolve, reject: () => resolve(null) });
      this.#port.postMessage(this.#withPictures(ask(req)));
    }), () => null);
    const cancel = () => {
      cancelled = true;
      const one = this.#waiting.get(`${kind}:${req}`);
      if (!one) return;
      this.#waiting.delete(`${kind}:${req}`);
      if (this.#port) this.#port.postMessage({ type: 'cancel', req });
      one.resolve(null);
    };
    return { promise, cancel };
  }

  // Fabrique le PDF de `pages` (js/atelier/atelier-plan.js, `specsOf`) ; `meta` : { title, author, subject, keywords, producer } ; `marks` : les repères à
  // écrire (js/atelier/atelier-marks.js, `marksOf`), ou null ; `tokens` : { date, title } (les mots entre accolades des repères) ; `compress` : '' (rien),
  // 'light', 'medium' ou 'strong' (atelier/compress.js). Rend un ArrayBuffer ; refuse avec un `AtelierError('build')`.
  async build(pages, meta = {}, marks = null, tokens = null, compress = '') {
    await this.#ready;
    if (!this.#port) throw new AtelierError('closed');
    const req = ++this.#serial;
    return new Promise((resolve, reject) => {
      this.#waiting.set(`build:${req}`, { resolve, reject });
      this.#port.postMessage(this.#withPictures({ type: 'build', req, pages, meta, marks, tokens, compress }));
    });
  }

  // Le poids du PDF de `pages` sans compression puis à chaque niveau (le moteur le fabrique quatre fois : le poids vrai). `onLevel({ level ('none' | 'light' |
  // 'medium' | 'strong'), size (octets), images, reduced })` est appelée à mesure. Rend { promise, cancel } : la promesse vaut 'done', 'cancelled' ou 'failed'
  // (jamais un refus).
  measure(pages, marks, tokens, onLevel) {
    const req = ++this.#serial;
    const key = `measure:${req}`;
    let settle = () => {};
    let stopped = false;
    const promise = new Promise(resolve => { settle = resolve; });
    this.#ready.then(() => {
      if (stopped) return;
      if (!this.#port) { settle('failed'); return; }
      this.#waiting.set(key, { resolve: settle, reject: () => settle('failed'), onLevel });
      this.#port.postMessage(this.#withPictures({ type: 'measure', req, pages, marks, tokens }));
    }, () => settle('failed'));
    const cancel = () => {
      stopped = true;
      const one = this.#waiting.get(key);
      if (!one) { settle('cancelled'); return; }
      this.#waiting.delete(key);
      if (this.#port) this.#port.postMessage({ type: 'cancel', req });
      settle('cancelled');
    };
    return { promise, cancel };
  }

  // L'aperçu d'UNE page avec ses repères : `page` est sa fiche (`specsOf` d'une seule page), `at` son rang dans le document (depuis 0), `total` le nombre de
  // pages du document. Rend { promise, cancel } comme `thumb` ; la promesse vaut { bitmap, w, h, pw, ph } (pw et ph : la taille de la page en points ;
  // retexts : le rapport des retouches du texte).
  preview(page, marks, tokens, at, total, width) {
    return this.#picture('preview', req => ({ type: 'preview', req, pages: [page], marks, tokens, at, total, width: Math.round(width) }));
  }

  // Une page de PDF en image : mêmes arguments que `preview`, `dpi` (points par pouce) au lieu de la largeur, `format` 'png' ou 'jpeg'. Rend { bytes, mime, w,
  // h }
  // (`bytes` : un ArrayBuffer) ; refuse avec `AtelierError('render')`.
  async render(page, marks, tokens, at, total, dpi, format) {
    await this.#ready;
    if (!this.#port) throw new AtelierError('closed');
    const req = ++this.#serial;
    return new Promise((resolve, reject) => {
      this.#waiting.set(`render:${req}`, { resolve, reject });
      this.#port.postMessage(this.#withPictures({ type: 'render', req, pages: [page], marks, tokens, at, total, dpi, format }));
    });
  }

  // Des images (les `ArrayBuffer` sont transférés : l'appelant n'en dispose plus) mises en PDF, une page chacune. Rend un ArrayBuffer ; refuse avec
  // `AtelierError('image', rang)` (le rang, à partir de 0, de l'image que le moteur n'a pas pu lire, ou '-1').
  async images(buffers) {
    await this.#ready;
    if (!this.#port) throw new AtelierError('closed');
    const req = ++this.#serial;
    return new Promise((resolve, reject) => {
      this.#waiting.set(`images:${req}`, { resolve, reject });
      this.#port.postMessage({ type: 'images', req, images: buffers.map(bytes => ({ bytes })) }, buffers);
    });
  }

  // Les lignes de texte de la page `page` (depuis 0) du PDF `src`, comme on peut les choisir (lot 4d, atelier/retext-lines.js). Rend { w, h, mismatch, lines,
  // paras } (la page vue, en points ; `mismatch` : le texte de la page est rangé d'une façon que le moteur ne sait pas lire), ou null quand la lecture a
  // échoué.
  async lines(src, page) {
    await this.#ready;
    if (!this.#port) throw new AtelierError('closed');
    const req = ++this.#serial;
    return new Promise((resolve, reject) => {
      this.#waiting.set(`lines:${req}`, { resolve, reject });
      this.#port.postMessage({ type: 'lines', req, src, page });
    });
  }

  // Les champs de formulaire de la page `page` (depuis 0) du PDF `src` (lot 4c, atelier/forms.js) : la réponse brute du moteur, { w, h, fields }, que la page
  // contrôle (js/atelier/atelier-form-model.js `readFields`) ; null quand la lecture a échoué.
  async fields(src, page) {
    await this.#ready;
    if (!this.#port) throw new AtelierError('closed');
    const req = ++this.#serial;
    return new Promise((resolve, reject) => {
      this.#waiting.set(`fields:${req}`, { resolve, reject });
      this.#port.postMessage({ type: 'fields', req, src, page });
    });
  }

  // Le PDF `src` en fichier Word (« Ouvrir comme document dans Publipostage+ », atelier/docconv.js) : { buffer (le .docx), report (ce qu'il garde et perd,
  // brut : js/atelier/atelier-document-report.js le contrôle) }, ou { failed: true, reason, images } ('notext', 'big', 'library', 'error').
  async document(src) {
    await this.#ready;
    if (!this.#port) throw new AtelierError('closed');
    const req = ++this.#serial;
    return new Promise((resolve, reject) => {
      this.#waiting.set(`document:${req}`, { resolve, reject });
      this.#port.postMessage({ type: 'document', req, src });
    });
  }

  // Une image à poser sur une page (`buffer` : un ArrayBuffer, transféré), préparée par le moteur (atelier/pictures.js) : droite, de 3000 pixels de côté au
  // plus, en PNG ou en JPEG. Rend { bytes, mime, w, h, preview, previewMime } (`bytes` et `preview` : des ArrayBuffer) ; refuse avec `AtelierError('image')`
  // quand elle ne se lit pas.
  async prepare(buffer) {
    await this.#ready;
    if (!this.#port) throw new AtelierError('closed');
    const req = ++this.#serial;
    return new Promise((resolve, reject) => {
      this.#waiting.set(`pictured:${req}`, { resolve, reject });
      this.#port.postMessage({ type: 'picture', req, bytes: buffer }, [buffer]);
    });
  }

  forget(src) {
    if (this.#port && this.#open) this.#port.postMessage({ type: 'close', src });
  }

  close() {
    clearTimeout(this.#timer);
    this.#fail(new AtelierError('closed'));
    if (this.#port) { this.#port.onmessage = null; try { this.#port.close(); } catch (error) { /* déjà fermé */ } }
    this.#port = null;
    this.#frame.remove();
  }

  // Le cadre vient de se charger : un canal neuf. La cible est '*' : le cadre est un `sandbox` sans `allow-same-origin`, son origine est opaque, aucune adresse
  // ne peut la désigner. Le message ne dit rien ; ce qui compte est le port transféré, et le cadre est celui que GFS vient de créer.
  #connect() {
    const { port1, port2 } = this.#channel();
    port1.onmessage = event => this.#receive(event.data);
    this.#port = port1;
    try { this.#frame.contentWindow.postMessage({ gfs: 'atelier' }, '*', [port2]); } catch (error) { this.#fail(new AtelierError('frame')); }
  }

  // Tout ce qui attend est refusé (le cadre ne viendra pas, ou l'atelier se ferme).
  #fail(error) {
    clearTimeout(this.#timer);
    if (!this.#open) this.#settle.reject(error);
    this.#open = false;
    for (const one of this.#waiting.values()) one.reject(error);
    this.#waiting.clear();
  }

  #take(key) {
    const one = this.#waiting.get(key);
    if (one) this.#waiting.delete(key);
    return one || null;
  }

  #receive(data) {
    const message = data && typeof data === 'object' ? data : {};
    if (message.type === 'ready') { clearTimeout(this.#timer); this.#open = true; this.#settle.resolve(); } else if (message.type === 'fail') {
      this.#fail(new AtelierError('library', typeof message.which === 'string' ? message.which : ''));
    } else {
      const answers = { opened: () => this.#opened(message), refused: () => this.#refused(message), thumb: () => this.#thumbed(message, 'thumb'),
        preview: () => this.#thumbed(message, 'preview'), built: () => this.#built(message), rendered: () => this.#rendered(message),
          imaged: () => this.#imaged(message),
        measured: () => this.#measured(message), lines: () => this.#lined(message), pictured: () => this.#pictured(message),
        fields: () => this.#fielded(message), document: () => this.#documented(message) };
      if (Object.hasOwn(answers, message.type)) answers[message.type]();
    }
  }

  // Les champs d'une page : { w, h, fields } tels que le moteur les donne (la page les contrôle, js/atelier/atelier-form-model.js), ou null.
  #fielded(message) {
    const one = this.#take(`fields:${message.req}`);
    if (!one) return;
    one.resolve(!message.failed && Array.isArray(message.fields) && message.fields.length <= 500 ? { w: message.w, h: message.h, fields: message.fields } :
      null);
  }

  // Le fichier Word du PDF : le tampon et son compte rendu bruts (la page contrôle le compte rendu), ou { failed: true, reason }.
  #documented(message) {
    const one = this.#take(`document:${message.req}`);
    if (!one) return;
    const reasons = ['notext', 'big', 'library', 'error'];
    if (message.failed || !isBuffer(message.buffer) || message.buffer.byteLength > MAX_DOCUMENT_BYTES) {
      one.resolve({ failed: true, reason: reasons.includes(message.reason) ? message.reason : 'error',
        images: Number.isInteger(message.images) ? message.images : 0 });
      return;
    }
    one.resolve({ buffer: message.buffer, report: message.report });
  }

  #lined(message) {
    const one = this.#take(`lines:${message.req}`);
    if (!one) return;
    const lines = Array.isArray(message.lines) ? message.lines.slice(0, 5000).map(lineOf).filter(Boolean) : null;
    const paras = Array.isArray(message.paras) ? message.paras.slice(0, 500).map(paraOf).filter(Boolean) : [];
    one.resolve(!message.failed && lines && message.w > 0 && message.h > 0 ? { w: message.w, h: message.h, mismatch: message.mismatch === true, lines, paras } :
      null);
  }

  // Une image préparée par le moteur (`prepare`) : contrôlée (PNG ou JPEG, des octets, une taille, un aperçu du même type).
  #pictured(message) {
    const one = this.#take(`pictured:${message.req}`);
    if (!one) return;
    const ok = !message.failed && isBuffer(message.bytes) && message.bytes.byteLength > 0 && isBuffer(message.preview) && message.preview.byteLength > 0 &&
      ['image/png', 'image/jpeg'].includes(message.mime) && message.previewMime === message.mime && finite(message.w) && message.w > 0 && finite(message.h) &&
        message.h > 0;
    if (ok) one.resolve({ bytes: message.bytes, mime: message.mime, w: message.w, h: message.h, preview: message.preview, previewMime: message.previewMime });
    else one.reject(new AtelierError('image', '0'));
  }

  // Un poids mesuré (le niveau, puis la fin de la mesure) : la demande reste attendue jusqu'à sa fin.
  #measured(message) {
    const key = `measure:${message.req}`;
    const one = this.#waiting.get(key);
    if (!one) return;
    if (message.done || message.failed || message.cancelled) {
      this.#waiting.delete(key);
      one.resolve(message.done ? 'done' : (message.cancelled ? 'cancelled' : 'failed'));
      return;
    }
    const sound = ['none', 'light', 'medium', 'strong'].includes(message.level) && Number.isFinite(message.size) && message.size > 0;
    if (sound && typeof one.onLevel === 'function') {
      one.onLevel({ level: message.level, size: message.size, images: Number(message.images) || 0, reduced: Number(message.reduced) || 0 });
    }
  }

  #opened(message) {
    const one = this.#take(`open:${message.src}`);
    const ok = Number.isInteger(message.pages) && message.pages > 0 && message.w > 0 && message.h > 0;
    if (one) ok ? one.resolve({ pages: message.pages, w: message.w, h: message.h }) : one.reject(new AtelierError('damaged'));
  }

  #refused(message) {
    const one = this.#take(`open:${message.src}`);
    if (one) one.reject(new AtelierError(REFUSALS.has(message.reason) ? message.reason : 'damaged'));
  }

  // Une vignette ou un aperçu : le même bitmap, contrôlé de la même façon.
  #thumbed(message, kind) {
    const one = this.#take(`${kind}:${message.req}`);
    if (!one) { if (message.bitmap && typeof message.bitmap.close === 'function') message.bitmap.close(); return; }
    const bitmap = message.bitmap;
    const ok = !message.failed && bitmap && typeof bitmap.close === 'function' && message.w > 0 && message.h > 0;
    // `pw` et `ph` : la taille de la page en points (un aperçu seulement), pour poser les ajouts du lot 4 dans son repère.
    const points = kind === 'preview' && message.pw > 0 && message.ph > 0 ? { pw: message.pw, ph: message.ph, retexts: reportOf(message.retexts) } : {};
    one.resolve(ok ? { bitmap, w: message.w, h: message.h, ...points } : null);
  }

  #built(message) {
    const one = this.#take(`build:${message.req}`);
    if (!one) return;
    if (isBuffer(message.bytes) && message.bytes.byteLength > 0) one.resolve(message.bytes);
    else one.reject(new AtelierError('build'));
  }

  #rendered(message) {
    const one = this.#take(`render:${message.req}`);
    if (!one) return;
    const ok = !message.failed && isBuffer(message.bytes) && message.bytes.byteLength > 0 && ['image/png', 'image/jpeg'].includes(message.mime);
    if (ok) one.resolve({ bytes: message.bytes, mime: message.mime, w: message.w, h: message.h }); else one.reject(new AtelierError('render'));
  }

  #imaged(message) {
    const one = this.#take(`images:${message.req}`);
    if (!one) return;
    if (!message.failed && isBuffer(message.bytes) && message.bytes.byteLength > 0) one.resolve(message.bytes);
    else one.reject(new AtelierError('image', String(Number.isInteger(message.index) ? message.index : -1)));
  }
}
