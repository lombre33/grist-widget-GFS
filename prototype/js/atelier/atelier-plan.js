// Le plan de l'atelier PDF (demande du porteur du 08/12) : pendant le travail, GFS ne garde qu'un plan, jamais de PDF intermédiaire. Le plan est une liste de
// lignes (un PDF ouvert, ou une ligne vierge) ; chaque ligne est la liste de ses pages (un numéro de page d'un PDF source, une rotation en plus de la sienne,
// ou une page vierge). Une ligne est « le document final » : c'est elle qu'on enregistre. Le PDF ne se fabrique qu'à l'enregistrement
// (js/atelier/atelier-frame.js, `build`).
//
// Ce module est du code sans écran ni réseau (essayé sous Node). Les gestes changent le plan sur place et rendent ce que l'écran doit savoir ; `commit` pose un
// point de retour (annuler, rétablir, et les versions que « Tout conserver » garde). Une page copiée d'une ligne à l'autre est une page neuve (un autre
// `uid`) : la ligne d'origine reste intacte.

import { keyOf as decorKey } from './atelier-marks.js';
import { editsKey } from './atelier-edits.js';

export const ROTATIONS = Object.freeze([0, 90, 180, 270]);
export const A4 = Object.freeze([595.28, 841.89]); // la taille d'une page vierge quand aucun voisin n'en donne une, en points
export const BLANK_BYTES = 1024; // ce que pèse à peu près une page vierge, pour l'estimation du poids

const turned = (rot, delta) => ((((rot + delta) % 360) + 360) % 360);
const clonePage = page => ({ ...page });
const cloneLine = line => ({ ...line, pages: line.pages.map(clonePage) });
const snapshotOf = (work, label) => ({ lines: work.lines.map(cloneLine), finalId: work.finalId, label });

// Un plan vide : aucune ligne, le point de départ de l'historique.
export function newWork() {
  const work = { lines: [], finalId: null, sources: {}, seq: 0, history: [], at: -1 };
  commit(work, null);
  return work;
}

const nextId = (work, prefix) => `${prefix}${++work.seq}`;

// Un point de retour : l'état d'ici (les lignes et la ligne finale) avec ce que le geste a fait (`label` : { key, vars } d'un texte de js/i18n/i18n-atelier.js,
// ou null pour le point de départ). Ce qu'on avait défait par « Annuler » n'est plus rétablissable.
export function commit(work, label) {
  work.history.splice(work.at + 1);
  work.history.push(snapshotOf(work, label));
  work.at = work.history.length - 1;
}

// Remplace le dernier point de retour par l'état d'ici (même texte) : une suite de réglages d'une même fenêtre ne fait qu'un geste à annuler.
export function amend(work) {
  work.history[work.at] = snapshotOf(work, work.history[work.at].label);
}

const restoreAt = (work, at) => {
  const point = work.history[at];
  work.at = at;
  work.lines = point.lines.map(cloneLine);
  work.finalId = point.finalId;
};

export const canUndo = work => work.at > 0;
export const canRedo = work => work.at < work.history.length - 1;

// Défait le dernier geste. Rend son label, ou null quand il n'y a rien à défaire.
export function undo(work) {
  if (!canUndo(work)) return null;
  const { label } = work.history[work.at];
  restoreAt(work, work.at - 1);
  return label;
}

// Refait le geste défait. Rend son label, ou null.
export function redo(work) {
  if (!canRedo(work)) return null;
  restoreAt(work, work.at + 1);
  return work.history[work.at].label;
}

// ---------- les sources et les lignes ----------

// Un numéro de source réservé avant la lecture du PDF : le moteur le connaît sous ce numéro (js/atelier/atelier-frame.js, `open`), et `addSource` le reprend
// (`info.id`) quand la lecture a réussi ; une lecture qui échoue laisse un numéro inutilisé, sans conséquence.
export const reserveSource = work => ++work.seq;

// Un PDF que le moteur a lu : { name, pages, w, h, size, origin } (`origin` : { kind: 'kept', id } pour un PDF que GFS garde, { kind: 'computer' } sinon). Rend
// son numéro.
export function addSource(work, info) {
  const id = info.id || ++work.seq;
  work.sources[id] = { id, name: info.name, pages: info.pages, w: info.w, h: info.h, size: info.size || 0, origin: info.origin || { kind: 'computer' } };
  return id;
}

const pagesOfSource = (work, src) => Array.from({ length: work.sources[src].pages }, (unused, i) => ({ uid: nextId(work, 'p'), src, i, rot: 0 }));

// Une ligne de plus pour un PDF ouvert : toutes ses pages, dans l'ordre. La première ligne ajoutée devient le document final, et une ligne ajoutée à la demande
// de la personne (`final`) aussi. Rend la ligne.
export function addFileLine(work, src, { final = false } = {}) {
  const line = { id: nextId(work, 'l'), kind: 'file', src, name: work.sources[src].name, pages: pagesOfSource(work, src) };
  work.lines.push(line);
  if (final || work.finalId === null) work.finalId = line.id;
  return line;
}

