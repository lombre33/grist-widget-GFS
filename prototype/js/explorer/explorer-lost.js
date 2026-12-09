// L'épingle grisée d'un espace (ou d'un de ses dossiers) qu'on ne lit plus (lot 2 de l'étude des favoris, 27/11 ; contrats 6.4, point 11) : l'espace est
// supprimé ou l'accès est retiré (Grist cache l'espace dans les deux cas : GFS ne peut pas dire lequel), ou le dossier n'existe plus dans l'espace ; ou, lot 3
// (09/12), un dossier reçu d'un autre document qui n'est plus reçu (renommé ou retiré par l'envoyeur, tous ses fichiers refusés). La ligne
// reste dans « Favoris », grisée, avec son cadenas et sa raison, jamais effacée toute seule ; elle se rallume si l'accès revient. Ce module ne dit que des
// phrases : la ligne est `{ kind: 'folder', lost: 'space' | 'folder' | 'received', path, name }` (js/explorer/explorer-model.js, `favoriteFolders`), son chemin
//   celui du dernier nom connu.

// Le nom de l'espace, tel que la ligne l'a gardé (« Espaces/<espace>/<dossier> »).
const spaceOf = row => row.path.split('/')[1] || row.name;

// La phrase entière d'une ligne grisée : au double clic, à Entrée, au clic sur un article grisé de son menu.
export function lostSentence(t, row) {
  if (!row) return '';
  if (row.lost === 'received') return t('ex.lost.received', { name: row.name });
  return row.lost === 'folder' ? t('ex.lost.folder', { name: row.name, space: spaceOf(row) }) : t('ex.lost.space', { name: spaceOf(row) });
}

// La raison en peu de mots, sous le nom dans la barre du bas.
export const lostHint = (t, row) => (row.lost === 'received' ? t('ex.lost.hintReceived') : row.lost === 'folder' ?
  t('ex.lost.hintFolder', { space: spaceOf(row) }) :
  t('ex.lost.hintSpace'));

// Ce que la ligne était : un espace, un de ses dossiers, ou un dossier reçu.
export const lostKind = (t, row) => t(row.lost === 'received' ? 'ex.lost.kindReceived' : row.path.split('/').length <= 2 ? 'ex.lost.kindSpace' :
  'ex.lost.kindFolder');
