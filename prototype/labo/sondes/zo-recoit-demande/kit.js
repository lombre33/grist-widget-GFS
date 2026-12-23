// Sonde O du labo (contrats 5.4, point 30) : l'app qui REÇOIT une demande d'écriture, comme le fera Calendar+ pour `evenement.creer`. Elle tourne cachée, dans le second cadre de GFS, et répond à
// l'appel `demande` par le VRAI client du kit (`GfsLink.onDemande`). Elle écrit les événements dans SA table `SondeO_Events` par le courtier de GFS (son manifeste : `ecrit: ["*"]`) ; si la table
// n'existe pas, elle la crée (c'est alors la question de GFS à la personne). Le TITRE de l'événement est ce que le labo lui commande, parce que GFS ne le lit pas :
//   ordinaire : écrit la ligne, rend son numéro et son agenda (« Principal » quand la demande n'en donne pas) ; « [interdit] » : refus `GFS_ACCES` de cet événement ; agenda « Inconnu » : refus
//   `GFS_INTROUVABLE` ; « [silence] » : n'en dit rien (GFS le comptera refusé) ; « [erreur] » : lève une erreur de toute la demande ; « [attend] » : répond au bout de 2 secondes.
// Ce qu'elle a fait est écrit dans `document.body.dataset.sonde` (que le labo lit) : le contexte reçu, ce qu'on lui a demandé, ce qu'elle a écrit, ce que GFS a refusé à un appel qu'une app qu'on ne voit pas
// n'a pas le droit de faire.
import { GfsLink } from '../../../kit/js/gfs-link.js';

const TABLE = 'SondeO_Events';
const seen = { contexte: false, demandes: [], ecrit: [], refus: {} };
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

const COLUMNS = ['Titre', 'Debut', 'Fin', 'Agenda', 'Lieu', 'Note'].map(id => ({ id, type: 'Text' }));

// La table des événements : créée si elle n'existe pas (la question de GFS à la personne), puis les lignes, et leurs numéros relus.
async function write(events) {
  if (!(await docApi('listTables', [])).includes(TABLE)) await docApi('applyUserActions', [[['AddTable', TABLE, COLUMNS]]]);
  const before = (await docApi('fetchTable', [TABLE])).id.length;
  const column = key => events.map(event => String(event[key] || ''));
  await docApi('applyUserActions', [[['BulkAddRecord', TABLE, events.map(() => null), {
    Titre: column('titre'), Debut: column('debut'), Fin: column('fin'), Agenda: events.map(event => event.agenda || 'Principal'), Lieu: column('lieu'), Note: column('note'),
  }]]]);
  return (await docApi('fetchTable', [TABLE])).id.slice(before);
}

GfsLink.onDemande(async request => {
  seen.demandes.push(request);
  publish();
  const events = request.valeurs.evenements;
  if (events.some(event => event.titre.includes('[erreur]'))) throw Object.assign(new Error('La demande ne peut pas être traitée'), { code: 'GFS_ECHEC' });
  if (events.some(event => event.titre.includes('[attend]'))) await new Promise(resolve => setTimeout(resolve, 2000));
  const refuses = [];
  const kept = [];
  events.forEach((event, index) => {
    if (event.titre.includes('[interdit]')) refuses.push({ index, code: 'GFS_ACCES', raison: 'Cet agenda est en lecture seule' });
    else if (event.agenda === 'Inconnu') refuses.push({ index, code: 'GFS_INTROUVABLE', raison: 'L\'agenda « Inconnu » n\'existe pas' });
    else if (event.titre.includes('[silence]')) return; // pas un mot de cet événement : GFS le compte refusé
    else kept.push({ event, index });
  });
  const ids = kept.length ? await write(kept.map(each => each.event)) : [];
  seen.ecrit.push(...kept.map((each, at) => ({ index: each.index, id: ids[at], titre: each.event.titre })));
  publish();
  return { crees: kept.map((each, at) => ({ index: each.index, id: String(ids[at]), agenda: each.event.agenda || 'Principal' })), refuses };
});

// Une app que la personne ne voit pas n'a pas le droit d'ouvrir, de choisir ni de ranger : GFS doit lui répondre `GFS_INCONNU`.
const attempts = {
  choisir: () => GfsLink.choose({ types: ['document'], titre: 'x' }),
  ranger: () => GfsLink.deposit({ fichier: new File(['%PDF-'], 'x.pdf'), nom: 'x.pdf' }),
  ouvrir: () => GfsLink.openFile({ app: 'sonde-zd', id: '1', type: 'document' }),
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
