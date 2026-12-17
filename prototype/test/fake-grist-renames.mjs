// Un faux Grist qui fait ce que le vrai a fait dans labo/run-colonnes-deux-pages.mjs et labo/run-table-deux-pages.mjs (mesuré, fait 335) : un nom pris est rendu libre
// par des chiffres (`Accepted2`, `GFS_Neuve2`) sans refus, `AddColumn` rend { colRef, colId }, `AddTable` rend { id, table_id, columns, views }. Les essais du vrai Grist sont dans le labo.
const lower = text => String(text).toLowerCase();

// Un document : { table: [colonnes] }. `hold(n)` : les n prochains lots qui ajoutent une colonne ou une table partent ensemble, une fois arrivés tous (deux pages qui ont fini de lire).
export function fakeDocument(tables) {
  let refs = 100;
  let waiting = [];
  let need = 0;
  const calls = [];
  const document = {
    tables,
    calls,
    hold(count) { need = count; },
    docApi: {
      listTables: async () => Object.keys(tables),
      fetchTable: async name => {
        if (name === '_grist_Tables') return { id: Object.keys(tables).map((_, i) => i + 1), tableId: Object.keys(tables) };
        if (name === '_grist_Tables_column') {
          const out = { id: [], parentId: [], colId: [] };
          Object.keys(tables).forEach((table, i) => tables[table].forEach(column => { out.id.push(++refs); out.parentId.push(i + 1); out.colId.push(column); }));
          return out;
        }
        return Object.fromEntries([['id', []], ...tables[name].map(column => [column, []])]);
      },
      applyUserActions: async actions => {
        calls.push(actions.map(action => action.slice(0, 3)));
        if (need && actions.some(action => ['AddColumn', 'AddTable'].includes(action[0]))) {
          await new Promise(resolve => { waiting.push(resolve); if (waiting.length >= need) { const go = waiting; waiting = []; need = 0; go.forEach(each => each()); } });
        }
        const retValues = actions.map(([verb, table, id]) => {
          if (verb === 'AddTable') {
            let name = table;
            for (let n = 2; Object.keys(tables).some(each => lower(each) === lower(name)); n += 1) name = `${table}${n}`;
            tables[name] = id.map(column => column.id);
            return { id: ++refs, table_id: name, columns: tables[name].slice(), views: [{ id: ++refs, sections: [++refs] }] };
          }
          if (verb === 'RemoveTable') { delete tables[table]; return null; }
          if (verb === 'AddColumn') {
            let name = id;
            for (let n = 2; tables[table].some(column => lower(column) === lower(name)); n += 1) name = `${id}${n}`;
            tables[table].push(name);
            return { colRef: ++refs, colId: name };
          }
          if (verb === 'RemoveColumn') tables[table].splice(tables[table].findIndex(column => column === id), 1);
          return null;
        });
        return { retValues, isModification: true };
      },
    },
  };
  return document;
}
