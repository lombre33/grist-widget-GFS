// `actions.lieux` du manifeste (contrats 2.7, point 10) : l'app pose une colonne Référence vers la table des lieux de GFS ; GFS lui dit alors où est cette
// table (`lieux`, 5.4, point 21) et laisse passer la colonne d'aide `$colonne.colonne` sans la capacité `formules` (3.4, point 9). Un manifeste qui n'en parle
// pas ne change pas.

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function checkPlaces(manifest, errors) {
  const actions = isObject(manifest.actions) ? manifest.actions : {};
  const places = actions.lieux;
  if (places === undefined) return;
  if (!isObject(places)) { errors.push('actions.lieux : objet attendu'); return; }
  if (places.reference !== undefined && typeof places.reference !== 'boolean') errors.push('actions.lieux.reference : true ou false attendu');
}
