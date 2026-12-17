// Ce que la personne pose sur une page de l'atelier PDF (lot 4, demande du porteur du 08/12) : du texte, des formes, un trait ou une flèche, un surlignage, une
// image ou sa signature (lot 4b), une zone à caviarder (lot 4b-2). Du
// code sans
// écran : le modèle d'une page modifiée (`page.edits`, une liste qu'on remplace, jamais qu'on change sur place : les points de retour la partagent), ses
//   bornes, ses déplacements et son redimensionnement, et de quoi la ramener dans ses limites quand elle vient d'un brouillon. Le dessin dans le PDF est fait
//   par le moteur (atelier/edits.js, qui contrôle tout de nouveau : il ne croit rien de ce qui lui arrive) ; le même texte y est écrit, au même endroit, que
//   celui du champ où la personne tape.
//
// Les points sont ceux de la page TELLE QU'ELLE S'AFFICHE avant toute rotation de l'atelier : en points (1/72 de pouce), l'origine en haut à gauche, l'axe
// vertical vers le bas. Les types sont décrits dans atelier/edits.js.

export const MAX_EDITS = 300;
export const MAX_TEXT = 3000;
export const LINE_HEIGHT = 1.2;
export const BASELINE = 0.9465; // la ligne de base sous le bord haut d'une ligne, en fois la taille : la même que celle du moteur (atelier/edits.js)
export const KINDS = Object.freeze(['text', 'rect', 'ellipse', 'line', 'hilite', 'image', 'redact']);
// Le noir d'une zone caviardée : c'est la couleur DU PDF (le noir du caviardage), pas celle de l'interface.
export const REDACT_FILL = '#000000';
// Un autre genre de modification n'est pas posé SUR la page : « retext » réécrit un texte DÉJÀ écrit dans le PDF (lot 4d, js/atelier/atelier-retext-model.js).
// Il vit dans la même liste (`page.edits`), mais la fenêtre « Modifier la page » ne le voit pas.
export const RETEXT = 'retext';
export const MAX_MOVE = 5000; // de combien de points un texte réécrit peut être déplacé (bien plus que n'importe quelle page ; la même borne que le moteur)
// Et « field » remplit un champ de formulaire DÉJÀ dans le PDF (lot 4c, js/atelier/atelier-form-model.js) : { k: 'field', id, name, value }, `value` un texte
// ou vrai/faux (une case). Il vit lui aussi dans `page.edits` ; la fenêtre « Modifier la page » ne le voit pas.
export const FIELD = 'field';
export const MAX_FIELD_NAME = 200;
export const MAX_FIELD_VALUE = 4000;

export const WIDTHS = Object.freeze([['thin', 1], ['medium', 2], ['thick', 4]]);

const HEX = /^#[0-9a-fA-F]{6}$/;
export const REF = /^[a-z0-9]{1,24}$/;
const finite = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

// Les couleurs d'un ajout sont celles DU PDF (n'importe quel #rrggbb, retour du porteur du 11/12 : « j'ai même pas de blanc »), choisies avec le sélecteur de
// couleur de GFS (js/atelier/atelier-color-field.js) : jamais en dur dans l'interface (charte). Une forme peut n'avoir ni contour ni remplissage ('').
export const tint = value => (typeof value === 'string' && HEX.test(value) ? value.toLowerCase() : null);
export const tintOrNone = value => (value === '' ? '' : tint(value));
const LIMIT = 100000;
const round = value => Math.round(value * 100) / 100;
const shift = value => (typeof value === 'number' && Number.isFinite(value) ? Math.max(-MAX_MOVE, Math.min(MAX_MOVE, round(value))) : 0);

let serial = 0;
const newId = () => `e${Date.now().toString(36)}${(serial++).toString(36)}`;

