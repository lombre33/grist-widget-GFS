// Les identifiants réels que Grist a donnés aux tables qu'un lot vient de créer ou de renommer (contrats 3.3, point 4). Grist change le nom qu'on lui donne
// (accents, signes, capitale, numéro quand le nom est pris) et le dit dans sa réponse : `retValues` suit les actions ; pour `AddTable`, `{ id, table_id,
// columns, views }` ; pour `RenameTable`, le nouvel identifiant, en texte ; pour `CreateViewSection` qui crée une table (`table_ref` 0), `{ tableRef, viewRef,
// sectionRef }` : le numéro de ligne de la table, pas son nom (mesuré dans un vrai Grist le 17/12, faits vérifiés 321 : `Prise` pris rend `Prise2`). Ce sont
// ces noms-là, ceux des seules tables que CE lot a posées, que le courtier contrôle : relire tout `_grist_Tables` avant et après le lot prenait pour une table
// de l'app celle qu'un autre (GFS, une autre app, un collègue) créait au même instant, et la retirait. Quand la réponse de Grist ne dit rien d'une table du
// lot, le contrôle ne s'éteint pas : il juge le lot sur le document, par numéro de ligne (`changedTables`), au risque de la course d'avant.

const idOf = value => (typeof value === 'string' && value ? value : '');
const refOf = value => (Number.isInteger(value) && value > 0 ? value : 0);

// Une entrée par action du lot qui crée ou renomme une table : `AddTable`, `RenameTable`, `CreateViewSection` avec la table 0. `{ verb, from, real, ref }` :
// `from`, le nom d'avant d'un renommage ; `real`, l'identifiant que Grist a rendu ('' quand sa réponse n'en porte pas) ; `ref`, le numéro de ligne de la table
// dans `_grist_Tables` quand Grist le rend (de quoi lire le nom réel quand la réponse ne le donne pas).
export function tableResults(actions, result) {
  const values = result && Array.isArray(result.retValues) ? result.retValues : [];
  const results = [];
  (Array.isArray(actions) ? actions : []).forEach((action, at) => {
    if (!Array.isArray(action)) return;
    const value = values[at];
    if (action[0] === 'AddTable') results.push({ verb: 'AddTable', from: '', real: idOf(value && value.table_id), ref: refOf(value && value.id) });
    if (action[0] === 'RenameTable') results.push({ verb: 'RenameTable', from: idOf(action[1]), real: idOf(value), ref: 0 });
    if (action[0] === 'CreateViewSection' && action[1] === 0) results.push({ verb: 'CreateViewSection', from: '', real: '',
      ref: refOf(value && value.tableRef) });
  });
  return results;
}

// Les tables qu'un lot vient de créer par `AddTable` : leur identifiant réel (rien pour une action dont Grist n'a pas rendu le retour).
export const createdTables = (actions, result) =>
  tableResults(actions, result).filter(entry => entry.verb === 'AddTable' && entry.real).map(entry => entry.real);

// Les entrées dont la réponse de Grist ne dit ni le nom ni le numéro de ligne : le lot n'est pas contrôlable par sa réponse.
export const unreadTables = results => results.filter(entry => !entry.real && !entry.ref);

// Les entrées qui n'ont que leur numéro de ligne : leur nom se lit dans `_grist_Tables` (`after` : numéro de ligne -> identifiant, lu après le lot).
export const nameByRow = (results, after) => results.map(entry => (entry.real ||
  !entry.ref ? entry : { ...entry, real: (after && after.get(entry.ref)) || '' }));

// Le repli : ce qui a changé dans `_grist_Tables` entre deux lectures, par numéro de ligne : une table nouvelle, ou une table qui porte un autre nom.
export function changedTables(before, after) {
  const changed = [];
  for (const [row, name] of after) {
    if (!before.has(row)) changed.push({ verb: 'AddTable', from: '', real: name, ref: row });
    else if (before.get(row) !== name) changed.push({ verb: 'RenameTable', from: before.get(row), real: name, ref: row });
  }
  return changed;
}

// Les tables posées sous un nom refusé (`refused(nom)` rend la raison, ou rien) : d'après la réponse de Grist, et, s'il y a une table du lot qu'elle ne dit
// pas, d'après le document (`before` et `after` : numéro de ligne -> identifiant, lus avant et après le lot).
export function badTables(results, before, after, refused) {
  const bad = nameByRow(results, after).filter(entry => entry.real && refused(entry.real));
  if (!unreadTables(results).length) return bad;
  for (const entry of changedTables(before, after)) if (refused(entry.real) && !bad.some(known => known.real === entry.real)) bad.push(entry);
  return bad;
}

// Ce qui défait les tables que le lot a posées sous un nom refusé, de la dernière à la première : une table créée est retirée (une section créée avec sa table
// part avec elle), une table renommée retrouve son nom.
export const undoActions = bad => [...bad].reverse().map(entry =>
  (entry.verb === 'RenameTable' ? ['RenameTable', entry.real, entry.from] : ['RemoveTable', entry.real]));
