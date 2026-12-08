// Pourquoi le téléchargement d'une pièce jointe de Grist a échoué, dit à la personne, avec le code que le serveur a répondu : sans lui, un refus du serveur
// et une coupure du réseau se ressemblent, et seule la personne qui voit sa console sait lesquels. Partagé par le dossier « Pièces jointes de Grist »
// (js/explorer/pj-folder.js) et l'Atelier PDF (js/atelier/atelier-sources.js). Les textes sont dans js/i18n/i18n-pj.js (`pj.err.*`).

import { TransferError } from '../broker/transfer.js';

const REASON_MAX = 120;

// Rend la phrase (sans point final), à mettre après « n'a pas pu être téléchargé : ».
export function downloadReason(error, t) {
  if (error instanceof TransferError) {
    if (error.kind === 'http') {
      const byStatus = { 401: 'pj.err.denied', 403: 'pj.err.denied', 404: 'pj.err.gone' };
      return t(byStatus[error.status] || 'pj.err.http', { status: error.status });
    }
    const byKind = { network: 'pj.err.network', frame: 'pj.err.frame', token: 'pj.err.token', timeout: 'pj.err.timeout' };
    if (byKind[error.kind]) return t(byKind[error.kind]);
  }
  return String((error && error.message) || error || '').slice(0, REASON_MAX);
}
