// Sonde ZH du labo (contrats 5.4, points 20 et 25) : l'autre app, celle que `GfsLink.openApp('sonde-zh')` ouvre et à qui la sonde ZG demande un PDF (`valeurs` comprises). Elle dit qu'elle est là,
// ce que GFS lui a dit à l'ouverture et chaque demande de fabrication reçue, telle quelle (`demandes`).
import { GfsLink } from '/kit/js/gfs-link.js';

window.grist.ready({ requiredAccess: 'full' });
const opened = [];
const requests = [];
const publish = () => { document.body.dataset.sonde = JSON.stringify({ hosted: GfsLink.hosted, contexte: GfsLink.context() !== null, ouvertures: opened, ouverture: GfsLink.opening(), demandes: requests }); };
GfsLink.onOpen(opening => { opened.push({ raison: opening.raison || null, fichier: opening.fichier === undefined ? null : opening.fichier }); return true; });
GfsLink.onClose(() => true);
GfsLink.onFabriquer(async request => {
  requests.push(request);
  publish();
  return { fichier: new File(['%PDF-1.4\n% sonde ZH\n%%EOF\n'], 'Export de la sonde ZH.pdf', { type: 'application/pdf' }) };
});
GfsLink.ready.then(publish);