// Ce que chaque outil pose quand on clique, sans rien régler : de quoi voir tout de suite quelque chose de lisible.
export const DEFAULTS = Object.freeze({
  text: { w: 220, size: 14, color: '#000000', text: '', bold: false, italic: false },
  rect: { stroke: '#b91c1c', fill: '', width: 2 },
  ellipse: { stroke: '#b91c1c', fill: '', width: 2 },
  line: { color: '#b91c1c', width: 2, arrow: false },
  hilite: { color: '#fde047' },
  image: {},
  redact: {},
});

// Une modification neuve de type `kind` : ses réglages par défaut, `props` par-dessus, et un identifiant (rien ne se confond dans une page).
export function newEdit(kind, props = {}) {
  return { k: kind, id: newId(), ...DEFAULTS[kind], ...props };
}

// Les contrôles de chaque type : la modification ramenée dans ses bornes (sans son type ni son identifiant), ou null. Mêmes règles que le moteur
// (atelier/edits.js).
const fine = list => list.every(value => finite(value, -LIMIT, LIMIT));
function cleanShape(raw) {
  const stroke = tintOrNone(raw.stroke);
  const fill = tintOrNone(raw.fill);
  if (stroke === null || fill === null || !fine([raw.x, raw.y]) || !finite(raw.w, 0.5, 14400) || !finite(raw.h, 0.5, 14400) ||
    !finite(raw.width, 0.25, 40)) return null;
  return { x: raw.x, y: raw.y, w: raw.w, h: raw.h, stroke, fill, width: raw.width };
}
const CLEANERS = Object.freeze({
  rect: cleanShape,
  ellipse: cleanShape,
  text(raw) {
    const color = tint(raw.color);
    if (typeof raw.text !== 'string' || !color || !fine([raw.x, raw.y]) || !finite(raw.w, 10, 14400) || !finite(raw.size, 4, 200)) return null;
    return { x: raw.x, y: raw.y, w: raw.w, size: raw.size, color, text: raw.text.slice(0, MAX_TEXT), bold: raw.bold === true, italic: raw.italic === true };
  },
  line(raw) {
    const color = tint(raw.color);
    if (!color || !fine([raw.x1, raw.y1, raw.x2, raw.y2]) || !finite(raw.width, 0.25, 40)) return null;
    return { x1: raw.x1, y1: raw.y1, x2: raw.x2, y2: raw.y2, color, width: raw.width, arrow: raw.arrow === true };
  },
  hilite(raw) {
    const color = tint(raw.color);
    if (!color || !fine([raw.x, raw.y]) || !finite(raw.w, 0.5, 14400) || !finite(raw.h, 0.5, 14400)) return null;
    return { x: raw.x, y: raw.y, w: raw.w, h: raw.h, color };
  },
  // L'image est dans le moteur sous sa référence (js/atelier/atelier-pictures.js) ; elle se pose dans une boîte, ses proportions sont celles de ses pixels.
  image(raw) {
    if (typeof raw.ref !== 'string' || !REF.test(raw.ref) || !fine([raw.x, raw.y]) || !finite(raw.w, 0.5, 14400) || !finite(raw.h, 0.5, 14400)) return null;
    return { x: raw.x, y: raw.y, w: raw.w, h: raw.h, ref: raw.ref };
  },
  // Une zone à caviarder (lot 4b-2) : un rectangle sans réglage ; le PDF fabriqué refait la page en image avec le noir dessus (atelier/redact.js).
  redact(raw) {
    if (!fine([raw.x, raw.y]) || !finite(raw.w, 0.5, 14400) || !finite(raw.h, 0.5, 14400)) return null;
    return { x: raw.x, y: raw.y, w: raw.w, h: raw.h };
  },
  field(raw) {
    if (typeof raw.name !== 'string' || !raw.name || raw.name.length > MAX_FIELD_NAME) return null;
    if (typeof raw.value === 'boolean') return { name: raw.name, value: raw.value };
    return typeof raw.value === 'string' ? { name: raw.name, value: raw.value.slice(0, MAX_FIELD_VALUE) } : null;
  },
  retext(raw) {
    if (typeof raw.key !== 'string' || raw.key.length > 40 || typeof raw.was !== 'string' || typeof raw.now !== 'string') return null;
    const made = { key: raw.key, was: raw.was.slice(0, MAX_TEXT), now: raw.now.slice(0, MAX_TEXT),
      align: ['left', 'center', 'right'].includes(raw.align) ? raw.align : 'left' };
    const dx = shift(raw.dx);
    const dy = shift(raw.dy);
    return dx || dy ? { ...made, dx, dy } : made; // le déplacement (lot 4d-4) : seulement quand le texte est déplacé
  },
});

