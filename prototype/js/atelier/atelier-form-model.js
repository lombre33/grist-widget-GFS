// Remplir un formulaire PDF dans l'atelier (lot 4c, demande du porteur : « formulaire » parmi les modifications du lot 4). Du code sans écran : ce que la
// personne remplit est une entrée de `page.edits` (la même liste que les ajouts du lot 4a, js/atelier/atelier-edits.js), de genre « field » :
//   { k: 'field', id, name, value }
// `name` est le nom complet du champ dans le PDF (avec ses points), `value` le texte tapé, le choix de la liste, le bouton radio choisi (son nom d'export), ou
// vrai/faux pour une case. Une entrée par champ et par page ; remettre le champ comme le PDF le donnait retire l'entrée (rien n'est écrit pour rien). Le moteur
// (atelier/forms.js) lit les champs de la page, et à l'enregistrement remplit puis aplatit le PDF d'origine, relu à part : le PDF d'origine ne change jamais.
// Les listes ne sont jamais changées sur place : les points de retour du plan les partagent.

import { FIELD, MAX_FIELD_NAME, MAX_FIELD_VALUE } from './atelier-edits.js';
import { isRetext } from './atelier-retext-model.js';

export const KINDS = Object.freeze(['text', 'check', 'radio', 'choice', 'signature']);
// Pourquoi un champ ne se remplit pas ici : le texte d'une phrase de la fenêtre pour chacun (`at.fm.why.*`).
export const LOCKS = Object.freeze(['readonly', 'signature', 'multiselect']);
const ROW = 4; // des champs dont le haut est à moins de ce nombre de points l'un de l'autre sont sur la même ligne

export const isField = edit => Boolean(edit) && edit.k === FIELD;
export const fieldsOf = edits => (edits || []).filter(isField);
export const entryOf = (edits, name) => fieldsOf(edits).find(edit => edit.name === name) || null;

// Ce que « Modifier la page » ne voit pas et recolle telle quelle : les retouches du texte déjà écrit et les champs remplis.
export const keptOf = edits => (edits || []).filter(edit => isRetext(edit) || isField(edit));

// Une identifiant court et stable pour le champ `name` (un nom peut avoir 200 caractères ; un identifiant en a 24 au plus).
function idOf(name) {
  let hash = 5381;
  for (let i = 0; i < name.length; i++) hash = ((hash * 33) ^ name.charCodeAt(i)) >>> 0;
  return `f${hash.toString(36)}${name.length.toString(36)}`;
}

// La valeur d'origine du champ, telle que le PDF la donne (une case : vrai/faux ; le reste : un texte).
export const originalOf = field => (field.kind === 'check' ? field.value === true : String(field.value || ''));

// La valeur que la personne voit : la sienne (l'entrée), sinon celle du PDF.
export function shown(edits, field) {
  const entry = entryOf(edits, field.name);
  return entry ? entry.value : originalOf(field);
}

const normal = (field, value) => (field.kind === 'check' ? value === true : String(value === undefined || value === null ? '' : value).slice(0,
  MAX_FIELD_VALUE));

// La liste après que la personne a rempli `field` (un champ rendu par le moteur) avec `value` : l'entrée du champ remplacée (à sa place), ajoutée à la fin, ou
// retirée quand le champ redevient ce que le PDF donnait. Un champ verrouillé ne se remplit pas : la même liste.
export function filled(edits, field, value) {
  if (!field || field.lock || typeof field.name !== 'string' || !field.name || field.name.length > MAX_FIELD_NAME) return edits;
  const next = normal(field, value);
  const before = entryOf(edits, field.name);
  if (next === originalOf(field)) return before ? edits.filter(edit => edit !== before) : edits;
  const entry = { k: FIELD, id: before ? before.id : idOf(field.name), name: field.name, value: next };
  if (!before) return [...edits, entry];
  return before.value === next ? edits : edits.map(edit => (edit === before ? entry : edit));
}

// Les lettres que la police d'écriture des champs (Helvetica, jeu de caractères Windows) sait tracer : le latin de base et accentué, et quelques signes (€ œ ’
// « » …). Les autres deviendraient « ? » dans le PDF : la fenêtre le dit pendant qu'on tape (le retour à la ligne et la tabulation ne sont pas des lettres).
const EXTRA = '€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ';
const writable = char => {
  const code = char.codePointAt(0);
  return (code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff) || EXTRA.includes(char) || code === 10 || code === 13 || code === 9;
};
export const unwritable = text => Array.from(String(text || '')).some(char => !writable(char));

// Le nombre de pages dont un champ est rempli (la fenêtre d'enregistrement le dit : le formulaire rempli est aplati).
export const filledPages = pages => (pages || []).filter(page => page && fieldsOf(page.edits).length > 0).length;

// Le nombre de champs remplis dans ces pages (la fenêtre d'enregistrement le dit).
export const filledFields = pages => (pages || []).reduce((sum, page) => sum + (page ? fieldsOf(page.edits).length : 0), 0);

const finite = value => typeof value === 'number' && Number.isFinite(value);
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

const shapeOk = raw => [raw.x, raw.y, raw.w, raw.h].every(finite) && raw.w >= 1 && raw.h >= 1;
const maxOf = value => (finite(value) && value > 0 ? Math.floor(value) : 0);
const sizeOf = value => (finite(value) && value > 0 && value <= 72 ? value : 0);
const optionsOf = list => (Array.isArray(list) ? list.slice(0, 200).filter(one => one && typeof one.value === 'string')
  .map(one => ({ value: one.value.slice(0, MAX_FIELD_NAME), label: text(one.label, MAX_FIELD_NAME) || one.value.slice(0, MAX_FIELD_NAME) })) : []);

// Un champ rendu par le moteur, contrôlé : ses nombres, son genre, ses choix ; null quand il n'est pas valable.
function readField(raw) {
  if (!raw || typeof raw !== 'object' || !KINDS.includes(raw.kind) || typeof raw.name !== 'string' || !raw.name || raw.name.length > MAX_FIELD_NAME ||
    !shapeOk(raw)) return null;
  return { name: raw.name, kind: raw.kind, x: raw.x, y: raw.y, w: raw.w, h: raw.h,
    value: raw.kind === 'check' ? raw.value === true : text(raw.value, MAX_FIELD_VALUE),
    option: text(raw.option, MAX_FIELD_NAME), options: optionsOf(raw.options), combo: raw.combo === true, multi: raw.multi === true, max: maxOf(raw.max),
    secret: raw.secret === true, size: sizeOf(raw.size), lock: LOCKS.includes(raw.lock) ? raw.lock : '' };
}

// Les champs d'une page, contrôlés et rangés dans l'ordre de lecture (de haut en bas, de gauche à droite) : le clavier (Tab) les parcourt dans cet ordre. Rend
// { w, h, fields }, ou null quand la lecture n'est pas celle d'une page.
export function readFields(raw) {
  if (!raw || typeof raw !== 'object' || !finite(raw.w) || !finite(raw.h) || raw.w <= 0 || raw.h <= 0 || !Array.isArray(raw.fields)) return null;
  const list = raw.fields.map(readField).filter(Boolean).sort((a, b) => a.y - b.y || a.x - b.x);
  const rows = [];
  for (const field of list) {
    const row = rows[rows.length - 1];
    if (row && field.y - row.top <= ROW) row.fields.push(field); else rows.push({ top: field.y, fields: [field] });
  }
  return { w: raw.w, h: raw.h, fields: rows.flatMap(row => row.fields.sort((a, b) => a.x - b.x)) };
}
