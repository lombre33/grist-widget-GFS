// Ce que la cloche annonce d'un fichier suivi, et de ce qui cite la personne (contrats 11.18 ; demande du porteur le 01/12). Code pur : rien ne lit ni n'écrit
// ici (js/sharing/notice-store.js).
//
// À chaque lecture des fichiers, GFS compare ce que la personne sait déjà d'un fichier qu'elle suit (sa ligne de `GFS_Filing`, js/files/watching.js : { at, by,
// c, p }) à ce que le fichier dit maintenant, et note chaque nouveauté dans `GFS_Notifications` (une ligne de plus, la sienne : js/sharing/notice-model.js).
// Quatre sortes de nouveautés :
//   - `modifie` : la date de la dernière modification a changé et l'auteur n'est pas la personne (rien d'autre que ce que la liste lit déjà) ;
//   - `commentaire` : une ligne de plus, écrite par un autre, dans la table de commentaires que l'app déclare (js/sharing/comments-reader.js) ;
//   - `proposition` : le nombre de propositions de modification en attente a augmenté (la colonne que l'app tient) ;
//   - `mention` : un commentaire cite l'adresse de la personne (js/sharing/tags.js), qu'elle suive le fichier ou non.
// Ce qu'une personne sait d'un fichier qu'elle vient de suivre est son état du jour : rien du passé n'est annoncé.

import { tagsIn } from './tags.js';

export const EVENT_TYPES = Object.freeze(['modifie', 'commentaire', 'proposition', 'mention']);
export const isEvent = type => EVENT_TYPES.includes(type);

const QUARTER = 15 * 60; // une série d'enregistrements d'une même personne fait une seule ligne par quart d'heure
const MENTION_DAYS = 14; // une citation plus ancienne que cela n'est pas annoncée à la première lecture (un document déjà plein de commentaires)

const lower = value => String(value ?? '').trim().toLowerCase();

// L'adresse d'un auteur : « anne@exemple.fr » ou « Anne Martin <anne@exemple.fr> » ; sinon le texte lui-même, en minuscules (un nom sans adresse).
export function addressOf(by) {
  const raw = String(by ?? '').trim();
  const found = /[^\s<>@]+@[^\s<>@]+/.exec(raw);
  return found ? found[0].toLowerCase() : raw.toLowerCase();
}

// La modification d'un fichier qu'un autre vient d'enregistrer : la ligne à écrire, ou rien. Rien ne recule : une date plus ancienne que celle qu'on sait (un
// document restauré) ne défait pas ce qui est déjà annoncé, et ce que la personne enregistre elle-même n'est pas une nouveauté.
function changed(file, known, me) {
  const author = addressOf(file.by);
  const forward = known.at !== null && file.ts !== null && file.ts > known.at;
  if (!forward || author === me) return [];
  return [{ Type: 'modifie', Target: file.key, By: author, Key: `modifie|${file.key}|${author}|${Math.floor(file.ts / QUARTER)}` }];
}

// Les commentaires d'un autre arrivés depuis le dernier que la personne sait.
const commented = (file, known, rows, me) => rows.filter(row => Number(row.id) > known.c && addressOf(row.by) !== me).map(row => ({ Type: 'commentaire',
  Target: file.key, By: addressOf(row.by), Key: `commentaire|${file.key}|${row.id}` }));

// Les nouveautés d'un fichier suivi et ce que la personne sait désormais de lui. `file` : { key, ts, by, proposals? } ; `known` : l'état gardé { at, by, c, p }
// ou null (jamais lu : l'état du jour est posé sans rien annoncer) ; `rows` : les commentaires du fichier [{ id, by, ts, text }] ou null quand l'app n'en
// déclare pas ;
// `me` : l'adresse de la personne. Rend { lines, state }.
function news(file, known, rows, me) {
  const top = rows ? rows.reduce((id, row) => Math.max(id, Number(row.id) || 0), 0) : 0;
  const counted = Number.isFinite(file.proposals);
  const state = { at: file.ts ?? null, by: file.by || '', c: top, p: counted ? file.proposals : 0 };
  if (!known) return { lines: [], state };
  const behind = known.at !== null && (file.ts === null || file.ts <= known.at);
  if (behind) { state.at = known.at; state.by = known.by; }
  state.c = Math.max(known.c, top);
  state.p = counted ? file.proposals : known.p;
  const lines = [...changed(file, known, me), ...commented(file, known, rows || [], me)];
  if (counted && file.proposals > known.p) lines.push({ Type: 'proposition', Target: file.key, By: '', Key: `proposition|${file.key}|${file.proposals}` });
  return { lines, state };
}

const sameState = (a, b) => a.at === b.at && a.by === b.by && a.c === b.c && a.p === b.p;

// Les citations de la personne : un commentaire écrit par un autre, qui tague son adresse, dans un fichier qu'elle lit. `comments` : Map (clé du fichier -> [{
// id, by, ts, text }]) ; `files` ceux qu'elle lit ; `now` en secondes.
function mentions(files, comments, me, now) {
  const lines = [];
  for (const file of files) {
    for (const row of (comments && comments.get(file.key)) || []) {
      if (addressOf(row.by) === me || !tagsIn(row.text).includes(me)) continue;
      if (typeof row.ts === 'number' && row.ts < now - MENTION_DAYS * 86400) continue;
      lines.push({ Type: 'mention', Target: file.key, By: addressOf(row.by), Key: `mention|${file.key}|${row.id}` });
    }
  }
  return lines;
}

// Ce qu'il y a de neuf pour la personne `identity` : { lines, marks }. `lines` : les lignes à écrire dans `GFS_Notifications` ({ Type, Target, By, Key }, sans
// `Recipient` : l'appelant la pose) ; `marks` : [{ row, state }] ce que la personne sait désormais de chaque fichier suivi qui a changé. `files` : les fichiers
//   vivants qu'elle lit ; `watched` : Map (clé -> { row, state }) js/files/watching.js ; `comments` : Map (clé du fichier -> lignes) ou null ; `now` : les
//   secondes.
export function observe({ files, watched, comments = null, identity, now = Math.floor(Date.now() / 1000) }) {
  const me = lower(identity);
  const lines = [];
  const marks = [];
  if (!me) return { lines, marks };
  for (const file of files) {
    const mark = watched && watched.get(file.key);
    if (!mark) continue;
    const found = news(file, mark.state, comments ? comments.get(file.key) || [] : null, me);
    lines.push(...found.lines);
    if (!mark.state || !sameState(found.state, mark.state)) marks.push({ row: mark.row, state: found.state });
  }
  lines.push(...mentions(files, comments, me, now));
  return { lines, marks };
}

// L'état d'un fichier que la personne se met à suivre : celui du jour (rien du passé n'est annoncé). `rows` : ses commentaires, ou null.
export function startState(file, rows = null) {
  return news(file, null, rows, '').state;
}
