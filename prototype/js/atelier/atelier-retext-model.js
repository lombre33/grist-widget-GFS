// Modifier le texte DÉJÀ écrit d'une page de l'atelier PDF (lot 4d, demande du porteur du 08/12 : « la killer feature, ce sera de pouvoir modifier le contenu
// déjà présent »). Du code sans écran : la retouche d'une ligne est une entrée de `page.edits` (la même liste que les ajouts du lot 4a,
// js/atelier/atelier-edits.js), de genre « retext » :
//   { k: 'retext', id, key, was, now, align }
// `key` désigne la ligne (sa place dans le PDF, que le moteur donne : atelier/retext-lines.js), `was` son texte d'origine (le moteur refuse la retouche si la
// ligne n'est plus celle-là), `now` le texte tapé, `align` ('left', 'center' ou 'right') ce qui reste en place quand la ligne s'allonge ou se raccourcit
// (centré et à droite : une ligne qui tient dans une seule opération du PDF seulement). Une retouche dont le texte est redevenu celui d'origine disparaît (rien
// n'est écrit pour rien). Les listes ne sont jamais changées sur place : les points de retour du plan les partagent.
//
// Lot 4d-2 : la même entrée peut aussi retoucher un PARAGRAPHE (les lignes qu'un texte a retournées à la ligne tout seul, atelier/retext-para.js) : sa `key`
// est 'p/' + celle de sa première ligne, `was` son texte d'une pièce, `now` le texte tapé (un retour à la ligne tapé coupe le paragraphe), `align` toujours
// 'left'. Le moteur recoupe le texte à la largeur d'origine. Une retouche de ligne et une de paragraphe ne touchent jamais les mêmes lignes : retouché en
// entier, un paragraphe absorbe les retouches de ses lignes (le texte montré les contenait déjà), et ses lignes ne se retouchent plus une à une (grisées) tant
// que le paragraphe n'est pas remis comme il était.
//
// Lot 4d-4 (demande du porteur du 15/12 : « je peux drag and drop les champs de texte où je veux sur le pdf ») : la même entrée porte aussi `dx` et `dy` quand
// le texte est DÉPLACÉ (des points dans la page telle qu'on la voit : vers la droite, vers le bas, depuis sa place d'origine ; absents quand il n'a pas bougé).
// Le moteur retire alors les lettres de l'ancienne place et redessine le texte plus loin ; un texte déplacé garde sa retouche même quand son texte est celui
// d'origine, et la retouche ne disparaît que lorsqu'il est revenu à sa place, en son texte, aligné à gauche.

import { RETEXT, MAX_EDITS, MAX_TEXT, MAX_MOVE } from './atelier-edits.js';

export const ALIGNS = Object.freeze(['left', 'center', 'right']);

// Pourquoi une ligne ne se réécrit pas (atelier/retext-lines.js) : le texte d'une phrase de la fenêtre pour chacune ; 'empty' n'est pas montrée (une ligne de
// blancs n'est pas du texte) ; 'para' : la ligne fait partie d'un paragraphe réécrit en entier (js/atelier/atelier-retext-session.js).
export const REASONS = Object.freeze(['invisible', 'type3', 'vertical', 'codes', 'overlap', 'angle', 'para']);

export const isRetext = edit => Boolean(edit) && edit.k === RETEXT;
export const retextsOf = edits => (edits || []).filter(isRetext);
export const othersOf = edits => (edits || []).filter(edit => !isRetext(edit));
export const entryOf = (edits, key) => retextsOf(edits).find(edit => edit.key === key) || null;

// Les deux moitiés d'une page se recollent : les retouches du texte d'abord (le moteur les fait avant les ajouts), puis les ajouts.
export const joined = (retexts, others) => [...retexts, ...others];

// Le texte tapé tient sur une ligne : un retour à la ligne ou une tabulation devient une espace (comme le moteur, atelier/retext-write.js).
export const oneLine = text => String(text).replace(/[\r\n\t]+/g, ' ').slice(0, MAX_TEXT);

// Le texte tapé pour un paragraphe : les retours à la ligne tapés restent (ils coupent le paragraphe), la tabulation devient une espace.
export const paragraphText = text => String(text).replace(/\r\n?/g, '\n').replace(/[\t\f\v]+/g, ' ').slice(0, MAX_TEXT);

const same = (a, b) => a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim();
const block = text => text.split('\n').map(row => row.replace(/ +/g, ' ').trim()).join('\n').trim();
const sameBlock = (a, b) => block(a) === block(b);

export const isPara = unit => Boolean(unit) && unit.para === true;

// Le déplacement d'une retouche { dx, dy } (des points, vers la droite et vers le bas) ; 0 et 0 quand le texte n'est pas déplacé.
const round = value => Math.round(value * 100) / 100;
export const offsetOf = entry => ({ dx: entry && entry.dx ? entry.dx : 0, dy: entry && entry.dy ? entry.dy : 0 });
export const isMoved = entry => Boolean(entry) && Boolean(entry.dx || entry.dy);
const sameOffset = (a, b) => offsetOf(a).dx === offsetOf(b).dx && offsetOf(a).dy === offsetOf(b).dy;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

// Le déplacement `move` ramené dans la page `page` ({ w, h }, des points) : le texte (sa boîte d'origine `home`) ne sort pas de la page ; une boîte plus large
// que la page reste calée à gauche (ou en haut).
export function keptInside(home, page, move) {
  const room = (at, size, extent) => [-at, Math.max(-at, size - extent - at)];
  const [left, right] = room(home.x, page.w, home.w);
  const [top, bottom] = room(home.y, page.h, home.h);
  return { dx: round(clamp(move.dx, Math.max(-MAX_MOVE, left), Math.min(MAX_MOVE, right))),
    dy: round(clamp(move.dy, Math.max(-MAX_MOVE, top), Math.min(MAX_MOVE, bottom))) };
}

