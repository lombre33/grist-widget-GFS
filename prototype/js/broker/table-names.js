// Les identifiants réels que Grist a donnés aux tables qu'un lot vient de créer ou de renommer (contrats 3.3, point 4). Grist change le nom qu'on lui donne
// (accents, signes, capitale, numéro quand le nom est pris) et le dit dans sa réponse : `retValues` suit les actions ; pour `AddTable`, `{ id, table_id,
// columns, views }` ; pour `RenameTable`, le nouvel identifiant, en texte (mesuré dans un vrai Grist le 17/12, faits vérifiés 321 : `Prise` pris rend
// `Prise2`). Ce sont ces noms-là, ceux des seules tables que CE lot a posées, que le courtier contrôle : relire tout `_grist_Tables` avant et après le lot
// prenait pour une table de l'app celle qu'un autre (GFS, une autre app, un collègue) créait au même instant, et la retirait.

const idOf = value => (typeof value === 'string' && value ? value : '');

// Une entrée par action `AddTable` ou `RenameTable` du lot : `{ verb, from, real }` (`from` : le nom d'avant d'un renommage ; `real` : l'identifiant que Grist
// a rendu, ou '' quand sa réponse n'en porte pas).
export function tableResults(actions, result) {
  const values = result && Array.isArray(result.retValues) ? result.retValues : [];
  const results = [];
  (Array.isArray(actions) ? actions : []).forEach((action, at) => {
    if (!Array.isArray(action)) return;
    if (action[0] === 'AddTable') results.push({ verb: 'AddTable', from: '', real: idOf(values[at] && values[at].table_id) });
    if (action[0] === 'RenameTable') results.push({ verb: 'RenameTable', from: idOf(action[1]), real: idOf(values[at]) });
  });
  return results;
}

// Les tables qu'un lot vient de créer : leur identifiant réel (rien pour une action dont Grist n'a pas rendu le retour).
export const createdTables = (actions, result) =>
  tableResults(actions, result).filter(entry => entry.verb === 'AddTable' && entry.real).map(entry => entry.real);

// Ce qui défait les tables que le lot a posées sous un nom refusé, de la dernière à la première : une table créée est retirée, une table renommée retrouve
// son nom.
export const undoActions = bad => [...bad].reverse().map(entry =>
  (entry.verb === 'RenameTable' ? ['RenameTable', entry.real, entry.from] : ['RemoveTable', entry.real]));
