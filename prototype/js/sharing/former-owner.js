// Les partages d'un ancien propriétaire (défaut 6 de l'audit du 25/11 ; choix du porteur, 04/12 : « Un écran pour les retirer » ; contrats 11.7, point 18). Une
// ligne de partage garde le rôle que son auteur avait en l'écrivant (`AuthorAccess`, écrit par Grist, jamais changé) : quand un propriétaire est rétrogradé, ce
// qu'il a donné, ou s'est donné (une administration de tout le document, par exemple), reste valable. Grist ne dit pas à GFS qui est propriétaire (le jeton
// d'un widget ne lit pas la liste des accès, mesuré) : c'est la personne qui gère les partages qui désigne l'ancien propriétaire, dans la liste de ceux qui ont
// écrit des lignes en propriétaire. Du code sans effet de bord.

import { SHARES_TABLE } from './sharing-model.js';

const addressOf = row => String(row.Author ?? '').trim().toLowerCase();
const byOwner = row => row.AuthorOwner === true && addressOf(row) !== '';

// Les adresses qui ont écrit des lignes en tant que propriétaire : [{ address, count }], les plus nombreuses d'abord, puis par adresse.
export function ownerAuthors(rows) {
  const seen = new Map();
  for (const row of (rows || []).filter(byOwner)) seen.set(addressOf(row), (seen.get(addressOf(row)) || 0) + 1);
  return [...seen].map(([address, count]) => ({ address, count })).sort((a, b) => b.count - a.count || a.address.localeCompare(b.address));
}

// Retirer ce que cette personne a donné ou s'est donné en tant que propriétaire. Rend { ok: true, actions, count, self } (`self` : les lignes qui la visent
// elle-même) ou { ok: false, reason: 'none' } quand elle n'en a écrit aucune. Les lignes que cette personne a écrites en simple éditeur ne sont pas touchées :
// leur validité se lit dans les administrateurs du fichier, qui ne comptent plus les siennes.
export function planFormerOwner(rows, address) {
  const who = String(address ?? '').trim().toLowerCase();
  const mine = (rows || []).filter(row => byOwner(row) && addressOf(row) === who);
  if (!who || !mine.length) return { ok: false, reason: 'none' };
  const self = mine.filter(row => String(row.Person ?? '').trim().toLowerCase() === who).length;
  return { ok: true, actions: [['BulkRemoveRecord', SHARES_TABLE, mine.map(row => row.id)]], count: mine.length, self };
}
