// Un petit moteur de tables à la place de Grist, pour les essais du lot 3 (test/transfer-control.test.mjs, et la page de mesure sous Firefox test/pages/explorateur.js) : fetchTable,
// applyUserActions (tout ou rien ; une colonne absente se refuse, un numéro pris aussi ; les lignes se rendent par numéro ; `PersonL`, `AuthorOwner`, `Valid`, `Active` se recalculent) et le
// compte des écritures. Pas de Node ici : la page le charge aussi. Ce que Grist en fait se mesure dans un vrai Grist (labo/run-acces-personne-reprise.mjs).

// Un « document » : `tables` { table: { colonne: [valeurs] } }, `doc.port.doc` (fetchTable, applyUserActions), `doc.writes` (ce qui a été écrit).
export function fakeDoc(tables = {}) {
  const doc = { tables, writes: [], onWrite: null };
  const clone = value => JSON.parse(JSON.stringify(value));
  const apply = (state, [verb, table, ...rest]) => {
    const data = state[table];
    if (!data) throw new Error(`table absente : ${table}`);
    const check = values => { for (const column of Object.keys(values)) if (!(column in data)) throw new Error(`colonne absente : ${table}.${column}`); };
    const put = (id, values) => {
      const at = data.id.indexOf(id);
      if (at < 0) throw new Error(`ligne absente : ${table}#${id}`);
      for (const [column, value] of Object.entries(values)) data[column][at] = value;
      // les colonnes que Grist calcule (js/sharing/sharing-model.js : PersonL, AuthorOwner, Valid, Active)
      if (table === 'GFS_Groups' && 'People' in values) { // les personnes d'un groupe saisi, comme la formule de Grist les lit (js/sharing/sharing-model.js)
        const people = String(data.People[at] || '').split(/[\n,;]+/).map(item => item.trim().toLowerCase()).filter(Boolean);
        data.Members[at] = ['L', ...people];
        data.Count[at] = people.length;
      }
      if (table === 'GFS_Shares') {
        data.PersonL[at] = String(data.Person[at]).toLowerCase();
        data.AuthorOwner[at] = data.AuthorAccess[at] === 'owners';
        data.Valid[at] = true;
        data.Active[at] = true;
      }
    };
    if (verb === 'AddRecord') {
      const [id, values] = rest;
      check(values);
      const next = id === null ? Math.max(0, ...data.id) + 1 : id;
      if (data.id.includes(next)) throw new Error(`numéro pris : ${table}#${next}`);
      const at = data.id.findIndex(item => item > next);
      const place = at < 0 ? data.id.length : at; // Grist rend les lignes par numéro
      data.id.splice(place, 0, next);
      for (const column of Object.keys(data)) if (column !== 'id') data[column].splice(place, 0, null);
      put(next, values);
    } else if (verb === 'UpdateRecord') { check(rest[1]); put(rest[0], rest[1]); }
    else if (verb === 'BulkUpdateRecord') { check(rest[1]); rest[0].forEach((id, i) => put(id, Object.fromEntries(Object.entries(rest[1]).map(([column, list]) => [column, list[i]])))); }
    else if (verb === 'RemoveRecord' || verb === 'BulkRemoveRecord') {
      for (const id of verb === 'RemoveRecord' ? [rest[0]] : rest[0]) {
        const at = data.id.indexOf(id);
        if (at < 0) throw new Error(`ligne absente : ${table}#${id}`);
        for (const column of Object.keys(data)) data[column].splice(at, 1);
      }
    } else throw new Error(`verbe inconnu : ${verb}`);
  };
  doc.port = { doc: {
    fetchTable: async name => { if (!doc.tables[name]) throw new Error(`table absente : ${name}`); return clone(doc.tables[name]); },
    applyUserActions: async actions => {
      doc.writes.push(clone(actions));
      const draft = clone(doc.tables);
      for (const action of actions) apply(draft, action);
      doc.tables = draft;
    } } };
  return doc;
}

// Des lignes (objets) en colonnes, comme `fetchTable` les rend : toutes les colonnes de la première à la dernière ligne, `null` où une ligne n'en a pas.
export function columnsOf(rows) {
  const names = [...new Set(rows.flatMap(row => Object.keys(row)))].filter(name => name !== 'id');
  return { id: rows.map(row => row.id), ...Object.fromEntries(names.map(name => [name, rows.map(row => (name in row ? row[name] : null))])) };
}
