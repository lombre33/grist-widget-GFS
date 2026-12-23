// Le balayage des vieux brouillons de l'atelier PDF. Un brouillon de plus de 30 jours est refusé à la reprise (js/atelier/atelier-draft.js), mais il
// restait dans le navigateur tant qu'on ne rouvrait pas l'atelier sur le MÊME document : PDF, signatures posées, texte d'avant caviardage. Ici on les
// retire pour tous les documents, au démarrage de GFS, sans charger l'atelier. Seuls les plans datés et dépassés partent : ce qui est récent, ou qu'on
// ne sait pas dater, reste (règle absolue du porteur : aucun texte tapé ne doit être perdu).

import { idbBackend } from './atelier-draft-idb.js';

export const DRAFT_MAX_AGE_MS = 30 * 24 * 3600 * 1000;
const NAME = 'gfs-atelier';

// `backend` : celui de js/atelier/atelier-draft-idb.js (`get`, `delete`, `keys` sur les casiers `plan` et `blobs`). Rend le nombre de brouillons retirés.
export async function sweepDrafts(backend, now = Date.now()) {
  let removed = 0;
  for (const key of await backend.keys('plan', '')) {
    const record = await backend.get('plan', key);
    if (!Number.isFinite(record?.at) || now - record.at <= DRAFT_MAX_AGE_MS) continue;
    await backend.delete('plan', key);
    for (const blob of await backend.keys('blobs', `${key}/`)) await backend.delete('blobs', blob);
    removed += 1;
  }
  return removed;
}

// Au démarrage : rien ne s'ouvre (donc rien ne se crée) quand le navigateur sait dire qu'il n'y a pas de base ; un navigateur qui refuse le stockage n'arrête
// rien.
export async function sweepOldDrafts(win, backend = () => idbBackend(win)) {
  try {
    const bases = await win.indexedDB?.databases?.();
    if (!win.indexedDB || (bases && !bases.some(base => base.name === NAME))) return 0;
    return await sweepDrafts(backend());
  } catch (error) {
    console.warn('GFS : les vieux brouillons de l\'atelier PDF n\'ont pas été balayés', error);
    return 0;
  }
}
