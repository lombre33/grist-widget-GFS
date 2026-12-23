// Les colonnes d'une table de personnes, reconnues à leur nom (23/12, changement 11 de l'audit de l'interface : la fenêtre courte « Nouvel annuaire » ne
// demande que la table). Rien n'est inventé : une colonne qui ne se reconnaît pas reste vide, la fenêtre montre ce qui sera lu et demande la colonne du nom
// quand elle manque ; tout se change ensuite dans le réglage. Des fonctions pures.

import { normalize } from '../ui/search.js';
import { isPeopleTable } from './annuaire-schema.js';

// Les noms de colonnes, du plus sûr au moins sûr (français et anglais, sans accents ni signes).
const FULL = ['nom complet', 'nom prenom', 'prenom nom', 'nom et prenom', 'full name', 'display name', 'name', 'personne', 'person', 'agent'];
const LAST = ['nom', 'nom de famille', 'nom usuel', 'nom usage', 'last name', 'family name', 'surname'];
const FIRST = ['prenom', 'prenoms', 'first name', 'given name'];
const EMAIL = ['email', 'e mail', 'mail', 'courriel', 'adresse email', 'adresse e mail', 'adresse mail', 'adresse courriel', 'email address',
  'email pro', 'mail pro', 'mel'];
const PHONE = ['telephone', 'tel', 'phone', 'phone number', 'telephone fixe', 'telephone pro', 'numero de telephone', 'portable', 'mobile',
  'telephone portable'];
const TABLES = ['personnes', 'personne', 'people', 'persons', 'annuaire', 'agents', 'personnel', 'personnels', 'staff', 'employes', 'employees',
  'collaborateurs', 'membres', 'members', 'equipe', 'team', 'directory people'];

// « NomComplet », « Nom_complet » et « Nom complet » se comparent pareil.
const plain = id => normalize(String(id).replace(/([a-z\u00e0-\u00ff])([A-Z])/g, '$1 $2')).replace(/[^a-z0-9]+/g, ' ').trim();

const find = (columns, words) => {
  const at = words.map(word => columns.find(col => plain(col.id) === word)).find(Boolean);
  return at ? at.id : '';
};

// { name, first, email, phone } : les identifiants reconnus, ou ''. Seules les colonnes de texte se lisent comme un nom ou une adresse.
export function guessColumns(columns) {
  const texts = columns.filter(col => col.genre === 'text' || col.genre === 'choice');
  const first = find(texts, FIRST);
  const last = find(texts, LAST);
  const full = find(texts, FULL);
  // un nom de famille et un prénom : deux colonnes ; sinon le nom complet, sinon le seul « Nom »
  const split = Boolean(first && last);
  const name = split ? last : (full || last);
  return { name, first: split ? first : '', email: find(texts, EMAIL), phone: find([...texts, ...columns.filter(col => col.genre === 'number')], PHONE) };
}

// La table proposée d'avance : une table du document qui porte un nom de table de personnes et dont le nom et l'adresse se reconnaissent ; '' quand il n'y en
// a pas (la fenêtre propose alors une table neuve). La première dans l'ordre de la liste des mots.
export function guessTable(schema) {
  const names = Object.keys(schema).filter(isPeopleTable);
  for (const word of TABLES) {
    const found = names.find(name => plain(name) === word);
    if (!found) continue;
    const guess = guessColumns(schema[found].columns);
    if (guess.name && guess.email) return found;
  }
  return '';
}
