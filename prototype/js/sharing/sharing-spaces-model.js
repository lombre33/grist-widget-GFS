// Les espaces, vus par les écrans (lot 4b) : la clé d'un espace, la liste pour la fenêtre, et les plans de création, de suppression et de rôle d'un groupe. Du
// code pur, sorti de js/sharing/sharing-model.js (qui l'exporte toujours, sous les mêmes noms) pour que celui-ci reste sous les 600 lignes de code de l'outil
// d'audit. Les constantes et `shareRecord` sont celles du modèle : l'import circulaire n'est lu qu'à l'appel des fonctions, jamais pendant l'évaluation des
// modules.

import { SHARES_TABLE, SPACES_TABLE, PLACE_TABLE, GROUP_PREFIX, isGroup, spaceTarget, shareRecord } from './sharing-model.js';

// La clé d'un espace d'après son nom : minuscules, sans accent, tirets ; unique parmi `taken`. Rend '' si le nom ne donne rien.
export function spaceKey(name, taken = []) {
  const base = String(name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  if (!base) return '';
  const used = new Set(taken);
  let key = base;
  for (let at = 2; used.has(key); at += 1) key = `${base}-${at}`;
  return key;
}

// Les espaces pour la fenêtre : { id, key, name, people (qui y a accès), groups: [{ id (la ligne de partage), group, right }] }, triés par nom. `shares` : les
// lignes de GFS_Shares.
export function spacesOf(spaceRows, shareRows) {
  return (spaceRows || []).filter(row => row.Key && row.Name).map(row => ({
    id: row.id, key: String(row.Key), name: String(row.Name), people: Array.isArray(row.Sees) ? row.Sees.filter(item => typeof item === 'string').length : 0,
    groups: (shareRows || []).filter(share => share.Target === spaceTarget(row.Key) &&
      isGroup(share.Person)).map(share => ({ id: share.id, group: String(share.Person).slice(1), right: share.Right })),
  })).sort((a, b) => a.name.localeCompare(b.name));
}

// Créer un espace : la ligne, et la personne qui le crée y entre (écriture : elle le voit, y range des fichiers ; sans cela un espace neuf est « vide de
// monde » et on ne l'y retrouve pas) ; aucun groupe n'y entre tant qu'on ne l'a pas dit. `creator` : l'adresse de la personne, ou rien. Refuse un nom vide ou
// déjà pris.
export function planSpaceAdd(spaceRows, name, creator = '') {
  const clean = String(name ?? '').replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > 60) return { ok: false, reason: 'invalid' };
  if ((spaceRows || []).some(row => String(row.Name || '').trim().toLowerCase() === clean.toLowerCase())) return { ok: false, reason: 'exists' };
  const key = spaceKey(clean, (spaceRows || []).map(row => row.Key));
  if (!key) return { ok: false, reason: 'invalid' };
  const member = shareRecord({ target: spaceTarget(key), who: String(creator ?? '').trim().toLowerCase(), right: 'ecriture' });
  return { ok: true, key, actions: [['AddRecord', SPACES_TABLE, null, { Key: key, Name: clean }],
    ...(member ? [['AddRecord', SHARES_TABLE, null, member]] : [])] };
}

// Supprimer un espace : sa ligne, les partages de l'espace et de ses dossiers, et les placements (les fichiers restent, simplement hors de l'espace).
export function planSpaceRemove(space, shareRows, placeRows) {
  if (!space) return { ok: false, reason: 'none' };
  const mine = target => target === spaceTarget(space.key) || String(target).startsWith(`dossier:${space.key}/`);
  const shares = (shareRows || []).filter(share => mine(share.Target)).map(share => share.id);
  const places = (placeRows || []).filter(place => place.Space === space.key).map(place => place.id);
  return { ok: true, actions: [...(shares.length ? [['BulkRemoveRecord', SHARES_TABLE, shares]] : []),
    ...(places.length ? [['BulkRemoveRecord', PLACE_TABLE, places]] : []), ['RemoveRecord', SPACES_TABLE, space.id]] };
}

// Donner à un groupe un rôle dans l'espace (lecture ou écriture), le changer ou le retirer (`right` null). L'administration d'un espace n'est pas encore donnée
// à un groupe.
export function planSpaceGroup(space, shareRows, group, right) {
  const name = String(group ?? '').replace(/^#/, '');
  if (!space || !name) return { ok: false, reason: 'invalid' };
  const current = (shareRows || []).find(share => share.Target === spaceTarget(space.key) && String(share.Person) === `${GROUP_PREFIX}${name}`);
  if (!right) return current ? { ok: true, actions: [['RemoveRecord', SHARES_TABLE, current.id]] } : { ok: true, actions: [] };
  if (!['lecture', 'ecriture'].includes(right)) return { ok: false, reason: 'invalid' };
  if (current) return { ok: true, actions: [['UpdateRecord', SHARES_TABLE, current.id, { Right: right }]] };
  return { ok: true, actions: [['AddRecord', SHARES_TABLE, null, shareRecord({ target: spaceTarget(space.key), who: `${GROUP_PREFIX}${name}`, right })]] };
}