// Une modification ramenée dans ses bornes, ou null (mêmes règles que le moteur, atelier/edits.js).
function cleanOne(raw) {
  if (!raw || typeof raw !== 'object' || !Object.hasOwn(CLEANERS, raw.k)) return null;
  const made = CLEANERS[raw.k](raw);
  return made ? { k: raw.k, id: typeof raw.id === 'string' && raw.id.length <= 24 ? raw.id : newId(), ...made } : null;
}

// La liste ramenée dans ses bornes (un brouillon abîmé ou d'une autre version ne casse pas la fabrication) : ce qui n'est pas valable est écarté, jamais
// deviné.
export function cleanEdits(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, MAX_EDITS).map(cleanOne).filter(Boolean);
}

// Une clé courte qui change avec la liste (deux pages qui donnent le même dessin ont la même) ; '' quand il n'y a rien.
export function editsKey(edits) {
  if (!edits || !edits.length) return '';
  const text = JSON.stringify(edits);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return `${edits.length}.${hash.toString(36)}`;
}

// ---------- le texte : passage à la ligne et hauteur ----------

// Une largeur de texte, en points : `measure(texte, taille, gras, italique)`. Sans mesure du navigateur, une approximation (un caractère moyen fait la moitié
// de sa taille).
const guess = (text, size) => text.length * size * 0.52;

// Les lignes du texte à la largeur `edit.w` : les retours de la personne, puis le passage par mots, et un mot plus long que la ligne est coupé où il déborde
// (comme le moteur, atelier/edits.js : le texte vu dans la fenêtre est celui qui s'écrit).
export function linesOf(edit, measure = guess) {
  const width = (text) => measure(text, edit.size, edit.bold, edit.italic);
  const lines = [];
  edit.text.replace(/\r\n?/g, '\n').replace(/\t/g, '  ').split('\n').forEach(paragraph => {
    let line = '';
    paragraph.split(' ').forEach(word => {
      const attempt = line ? `${line} ${word}` : word;
      if (width(attempt) > edit.w && line) { lines.push(line); line = word; return; }
      line = attempt;
      while (width(line) > edit.w && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && width(line.slice(0, cut)) > edit.w) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    });
    lines.push(line);
  });
  return lines;
}

// ---------- bornes, déplacement, redimensionnement ----------

// La boîte de la modification, en points : { x, y, w, h }. Un texte a la hauteur de ses lignes (au moins une).
export function boundsOf(edit, measure) {
  if (edit.k === 'text') return { x: edit.x, y: edit.y, w: edit.w, h: Math.max(1, linesOf(edit, measure).length) * edit.size * LINE_HEIGHT };
  if (edit.k === 'line') {
    const x = Math.min(edit.x1, edit.x2);
    const y = Math.min(edit.y1, edit.y2);
    return { x, y, w: Math.abs(edit.x2 - edit.x1), h: Math.abs(edit.y2 - edit.y1) };
  }
  return { x: edit.x, y: edit.y, w: edit.w, h: edit.h };
}

// La modification déplacée de (dx, dy) points.
export function moved(edit, dx, dy) {
  if (edit.k === 'line') return { ...edit, x1: round(edit.x1 + dx), y1: round(edit.y1 + dy), x2: round(edit.x2 + dx), y2: round(edit.y2 + dy) };
  return { ...edit, x: round(edit.x + dx), y: round(edit.y + dy) };
}

const MIN_SIDE = 4;

