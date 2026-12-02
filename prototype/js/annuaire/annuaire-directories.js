// Les annuaires que GFS dit à une app qui déclare `actions.personnes.reference` (contrats 5.4, point 17) : pour poser une colonne Référence vers l'annuaire du
// document, l'app a besoin du nom de la table et de sa colonne du nom, pas de la fiche d'une personne. Du code sans effet de bord, sauf la lecture que le
// magasin fait (js/annuaire/annuaire-store.js) ; essayé sous Node (test/annuaire-directories.test.mjs).
//
// Seuls les annuaires principaux que la personne lit : un sous-annuaire est une copie figée (aucune table du document ne le porte, une Référence ne peut pas
// le viser), une table que Grist ferme à la personne n'est pas à proposer.

import { keyPath } from './annuaire-config.js';
import { columnOf } from './annuaire-schema.js';
import { isSub, orderAnnuaires } from './annuaire-sub.js';

// `{ nom, table, colonneNom }` : le nom de l'annuaire, sa table, et la colonne qui porte le nom de la personne quand c'est une colonne simple de cette table
// (ni un prénom à part, ni un chemin vers une autre table) ; `null` sinon, l'app choisit alors sa colonne d'aide.
export function directoryEntry(annuaire, schema) {
  const config = annuaire.config || {};
  const name = keyPath(config.name);
  const plain = keyPath(config.first).length === 0 && name.length === 1 && Boolean(columnOf(schema, annuaire.table, name[0]));
  return { nom: String(annuaire.name || ''), table: String(annuaire.table || ''), colonneNom: plain ? name[0] : null };
}

// Les annuaires de `list` (ceux que `store.list()` rend) que la personne lit, dans l'ordre de la liste.
export async function directoriesOf(store, list) {
  const schema = await store.schema();
  const mains = orderAnnuaires(list).filter(each => !isSub(each) && schema[each.table]);
  const readable = await Promise.all(mains.map(each => store.canRead(each.table)));
  return mains.filter((each, i) => readable[i]).map(each => directoryEntry(each, schema));
}

// Où une personne du contrôle s'écrit dans le document : `{ table, ligne }` quand l'annuaire est principal (la ligne est celle de sa table), `null` pour la
// copie d'un sous-annuaire (ses numéros sont ceux de la copie, pas ceux d'une table du document).
export const sourceOf = (annuaire, person) => (isSub(annuaire) || !annuaire.table ? null : { table: annuaire.table, ligne: person.row });
