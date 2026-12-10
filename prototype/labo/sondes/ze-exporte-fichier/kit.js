// Sonde E du labo (contrats 5.4, point 29) : l'app qui exporte UN de ses documents dans son format naturel, comme le fera Publipostage+ (consigne 130). Elle tourne cachée, dans le
// second cadre de GFS, et répond à l'appel `fabriquer` par le VRAI client du kit (`GfsLink.onFabriquer`). L'appel de l'explorateur n'a ni table ni ligne : `modele` est le numéro de la
// ligne du document dans `SondeZe_Documents` ; la sonde lit son nom et son type dans Grist (par le courtier, avec son manifeste), puis écrit le fichier :
//   document -> .docx, grille -> .xlsx, presentation -> .pptx (des archives ZIP faites avec le moteur ZIP de GFS), email -> .eml (du texte).
// Le NOM du document commande ce qu'elle fait de travers : « Refusé » : l'erreur `GFS_ECHEC` et sa phrase ; « Faux » : un fichier qui n'est pas du bon format ; « Lent » : attend 2 secondes ;
// « Muet » : ne répond jamais.
// Ce qu'elle a fait est écrit dans `document.body.dataset.sonde` (que le labo lit) : le contexte reçu et les demandes, telles qu'elle les a reçues.
import { GfsLink } from '../../../kit/js/gfs-link.js';
import { makeZip } from '../../../js/files/zip-store.js';

const seen = { contexte: false, demandes: [] };
const publish = () => { document.body.dataset.sonde = JSON.stringify(seen); };
const post = message => window.parent.postMessage(message, '*');
const waiting = new Map();
let next = 1;

window.addEventListener('message', event => {
  const msg = event.data;
  if (event.source !== window.parent || !msg || (msg.mtype !== 2 && msg.mtype !== 3)) return;
  const entry = waiting.get(msg.reqId);
  if (!entry) return;
  waiting.delete(msg.reqId);
  if (msg.mtype === 2) entry.resolve(msg.data);
  else entry.reject(Object.assign(new Error(msg.mesg), { code: msg.code }));
});
const docApi = (meth, args) => new Promise((resolve, reject) => {
  const reqId = next++;
  waiting.set(reqId, { resolve, reject });
  post({ mtype: 1, reqId, iface: 'GristDocAPI', meth, args });
});

const bytes = text => new TextEncoder().encode(text);
const office = (name, kind) => new File([makeZip([{ name: '[Content_Types].xml', bytes: bytes('<Types/>') }, { name: `${kind}/document.xml`, bytes: bytes(`<doc>${name}</doc>`) }])],
  `${name}.zip`, { type: 'application/zip' });
const MAKERS = {
  document: name => office(name, 'word'),
  grille: name => office(name, 'xl'),
  presentation: name => office(name, 'ppt'),
  email: name => new File([`From: Sonde E <sonde@example.org>\r\nSubject: ${name}\r\nMIME-Version: 1.0\r\n\r\nCorps du message « ${name} ».\r\n`], `${name}.eml`, { type: 'message/rfc822' }),
};

// La ligne du document : son nom et son type, lus dans Grist.
async function documentOf(id) {
  const data = await docApi('fetchTable', ['SondeZe_Documents']);
  const at = data.id.indexOf(Number(id));
  if (at < 0) throw Object.assign(new Error(`Le document ${id} n'existe pas.`), { code: 'GFS_INTROUVABLE' });
  return { nom: String(data.Nom[at]), type: String(data.Type[at]) };
}

GfsLink.onFabriquer(async request => {
  seen.demandes.push(request);
  publish();
  const { nom, type } = await documentOf(request.modele);
  if (nom === 'Refusé') throw Object.assign(new Error('Ce document a des champs liés à une ligne : ouvrez-le pour l\'exporter.'), { code: 'GFS_ECHEC' });
  if (nom === 'Lent') await new Promise(resolve => setTimeout(resolve, 2000));
  if (nom === 'Muet') await new Promise(() => {});
  if (nom === 'Faux') return { fichier: new File(['ceci n\'est pas un document'], 'faux.docx') };
  const make = MAKERS[type];
  if (!make) throw Object.assign(new Error(`Le type « ${type} » ne s'exporte pas.`), { code: 'GFS_ECHEC' });
  return { fichier: make(nom), modele: { app: 'sonde-ze', id: String(request.modele), type } };
});

post({ mtype: 5 }, '*');
post({ mtype: 4, data: { message: 'themeInitialized' } }, '*');
GfsLink.ready.then(() => { seen.contexte = GfsLink.hosted && GfsLink.context() !== null; publish(); });
publish();
