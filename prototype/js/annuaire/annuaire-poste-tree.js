// Les postes et les personnes rangés dans l'organigramme (23/12, « Choisir dans l'organigramme » : un arbre à gauche, des cases à droite) : de quoi choisir les
// postes et les personnes d'un groupe par la hiérarchie de l'annuaire. Du code pur : il lit ce que l'annuaire a déjà lu (js/annuaire/annuaire-model.js) et ne
// parle pas à Grist ; la fenêtre est à js/sharing/org-pick-window.js, ses gestes à js/sharing/org-pick-model.js.
//
// Un poste se range là où ses titulaires se rangent (leur chemin dans la hiérarchie) ; un poste vacant, là où sa propre ligne le place quand les niveaux
// passent par la colonne du poste (« Poste › Structure › … ») ; sinon à la racine : jamais un poste perdu, jamais un poste qu'on ne peut pas cocher (23/12 :
// « un poste vacant se coche »). Les nœuds ont les identifiants de l'organigramme de l'annuaire (le chemin des niveaux), donc ceux d'un groupe de
// l'organigramme.

import { buildTree, followPath, lookup, nodeId } from './annuaire-model.js';

// Les niveaux d'un poste sans titulaire : ceux que sa ligne désigne, pour les niveaux dont le chemin passe par la colonne du poste ; '' pour les autres.
function vacantLevels({ config, schema, data, posteTable, column }, id) {
  const ctx = { ...lookup(data), schema };
  const at = ctx.at(posteTable, id);
  return config.levels.map(level => (at >= 0 && level.path[0] === column ? followPath(ctx, posteTable, at, level.path.slice(1))[0] || '' : ''));
}

// Les personnes de l'annuaire avec le poste qu'elles tiennent : [{ kind: 'person', row, name, email, levels, poste (le numéro de ligne, 0 sans) }].
function peopleOf({ people, data, table, column }) {
  const cells = data[table] || {};
  const at = new Map((cells.id || []).map((id, i) => [id, i]));
  return (people || []).map(person => {
    const held = Number((Array.isArray(cells[column]) ? cells[column] : [])[at.get(person.row)]);
    return { kind: 'person', row: person.row, name: person.name, email: String(person.email || '').trim().toLowerCase(), levels: person.levels,
      poste: Number.isInteger(held) && held > 0 ? held : 0 };
  });
}

// opts : { people (les personnes de l'annuaire), config, schema, data (les tables lues), table (celle des personnes), column (la colonne du poste), posteTable,
//   postes ([{ id, label }], voir `posteChoices`), rootName }.
// Rend { nodes: [{ id, name, depth, parent, kids: [id], postes: [numéros, ici et dessous], people: [numéros de ligne, ici et dessous] }] (dans l'ordre de
// l'arbre, la racine d'abord, id ''), postes: [{ id, label, node, holders: [{ row, name, email }] }], people: [{ row, name, email, poste (son libellé), node }]
// }.
export function posteTree(opts) {
  const { config, postes, rootName } = opts;
  const persons = peopleOf(opts);
  const heldBy = new Map();
  for (const person of persons) if (person.poste) heldBy.set(person.poste, [...(heldBy.get(person.poste) || []), person]);
  const items = [...persons, ...postes.map(poste => {
    const holders = heldBy.get(poste.id) || [];
    return { kind: 'poste', id: poste.id, label: poste.label, holders, levels: holders.length ? holders[0].levels : vacantLevels(opts, poste.id) };
  })];
  const root = buildTree(items, config.levels, rootName);
  const nodes = [];
  const placed = new Map(); // « poste12 », « person7 » → le nœud où l'article se range
  const walk = (node, parent, depth) => {
    const own = { id: node.id, name: node.name, depth, parent, kids: node.ch.map(kid => kid.id), postes: [], people: [] };
    nodes.push(own);
    for (const item of node.own) {
      const poste = item.kind === 'poste';
      placed.set(`${item.kind}${poste ? item.id : item.row}`, node.id);
      (poste ? own.postes : own.people).push(poste ? item.id : item.row);
    }
    for (const kid of node.ch) {
      const below = walk(kid, node.id, depth + 1);
      own.postes.push(...below.postes);
      own.people.push(...below.people);
    }
    return own;
  };
  walk(root, null, 0);
  const labels = new Map(postes.map(poste => [poste.id, poste.label]));
  return { nodes,
    postes: items.filter(item => item.kind === 'poste').map(item => ({ id: item.id, label: item.label, node: placed.get(`poste${item.id}`) ?? '',
      holders: item.holders.map(person => ({ row: person.row, name: person.name, email: person.email })) })),
    people: persons.map(person => ({ row: person.row, name: person.name, email: person.email, poste: labels.get(person.poste) || '',
      node: placed.get(`person${person.row}`) ?? nodeId(person, config.levels) })) };
}
