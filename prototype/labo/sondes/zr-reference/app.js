// Sonde ZR du labo (contrats 5.4, point 17 ; 3.4, point 9) : une app écrite avec le kit et le vrai script d'API de Grist, comme Calendrier+ après l'avenant « Personne ». Elle n'agit que quand le labo
// appelle `window.sondeZr` : les annuaires (`GfsLink.directories`), les lieux (`GfsLink.places`, contrats 5.4, point 21), une personne (`GfsLink.choosePerson`), des actions (`grist.docApi.applyUserActions`, par le courtier) et des lectures.
import { GfsLink } from '/kit/js/gfs-link.js';

window.grist.ready({ requiredAccess: 'full' });

// Une réponse ou le refus d'un appel, sous une forme que le labo lit sans exception : { ok, resultat } ou { ok: false, code, message }.
const outcome = async run => {
  try { return { ok: true, resultat: await run() }; } catch (error) { return { ok: false, code: error && error.code, message: String((error && error.message) || error).slice(0, 260) }; }
};

// L'appel brut de l'enveloppe (5.1), sans le kit : ce que GFS répond, tel quel, pour mesurer la forme exacte de ses réponses ({ ok, data } ou { ok: false, code, message }).
const waiting = new Map();
let nextId = 1000000;
window.addEventListener('message', event => {
  const message = event.data;
  if (event.source !== window.parent || !message || message.gfs !== 0 || !waiting.has(message.id)) return;
  const resolve = waiting.get(message.id);
  waiting.delete(message.id);
  resolve(message.type === 'reponse' ? { ok: true, data: message.data } : { ok: false, code: message.code, message: String(message.message || '').slice(0, 260) });
});
const raw = (nom, args) => new Promise(resolve => {
  const id = nextId++;
  waiting.set(id, resolve);
  window.parent.postMessage({ gfs: 0, type: 'appel', id, nom, args: args || {} }, '*');
});

window.sondeZr = {
  GfsLink,
  raw,
  directories: () => outcome(() => GfsLink.directories()),
  choosePerson: titre => outcome(() => GfsLink.choosePerson({ titre })),
  places: () => outcome(() => GfsLink.places()),
  apply: actions => outcome(() => window.grist.docApi.applyUserActions(actions)),
  fetch: table => outcome(() => window.grist.docApi.fetchTable(table)),
};
GfsLink.ready.then(() => { document.body.dataset.sonde = JSON.stringify({ hosted: GfsLink.hosted, contexte: GfsLink.context() !== null }); });