// Une page de ce PDF (`src`) est-elle encore quelque part dans le plan ? Un PDF dont on a retiré toutes les pages, ou dont la ligne a été retirée, reste une
// source du plan (le brouillon le garde) mais ne se voit plus.
export const showsSource = (work, src) => work.lines.some(line => line.pages.some(page => page.src === src));

// Un PDF déjà lu que la personne redemande (depuis l'explorateur) et dont plus aucune page n'est dans le plan : il revient avec toutes ses pages, dans la ligne
// que ses pages ont quittée (une ligne de ce PDF, vidée) ou, à défaut, dans une ligne de plus. Il devient le document final quand celui-ci n'a plus de page.
// Rend la ligne.
export function reopenSource(work, src) {
  const current = lineOf(work, work.finalId);
  const final = !current || !current.pages.length;
  const emptied = work.lines.find(line => line.kind === 'file' && line.src === src && !line.pages.length);
  if (!emptied) return addFileLine(work, src, { final });
  emptied.pages = pagesOfSource(work, src);
  if (final) work.finalId = emptied.id;
  return emptied;
}

// Une ligne vierge, sans page, pour y déposer les pages voulues. Rend la ligne.
export function addBlankLine(work, name, { final = false } = {}) {
  const line = { id: nextId(work, 'l'), kind: 'blank', src: null, name, pages: [] };
  work.lines.push(line);
  if (final || work.finalId === null) work.finalId = line.id;
  return line;
}

// Une ligne qui assemble des PDF déjà ouverts (`srcs`, dans l'ordre : toutes les pages du premier, puis du deuxième…), sous le nom `name`. C'est une ligne sans
// original (comme « Nouveau PDF » où l'on dépose des PDF) : l'enregistrer écrit un PDF neuf, jamais par-dessus l'un des PDF assemblés. Rend la ligne.
export function addMergedLine(work, name, srcs, { final = false } = {}) {
  const line = addBlankLine(work, name, { final });
  for (const src of srcs) insertSource(work, line.id, src, line.pages.length);
  return line;
}

export const lineOf = (work, id) => work.lines.find(line => line.id === id) || null;

// Choisit la ligne qui devient le document final. Rend false quand elle n'existe pas.
export function setFinal(work, id) {
  if (!lineOf(work, id)) return false;
  work.finalId = id;
  return true;
}

// Retire une ligne (le PDF d'origine n'est pas touché). La ligne finale retirée laisse la place à la première qui reste.
export function removeLine(work, id) {
  const at = work.lines.findIndex(line => line.id === id);
  if (at < 0) return false;
  work.lines.splice(at, 1);
  if (work.finalId === id) work.finalId = work.lines.length ? work.lines[0].id : null;
  return true;
}

// Retire du plan des PDF qu'on ne sait plus lire (un brouillon dont le navigateur a perdu les octets) : leurs lignes et leurs pages, aussi dans les points de
// retour (annuler ne ramène pas ce qu'on ne peut plus ouvrir). Rend les noms retirés.
export function dropSources(work, ids) {
  const gone = new Set(ids.map(Number));
  const names = [...gone].map(id => (work.sources[id] ? work.sources[id].name : '')).filter(Boolean);
  const clean = holder => {
    holder.lines = holder.lines.filter(line => !(line.kind === 'file' && gone.has(line.src)))
      .map(line => ({ ...line, pages: line.pages.filter(page => !gone.has(page.src)) }));
    if (!holder.lines.some(line => line.id === holder.finalId)) holder.finalId = holder.lines.length ? holder.lines[0].id : null;
  };
  if (gone.size) [work, ...work.history].forEach(clean);
  gone.forEach(id => { delete work.sources[id]; });
  return names;
}

// Pose les repères et les informations d'une ligne (js/atelier/atelier-marks.js : numéros, en-tête, pied, filigrane, informations du PDF). Un `decor` est
// remplacé, jamais changé sur place : les points de retour le partagent. Rend faux quand la ligne n'existe pas ou que rien ne change (même un texte tapé dans
// une section éteinte est gardé : il compte comme un changement du `decor`, même si le PDF n'en change pas).
export function setDecor(work, id, decor) {
  const line = lineOf(work, id);
  if (!line || JSON.stringify(line.decor || null) === JSON.stringify(decor)) return false;
  line.decor = decor;
  return true;
}

