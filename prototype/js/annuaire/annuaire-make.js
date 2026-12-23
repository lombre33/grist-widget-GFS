// L'écriture d'un annuaire ou d'un répertoire que sa fenêtre courte vient de décrire (23/12, changement 11 de l'audit de l'interface) : la table quand elle est
// neuve, puis la définition (une ligne de `GFS_Directories`). « Créer » a nommé les deux tables : c'est l'accord de la personne, aucune autre question ne
// vient (`store.agreed`). Une table déjà créée pour les mêmes colonnes (la définition a échoué, la personne réessaie) se reprend au lieu d'en créer une
// deuxième ; l'erreur de la définition dit que la table, elle, reste.

import { NameTaken } from './annuaire-store.js';

// Rend une fonction ({ name, table (une table du document) ou fresh: { name, columns }, config(les colonnes créées) }) -> Promise de l'annuaire créé.
// `words` : { taken, kept(table, raison) } (les deux phrases d'une définition qui ne s'écrit pas).
export function maker({ store, words }) {
  let pending = null;
  const tableOf = async ({ table, fresh }) => {
    if (!fresh) return { id: table, columns: [], fresh: false };
    const key = JSON.stringify([fresh.columns]);
    if (!pending || pending.key !== key) pending = { key, made: await store.addTable(fresh.name, fresh.columns) };
    return { ...pending.made, fresh: true };
  };
  return spec => store.agreed(async () => {
    const made = await tableOf(spec);
    try {
      return await store.create({ name: spec.name, table: made.id, config: spec.config(made.columns) });
    } catch (error) {
      if (error instanceof NameTaken) throw new Error(words.taken);
      if (!made.fresh) throw error;
      console.error('GFS : la définition ne s\'écrit pas, la table reste', error);
      throw new Error(words.kept(made.id, String(error && error.message ? error.message : error)));
    }
  });
}
