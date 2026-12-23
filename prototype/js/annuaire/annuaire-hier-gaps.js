// Pourquoi des personnes ne sont rangées sous aucun niveau (module Annuaire, retour du porteur du 22/12 : l'aperçu de l'arbre n'affichait que le nom de
// l'annuaire, sans dire quel lien manquait). Pour chaque personne que `buildTree` laisse à la racine (aucun de ses niveaux n'a de valeur), on cherche où
// le chemin du niveau s'arrête : un lien vide (« Poste » n'est pas rempli), un lien qu'on ne sait pas suivre (une liste de références), une ligne introuvable
// (supprimée, ou masquée par une règle d'accès de Grist) ou la dernière colonne vide. Quand plusieurs niveaux lisent des chemins différents, on garde celui qui
// va le plus loin : c'est le plus proche de la réussite. Du code pur : rien n'est lu ni écrit, les tables sont celles que le réglage a déjà lues.

import { columnOf } from './annuaire-schema.js';
import { lookup } from './annuaire-model.js';

const SEP = '\u001f';

// Où le chemin `path` s'arrête pour la ligne de rang `rowAt` de `tableId` : { depth (le rang de la colonne où l'on s'arrête), kind, table }, ou null quand une
// colonne du chemin n'existe plus (c'est un autre sujet : le réglage le dit ailleurs). `end` : tous les liens tiennent, c'est la dernière colonne qui est vide.
function cutOf(ctx, tableId, rowAt, path) {
  let table = tableId;
  let row = rowAt;
  for (let i = 0; i < path.length - 1; i++) {
    const col = columnOf(ctx.schema, table, path[i]);
    if (!col) return null;
    if (col.genre !== 'ref') return { depth: i, kind: 'follow' };
    const column = ctx.data[table] && ctx.data[table][path[i]];
    const cell = Array.isArray(column) ? column[row] : undefined;
    if (typeof cell !== 'number' || cell === 0) return { depth: i, kind: 'link' };
    row = ctx.at(col.ref, cell);
    if (row < 0) return { depth: i, kind: 'gone', table: col.ref };
    table = col.ref;
  }
  return columnOf(ctx.schema, table, path[path.length - 1]) ? { depth: path.length - 1, kind: 'end' } : null;
}

// Le compte de ce qui retient les personnes sans niveau : { total (les personnes), unplaced (celles qui n'ont aucune valeur de niveau), cuts: [{ kind, path
// (les colonnes depuis la personne jusqu'à celle qui coupe), table, n }] du plus fréquent au moins fréquent }, ou null quand il n'y a rien à dire (tout le
// monde est rangé). `people` : celles de `buildPeople` ; `data` : les tableaux de colonnes de chaque table lue.
export function hierarchyGaps(people, config, tableId, data, schema) {
  if (!people.length) return { total: 0, unplaced: 0, cuts: [] };
  const ctx = { ...lookup(data), schema };
  const cuts = new Map();
  let unplaced = 0;
  for (const person of people) {
    if (person.levels.some(Boolean)) continue;
    unplaced += 1;
    const rowAt = ctx.at(tableId, person.row);
    let best = null;
    for (const level of rowAt < 0 ? [] : config.levels) {
      const cut = level.path.length ? cutOf(ctx, tableId, rowAt, level.path) : null;
      if (cut && (!best || cut.depth > best.depth)) best = { ...cut, path: level.path.slice(0, cut.depth + 1) };
    }
    if (!best) continue;
    const key = `${best.kind}${SEP}${best.path.join(SEP)}`;
    cuts.set(key, { ...best, n: (cuts.has(key) ? cuts.get(key).n : 0) + 1 });
  }
  return unplaced ? { total: people.length, unplaced, cuts: [...cuts.values()].sort((a, b) => b.n - a.n) } : null;
}
