// La table de la corbeille des fichiers d'app (`GFS_Trash`) : son nom et ses colonnes, seuls (aucune importation), pour que le partage
// (js/sharing/hardening.js) la crée et la protège sans tirer l'explorateur. Ce que ses lignes disent est dans js/files/gfs-trash.js.

export const BIN_TABLE = 'GFS_Trash';

// Une ligne par fichier supprimé. `EntryId` : le nom de l'entrée (douze signes hexadécimaux) ; `App`, `Table`, `FileId` : d'où le fichier vient et
// comment l'app le désignait ; `Name`, `Type`, `Date`, `Author` : ce que l'explorateur montre, tel qu'il était ; `DeletedAt`, `DeletedBy` : le geste ;
// `Snapshot` : la ligne de l'app, en JSON.
export const BIN_COLUMNS = Object.freeze([
  { id: 'EntryId', type: 'Text' }, { id: 'App', type: 'Text' }, { id: 'Table', type: 'Text' }, { id: 'FileId', type: 'Text' },
  { id: 'Name', type: 'Text' }, { id: 'Type', type: 'Text' }, { id: 'Date', type: 'DateTime:UTC' }, { id: 'Author', type: 'Text' },
  { id: 'DeletedAt', type: 'DateTime:UTC' }, { id: 'DeletedBy', type: 'Text' }, { id: 'Snapshot', type: 'Text' },
].map(column => Object.freeze(column)));
export const BIN_COLUMN_IDS = Object.freeze(BIN_COLUMNS.map(column => column.id));
