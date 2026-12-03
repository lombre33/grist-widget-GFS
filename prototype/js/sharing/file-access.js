// Ce que GFS dit à une app de chacun de ses fichiers pour la personne qui l'utilise : d'où il vient (le sien, partagé avec elle, d'un Espace) et ce que
// « Partager… » lui donne (lecture, écriture, administration). Rien de nouveau : c'est le calcul que Grist fait déjà pour les règles d'un fichier
// (`fileRuleParts`, js/sharing/sharing-model.js), lu dans les listes que le partage recopie sur sa ligne (`GFS_Admins`, `GFS_Writers`, `GFS_CatsWrite`,
// `GFS_Author`), comme le fait l'annuaire pour ses sous-annuaires (js/annuaire/annuaire-sub-control.js). Une INDICATION pour que l'app grise d'avance ce
// qu'elle sait ne pas pouvoir écrire : Grist reste seul à refuser (contrats 11.1), l'app ne décide jamais d'un droit (5.2, point 9). Du code sans effet de
// bord.

import { listOf } from './direct-shares.js';

const lower = value => String(value ?? '').trim().toLowerCase();
const listed = (data, column, i, me) => Array.isArray(data[column]) && listOf(data[column][i]).some(item => lower(item) === me);

// Pose `access: { right, mine }` sur les fichiers de `address` : `right` vaut `admin`, `ecriture` ou `lecture`, `mine` dit que la personne est l'auteur du
// fichier (la colonne que Grist écrit à sa création). `data` : la table de fichiers telle que `fetchTable` la rend, LUE EN ENTIER : un document sans partage,
// ou une lecture légère (qui ne rend pas le texte de `GFS_Author`), n'a pas ces colonnes, et rien n'est posé (l'app ne sait alors rien de plus que Grist).
export function applyAccess(files, data, address) {
  const me = lower(address);
  if (!me || !data || !Array.isArray(data.id) || !['GFS_Author', 'GFS_Admins', 'GFS_Writers'].every(column => Array.isArray(data[column]))) return files;
  const at = new Map(data.id.map((row, i) => [row, i]));
  for (const file of files) {
    const i = at.get(file.row);
    if (i === undefined) continue;
    // « les éditeurs » écrivent par catégorie : la règle ne les compte que pour un éditeur du document, que Grist sait seul (un lecteur n'écrit de toute façon
    // rien)
    const editors = Array.isArray(data.GFS_CatsWrite) && listOf(data.GFS_CatsWrite[i]).includes('editeurs');
    const right = listed(data, 'GFS_Admins', i, me) ? 'admin' : (listed(data, 'GFS_Writers', i, me) || editors ? 'ecriture' : 'lecture');
    file.access = { right, mine: lower(data.GFS_Author[i]) === me };
  }
  return files;
}

// Le nom d'un espace d'après sa clé (`spaces` : ce que dit `readSpaces`, js/sharing/spaces-filing.js), ou '' quand la personne ne le lit pas.
const spaceName = (spaces, key) => {
  const found = spaces && Array.isArray(spaces.spaces) ? spaces.spaces.find(item => item.key === key) : null;
  return found ? found.name : '';
};

// D'où vient le fichier pour la personne : `espace` (il est rangé dans un Espace qu'elle voit, `espace` en porte le nom), `moi` (elle l'a créé, ou le document
// n'a pas de partage : tout y est à tout le monde), `partage` (une autre personne l'a créé et le lui a donné, par son adresse, un groupe ou une catégorie).
export function originOf(file, spaces) {
  if (file.space) return { origine: 'espace', espace: spaceName(spaces, file.space.key) };
  return { origine: file.direct || (file.access && !file.access.mine) ? 'partage' : 'moi' };
}

// Le droit de la personne sur le fichier : celui que le partage lui donne ; le propriétaire du document administre tout (la première règle de chaque fichier) ;
// un document en lecture seule ne s'écrit pour personne ; sans partage, Grist décide seul (on dit `ecriture`, il refusera au besoin).
export const rightOf = (file, { owner = false, readonly = false } = {}) => {
  if (readonly) return 'lecture';
  if (owner) return 'admin';
  return file.access ? file.access.right : 'ecriture';
};

// La réponse à l'appel `origines` (contrats 5.4, point 18) : `partage` dit si le partage de GFS couvre ces fichiers (faux : tout est « moi », `ecriture`),
// puis, pour chaque fichier vivant de l'app, { id, type, origine, espace?, droit }.
export function originsAnswer(files, { spaces = null, owner = false, readonly = false } = {}) {
  return { partage: files.some(file => file.access), fichiers: files.map(file => ({ id: file.id, type: file.type, ...originOf(file, spaces),
    droit: rightOf(file, { owner, readonly }) })) };
}
