// Ce que les essais du dossier « Pièces jointes de Grist » partagent (run-pj-folder.mjs, run-pj-lire.mjs) : de vraies pièces envoyées au serveur Grist, et la
// ligne de la liste qui porte un nom.

// Un PNG de 1 pixel : de vrais octets d'image, pour une pièce qui n'est pas un PDF.
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');

export const upload = (page, docId, name, type, bytes) => page.evaluate(async ([id, fileName, mime, data]) => {
  const body = new FormData();
  body.append('upload', new File([Uint8Array.from(atob(data), char => char.charCodeAt(0))], fileName, { type: mime }));
  const response = await fetch(`/api/docs/${id}/attachments`, { method: 'POST', body, headers: { 'X-Requested-With': 'XMLHttpRequest' } });
  return (await response.json())[0];
}, [docId, name, type, Buffer.from(bytes).toString('base64')]);

// Les lignes de la liste, dossiers et fichiers : leur nom, dans l'ordre.
export const rowsOf = frame => frame.locator('.ex-list .ls-row .nm .t').allTextContents();
export const row = (frame, name) => frame.locator('.ex-list .ls-row').filter({ has: frame.locator('.nm .t', { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) });
