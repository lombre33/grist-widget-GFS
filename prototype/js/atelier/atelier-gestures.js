// Les gestes de l'atelier PDF (demande du porteur du 08/12) : ce que fait chaque outil et chaque glissement sur le plan (js/atelier/atelier-plan.js) et sur la
// sélection. Du code sans écran (essayé sous Node) : une fonction prend l'état `S` ({ work, selection (un Set d'`uid`), selLine (la ligne qui les porte),
// active (la page qui a le clavier) }) et rend ce qui s'est passé, `{ label, select }` (le texte du geste, et les pages à choisir ensuite), ou `null` quand
// elle n'avait rien à faire : alors rien n'est enregistré dans l'historique. C'est le contrôle (js/atelier/atelier-control.js) qui pose le point de retour et
// redessine.

import * as plan from './atelier-plan.js';

export const newState = work => ({ work, selection: new Set(), selLine: null, active: null, clip: null });

// La ligne sur laquelle un geste agit : celle de la sélection, sinon la ligne finale, sinon la première.
export function currentLine(S) {
  const { work } = S;
  return (S.selLine && plan.lineOf(work, S.selLine)) || plan.finalLine(work) || work.lines[0] || null;
}

const chosen = S => [...S.selection];

// Ne garde dans la sélection que les pages encore dans le plan (après annuler, retirer une ligne…).
export function pruneSelection(S) {
  const line = S.selLine ? plan.lineOf(S.work, S.selLine) : null;
  const here = new Set(line ? line.pages.map(page => page.uid) : []);
  S.selection = new Set([...S.selection].filter(uid => here.has(uid)));
  if (!S.selection.size) S.selLine = null;
  if (S.active && !S.work.lines.some(each => each.pages.some(page => page.uid === S.active))) S.active = null;
}

// Choisit des pages d'une ligne (les autres lignes n'ont alors plus de page choisie : un geste agit sur une seule ligne).
export function select(S, lineId, uids, active = null) {
  S.selLine = uids.length ? lineId : null;
  S.selection = new Set(uids);
  if (active !== null || uids.length) S.active = active !== null ? active : uids[uids.length - 1];
}

// Un clic sur une page : seule, ajoutée ou retirée du choix (Ctrl ou Cmd), ou tout l'intervalle depuis la dernière page choisie (Maj).
export function click(S, lineId, uid, { toggle = false, range = false } = {}) {
  const line = plan.lineOf(S.work, lineId);
  if (!line) return;
  if (range && S.selLine === lineId && S.active) {
    const from = line.pages.findIndex(page => page.uid === S.active);
    const to = line.pages.findIndex(page => page.uid === uid);
    if (from >= 0 && to >= 0) {
      const [a, b] = from < to ? [from, to] : [to, from];
      S.selection = new Set(line.pages.slice(a, b + 1).map(page => page.uid));
      return;
    }
  }
  if (toggle && S.selLine === lineId) {
    const next = new Set(S.selection);
    if (next.has(uid)) next.delete(uid); else next.add(uid);
    select(S, lineId, [...next], uid);
    return;
  }
  select(S, lineId, [uid], uid);
}

export const selectAll = (S, lineId) => {
  const line = plan.lineOf(S.work, lineId);
  if (line) select(S, lineId, line.pages.map(page => page.uid));
};

// ---------- les outils ----------

function rotate(S, delta) {
  const n = plan.rotatePages(S.work, S.selLine, chosen(S), delta);
  return n ? { label: { key: 'at.step.rotate', vars: { n } }, select: chosen(S) } : null;
}

function remove(S) {
  const n = plan.removePages(S.work, S.selLine, chosen(S));
  if (!n) return null;
  S.selection = new Set();
  S.selLine = null;
  return { label: { key: 'at.step.remove', vars: { n } }, select: [] };
}

function duplicate(S) {
  const made = plan.duplicatePages(S.work, S.selLine, chosen(S));
  return made.length ? { label: { key: 'at.step.duplicate', vars: { n: made.length } }, select: made, line: S.selLine } : null;
}

// « Extraire » : les pages choisies partent copiées dans une ligne neuve, qui devient le document final (on extrait pour en faire un PDF) ; la ligne d'origine
// reste intacte.
function extract(S, t) {
  const from = plan.lineOf(S.work, S.selLine);
  const line = plan.addBlankLine(S.work, t('at.line.extractName', { name: from.name }), { final: true });
  const made = plan.copyPages(S.work, from.id, chosen(S), line.id, 0);
  return { label: { key: 'at.step.extract', vars: { n: made.length } }, select: made, line: line.id };
}

