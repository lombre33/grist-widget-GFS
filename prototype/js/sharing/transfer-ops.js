// « Accès d'une personne », lot 3 (22/12 ; contrats 11.7, point 13.s) : ce qu'une reprise écrit, tenu en UN seul endroit pour que l'écriture et le retour en
// arrière ne se contredisent jamais. Du code pur. Chaque changement est noté une fois, avec l'état d'avant : `actions()` en tire la liste que Grist reçoit (une
// seule `applyUserActions`), `steps()` en tire de quoi revenir en arrière (js/sharing/transfer-undo.js).
//   - un changement de valeurs : `set(table, ligne, { colonne: nouvelle valeur })` ; plusieurs lignes d'une table qui changent les mêmes colonnes partent en
//   une
//     `BulkUpdateRecord` ;
//   - une ligne retirée : `del(table, ligne, colonnes)` ; `colonnes` dit ce qu'on garde pour la remettre (l'auteur d'un partage compris : un propriétaire
//     peut le redonner à la création, mesuré, faits vérifiés 55).

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export class Ops {
  #sets = new Map();
  #dels = [];

  // La ligne `row` (telle que lue) prend ces valeurs. Deux changements de la même ligne se fondent ; une valeur déjà celle de la ligne n'est pas écrite.
  set(table, row, patch) {
    const key = `${table}#${row.id}`;
    const known = this.#sets.get(key) || { table, id: row.id, changes: {} };
    for (const [column, value] of Object.entries(patch)) {
      const before = column in known.changes ? known.changes[column][0] : row[column] ?? null;
      known.changes[column] = [before, value];
    }
    for (const column of Object.keys(known.changes)) if (same(known.changes[column][0], known.changes[column][1])) delete known.changes[column];
    if (Object.keys(known.changes).length) this.#sets.set(key, known); else this.#sets.delete(key);
    return this;
  }

  // La ligne `row` est retirée ; `columns` : les colonnes (de données, pas de formules) à garder pour la remettre.
  del(table, row, columns) {
    if (this.#dels.some(item => item.table === table && item.id === row.id)) return this;
    const record = {};
    for (const column of columns) if (row[column] !== undefined) record[column] = row[column];
    this.#dels.push({ table, id: row.id, record });
    // une ligne retirée n'est plus à changer
    this.#sets.delete(`${table}#${row.id}`);
    return this;
  }

  // Les lignes qui ont déjà été notées retirées ou changées : pour ne pas les toucher deux fois.
  removed(table, id) { return this.#dels.some(item => item.table === table && item.id === id); }

  get size() { return this.#sets.size + this.#dels.length; }

  // Les actions de Grist : les changements groupés par table et par colonnes (une `BulkUpdateRecord` au-delà d'une ligne), puis les retraits.
  actions() {
    const groups = new Map();
    for (const item of this.#sets.values()) {
      const signature = `${item.table}|${Object.keys(item.changes).sort().join(',')}`;
      if (!groups.has(signature)) groups.set(signature, { table: item.table, columns: Object.keys(item.changes).sort(), items: [] });
      groups.get(signature).items.push(item);
    }
    const out = [];
    for (const { table, columns, items } of groups.values()) {
      if (items.length === 1) out.push(['UpdateRecord', table, items[0].id, Object.fromEntries(columns.map(column => [column, items[0].changes[column][1]]))]);
      else out.push(['BulkUpdateRecord', table, items.map(item => item.id), Object.fromEntries(
        columns.map(column => [column, items.map(item => item.changes[column][1])]))]);
    }
    for (const table of new Set(this.#dels.map(item => item.table))) {
      const ids = this.#dels.filter(item => item.table === table).map(item => item.id);
      out.push(ids.length === 1 ? ['RemoveRecord', table, ids[0]] : ['BulkRemoveRecord', table, ids]);
    }
    return out;
  }

  // De quoi revenir en arrière : { k: 'set', t, id, c: { colonne: [avant, après] } } et { k: 'del', t, id, rec }.
  steps() {
    return [...[...this.#sets.values()].map(item => ({ k: 'set', t: item.table, id: item.id, c: item.changes })),
      ...this.#dels.map(item => ({ k: 'del', t: item.table, id: item.id, rec: item.record }))];
  }
}