// Une image se tire par un coin et garde ses proportions : le coin opposé reste en place, et c'est le plus grand des deux déplacements qui décide de la taille.
function resizedPicture(edit, handle, dx, dy) {
  const ratio = edit.w / edit.h;
  const sx = handle.includes('w') ? -1 : 1;
  const sy = handle.includes('n') ? -1 : 1;
  const byX = edit.w + sx * dx;
  const byY = (edit.h + sy * dy) * ratio;
  const w = Math.max(MIN_SIDE, MIN_SIDE * ratio, Math.abs(byX - edit.w) >= Math.abs(byY - edit.w) ? byX : byY);
  const h = w / ratio;
  return { ...edit, x: round(handle.includes('w') ? edit.x + edit.w - w : edit.x), y: round(handle.includes('n') ? edit.y + edit.h - h : edit.y), w: round(w),
    h: round(h) };
}

// Où et à quelle taille se pose une image de `w` × `h` pixels sur une page de `page.w` × `page.h` points : au centre, à 144 pixels par pouce (la moitié de ses
// pixels en points), sans dépasser la moitié de la page en largeur ni en hauteur ; `width` (facultatif) impose la largeur voulue en points (la signature),
// toujours dans la même limite.
export function pictureBox(page, w, h, width = 0) {
  const fit = (a, b) => Math.min(1, (page.w * 0.5) / a, (page.h * 0.5) / b);
  let outW = width || w / 2;
  let outH = (outW * h) / w;
  const shrink = fit(outW, outH);
  outW *= shrink;
  outH *= shrink;
  const lift = Math.max(1, (MIN_SIDE * 3) / Math.min(outW, outH)); // jamais un point minuscule, proportions gardées
  outW *= lift;
  outH *= lift;
  return { x: round((page.w - outW) / 2), y: round((page.h - outH) / 2), w: round(outW), h: round(outH) };
}

// La poignée tirée de (dx, dy) : « nw », « ne », « sw », « se » pour une forme, un surlignage ou un texte (dont seule la largeur change), « a » et « b » pour
// les deux bouts d'un trait. Une forme ne devient jamais plus petite que quatre points : elle ne se retourne pas, elle s'arrête.
export function resized(edit, handle, dx, dy) {
  if (edit.k === 'image') return resizedPicture(edit, handle, dx, dy);
  if (edit.k === 'line') return handle === 'a' ? { ...edit, x1: round(edit.x1 + dx), y1: round(edit.y1 + dy) } :
    { ...edit, x2: round(edit.x2 + dx), y2: round(edit.y2 + dy) };
  let { x, y, w, h } = edit.k === 'text' ? { x: edit.x, y: edit.y, w: edit.w, h: edit.size } : edit;
  if (handle.includes('w')) { const next = Math.min(w - MIN_SIDE, dx); x += next; w -= next; } else { w = Math.max(MIN_SIDE, w + dx); }
  if (edit.k !== 'text') {
    if (handle.includes('n')) { const next = Math.min(h - MIN_SIDE, dy); y += next; h -= next; } else { h = Math.max(MIN_SIDE, h + dy); } }
  return edit.k === 'text' ? { ...edit, x: round(x), w: round(Math.max(20, w)) } : { ...edit, x: round(x), y: round(y), w: round(w), h: round(h) };
}

// ---------- ce que la police du PDF ne sait pas écrire ----------

// Windows-1252 (« WinAnsi ») : le jeu de caractères des polices de base du PDF ; le reste devient « ? » dans le PDF, et la fenêtre le dit avant.
const CP1252_EXTRA = new Set([0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c,
  0x201d, 0x2022,
  0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178]);
