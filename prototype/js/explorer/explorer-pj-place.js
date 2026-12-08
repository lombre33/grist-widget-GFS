// Revenir dans « Pièces jointes de Grist » par une flèche de la barre ou par un rechargement (retour du porteur, 08/12 : « la flèche retour du panneau
// flottant ramène à la racine et pas au bon endroit dans l'arbo, là où était le fichier »). L'endroit gardé est le dossier « Table/Colonne » ; la vue, elle, ne
// lit rien tant qu'on ne l'ouvre pas (js/explorer/pj-folder.js) : l'arrivée relit le schéma s'il n'est pas lu, remonte d'un étage si la colonne ou la table
// n'existe plus (un dossier qui a disparu ramène au dossier du dessus, comme dans l'arbre), puis lit la table du dossier, une seule.

// Le dossier le plus profond du chemin « Table/Colonne » que le document a encore (`known` : les chemins de pj-folder.js `folders()`), ou « » (la racine de la
// vue).
export function nearestPjFolder(path, known) {
  const parts = String(path || '').split('/').filter(Boolean);
  for (let at = parts.length; at > 0; at--) {
    const candidate = parts.slice(0, at).join('/');
    if (known.has(candidate)) return candidate;
  }
  return '';
}

// deps : { pjf (js/explorer/pj-folder.js), state (celui de l'explorateur : view 'pj' et path), changed() (redessine la vue) }.
export async function arrivePj({ pjf, state, changed }) {
  if (pjf.facts().phase !== 'ok') await pjf.enter(); // le schéma se lit, jamais les données
  if (state.view !== 'pj') return; // la personne est partie ailleurs pendant la lecture
  let path = state.path || '';
  if (pjf.facts().phase === 'ok' && path) {
    const here = nearestPjFolder(path, new Set(pjf.folders()));
    if (here !== path) { path = here; state.path = here; changed(); }
  }
  if (path) await pjf.visit(path);
}