// Pose ce que la personne a ajouté sur une page (js/atelier/atelier-edits.js : texte, formes, surlignage). La liste est remplacée, jamais changée sur place :
// les points de retour la partagent. Rend faux quand la page n'existe pas ou que rien ne change.
export function setEdits(work, lineId, uid, edits) {
  const line = lineOf(work, lineId);
  const page = line && line.pages.find(each => each.uid === uid);
  if (!page || JSON.stringify(page.edits || []) === JSON.stringify(edits)) return false;
  if (edits.length) page.edits = edits; else delete page.edits;
  return true;
}

export function renameLine(work, id, name) {
  const line = lineOf(work, id);
  if (!line) return false;
  line.name = name;
  return true;
}

// ---------- les gestes sur les pages ----------

const wanted = (line, uids) => new Set(uids.filter(uid => line.pages.some(page => page.uid === uid)));

// Retire des pages d'une ligne : elles sortent de la grille, rien ne reste d'elles (« Annuler » les rend). Rend le nombre de pages retirées.
export function removePages(work, lineId, uids) {
  const line = lineOf(work, lineId);
  if (!line) return 0;
  const set = wanted(line, uids);
  line.pages = line.pages.filter(page => !set.has(page.uid));
  return set.size;
}

// Tourne des pages de `delta` degrés (90 ou -90). Rend le nombre de pages tournées.
export function rotatePages(work, lineId, uids, delta) {
  const line = lineOf(work, lineId);
  if (!line) return 0;
  const set = wanted(line, uids);
  for (const page of line.pages) if (set.has(page.uid)) page.rot = turned(page.rot, delta);
  return set.size;
}

// Déplace des pages dans leur ligne : `to` est l'intervalle où elles arrivent, compté dans la ligne d'avant le geste (0 : avant la première, n : après la
// dernière). Les pages déplacées gardent leur ordre entre elles. Rend le nombre de pages déplacées (0 quand rien ne bouge).
export function movePages(work, lineId, uids, to) {
  const line = lineOf(work, lineId);
  if (!line) return 0;
  const set = wanted(line, uids);
  const moved = line.pages.filter(page => set.has(page.uid));
  const before = line.pages.slice(0, to).filter(page => set.has(page.uid)).length;
  const rest = line.pages.filter(page => !set.has(page.uid));
  const at = Math.max(0, Math.min(rest.length, to - before));
  const next = [...rest.slice(0, at), ...moved, ...rest.slice(at)];
  const same = next.every((page, i) => page === line.pages[i]);
  if (same) return 0;
  line.pages = next;
  return moved.length;
}

// Copie des pages d'une ligne dans une autre (ou la même) à l'intervalle `to` : des pages neuves, la ligne d'origine reste intacte. Rend les `uid` des pages
// posées.
export function copyPages(work, fromId, uids, toId, to) {
  const from = lineOf(work, fromId);
  const into = lineOf(work, toId);
  if (!from || !into) return [];
  const set = wanted(from, uids);
  const made = from.pages.filter(page => set.has(page.uid)).map(page => ({ ...page, uid: nextId(work, 'p') }));
  const at = Math.max(0, Math.min(into.pages.length, to));
  into.pages.splice(at, 0, ...made);
  return made.map(page => page.uid);
}

// Pose toutes les pages d'un PDF ouvert dans une ligne, à l'intervalle `at` (un PDF déposé dans la fenêtre, avant la première page, entre deux, ou à la fin).
// Rend les `uid` des pages posées.
export function insertSource(work, lineId, src, at) {
  const line = lineOf(work, lineId);
  if (!line || !work.sources[src]) return [];
  const made = pagesOfSource(work, src);
  line.pages.splice(Math.max(0, Math.min(line.pages.length, at)), 0, ...made);
  return made.map(page => page.uid);
}

// Dédouble des pages : chaque copie se pose juste après la dernière page choisie. Rend les `uid` des copies.
export function duplicatePages(work, lineId, uids) {
  const line = lineOf(work, lineId);
  if (!line) return [];
  const set = wanted(line, uids);
  const last = line.pages.reduce((at, page, i) => (set.has(page.uid) ? i : at), -1);
  return last < 0 ? [] : copyPages(work, lineId, [...set], lineId, last + 1);
}

// La taille d'une page vierge posée à l'intervalle `at` : celle d'une page voisine, sinon un A4.
function blankSizeAt(work, line, at) {
  const near = line.pages[Math.min(at, line.pages.length) - 1] || line.pages[at] || null;
  const source = near && near.src ? work.sources[near.src] : null;
  if (near && near.blank) return [near.w, near.h];
  return source ? [source.w, source.h] : [...A4];
}

// Pose une page vierge à l'intervalle `at`. Rend son `uid`, ou null.
export function insertBlank(work, lineId, at) {
  const line = lineOf(work, lineId);
  if (!line) return null;
  const [w, h] = blankSizeAt(work, line, at);
  const page = { uid: nextId(work, 'p'), src: null, i: 0, rot: 0, blank: true, w, h };
  line.pages.splice(Math.max(0, Math.min(line.pages.length, at)), 0, page);
  return page.uid;
}

