// Sonde W du labo (contrats 5.4, point 20) : l'app qui FABRIQUE un fichier pour une autre, comme le fera Publipostage+. Elle tourne cachée, dans le second cadre de GFS. Elle
// répond à l'appel `fabriquer` par le VRAI client du kit (`GfsLink.onFabriquer`), lit elle-même les lignes demandées dans Grist (par le courtier, avec son manifeste : `lit: ["*"]`)
// et dessine un PNG dans son cadre isolé. Le texte `modele` de la demande est ce que le labo lui commande, parce que GFS ne le lit pas :
//   ok (par défaut) : lit les lignes, dessine le PNG (ou écrit un PDF pour `format: 'pdf'`) ; refus : l'erreur `GFS_INTROUVABLE` (le modèle n'existe pas) ; mauvais : un fichier qui n'est
//   pas du format ; attend : répond au bout de 2 secondes ; muet : ne répond jamais ; table : crée une table avant de fabriquer (la question de GFS) ; deux : deux lots de tables.
// Ce qu'elle a fait est écrit dans `document.body.dataset.sonde` (que le labo lit) : le contexte reçu, ce qu'on lui a demandé, ce qu'elle a lu, ce que GFS a refusé à un appel qu'une app
// qu'on ne voit pas n'a pas le droit de faire.
import { GfsLink } from '../../../kit/js/gfs-link.js';

const seen = { contexte: false, demandes: [], lu: null, refus: {}, creation: null };
const publish = () => { document.body.dataset.sonde = JSON.stringify(seen); };
const post = message => window.parent.postMessage(message, '*');
const waiting = new Map();
let next = 1;

// Le protocole des widgets, sans le script d'API de Grist : un appel `GristDocAPI` et sa réponse.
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

// Les lignes demandées, lues par la sonde elle-même : ce que GFS ne lui a pas donné.
async function readRows(table, lignes) {
  const data = await docApi('fetchTable', [table]);
  const wanted = new Set(lignes);
  const rows = data.id.map((id, at) => ({ id, nom: String((data.Nom || data.Name || [])[at] || '') })).filter(row => wanted.has(row.id));
  return rows;
}

async function drawPng(title, rows) {
  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 200;
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, 480, 200);
  context.fillStyle = '#000';
  context.font = '20px sans-serif';
  context.fillText(title, 16, 40);
  rows.forEach((row, at) => context.fillText(row.nom, 16, 80 + at * 28));
  return new File([await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))], 'Image de la sonde W.png', { type: 'image/png' });
}

const pdfOf = rows => new File([`%PDF-1.4\n% ${rows.map(row => row.nom).join(', ')}\n%%EOF\n`], 'Export de la sonde W.pdf', { type: 'application/pdf' });

GfsLink.onFabriquer(async request => {
  seen.demandes.push(request);
  publish();
  if (request.modele === 'refus') throw Object.assign(new Error('Le modèle « refus » n\'existe pas'), { code: 'GFS_INTROUVABLE' });
  if (request.modele === 'attend') await new Promise(resolve => setTimeout(resolve, 2000));
  if (request.modele === 'muet') await new Promise(() => {});
  if (request.modele === 'mauvais') return { fichier: new File(['ceci n\'est pas une image'], 'faux.png', { type: 'image/png' }) };
  if (request.modele === 'table' || request.modele === 'deux') {
    try {
      await docApi('applyUserActions', [[['AddTable', 'SondeW_Cache', [{ id: 'A', type: 'Text' }]]]]);
      if (request.modele === 'deux') await docApi('applyUserActions', [[['AddTable', 'SondeW_Autre', [{ id: 'A', type: 'Text' }]]]]);
      seen.creation = 'creee';
    } catch (error) {
      seen.creation = error.code;
      publish();
      throw error;
    }
    publish();
  }
  const rows = await readRows(request.table, request.lignes);
  seen.lu = { table: request.table, lignes: rows.map(row => row.id), noms: rows.map(row => row.nom) };
  publish();
  const title = request.periode ? request.periode.libelle : request.modele;
  const fichier = request.format === 'pdf' ? pdfOf(rows) : await drawPng(title, rows);
  return { fichier, nom: request.nom || undefined, modele: { app: 'sonde-zw', id: '7', type: 'document' } };
});

// Une app que la personne ne voit pas n'a pas le droit d'ouvrir, de choisir ni de ranger : GFS doit lui répondre `GFS_INCONNU`.
const attempts = {
  choisir: () => GfsLink.choose({ types: ['document'], titre: 'x' }),
  ranger: () => GfsLink.deposit({ fichier: new File(['%PDF-'], 'x.pdf'), nom: 'x.pdf' }),
  ouvrir: () => GfsLink.openFile({ app: 'sonde-zq', id: '1', type: 'document' }),
};

post({ mtype: 5 }, '*');
post({ mtype: 4, data: { message: 'themeInitialized' } }, '*');
GfsLink.ready.then(async () => {
  seen.contexte = GfsLink.hosted && GfsLink.context() !== null;
  publish();
  for (const [name, attempt] of Object.entries(attempts)) {
    try { await attempt(); seen.refus[name] = 'accepte'; } catch (error) { seen.refus[name] = error.code || 'sans code'; }
  }
  publish();
});
publish();
