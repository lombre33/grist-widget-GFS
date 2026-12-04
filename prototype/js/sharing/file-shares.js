// Les lignes de partage d'un fichier qui part à la corbeille (audit du 25/11, défaut 2 ; contrats 11.7, point 15) : Grist redonne le numéro de la dernière
// ligne supprimée à la ligne suivante, donc un fichier neuf qui reprend le numéro d'un fichier supprimé héritait de ses partages (mesuré : un groupe lisait le
// brouillon privé d'un éditeur). Quand le geste de la personne retire un fichier, GFS retire donc aussi ses lignes de partage, dans la même foulée. Un fichier
// restauré revient sans partage : un accès que personne n'a relu ne se rouvre jamais tout seul. Du code sans autre effet que ces écritures ; rien ne se lit
// hors de la table des partages.

import { rowsOf } from '../rights/rights.js';
import { SHARES_TABLE } from './sharing-model.js';

// Les numéros des lignes de partage qui visent `key` (la clé du fichier : `<app>:<identifiant>`), dans les lignes lues de la table des partages.
export const shareIdsOf = (rows, key) => (rows || []).filter(row => row && row.Target === key && Number.isInteger(row.id)).map(row => row.id);

// Retire les lignes de partage du fichier `key`. Rend leur nombre (0 : le fichier n'en avait pas, le partage n'est pas activé, ou Grist a refusé : qui n'est
// pas administrateur du fichier ne retire pas les lignes d'un autre, et le fichier part quand même ; l'avertissement le dit à la console).
export async function removeShares({ port, key }) {
  if (!key) return 0;
  let ids = [];
  try {
    ids = shareIdsOf(rowsOf(await port.doc.fetchTable(SHARES_TABLE)), key);
  } catch (error) {
    return 0; // pas de table des partages : le partage n'est pas activé
  }
  if (!ids.length) return 0;
  try {
    await port.doc.applyUserActions([['BulkRemoveRecord', SHARES_TABLE, ids]]);
    return ids.length;
  } catch (error) {
    console.warn('GFS : les partages du fichier n’ont pas pu être retirés', error);
    return 0;
  }
}