const writable = code => (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || CP1252_EXTRA.has(code) || code === 0x0a || code === 0x0d ||
  code === 0x09;

// Les caractères des textes de la liste que le PDF ne saura pas écrire, sans doublon.
export function unsupportedIn(edits) {
  const found = new Set();
  for (const edit of edits || []) {
    if (edit.k !== 'text') continue;
    for (const ch of edit.text) if (!writable(ch.codePointAt(0))) found.add(ch);
  }
  return [...found];
}

// Le nom d'une modification pour un lecteur d'écran et pour l'historique : « Texte : Bonjour », « Rectangle », « Flèche »…
export function describe(edit, t) {
  if (edit.k === 'text') return t('at.ed.describe.text', { text: edit.text.replace(/\s+/g, ' ').trim().slice(0, 40) || t('at.ed.emptyText') });
  if (edit.k === 'line') return t(edit.arrow ? 'at.ed.describe.arrow' : 'at.ed.describe.line');
  return t(`at.ed.describe.${edit.k}`);
}

// Le nombre de pages de la liste qui portent une zone à caviarder (la fenêtre d'enregistrement le dit : ces pages deviennent des images).
export const redactedPages = pages => (pages || []).filter(page => (page.edits || []).some(edit => edit.k === 'redact')).length;

// ---------- ce que la personne trace ----------

// L'outil d'une modification (la flèche est un trait à pointe, mais elle a son outil et ses réglages à elle).
export const toolOf = edit => (edit.k === 'line' && edit.arrow ? 'arrow' : edit.k);

// Les réglages qu'une modification retient pour la suivante du même outil (la couleur et la taille choisies servent à la prochaine, jamais la place ni le
// texte).
const REMEMBERED = Object.freeze({ text: ['size', 'color', 'bold', 'italic'], rect: ['stroke', 'fill', 'width'], ellipse: ['stroke', 'fill', 'width'],
  line: ['color', 'width'], arrow: ['color', 'width'], hilite: ['color'], image: [], redact: [] });
export const styleOf = edit => Object.fromEntries(REMEMBERED[toolOf(edit)].map(key => [key, edit[key]]));

// Le glisser de (x0, y0) à (x1, y1) avec `tool` : les réglages de la forme tracée, ou null quand le geste est trop petit pour en être un (c'est alors un clic).
export function dragged(tool, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  if (tool === 'line' || tool === 'arrow') return Math.hypot(dx, dy) < MIN_SIDE ? null :
    { k: 'line', arrow: tool === 'arrow', x1: round(x0), y1: round(y0), x2: round(x1), y2: round(y1) };
  if (Math.abs(dx) < MIN_SIDE || (tool !== 'text' && Math.abs(dy) < MIN_SIDE)) return null;
  const box = { x: round(Math.min(x0, x1)), y: round(Math.min(y0, y1)), w: round(Math.abs(dx)), h: round(Math.abs(dy)) };
  return tool === 'text' ? { x: box.x, y: box.y, w: Math.max(20, box.w) } : box;
}

// La taille posée par un simple clic, en points (le surlignage a la hauteur d'une ligne de texte, le trait est horizontal).
const CLICK_SIZE = Object.freeze({ rect: [120, 70], ellipse: [120, 70], hilite: [160, 16], redact: [160, 16] });

// Un simple clic en (x, y) avec `tool` : les réglages de ce qui se pose. Le texte est posé au point cliqué ; une forme y est centrée.
export function placed(tool, x, y) {
  if (tool === 'text') return { x: round(x), y: round(y) };
  if (tool === 'line' || tool === 'arrow') return { k: 'line', arrow: tool === 'arrow', x1: round(x - 60), y1: round(y), x2: round(x + 60), y2: round(y) };
  const [w, h] = CLICK_SIZE[tool];
  return { x: round(x - w / 2), y: round(y - h / 2), w, h };
}

// La modification décalée au besoin pour que sa boîte reste dans la page (W × H points) ; une boîte plus grande que la page se cale sur son coin haut gauche.
export function keepIn(edit, W, H, measure) {
  const box = boundsOf(edit, measure);
  const shift = (low, size, limit) => (low < 0 ? -low : (low + size > limit ? Math.max(limit - low - size, -low) : 0));
  const dx = shift(box.x, box.w, W);
  const dy = shift(box.y, box.h, H);
  return dx || dy ? moved(edit, dx, dy) : edit;
}
