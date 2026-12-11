// La porte de « Ouvrir comme document dans Publipostage+ » (lot 1, demande du porteur du 11/12) : le menu d'un PDF (un PDF que GFS garde, ou une pièce jointe
// de Grist) l'appelle ici. Le module (js/atelier/atelier-document.js) et son moteur ne se chargent qu'au premier clic, comme l'Atelier PDF
// (js/shell/atelier-entry.js).

import { reportLoadFailure } from './lazy-failure.js';
import { openAtelier } from './atelier-entry.js';
import { wordEntryOf } from '../files/import-file.js';

// L'article « Word » de « Importer » : l'app qui reçoit un fichier Word (contrats 2.7, point 4), avec son grisé et sa raison ; null quand aucune n'en déclare.
export const wordEntry = c => wordEntryOf(c.importTypes());

async function gesture(c) {
  if (!c.pdfDocument) {
    const [{ DocumentConverter, DocumentGesture }, { attachmentsOf }] = await Promise.all(
      [import('../atelier/atelier-document.js'), import('../atelier/atelier-attachments.js')]);
    const converter = new DocumentConverter({ doc: c.doc, container: c.$('stage') });
    c.pdfDocument = new DocumentGesture({ converter, kept: c.kept, attachments: attachmentsOf(c), t: c.t, ask: opts => c.ask(opts),
      notice: text => c.notice(text),
      hideNotice: () => c.hideNotice(), appName: id => c.appName(id), app: () => (wordEntry(c) || {}).app, open: file => c.openings.openDocumentFile(file),
      atelier: file => void openAtelier(c, file) });
  }
  return c.pdfDocument;
}

// Ouvre ce PDF comme document. Une app qui ne reçoit pas encore le Word est grisée au menu ; le clic dit ce qui la débloque (la fenêtre « Apps et extensions
// »).
export async function openAsDocument(c, file) {
  const entry = wordEntry(c);
  if (!entry) { c.notice(c.t('pdoc.noApp')); return; }
  if (entry.greyed) { void c.unlock({ text: entry.reason || entry.hint, focus: entry.focus }); return; }
  try {
    await (await gesture(c)).run(file);
  } catch (error) {
    console.error('GFS : « Ouvrir comme document » ne s\'ouvre pas', error);
    await reportLoadFailure(c, error, 'pdoc.loadFailed');
  }
}
