// Les postes que le champ « postes » du formulaire d'un groupe propose (module Annuaire ; 22/12, « Groupe par poste » ; 23/12, dans le formulaire) : la liste
// des postes avec leurs titulaires. Du code pur : il lit les lignes de la table des postes et celles de la table des personnes que le contrôle a lues, et ne
// parle pas à Grist ; le champ est à js/sharing/poste-field.js, l'écriture à js/annuaire/annuaire-groups-control.js, le plan à
// js/annuaire/annuaire-group-poste-plan.js. Un poste se reconnaît à sa ligne (son numéro), jamais à son nom : renommer un poste ne casse rien.

// Le texte d'une cellule : un libellé simple, ou le premier maillon d'une liste ; vide quand la cellule n'a rien d'affichable.
function textOf(value) {
  if (Array.isArray(value)) return value.length > 1 && value[0] === 'L' ? textOf(value[1]) : '';
  return value === null || value === undefined || typeof value === 'object' ? '' : String(value).trim();
}

// Les postes à proposer : [{ id (la ligne), label, holders (combien de fiches portent ce poste), names (leurs noms, pour l'info-bulle) }], triés par libellé
// (les nombres comme des nombres). `postRows` : les lignes de la table des postes ; `people` : celles de la table des personnes ; `column` : la colonne du
// poste dans les personnes ; `label` : la colonne qui nomme un poste (ou '' : le numéro de la ligne) ; `who` : la colonne qui nomme une personne (ou '' : son
// adresse, ou rien). Un poste sans libellé s'appelle « #n » : jamais une ligne sans nom, jamais une ligne retirée.
export function posteChoices({ postRows, people, column, label, who = '', mail = '' }) {
  const held = new Map();
  for (const person of people || []) {
    const id = Number(person[column]);
    if (!Number.isInteger(id) || id <= 0) continue;
    const name = (who && textOf(person[who])) || (mail && textOf(person[mail])) || '';
    held.set(id, [...(held.get(id) || []), name]);
  }
  return (postRows || []).map(row => ({ id: row.id, label: (label && textOf(row[label])) || `#${row.id}`, holders: (held.get(row.id) || []).length,
    names: (held.get(row.id) || []).filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })) }))
    .sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }) || a.id - b.id);
}
