// Les états de document que les essais du partage rejouent (js/sharing/sharing-model.js) : la règle intégrée de Grist, un document sans rien, un document avec la table des fichiers de GFS, et `applied`,
// qui rejoue les actions d'un plan sur un état (les tables, les colonnes, les ressources et les règles, créées ou changées). Un seul lieu pour ces fixtures : sharing-model.test.mjs et plan-sharing-golden.test.mjs.
export const BUILT_IN = { id: 1, resource: 1, permissions: 63, principals: '[1]', aclFormula: '', aclColumn: 0, permissionsText: '', rulePos: null, memo: '' };
export const base = () => ({ resources: [{ id: 1, tableId: '', colIds: '' }], rules: [{ ...BUILT_IN }], tables: [], columns: [] });
export const withFiles = (extra = []) => ({ ...base(), tables: [{ id: 7, tableId: 'GFS_Files' }], columns: [{ parentId: 7, colId: 'FileId' }, { parentId: 7, colId: 'Author' }, ...extra] });

export const applied = (existing, actions) => {
  const next = { ...existing, resources: [...existing.resources], rules: [...existing.rules], tables: [...existing.tables], columns: [...existing.columns] };
  for (const [name, table, id, values] of actions) {
    if (name === 'AddTable') {
      const added = { id: 100 + next.tables.length, tableId: table };
      next.tables.push(added);
      for (const column of values === undefined ? id : []) next.columns.push({ parentId: added.id, colId: column.id });
    }
    if (name === 'AddColumn') next.columns.push({ parentId: next.tables.find(row => row.tableId === table).id, colId: id });
    if (name === 'AddRecord' && table === '_grist_ACLResources') next.resources.push({ id, ...values });
    if (name === 'AddRecord' && table === '_grist_ACLRules') next.rules.push({ id, ...values });
    if (name === 'UpdateRecord' && table === '_grist_ACLRules') next.rules = next.rules.map(rule => (rule.id === id ? { ...rule, ...values } : rule));
    if (name === 'BulkRemoveRecord' && table === '_grist_ACLRules') next.rules = next.rules.filter(rule => !id.includes(rule.id));
    if (name === 'BulkRemoveRecord' && table === '_grist_ACLResources') next.resources = next.resources.filter(resource => !id.includes(resource.id));
  }
  return next;
};

// `applied` ne garde pas les formules : on les reporte ici (celles que `AddColumn` et `ModifyColumn` posent), pour rejouer un second passage.
export function withFormulas(existing, actions) {
  const next = applied(existing, actions);
  const formulas = new Map();
  for (const [name, table, id, values] of actions) {
    // Les colonnes d'une table créée portent leur formule dans l'action (le troisième terme est alors la liste des colonnes).
    if (name === 'AddTable' && Array.isArray(id)) for (const column of id) if (column.formula) formulas.set(`${table}.${column.id}`, column.formula);
    if (name === 'AddColumn' && values && values.formula) formulas.set(`${table}.${id}`, values.formula);
    if (name === 'ModifyColumn' && values && values.formula) formulas.set(`${table}.${id}`, values.formula);
  }
  const tableOf = parentId => next.tables.find(row => row.id === parentId).tableId;
  return { ...next, columns: next.columns.map(column => (formulas.has(`${tableOf(column.parentId)}.${column.colId}`)
    ? { ...column, formula: formulas.get(`${tableOf(column.parentId)}.${column.colId}`) } : column)) };
}
