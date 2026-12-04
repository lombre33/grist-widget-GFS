// Le nom des tables où arrivent les fichiers d'un autre document Grist et les deux colonnes de marque qu'elles portent (js/sharing/received-files.js), seuls,
// sans aucune importation : le partage (js/sharing/hardening.js) les protège sans tirer l'explorateur.

export const RECEIVED_TABLE = 'GFS_Received';
const RECEIVED_BEFORE = 'GFS_Recus';

// Les deux colonnes de marque, sous les noms de la table (ceux de l'envoyeur : `names` de `filesNamesOfColumns`).
export const markColumns = names => Object.freeze([{ id: names.accepted, type: 'Bool' },
  { id: names.refused, type: 'Bool' }].map(column => Object.freeze(column)));

// `GFS_Received`, `GFS_Received_2`… ou `GFS_Recus`, `GFS_Recus_2`… (casse ignorée, comme Grist) : jamais une autre table, même si son nom commence pareil.
export const isReceivedTable = name => new RegExp(`^(${RECEIVED_TABLE}|${RECEIVED_BEFORE})(_[0-9]+)?$`, 'i').test(String(name));
