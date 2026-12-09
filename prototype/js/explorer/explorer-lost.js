// L'épingle grisée d'un espace (ou d'un de ses dossiers) qu'on ne lit plus (lot 2 de l'étude des favoris, 27/11 ; contrats 6.4, point 11) : l'espace est
// supprimé ou l'accès est retiré (Grist cache l'espace dans les deux cas : GFS ne peut pas dire lequel), ou le dossier n'existe plus dans l'espace. La ligne
// reste dans « Favoris », grisée, avec son cadenas et sa raison, jamais effacée toute seule ; elle se rallume si l'accès revient. Ce module ne dit que des
// phrases : la ligne est `{ kind: 'folder', lost: 'space' | 'folder', path, name }` (js/explorer/explorer-model.js, `favoriteFolders`), son chemin celui du
// dernier nom connu.

// Le nom de l'espace, tel que la ligne l'a gardé (« Espaces/<espace>/<dossier> »).
const spaceOf = row => row.path.split('/')[1] || row.name;

// La phrase entière d'une ligne grisée : au double clic, à Entrée, au clic sur un article grisé de son menu.
export function lostSentence(t, row) {
  if (!row) return '';
  return row.lost === 'folder' ? t('ex.lost.folder', { name: row.name, space: spaceOf(row) }) : t('ex.lost.space', { name: spaceOf(row) });
}

// La raison en peu de mots, sous le nom dans la barre du bas.
export const lostHint = (t, row) => (row.lost === 'folder' ? t('ex.lost.hintFolder', { space: spaceOf(row) }) : t('ex.lost.hintSpace'));

// Ce que la ligne était : un espace, ou un de ses dossiers.
export const lostKind = (t, row) => t(row.path.split('/').length <= 2 ? 'ex.lost.kindSpace' : 'ex.lost.kindFolder');
