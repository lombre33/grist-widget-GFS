// Les repères et les informations d'un document de l'atelier PDF (lot 2, demande du porteur du 08/12) : numéros de pages, en-tête et pied de page, filigrane,
// et les informations du PDF (titre, auteur, sujet, mots-clés). Du code sans écran ni réseau (essayé sous Node) : ce module dit ce qui s'écrit, le moteur
// (atelier/moteur.js) l'écrit dans le PDF fabriqué. Ils se posent sur la ligne qui devient le document final (`line.decor`) ; les pages de la ligne, elles,
// restent celles d'origine : un repère n'entre jamais dans une page déplacée ou copiée d'une ligne à l'autre, il se pose à la fabrication, sur les pages telles
// qu'elles seront rangées (ni numéro en double, ni numéro qui reste d'un ancien classement).
//
// Un `decor` garde aussi ce qui est éteint (le texte tapé reste là quand la personne éteint une section : règle absolue, aucun texte tapé n'est perdu) ; seul
// ce qui est allumé s'écrit dans le PDF, et `keyOf` ne parle que de cela.

export const POSITIONS = Object.freeze(['tl', 'tc', 'tr', 'bl', 'bc', 'br']); // en haut / en bas × à gauche / au centre / à droite
export const OPACITIES = Object.freeze({ light: 0.15, medium: 0.3, strong: 0.5 });
export const ANGLES = Object.freeze([45, 0]);
export const MAX_FIELD = 120;
export const MAX_INFO = 300;
export const COMPRESS_LEVELS = Object.freeze(['light', 'medium', 'strong']); // la compression du PDF final (atelier/compress.js) : du plus doux au plus fort

const INK = 0.1; // le gris des numéros et des en-têtes (un noir doux, lisible à l'impression)
const MARK_GRAY = 0.5;
const NUMBER_SIZE = 10;
const FRAME_SIZE = 9;

export const defaultDecor = () => ({
  numbers: { on: false, pos: 'bc', format: '{n}', start: 1, skip: 0 },
  header: { on: false, left: '', center: '', right: '', skipFirst: false },
  footer: { on: false, left: '', center: '', right: '', skipFirst: false },
  watermark: { on: false, text: '', opacity: OPACITIES.medium, angle: 45 },
  info: { title: '', author: '', subject: '', keywords: '' },
  compress: '',
  compressRatio: 0,
});

const str = (value, max) => (typeof value === 'string' ? value : '').replace(/[\r\n\t]+/g, ' ').slice(0, max);
const whole = (value, min, max, fallback) => (Number.isFinite(Number(value)) && value !== '' &&
  value !== null ? Math.max(min, Math.min(max, Math.round(Number(value)))) : fallback);
const flag = value => value === true;

const cleanFrame = (raw = {}) => ({ on: flag(raw.on), left: str(raw.left, MAX_FIELD), center: str(raw.center, MAX_FIELD), right: str(raw.right, MAX_FIELD),
  skipFirst: flag(raw.skipFirst) });

// Un `decor` rendu sain, quoi qu'on lui ait donné (un brouillon d'une autre version, une saisie vide) : chaque champ est ramené dans ses bornes.
export function cleanDecor(raw) {
  const base = defaultDecor();
  const source = raw && typeof raw === 'object' ? raw : {};
  const n = source.numbers || {};
  const w = source.watermark || {};
  const i = source.info || {};
  return {
    numbers: { on: flag(n.on), pos: POSITIONS.includes(n.pos) ? n.pos : base.numbers.pos, format: str(n.format, 60).trim() || base.numbers.format,
      start: whole(n.start, 0, 99999, 1), skip: whole(n.skip, 0, 4999, 0) },
    header: cleanFrame(source.header),
    footer: cleanFrame(source.footer),
    watermark: { on: flag(w.on), text: str(w.text, MAX_FIELD), opacity: Math.max(0.05, Math.min(1, Number(w.opacity) || base.watermark.opacity)),
      angle: ANGLES.includes(w.angle) ? w.angle : base.watermark.angle },
    info: { title: str(i.title, MAX_INFO), author: str(i.author, MAX_INFO), subject: str(i.subject, MAX_INFO), keywords: str(i.keywords, MAX_INFO) },
    compress: COMPRESS_LEVELS.includes(source.compress) ? source.compress : '',
    compressRatio: COMPRESS_LEVELS.includes(source.compress) ? Math.min(1, Math.max(0, Number(source.compressRatio) || 0)) : 0,
  };
}

