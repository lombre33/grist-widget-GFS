// « Supprimer définitivement » : ce qui part avec le fichier (décidé par le porteur le 23/12, pour les tableaux de Board+ : « tout part avec lui, mais par le
// système de la corbeille »). Un fichier d'une app peut tenir à plus que sa ligne : les notes, les images, les commentaires et les votes d'un tableau sont des
// lignes d'autres tables, rattachées au tableau par une clé en texte (`suppression.liees`, contrats 2.4). Mis à la corbeille, le fichier laisse tout cela dans
// le document, à sa
// place : le restaurer le rend entier, et l'app retrouve ses lignes par la clé. Supprimé pour de bon, il emporte ces lignes, dans le même lot que son entrée de
// `GFS_Trash` : Grist applique tout ou rien, jamais une entrée partie et des lignes restées, ni l'inverse.
//
//   "suppression": { "ligne": true, "liees": [ { "table": "Board_Elements", "colonne": "BoardKey", "fichier": "Key" } ] }
//       `colonne` : la colonne de la table liée qui porte la clé ; `fichier` : la colonne de la table du fichier qui porte la même clé. Même forme que
//       `poids.liees`, que GFS lit déjà pour peser le fichier.
//
// Du code sans effet de bord sur Grist : il lit par `read` et rend les actions à écrire. Trois règles :
//   - la clé est celle que la corbeille a gardée dans la copie de la ligne (`Snapshot`) : c'est la ligne d'avant la suppression qui la dit ;
//   - une clé qu'une ligne vivante de la table du fichier porte encore n'est jamais retirée (le fichier a été remis, ou recréé sous la même clé : son contenu
//   est
//     à lui) ;
//   - une table liée que le document n'a pas (une table que l'app crée à son premier besoin) ou qui n'a pas la colonne n'est pas un échec : il n'y a rien à
//     retirer.

import { recipeOf } from './gfs-trash.js';
import { sameName } from './gfs-files.js';

// Les tables liées que la recette du fichier dit de retirer avec lui : [{ table, colonne, fichier }], ou [].
export function purgedWith(spec) {
  const recipe = recipeOf(spec);
  const linked = recipe && Array.isArray(recipe.liees) ? recipe.liees : [];
  return linked.filter(link => link && typeof link.table === 'string' && typeof link.colonne === 'string' && typeof link.fichier === 'string');
}

// La clé qu'un fichier supprimé portait dans la colonne `column` de sa table : le texte gardé dans sa copie, ou '' (sans clé, rien ne s'y rattache).
export function keptKey(snapshot, column) {
  const value = snapshot && snapshot.valeurs ? snapshot.valeurs[column] : undefined;
  return typeof value === 'string' ? value : '';
}

const columnIn = (data, name) => Object.keys(data || {}).find(key => key !== 'id' && sameName(key, name));

// Les valeurs de `name` dans la table lue `data` (leur liste), ou null quand elle n'a pas cette colonne.
function valuesOf(data, name) {
  const column = columnIn(data, name);
  return column && Array.isArray(data[column]) ? data[column] : null;
}

// Les actions qui retirent les lignes liées aux fichiers que la corbeille vide : `[['BulkRemoveRecord', table, [numéros]], …]`.
//   spec : l'entrée `fichiers[]` du manifeste ; snapshots : les copies (parseSnapshot) des fichiers supprimés pour de bon ; tables : les noms des tables du
//   document ; read(table, colonnes) -> Promise<{ id: [...], <colonne>: [...] } | null> : la lecture de ces colonnes, à jour (js/files/app-files.js).
export async function purgeActions({ spec, snapshots, tables, read }) {
  const rules = purgedWith(spec);
  if (!rules.length || !snapshots.length) return [];
  const live = await liveKeys(rules, spec, tables, read);
  const actions = [];
  for (const rule of rules) {
    const keys = new Set(snapshots.map(snapshot => keptKey(snapshot, rule.fichier)).filter(key => key !== '' && !live.get(rule.fichier).has(key)));
    const table = keys.size ? tables.find(name => sameName(name, rule.table)) : null;
    const data = table ? await read(table, [rule.colonne]) : null;
    const column = data ? valuesOf(data, rule.colonne) : null;
    const ids = column ? (data.id || []).filter((row, i) => keys.has(column[i])) : [];
    if (ids.length) actions.push(['BulkRemoveRecord', table, ids]);
  }
  return actions;
}

// Les clés que la table du fichier porte encore, par colonne `fichier` des recettes : Map(colonne -> Set(clés)).
async function liveKeys(rules, spec, tables, read) {
  const keys = new Map();
  const table = tables.find(name => sameName(name, spec.table));
  for (const column of new Set(rules.map(rule => rule.fichier))) {
    const values = table ? valuesOf(await read(table, [column]), column) : null;
    keys.set(column, new Set((values || []).filter(value => typeof value === 'string' && value !== '')));
  }
  return keys;
}
