// Les commentaires que les apps déclarent (contrats 11.18, point 5 ; demande du porteur le 01/12) : GFS lit, avec les droits de la personne, la table de
// commentaires que le manifeste d'une app nomme (`fichiers[].commentaires : { table, fichier, auteur, date, texte }`), et en tire, pour chaque fichier, ses
// commentaires { id, by, ts, text } : de quoi annoncer un commentaire de plus sur un fichier suivi et la citation d'une personne (js/sharing/watch-model.js).
// L'app n'envoie rien à GFS et ne change rien pour cela. Une table absente, illisible ou refusée ne gêne rien : aucun commentaire n'en vient.
//
// Les lectures sont espacées : la liste se relit toutes les 5 secondes (js/explorer/live-list.js), les commentaires au plus toutes les 15 secondes, et toutes
// les minutes quand la dernière lecture a été longue (une table de commentaires lourde ne ralentit pas la liste).

import { fileKey } from '../explorer/explorer-model.js';

export const PACE = 15 * 1000;
export const SLOW_PACE = 60 * 1000;
export const SLOW_AFTER = 1500; // une lecture plus longue (en millisecondes) fait passer à `SLOW_PACE`

const sameName = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const text = value => (typeof value === 'string' ? value : '');

// Les tables de commentaires que les manifestes déclarent : [{ app, table, fichier, auteur, date, texte }], une par table (deux fichiers d'une même app qui
// partagent la table ne la font lire qu'une fois).
export function commentSpecs(apps) {
  const found = new Map();
  for (const app of apps || []) {
    const manifest = app && app.manifest;
    for (const spec of (manifest && manifest.fichiers) || []) {
      const declared = spec.commentaires;
      if (!declared || typeof declared.table !== 'string' || typeof declared.fichier !== 'string') continue;
      const key = `${manifest.id}|${declared.table.toLowerCase()}`;
      if (!found.has(key)) found.set(key, { app: manifest.id, table: declared.table, fichier: declared.fichier, auteur: declared.auteur || '',
        date: declared.date || '',
        texte: declared.texte || '' });
    }
  }
  return [...found.values()];
}

// Une date de commentaire en secondes : une date Grist (des secondes), un texte ISO 8601 (Publipostage+ écrit `new Date().toISOString()` dans une colonne de
// date : Grist le garde tel quel) ou rien. Un nombre qui ressemble à des millisecondes (après l'an 5138) en est.
export function toSeconds(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value > 1e11 ? Math.floor(value / 1000) : value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const direct = Number(value);
  if (Number.isFinite(direct)) return toSeconds(direct);
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : Math.floor(parsed / 1000);
}

// Les commentaires d'une table lue (`data`, comme `fetchTable` la rend), par fichier : Map (clé du fichier -> [{ id, by, ts, text }] dans l'ordre des lignes).
// Une ligne sans fichier ne dit rien d'un fichier (un fil de PDF de Publipostage+ n'a pas de modèle) ; une ligne sans date est ignorée, comme le dit le
// contrat.
export function commentRows(spec, data) {
  const found = new Map();
  const files = data && Array.isArray(data[spec.fichier]) ? data[spec.fichier] : null;
  if (!files || !Array.isArray(data.id)) return found;
  data.id.forEach((id, at) => {
    const file = files[at];
    if (file === null || file === undefined || file === '' || file === 0) return;
    const ts = toSeconds(Array.isArray(data[spec.date]) ? data[spec.date][at] : null);
    if (ts === null) return;
    const key = fileKey(spec.app, file);
    const by = Array.isArray(data[spec.auteur]) ? text(data[spec.auteur][at]) : '';
    const body = Array.isArray(data[spec.texte]) ? text(data[spec.texte][at]) : '';
    if (!found.has(key)) found.set(key, []);
    found.get(key).push({ id, by, ts, text: body });
  });
  return found;
}

// Ce que les commentaires changent à la liste, en peu de signes : par fichier, leur nombre, le dernier numéro et la longueur de tous les textes (un tag ajouté
// à un commentaire déjà écrit change la longueur). Rien quand aucune table n'est déclarée : la liste ne se relit pas pour rien.
export function commentsSignature(comments) {
  if (!comments) return null;
  return [...comments].map(([key, rows]) => [key, rows.length, rows.reduce((top, row) => Math.max(top, Number(row.id) || 0), 0),
    rows.reduce((sum, row) => sum + row.text.length, 0)]);
}

// Le lecteur des commentaires d'un document : garde la dernière lecture et ne relit qu'après `PACE` (ou `SLOW_PACE`). `now` et `hidden` se donnent aux essais.
export class CommentsReader {
  #now;
  #hidden;
  #last = null; // { at, wait, map }
  #warned = new Set();

  constructor({ now = () => Date.now(), hidden = () => typeof document !== 'undefined' && document.hidden === true } = {}) {
    this.#now = now; this.#hidden = hidden; }

  // Les commentaires des apps (`apps` : { manifest }) du document que `port` lit, parmi `tables` (les tables du document, ou null quand on ne les connaît
  // pas) : Map (clé du fichier -> lignes), ou null quand aucune app n'en déclare. La même Map tant qu'on ne relit pas : la liste voit alors le même état.
  async read(port, tables, apps) {
    const specs = commentSpecs(apps);
    if (!specs.length) return null;
    const last = this.#last;
    if (last && (this.#hidden() || this.#now() - last.at < last.wait)) return last.map;
    const started = this.#now();
    const map = new Map();
    for (const spec of specs) {
      if (tables && !tables.some(name => sameName(name, spec.table))) continue; // l'app n'a pas encore créé sa table : rien à lire
      let data = null;
      try { data = await port.doc.fetchTable(spec.table); } catch (error) { this.#warn(spec, error); continue; }
      for (const [key, rows] of commentRows(spec, data)) map.set(key, [...(map.get(key) || []), ...rows]);
    }
    const ms = this.#now() - started;
    this.#last = { at: this.#now(), wait: ms > SLOW_AFTER ? SLOW_PACE : PACE, map: sameComments(map, last && last.map) ? last.map : map };
    return this.#last.map;
  }

  #warn(spec, error) {
    if (this.#warned.has(spec.table)) return;
    this.#warned.add(spec.table);
    console.warn(`GFS : les commentaires de ${spec.table} ne se lisent pas, aucun ne sera annoncé`, error);
  }
}

// Deux lectures disent-elles la même chose ? (même signature : on rend l'ancienne Map, et la liste ne bouge pas.)
function sameComments(a, b) {
  return Boolean(a && b) && JSON.stringify(commentsSignature(a)) === JSON.stringify(commentsSignature(b));
}

// Le lecteur du document que lit `port` : le même d'une lecture à l'autre (il garde la dernière lecture), un autre pour un autre port.
const readers = new WeakMap();
export function commentsFor(port) {
  if (!readers.has(port)) readers.set(port, new CommentsReader());
  return readers.get(port);
}