const frameText = frame => [frame.left, frame.center, frame.right].some(text => text.trim());
const frameOn = frame => frame.on && frameText(frame);

export function hasMarks(decor) {
  return Boolean(decor) && (decor.numbers.on || frameOn(decor.header) || frameOn(decor.footer) || (decor.watermark.on && decor.watermark.text.trim() !== ''));
}

export const hasInfo = decor => Boolean(decor) && Object.values(decor.info).some(value => value.trim() !== '');

// Rien à écrire : ni repère, ni information, ni compression (le document ne change pas pour cela).
export const isEmpty = decor => !decor || (!hasMarks(decor) && !hasInfo(decor) && !decor.compress);

// Le poids du PDF compressé rapporté à celui du PDF sans compression, tel que la fenêtre « Compresser » l'a mesuré (0 : pas mesuré). Il ne sert qu'à
// l'estimation des poids que dit la fenêtre d'enregistrement ; le moteur, lui, ne s'en sert jamais.
export const weightFactor = decor => (compressOf(decor) && decor.compressRatio > 0 ? Math.max(0.02, Math.min(1, decor.compressRatio)) : 1);

// Le niveau de compression du `decor` : 'light', 'medium', 'strong', ou '' (aucune). Le `decor` réunit tout ce que la ligne finale ajoute ou change à la
// fabrication.
export const compressOf = decor => (decor && COMPRESS_LEVELS.includes(decor.compress) ? decor.compress : '');

// Ce qui s'écrit vraiment : ce qui est allumé et dit quelque chose. Deux `decor` qui s'écrivent pareil ont la même clé ; sans rien à écrire, la clé est vide.
export function keyOf(decor) {
  if (isEmpty(decor)) return '';
  const { numbers, header, footer, watermark, info } = decor;
  return JSON.stringify([
    numbers.on ? [numbers.pos, numbers.format, numbers.start, numbers.skip] : null,
    frameOn(header) ? [header.left, header.center, header.right, header.skipFirst] : null,
    frameOn(footer) ? [footer.left, footer.center, footer.right, footer.skipFirst] : null,
    watermark.on && watermark.text.trim() ? [watermark.text, watermark.opacity, watermark.angle] : null,
    [info.title, info.author, info.subject, info.keywords].map(value => value.trim()),
    ...(compressOf(decor) ? [compressOf(decor)] : []),
  ]);
}

// Les repères que le moteur écrit (message `build` et `preview`, atelier/moteur.js) : { items: [{ text, h, v, size, gray, from, first, row }], watermark },
// ou null quand il n'y en a pas.
//   h : 'l' | 'c' | 'r', v : 't' | 'b' ; `from` : l'indice (depuis 0) de la première page qui le porte, `first` : le numéro qu'elle porte (`{n}`), `row` : la
//   ligne d'écriture (0 : au bord ; 1 : une ligne plus loin du bord, quand un en-tête ou un pied occupe déjà la place).
export function marksOf(decor) {
  if (!hasMarks(decor)) return null;
  const items = [];
  const taken = new Set();
  const frame = (part, v) => {
    if (!frameOn(part)) return;
    for (const [side, h] of [['left', 'l'], ['center', 'c'], ['right', 'r']]) {
      if (!part[side].trim()) continue;
      taken.add(`${v}${h}`);
      items.push({ text: part[side], h, v, size: FRAME_SIZE, gray: INK, from: part.skipFirst ? 1 : 0, first: part.skipFirst ? 2 : 1, row: 0 });
    }
  };
  frame(decor.header, 't');
  frame(decor.footer, 'b');
  const { numbers } = decor;
  if (numbers.on) {
    const v = numbers.pos[0];
    const h = numbers.pos[1] === 'c' ? 'c' : numbers.pos[1];
    items.push({ text: numbers.format, h, v, size: NUMBER_SIZE, gray: INK, from: numbers.skip, first: numbers.start, row: taken.has(`${v}${h}`) ? 1 : 0 });
  }
  const mark = decor.watermark;
  const watermark = mark.on && mark.text.trim() ? { text: mark.text.trim(), size: mark.angle ? 80 : 64, opacity: mark.opacity, angle: mark.angle,
    gray: MARK_GRAY } : null;
  return { items, watermark };
}