// Inverse l'ordre de la ligne. Rend le nombre de pages.
export function reversePages(work, lineId) {
  const line = lineOf(work, lineId);
  if (!line) return 0;
  line.pages.reverse();
  return line.pages.length;
}

// ---------- ce que l'enregistrement demande ----------

// La signature d'une liste de pages : deux listes qui donnent le même PDF ont la même signature.
export const signatureOf = pages =>
  pages.map(page =>
  `${page.blank ? `b${page.w}x${page.h}:${page.rot}` : `${page.src}.${page.i}:${page.rot}`}${editsKey(page.edits) ? `+${editsKey(page.edits)}` : ''}`).join(
  '|');

// La signature d'une ligne : ses pages et ce que ses repères écrivent (deux lignes qui donnent le même PDF ont la même).
export const lineSignature = line => `${signatureOf(line.pages)}${decorKey(line.decor) ? `#${decorKey(line.decor)}` : ''}`;

export const finalLine = work => lineOf(work, work.finalId);

// Ce que le moteur fabrique : { src, page, rot } pour une page d'un PDF, { blank, w, h, rot } pour une page vierge, et `edits` en plus quand la personne a posé
// quelque chose sur la page.
export const specsOf = pages => pages.map(page => ({ ...(page.blank ? { blank: true, w: page.w, h: page.h, rot: page.rot } :
  { src: page.src, page: page.i, rot: page.rot }),
  ...(page.edits && page.edits.length ? { edits: page.edits } : {}) }));

// « Enregistrer… » a-t-il quelque chose à écrire ? Non : pas de document final, un document final sans page, ou le PDF d'origine tel quel. Le bouton se grise
// alors (jamais masqué) ; `saveWhy` rend la clé de sa raison (l'info-bulle ; le clic la dit en entier), ou ''.
export function saveWhy(work) {
  const line = finalLine(work);
  if (!line) return 'at.final.none';
  if (!line.pages.length) return 'at.zero.title';
  return isUnchanged(work) ? 'at.unchanged.title' : '';
}

// Le document final est-il le PDF d'origine tel quel (rien à enregistrer) ?
export function isUnchanged(work) {
  const line = finalLine(work);
  if (!line || line.kind !== 'file') return false;
  const source = work.sources[line.src];
  if (source.origin && source.origin.generated) return false; // un PDF fabriqué d'images n'a pas d'original : l'enregistrer est toujours un travail
  return line.pages.length === source.pages && line.pages.every((page, i) => page.src === line.src && page.i === i && page.rot === 0 &&
    !(page.edits && page.edits.length)) &&
    !decorKey(line.decor);
}

// Le poids estimé d'une liste de pages : la part du PDF d'origine que les pages gardées représentent (un PDF de dix pages dont on garde trois pèse environ
// trois dixièmes) ; le vrai poids n'est connu qu'une fois le PDF fabriqué.
export function estimateBytes(work, pages) {
  return Math.round(pages.reduce((sum, page) => {
    if (page.blank) return sum + BLANK_BYTES;
    const source = work.sources[page.src];
    return sum + (source && source.pages ? source.size / source.pages : 0);
  }, 0));
}

// La signature du PDF d'origine, tel quel : toutes ses pages, sans rotation.
const originalSignature = (work, src) => signatureOf(Array.from({ length: work.sources[src].pages }, (unused, i) => ({ src, i, rot: 0 })));

// Les points de retour qui font une version du document final : un par geste qui a changé les pages de la ligne finale, dans l'ordre, sans le PDF d'origine tel
// quel (il garde son nom, « (avant) »), sans une ligne encore vide, et sans le dernier état (c'est le document final lui-même). Un geste qui ne change que les
// repères ou les informations en est un aussi (ses pages sont les mêmes, son PDF non). Chacun : { label, pages, decor, signature }.
export function versionsOf(work) {
  const out = [];
  let was = null;
  work.history.slice(0, work.at + 1).forEach((point, index) => {
    const line = point.lines.find(each => each.id === point.finalId);
    const signature = line ? lineSignature(line) : '';
    const original = line && line.kind === 'file' && signature === originalSignature(work, line.src);
    if (index > 0 && line && line.pages.length && !original && signature !== was) out.push({ label: point.label, pages: line.pages.map(clonePage),
      decor: line.decor || null, signature });
    was = line ? signature : null;
  });
  const now = finalLine(work);
  if (out.length && now && out[out.length - 1].signature === lineSignature(now)) out.pop();
  return out;
}

// Les pages que la personne a gardées d'un PDF : toutes les pages de la ligne finale qui viennent de lui (le décompte de « Pages gardées » d'un résumé).
export const keptFrom = (line, src) => line.pages.filter(page => page.src === src).length;
