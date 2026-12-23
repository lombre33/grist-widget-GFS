// « Accès d'une personne », lot 2 (22/12 ; contrats 11.7, point 13.q) : retirer et remplacer un accès, ligne à ligne. Du code pur : chaque plan dit ce qui
// s'écrit (`actions`, une seule `applyUserActions`) et de quoi la question parle (`preview`) ; rien ne se lit ni ne s'écrit ici (js/sharing/people-actions.js
// pose les questions et écrit). Règles tenues :
//   - jamais l'auteur d'une ligne de partage ne se réécrit (`Author` et `AuthorAccess` sont ceux de Grist) : remplacer, c'est changer `Person` ;
//   - une ligne « Aucun accès » (une exception) n'est pas un accès : elle reste quand on remplace tout, elle se retire seule ;
//   - un accès par un groupe ne se retire que du groupe (un propriétaire, un groupe tapé dans GFS) ou par une exception à l'adresse de la personne ;
//   - on n'écrit que ce qu'un rôle a le droit d'écrire (mesuré, faits vérifiés 348 et 351) : un administrateur d'espace, que des lignes de ses espaces.

import { GROUPS_TABLE, SHARES_TABLE, shareRecord, spaceTarget } from './sharing-model.js';
import { lineOf, rankOf, stronger } from './people-model.js';

const lower = value => String(value ?? '').trim().toLowerCase();

// Les adresses d'un groupe tapé dans GFS : une par ligne, ou séparées par des virgules (comme la formule de `Members`).
export const memberList = text => String(text ?? '').replace(/,/g, '\n').split('\n').map(item => item.trim()).filter(Boolean);

// Qui peut écrire cette ligne : un propriétaire toutes ; un administrateur du document toutes ; un administrateur d'espace celles de ses espaces (la cible
// `espace:<clé>` et celles de ses dossiers, `dossier:<clé>/…` ; le dossier d'un autre espace, jamais).
export function canWriteLine(state, line) {
  if (state.owner === true) return true;
  const admin = state.admin;
  if (!admin) return false;
  return admin.kind === 'document' || ((line.kind === 'space' || line.kind === 'folder') && admin.keys.includes(line.space));
}

// Les groupes ne s'écrivent que par un propriétaire (les adresses d'un groupe sont à lui seul : mesuré), et seulement ceux qu'on a tapés dans GFS.
export const canEditGroup = (state, group) => state.owner === true && group.origin === 'typed';

// Ce qu'une administration qu'on retire ou qu'on passe à quelqu'un d'autre fait perdre à ce que la personne a donné en simple éditrice ou éditeur : ces
// lignes ne valent plus (`Valid` ne compte pas l'administration de qui n'administre plus). `given` : les lignes que la personne a écrites (people-model).
// L'administration `line` couvre-t-elle ce que `item` (une ligne donnée) vise ? (le document entier, un espace et ses dossiers, ou la cible exacte)
export function covers(line, item) {
  if (line.kind === 'root') return true;
  return line.kind === 'space' ? item.space === line.space && ['space', 'folder'].includes(item.kind) : item.target === line.target;
}

export function givenLost(line, given) {
  if (line.right !== 'admin') return 0;
  return (given || []).filter(item => !item.authorOwner && covers(line, item)).length;
}

// Retirer une ligne : { ok, actions }.
export function planRemoveLine(line) {
  return line && line.id ? { ok: true, actions: [['RemoveRecord', SHARES_TABLE, line.id]] } : { ok: false, reason: 'missing' };
}

// La fin d'accès la plus lointaine de deux : une ligne sans fin vaut pour toujours.
const latest = (a, b) => (a && b ? Math.max(a, b) : null);

// Remplacer la personne d'une ligne par `to`. `shares` : les lignes de `GFS_Shares` d'à présent. Si `to` a déjà une ligne sur la même cible, les deux se
// fondent : le droit le plus fort, la fin la plus lointaine, le téléchargement si l'une l'a ; la ligne de la personne remplacée est retirée. Une exception
// (« Aucun accès ») d'un côté seulement n'est pas fondue : c'est un conflit que la personne règle d'abord.
// Rend { ok, actions, merge: null | { twin, right } } ou { ok: false, reason: 'same' | 'conflict' | 'missing' }.
export function planReplaceLine({ line, to, shares }) {
  const dest = lower(to);
  if (!line || !line.id || !dest) return { ok: false, reason: 'missing' };
  if (dest === line.whoL) return { ok: false, reason: 'same' };
  const twin = (shares || []).map(lineOf).find(item => item.id !== line.id && item.target === line.target && item.whoL === dest);
  if (!twin) return { ok: true, merge: null, actions: [['UpdateRecord', SHARES_TABLE, line.id, { Person: String(to).trim() }]] };
  if ((twin.right === 'aucun') !== (line.right === 'aucun')) return { ok: false, reason: 'conflict', twin };
  const right = stronger(twin.right, line.right);
  const end = latest(twin.end, line.end);
  const download = twin.download || line.download;
  const changed = right !== twin.right || end !== (twin.end || null) || download !== twin.download;
  return { ok: true, merge: { twin, right }, actions: [...(changed && rankOf(right) > 0 ? [['UpdateRecord', SHARES_TABLE, twin.id, { Right: right, End: end,
    Download: download }]] : []), ['RemoveRecord', SHARES_TABLE, line.id]] };
}

// Les adresses d'un groupe tapé, la personne retirée ou remplacée. `to` : null pour retirer. Rend { ok, actions, people } ; { ok: false, reason: 'absent' }
// quand l'adresse n'est pas dans la liste tapée (le groupe a été changé depuis la lecture).
export function planGroupMember({ group, person, to = null }) {
  const me = lower(person);
  const members = memberList(group && group.here);
  if (!group || !group.id || !me || !members.some(item => lower(item) === me)) return { ok: false, reason: 'absent' };
  const kept = members.filter(item => lower(item) !== me);
  const already = to ? kept.some(item => lower(item) === lower(to)) : false;
  const people = to && !already ? members.map(item => (lower(item) === me ? String(to).trim() : item)) : kept;
  return { ok: true, people, already, actions: [['UpdateRecord', GROUPS_TABLE, group.id, { People: people.join('\n') }]] };
}

// L'exception « Aucun accès ici » sur un espace : une ligne « Aucun accès » à l'adresse de la personne. Si une ligne directe à son adresse y existe, elle part
// dans la même écriture (deux lignes de la même personne sur la même cible se contrediraient). Rend { ok, actions, replaces } ou { ok: false, reason }.
export function planException({ space, person }) {
  if (!space || !space.key) return { ok: false, reason: 'missing' };
  if (space.exception) return { ok: false, reason: 'already' };
  const record = shareRecord({ target: spaceTarget(space.key), who: person, right: 'aucun' });
  if (!record) return { ok: false, reason: 'missing' };
  return { ok: true, replaces: space.direct || null, actions: [...(space.direct ? [['RemoveRecord', SHARES_TABLE, space.direct.id]] : []),
    ['AddRecord', SHARES_TABLE, null, record]] };
}

// Retirer l'exception : les accès de la personne reviennent comme avant. Rend { ok, actions }.
export const planExceptionRemove = ({ space }) => (space && space.exception ? planRemoveLine(space.exception) : { ok: false, reason: 'missing' });