// Ce que la ligne ajoute au PDF, dans l'ordre où la fenêtre les montre : de quoi dire « Repères : numéros de page, filigrane » sur la ligne.
export function partsOf(decor) {
  if (!decor) return [];
  return [['numbers', decor.numbers.on], ['header', frameOn(decor.header)], ['footer', frameOn(decor.footer)],
    ['watermark', decor.watermark.on && decor.watermark.text.trim() !== ''], ['info', hasInfo(decor)], ['compress', Boolean(compressOf(decor))]]
    .filter(([, on]) => on).map(([key]) => key);
}

// Les informations du PDF (`meta` du message `build`) : seulement ce que la personne a écrit. Le titre prend `fallbackTitle` (le nom du fichier) quand il est
// vide.
export function metaOf(decor, fallbackTitle = '') {
  const info = decor ? decor.info : {};
  const pick = key => (info[key] || '').trim();
  const meta = { title: pick('title') || fallbackTitle };
  for (const key of ['author', 'subject', 'keywords']) if (pick(key)) meta[key] = pick(key);
  return meta;
}

// Les mots entre accolades que le moteur remplace dans les repères (`{date}`, `{title}` ; `{n}` et `{total}` viennent de la page) : { date, title }. `title` :
// le titre du PDF (sinon le nom du fichier), `locale` : la langue de la date, `now` : l'instant (un essai le fixe).
export function tokensOf(decor, { title = '', locale = 'fr', now = new Date() } = {}) {
  let date = '';
  try { date = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(now); }
    catch (error) { date = now.toISOString().slice(0, 10); }
  return { date, title: metaOf(decor, title).title };
}

// ---------- ce que la police du PDF sait écrire ----------

// Le jeu de caractères des polices de base du PDF (Windows-1252, « WinAnsi ») : ce qu'elles ne savent pas écrire devient « ? » dans le PDF, et la fenêtre le
// dit avant (jamais une surprise à l'ouverture du PDF).
const CP1252_EXTRA = new Set([0x20ac, 0x201a, 0x0192, 0x201e, 0x2026, 0x2020, 0x2021, 0x02c6, 0x2030, 0x0160, 0x2039, 0x0152, 0x017d, 0x2018, 0x2019, 0x201c,
  0x201d,
  0x2022, 0x2013, 0x2014, 0x02dc, 0x2122, 0x0161, 0x203a, 0x0153, 0x017e, 0x0178]);
const writable = code => (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || CP1252_EXTRA.has(code);

// Les caractères du texte que le PDF ne saura pas écrire, sans doublon (les mots à accolades, `{n}`, sont du texte ordinaire).
export function unsupported(text) {
  return [...new Set(Array.from(String(text || '')).filter(ch => !writable(ch.codePointAt(0))))];
}

// Les repères du `decor` qui contiennent un caractère que le PDF n'écrira pas : la liste, pour la phrase d'avertissement.
export function unsupportedIn(decor) {
  if (!decor) return [];
  const { numbers, header, footer, watermark } = decor;
  const texts = [...(decor.numbers.on ? [numbers.format] : []), ...(frameOn(header) ? [header.left, header.center, header.right] : []),
    ...(frameOn(footer) ? [footer.left, footer.center, footer.right] : []), ...(watermark.on ? [watermark.text] : []),
    ...Object.values(decor.info)];
  return [...new Set(texts.flatMap(unsupported))];
}