// Le texte montré à sa place du moment : sa boîte suit le déplacement de sa retouche (`home` garde la boîte d'origine, `moved` dit qu'elle a glissé).
export function placedAt(unit, entry) {
  if (!isMoved(entry) || !unit.box) return unit;
  const { dx, dy } = offsetOf(entry);
  return { ...unit, home: unit.box, box: { ...unit.box, x: unit.box.x + dx, y: unit.box.y + dy }, moved: true };
}

// Les clés des retouches qui touchent les mêmes lignes que `unit` (une ligne ou un paragraphe de la page) : pour un paragraphe, celles de ses lignes ; pour une
// ligne, celles des paragraphes qui la contiennent. `paras` : les paragraphes de la page.
export const rivalsOf = (unit, paras) => (isPara(unit) ? unit.lineKeys : (paras || []).filter(para => para.lineKeys.includes(unit.key)).map(para => para.key));

// La retouche d'une ligne ou d'un paragraphe : l'entrée de `page.edits`.
function entryFor(unit, text, align, move) {
  const entry = { k: RETEXT, id: `r:${unit.key}`.slice(0, 24), key: unit.key, was: unit.text, now: text, align };
  return move.dx || move.dy ? { ...entry, dx: move.dx, dy: move.dy } : entry;
}

// Ce que la personne a tapé pour `unit` : le texte (une ligne : sur une ligne ; un paragraphe : retours à la ligne gardés), l'alignement retenu (celui demandé,
// sinon celui de la retouche d'avant ; un paragraphe reste à gauche) et si le texte est celui d'origine.
function typed(unit, now, align, before) {
  const para = isPara(unit);
  const text = para ? paragraphText(now) : oneLine(now);
  return { text, kept: para ? 'left' : (align || (before ? before.align : 'left')), original: para ? sameBlock(text, unit.text) : same(text, unit.text) };
}

// La retouche `before` change-t-elle en `entry` ? Sinon la même liste ; avec des rivales effacées, la retouche passe à la fin.
function replaced(edits, others, before, entry, rivalled) {
  const unchanged = before.now === entry.now && before.align === entry.align && before.was === entry.was && sameOffset(before, entry) && !rivalled;
  if (unchanged) return edits;
  return rivalled ? [...others, entry] : (edits || []).map(edit => (edit === before ? entry : edit));
}

// La liste `edits` avec la ligne ou le paragraphe `unit` ({ key, text, para? }) réécrit en `now` et aligné en `align` ; rend la nouvelle liste, ou `edits`
// telle quelle quand rien ne change (ou que la page porte déjà trop de modifications). `rivals` : les clés des retouches qui touchent les mêmes lignes
// (`rivalsOf`) : elles s'effacent. `offset` : { dx, dy } quand le texte est déplacé (celui de la retouche d'avant sinon, une retouche garde sa place en
//   changeant de texte).
export function rewritten(edits, unit, now, align = null, rivals = [], offset = null) {
  const before = entryOf(edits, unit.key);
  const { text, kept, original } = typed(unit, now, align, before);
  if (!ALIGNS.includes(kept)) return edits;
  const move = offset ? { dx: round(offset.dx), dy: round(offset.dy) } : offsetOf(before);
  const rival = edit => isRetext(edit) && rivals.includes(edit.key);
  const rivalled = (edits || []).some(rival);
  const others = (edits || []).filter(edit => !(isRetext(edit) && edit.key === unit.key) && !rival(edit));
  if (original && kept === 'left' && !move.dx && !move.dy) return before || rivalled ? others : edits;
  const entry = entryFor(unit, text, kept, move);
  if (!before) return others.length >= MAX_EDITS ? edits : [...others, entry];
  return replaced(edits, others, before, entry, rivalled);
}

// La ligne (ou le paragraphe) remise comme dans le PDF d'origine, avec les retouches de `rivals`.
export function reverted(edits, key, rivals = []) {
  const gone = edit => isRetext(edit) && (edit.key === key || rivals.includes(edit.key));
  return (edits || []).some(gone) ? (edits || []).filter(edit => !gone(edit)) : edits;
}

// Le texte à montrer pour une ligne ou un paragraphe : celui tapé ; sinon, pour un paragraphe dont des lignes sont retouchées, ses lignes bout à bout telles
// qu'elles sont retouchées ; sinon celui d'origine. `lineText(clé)` : le texte d'origine d'une ligne de la page.
export function shownText(edits, unit, lineText = () => '') {
  const entry = entryOf(edits, unit.key);
  if (entry) return entry.now;
  if (!isPara(unit) || !unit.lineKeys.some(key => entryOf(edits, key))) return unit.text;
  return unit.lineKeys.map(key => { const own = entryOf(edits, key); return (own ? own.now : lineText(key)).trim(); }).join(' ');
}

// La ligne ou le paragraphe est-il retouché (par sa propre retouche, ou, pour un paragraphe, par celle d'une de ses lignes) ?
export const touched = (edits, unit) => entryOf(edits, unit.key) !== null || (isPara(unit) && unit.lineKeys.some(key => entryOf(edits, key) !== null));

// Ce que le moteur a dit d'une retouche (le rapport de l'aperçu, atelier/retext-write.js) : { status, reason, warns } ou null quand il n'en a rien dit.
export const reportOf = (report, key) => (report || []).find(item => item.key === key) || null;

// Les lignes qu'on peut montrer : toutes, sauf celles qui ne contiennent que des blancs.
export const listable = lines => (lines || []).filter(line => line.reason !== 'empty');

// Le nombre de lignes réécrites d'une page.
export const changedCount = edits => retextsOf(edits).length;
