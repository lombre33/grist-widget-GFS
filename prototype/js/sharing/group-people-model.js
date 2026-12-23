// Qui est dans le groupe (23/12, « il faut un listing propre, un par ligne, des filtres, pour voir qui est présent dans un groupe ») : les personnes que le
// groupe prend aujourd'hui, une par ligne, avec ce qui les y met (un poste, un service suivi, une adresse tapée). Du code pur : il lit l'organigramme des
// postes (js/annuaire/annuaire-poste-tree.js) et ce que le formulaire a choisi ; la fenêtre est à js/sharing/group-people-window.js.

import { matchesWords, normalize, words } from '../ui/search.js';

export const VIAS = Object.freeze(['poste', 'service', 'address']);
export const SORTS = Object.freeze(['name', 'poste', 'where', 'via']);

// Les personnes du groupe : [{ key, name, email, poste (son libellé), where (son niveau le plus bas), via ([…VIAS]), mail (a une adresse : sans, le groupe ne
// peut pas la prendre : la ligne est grisée, jamais masquée) }]. `tree` : l'organigramme des postes ; `ids` : les postes du groupe ; `follow` : ses services
// suivis ; `addresses` : ses adresses tapées. Chaque personne une fois, avec toutes les raisons qui l'y mettent.
export function peopleOfGroup({ tree, ids = [], follow = [], addresses = [] }) {
  const found = new Map();
  const byRow = new Map(tree.people.map(person => [person.row, person]));
  const byMail = new Map(tree.people.filter(person => person.email).map(person => [person.email, person]));
  const nodeName = id => (tree.nodes.find(node => node.id === id) || { name: '' }).name;
  const put = (person, via) => {
    const key = person.email || `row:${person.row}`;
    const entry = found.get(key) || { key, name: person.name || '', email: person.email || '', poste: person.poste || '', where: nodeName(person.node), via: [],
      mail: Boolean(person.email) };
    if (!entry.via.includes(via)) entry.via.push(via);
    found.set(key, entry);
  };
  const wanted = new Set(ids);
  for (const poste of tree.postes.filter(each => wanted.has(each.id))) {
    for (const holder of poste.holders) put(byRow.get(holder.row) || { ...holder, poste: poste.label, node: poste.node }, 'poste');
  }
  const followed = new Set(follow);
  for (const node of tree.nodes.filter(each => followed.has(each.id))) for (const row of node.people) if (byRow.has(row)) put(byRow.get(row), 'service');
  for (const address of addresses) put(byMail.get(address) || { name: '', email: address, poste: '', node: '' }, 'address');
  return [...found.values()];
}

const collate = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });

// Ce que le listing montre : les lignes qui répondent à la recherche (les mots dans n'importe quel ordre, accents et casse ignorés) et à l'origine choisie
// (`via` : 'all' ou l'une de VIAS), triées par `sort` (l'une de SORTS ; `dir` 1 ou -1), à égalité par nom. Les lignes d'avant ne sont pas modifiées.
export function viewOf(rows, { query = '', via = 'all', sort = 'name', dir = 1 } = {}) {
  const needles = words(query);
  const key = row => (sort === 'via' ? row.via.join(',') : row[sort] || '');
  return rows.filter(row => (via === 'all' || row.via.includes(via)) && matchesWords(needles, normalize(`${row.name} ${row.email} ${row.poste} ${row.where}`)))
    .sort((a, b) => dir * collate(key(a), key(b)) || collate(a.name || a.email, b.name || b.email));
}

// Combien de lignes pour chaque origine (le compte des boutons du filtre) : { all, poste, service, address }.
export function countsOf(rows) {
  return { all: rows.length, ...Object.fromEntries(VIAS.map(kind => [kind, rows.filter(row => row.via.includes(kind)).length])) };
}
