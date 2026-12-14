// Les groupes de valeurs d'un filtre (retour du porteur, 14/12 : « des menus déroulants à n niveaux : une première catégorie qui prend tout ce qui est en
// dessous, un clic pour ouvrir le volet, et en dessous les autres, sélectionnables à l'unité »). Un champ de l'annuaire (`fields[i].groups`) range ses valeurs
// en groupes, qui contiennent eux-mêmes des groupes : { name, values: [valeur…], groups: [groupe…] }. Cocher un groupe dans le filtre coche toutes les valeurs
// qu'il contient, dessous compris ; chaque valeur reste cochable seule. Le réglage vit dans la définition de l'annuaire (« Modifier le champ »), rien n'est
// écrit dans la table. Des fonctions sans effet de bord, essayées sous Node (test/annuaire-value-groups.test.mjs).

export const GROUP_DEPTH = 4; // niveaux de groupes au plus : un groupe, ses sous-groupes…
export const GROUP_NAME_MAX = 60;

const text = value => (typeof value === 'string' ? value.trim() : '');

// Les groupes d'un champ lus dans la définition : toujours complets, sans rien d'inconnu. Un groupe sans nom est écarté ; une valeur n'est que dans un groupe
// (la première fois qu'elle apparaît gagne) ; au-delà de `GROUP_DEPTH` niveaux, les sous-groupes sont écartés.
export function readGroups(input, depth = 1, seen = new Set()) {
  if (!Array.isArray(input) || depth > GROUP_DEPTH) return [];
  const out = [];
  for (const node of input) {
    const name = node && typeof node === 'object' ? text(node.name).slice(0, GROUP_NAME_MAX) : '';
    if (!name) continue;
    const values = [...new Set((Array.isArray(node.values) ? node.values : []).map(text).filter(Boolean))].filter(value => !seen.has(value));
    values.forEach(value => seen.add(value));
    out.push({ name, values, groups: readGroups(node.groups, depth + 1, seen) });
  }
  return out;
}

// Toutes les valeurs d'un groupe, dessous compris, dans l'ordre où le groupe les range.
export const valuesIn = node => [...node.values, ...node.groups.flatMap(valuesIn)];

// Cocher ou décocher un groupe d'un clic : toutes ses valeurs sont déjà cochées, on les décoche ; sinon on les coche toutes (celles qui l'étaient restent).
export function toggledMany(chosen, values) {
  const set = new Set(chosen || []);
  const all = values.length > 0 && values.every(value => set.has(value));
  for (const value of values) { if (all) set.delete(value); else set.add(value); }
  return set;
}

// L'état de la case d'un groupe : « true » (tout est coché), « mixed » (une partie), « false » (rien).
export function groupState(values, chosen) {
  const set = chosen || new Set();
  const n = values.filter(value => set.has(value)).length;
  return n === 0 ? 'false' : (n === values.length ? 'true' : 'mixed');
}

// Le dessin d'un filtre à groupes : `entries` ({ value, count }, les valeurs que les personnes portent), `groups` (ce que `readGroups` rend), `countOf(Set de
// valeurs)` (combien de personnes ont l'une d'elles). Rend { groups, loose } : les groupes qui ont au moins une valeur présente, chacun
// { name, path (« 0.2 » : sa place dans la définition, stable), own (les entrées rangées dans ce groupe), groups, all (toutes les valeurs dessous), count },
// et `loose`, les entrées qu'aucun groupe ne range. Rien (`{}`) quand aucun groupe n'a de valeur présente : le filtre reste à plat.
export function groupLayout(entries, groups, countOf) {
  const byValue = new Map(entries.map(entry => [entry.value, entry]));
  const used = new Set();
  const build = (node, at, prefix) => {
    const path = prefix ? `${prefix}.${at}` : String(at);
    const own = node.values.map(value => byValue.get(value)).filter(Boolean);
    own.forEach(entry => used.add(entry.value));
    const children = node.groups.map((child, index) => build(child, index, path)).filter(Boolean);
    const all = [...own.map(entry => entry.value), ...children.flatMap(child => child.all)];
    return all.length ? { name: node.name, path, own, groups: children, all, count: countOf(new Set(all)) } : null;
  };
  const tree = (groups || []).map((node, at) => build(node, at, '')).filter(Boolean);
  return tree.length ? { groups: tree, loose: entries.filter(entry => !used.has(entry.value)) } : {};
}
