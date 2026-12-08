// Ce que contient une liste de diffusion AUJOURD'HUI (module Annuaire, demande du porteur du 08/12) : les personnes qu'elle désigne d'après l'annuaire tel
// qu'il est lu, jamais d'après une copie. Du code sans effet de bord, essayé sous Node (test/annuaire-lists.test.mjs) ; la forme d'une liste est à
// js/annuaire/annuaire-lists.js, les fenêtres à js/annuaire/annuaire-lists-window.js.
//
// Un poste suit celui qui l'occupe : si la personne change, c'est l'adresse de la suivante qui part. Une personne reste, quel que soit son poste. Ce qui ne
// désigne plus personne (un poste vacant, une personne ou une structure qu'on ne trouve plus) n'est jamais retiré en silence : la ligne reste dans la liste,
// avec sa raison (`issue`), et c'est la fenêtre qui la montre grisée avec un bouton pour la régler.

import { findNode, peopleIn, filterPeople, nodeId } from './annuaire-model.js';
import { addressesOf } from './annuaire-mail.js';

const SEP = '\u001f';

// Le chemin écrit d'une structure (« Pôle Ressources › Direction des finances ») d'après son identifiant ; '' pour tout l'annuaire.
export function nodePath(id, rootName = '') {
  if (!id) return rootName;
  return id.split(SEP).filter(Boolean).map(part => part.slice(part.indexOf(':') + 1)).join(' › ');
}

// La personne est-elle dans cette structure ou dessous ? (« 1:B » n'est pas le début de « 1:Beta » : la frontière est le séparateur.)
function inNode(person, node, levels) {
  if (!node) return true;
  const id = nodeId(person, levels);
  return id === node || id.startsWith(`${node}${SEP}`);
}

// Les personnes qu'une ligne désigne et ce qui cloche : { people, issue } ; `issue` : 'gone' (la structure ou la personne n'existe plus), 'vacant' (un poste
// que personne n'occupe), 'empty' (une structure ou un tag sans personne), ou null. `ctx` : { people (triées), tree, levels, byRow }.
export function holdersOf(line, ctx) {
  let people = [];
  let issue = null;
  if (line.kind === 'node') {
    const node = findNode(ctx.tree, line.node);
    const inside = node ? (line.below ? peopleIn(node) : [...node.own]) : [];
    people = line.where ? filterPeople(inside, { filters: Object.fromEntries(line.where.map(tag => [tag.key, new Set(tag.values)])) }) : inside;
    issue = node ? null : 'gone';
  } else if (line.kind === 'tag') {
    people = filterPeople(ctx.people, { filters: { [line.key]: new Set(line.values) } });
  } else if (line.kind === 'post') {
    people = ctx.people.filter(person => person.title === line.title && inNode(person, line.node, ctx.levels));
    issue = people.length ? null : 'vacant';
  } else {
    const person = ctx.byRow.get(line.row);
    people = person ? [person] : [];
    issue = person ? null : 'gone';
  }
  return { people, issue: issue || (people.length ? null : 'empty') };
}

// Le contexte de lecture d'une liste : les personnes (dans l'ordre de l'annuaire), sa hiérarchie, ses niveaux.
export const listContext = ({ people, tree, levels }) => ({ people, tree, levels, byRow: new Map(people.map(person => [person.row, person])),
  order: new Map(people.map((person, at) => [person.row, at])) });

// Une liste lue : {
//   lines: [{ line, people, count, issue }]  (les lignes `include`, `count` : les personnes qui restent une fois les exceptions retirées),
//   except: [{ line, people, issue }],
//   members: [personne] (une fois chacune, dans l'ordre de l'annuaire), rows: [{ person | null, line, also, issue }] (pour l'écran des membres : une ligne
//   par personne, groupées par ligne de la liste ; une ligne sans personne y figure avec sa raison),
//   addresses: [adresse] (sans doublon), noAddress: [personne] (membres sans adresse), vacant: n (lignes sans personne) }
export function resolveList(list, ctx) {
  const except = list.except.map(line => ({ line, ...holdersOf(line, ctx) }));
  const out = new Set(except.flatMap(each => each.people.map(person => person.row)));
  const seen = new Map();
  const rows = [];
  const lines = list.include.map((line, at) => {
    const found = holdersOf(line, ctx);
    const kept = found.people.filter(person => !out.has(person.row));
    for (const person of kept) {
      if (seen.has(person.row)) seen.get(person.row).also.push(at);
      else { const row = { person, line: at, also: [], issue: null }; seen.set(person.row, row); rows.push(row); }
    }
    if (!kept.length && found.issue) rows.push({ person: null, line: at, also: [], issue: found.issue });
    return { line, people: found.people, count: kept.length, issue: found.issue };
  });
  const members = [...seen.values()].map(row => row.person).sort((a, b) => ctx.order.get(a.row) - ctx.order.get(b.row));
  return { lines, except, members, rows, addresses: addressesOf(members), noAddress: members.filter(person => !String(person.email || '').trim()),
    vacant: rows.filter(row => !row.person).length };
}

const tagLabel = tag => `${tag.label || tag.key} : ${tag.values.join(', ')}`;

// Le texte d'une ligne : « Pôle Ressources › Direction des finances », « Compétences : Budget, Marchés publics », « Directeur des finances », « Nathan
// Roussel » (le nom d'aujourd'hui quand la personne existe encore, celui du choix sinon).
export function lineLabel(line, ctx) {
  if (line.kind === 'node') return [nodePath(line.node, ctx.tree.name), ...(line.where || []).map(tagLabel)].join(' · ');
  if (line.kind === 'tag') return tagLabel(line);
  if (line.kind === 'post') return line.node ? `${line.title} · ${nodePath(line.node)}` : line.title;
  const person = ctx.byRow.get(line.row);
  return person ? person.name : line.name;
}

// Les structures qu'on peut choisir : toutes, du haut vers le bas ; [{ id, label (le chemin), count (les personnes dedans et dessous), depth }].
export function listNodes(tree) {
  const out = [{ id: tree.id, label: tree.name, count: tree.count, depth: 0 }];
  const walk = (node, depth) => {
    for (const child of node.ch) { out.push({ id: child.id, label: nodePath(child.id), count: child.count, depth }); walk(child, depth + 1); }
  };
  walk(tree, 1);
  return out;
}

// Les postes qu'on peut choisir : chaque intitulé avec la structure où il se trouve, et « partout » quand le même intitulé est dans plusieurs structures ;
// [{ title, node, count }] triés par intitulé. Un intitulé vide n'est pas un poste.
export function listPosts(people, levels) {
  const found = new Map();
  const everywhere = new Map();
  for (const person of people) {
    if (!person.title) continue;
    const node = nodeId(person, levels);
    const key = `${person.title}\u0000${node}`;
    found.set(key, { title: person.title, node, count: (found.has(key) ? found.get(key).count : 0) + 1 });
    everywhere.set(person.title, (everywhere.get(person.title) || 0) + 1);
  }
  const places = new Map();
  for (const each of found.values()) places.set(each.title, (places.get(each.title) || 0) + 1);
  const wide = [...everywhere].filter(([title]) => places.get(title) > 1).map(([title, count]) => ({ title, node: '', count }));
  return [...found.values(), ...wide].sort((a, b) => a.title.localeCompare(b.title, 'fr') || a.node.localeCompare(b.node, 'fr'));
}
