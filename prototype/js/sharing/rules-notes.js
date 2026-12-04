// Ce que toutes les règles du partage ont en commun (js/sharing/sharing-model.js, js/sharing/hardening.js) : la note que Grist joint à chaque règle de GFS,
// la façon de les reconnaître, et de lire celles d'une table ou d'un groupe de colonnes dans les tables internes de Grist. Du code sans effet de bord.

export const NOTE = 'GFS : Partages · ';
const NOTE_ANY = /^\s*GFS\s*:\s*Partages\b/i;
export const isSharingNote = memo => NOTE_ANY.test(String(memo ?? ''));
const GFS_ANY = /^\s*GFS\s*:/i;
export const isGfsNote = memo => GFS_ANY.test(String(memo ?? ''));

// Une règle de GFS : sa formule, ses droits, sa note (le préfixe se pose ici, une fois), et ce qu'elle ajoute (`extra`).
export const rule = (formulaText, rights, memo, extra = {}) => ({ formula: formulaText, rights, memo: `${NOTE}${memo}`, ...extra });

export const byResource = existing => new Map(existing.resources.map(resource => [resource.id, resource]));
// Les règles d'une table (toutes ses ressources : la table entière, puis ses colonnes seules).
export const onTable = (existing, tableId) => {
  const map = byResource(existing); return existing.rules.filter(item => (map.get(item.resource) || {}).tableId === tableId); };
// Les règles d'un seul groupe de colonnes d'une table (`colIds` : la liste que Grist garde, « * » pour la table entière).
export const onColumns = (existing, tableId, colIds) => {
  const map = byResource(existing);
  return existing.rules.filter(item => { const found = map.get(item.resource) || {}; return found.tableId === tableId && String(found.colIds) === colIds; });
};