// Une page vierge après la dernière page choisie, sinon à la fin de la ligne.
function blankPage(S) {
  const line = currentLine(S);
  if (!line) return null;
  const last = line.pages.reduce((at, page, i) => (S.selection.has(page.uid) ? i : at), -2);
  const uid = plan.insertBlank(S.work, line.id, last >= 0 ? last + 1 : line.pages.length);
  return uid ? { label: { key: 'at.step.blank', vars: {} }, select: [uid], line: line.id } : null;
}

function reverse(S) {
  const line = currentLine(S);
  return line && line.pages.length > 1 && plan.reversePages(S.work, line.id) ? { label: { key: 'at.step.reverse', vars: {} }, select: chosen(S),
    line: S.selLine } : null;
}

// Les outils par leur nom, et ce qu'il faut pour qu'ils servent : `needsPages` (au moins une page choisie).
export const TOOLS = Object.freeze({
  rotateLeft: { needsPages: true, run: S => rotate(S, -90) },
  rotateRight: { needsPages: true, run: S => rotate(S, 90) },
  duplicate: { needsPages: true, run: duplicate },
  extract: { needsPages: true, run: extract },
  remove: { needsPages: true, run: remove },
  blankPage: { needsPages: false, run: blankPage },
  reverse: { needsPages: false, run: reverse },
});

// ---------- les glissements, les lignes ----------

// Le glissement d'un lot de pages : copie dans une autre ligne, déplacement dans la sienne. Rend null quand rien ne change.
export function drop(S, { from, uids, to, gap, copy }) {
  if (copy) {
    const made = plan.copyPages(S.work, from, uids, to, gap);
    return made.length ? { label: { key: 'at.step.copy', vars: { n: made.length } }, select: made, line: to } : null;
  }
  const n = plan.movePages(S.work, from, uids, gap);
  return n ? { label: { key: 'at.step.move', vars: { n } }, select: uids, line: from } : null;
}

// Copier et coller au clavier (Ctrl+C, Ctrl+V : ce que le glissement d'une ligne à l'autre fait à la souris) : copier retient les pages choisies, coller en
// pose une copie après la page qui a le clavier, dans sa ligne (sans page qui a le clavier : à la fin de la ligne courante). Les pages retirées depuis ne sont
// plus copiées. Rend le nombre de pages retenues.
export function copyToClip(S) {
  if (!S.selLine || !S.selection.size) return 0;
  S.clip = { from: S.selLine, uids: chosen(S) };
  return S.clip.uids.length;
}

function pasteTarget(S) {
  for (const line of S.work.lines) {
    const at = line.pages.findIndex(page => page.uid === S.active);
    if (at >= 0) return { line, gap: at + 1 };
  }
  const line = currentLine(S);
  return line ? { line, gap: line.pages.length } : null;
}

export function paste(S) {
  const target = S.clip && pasteTarget(S);
  return target ? drop(S, { from: S.clip.from, uids: S.clip.uids, to: target.line.id, gap: target.gap, copy: true }) : null;
}

// Une page déplacée d'un cran au clavier (Alt + flèche) : le même geste que le glissement.
export function nudge(S, delta) {
  const line = S.selLine ? plan.lineOf(S.work, S.selLine) : null;
  if (!line || !S.selection.size) return null;
  const indexes = line.pages.map((page, i) => (S.selection.has(page.uid) ? i : -1)).filter(i => i >= 0);
  const edge = delta < 0 ? Math.min(...indexes) : Math.max(...indexes);
  const gap = delta < 0 ? edge - 1 : edge + 2;
  if (gap < 0 || gap > line.pages.length) return null;
  return drop(S, { from: line.id, uids: chosen(S), to: line.id, gap, copy: false });
}

export function makeFinal(S, lineId) {
  const line = plan.lineOf(S.work, lineId);
  if (!line || S.work.finalId === lineId || !plan.setFinal(S.work, lineId)) return null;
  return { label: { key: 'at.step.final', vars: { name: line.name } }, select: chosen(S) };
}

export function dropLine(S, lineId) {
  if (!plan.removeLine(S.work, lineId)) return null;
  pruneSelection(S);
  return { label: { key: 'at.step.removeLine', vars: {} }, select: chosen(S) };
}
