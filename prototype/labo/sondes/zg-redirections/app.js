// Sonde ZG du labo (contrats 5.4, points 20 et 23 à 28) : une app écrite avec le kit et le vrai script d'API de Grist, comme Formulaire+, Grist-BI, Calendrier+ et Publipostage+ après
// le kit 0.49.0. Elle n'agit que quand le labo appelle `window.sondeZg` : `openSettings`, `openApps`, `openApp`, `showFile`, `reload`, `createPlaces` (le VRAI client, `js/gfs-link.js`),
// plus l'appel brut de l'enveloppe (`raw`) pour mesurer la forme exacte des réponses de GFS. Elle note ce que GFS lui dit (`ouvrir`, `fermer`, la langue) dans `window.sondeZg.seen`
// et, à sa fermeture pour un rechargement, écrit son brouillon dans le stockage de GFS (comme le fera Publipostage+) : le cadre refait le relit.
import { GfsLink } from '/kit/js/gfs-link.js';

window.grist.ready({ requiredAccess: 'full' });

// Une réponse ou le refus d'un appel, sous une forme que le labo lit sans exception : { ok, resultat } ou { ok: false, code, message }.
const outcome = async run => {
  try { return { ok: true, resultat: await run() }; } catch (error) { return { ok: false, code: error && error.code, message: String((error && error.message) || error).slice(0, 260) }; }
};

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

const seen = { opened: [], closed: [], languages: [], draft: null };
GfsLink.onOpen(opening => { seen.opened.push({ raison: opening.raison || null, fichier: opening.fichier === undefined ? null : opening.fichier }); return true; });
GfsLink.onLanguage(language => seen.languages.push(language));
// « Rechargez la page » : l'app enregistre ce qui attend avant de partir, rend vrai, et le cadre refait le retrouve (`window.sondeZg.seen.draft`).
let refuse = false;
GfsLink.onClose(async ({ raison }) => {
  seen.closed.push(raison || null);
  if (refuse) return false;
  await outcome(() => GfsLink.storageSet('zg.brouillon', `écrit à la fermeture (${raison})`));
  return true;
});

window.sondeZg = {
  GfsLink,
  raw,
  seen,
  refuseToClose: value => { refuse = Boolean(value); },
  openSettings: section => outcome(() => GfsLink.openSettings({ section })),
  openApps: () => outcome(() => GfsLink.openApps()),
  openApp: id => outcome(() => GfsLink.openApp(id)),
  showFile: target => outcome(() => GfsLink.showFile(target)),
  reload: () => outcome(() => GfsLink.reload()),
  createPlaces: () => outcome(() => GfsLink.createPlaces()),
  places: () => outcome(() => GfsLink.places()),
  fabriquer: request => outcome(async () => { const made = await GfsLink.fabriquer(request); const file = made.fichier || made; return { nom: file.name, type: file.type }; }),
  fetch: table => outcome(() => window.grist.docApi.fetchTable(table)),
};
const publish = () => { document.body.dataset.sonde = JSON.stringify({ hosted: GfsLink.hosted, contexte: GfsLink.context() !== null, ouvertures: seen.opened, ouverture: GfsLink.opening(), brouillon: seen.draft }); };
GfsLink.ready.then(async () => {
  seen.draft = await outcome(() => GfsLink.storageGet('zg.brouillon')).then(answer => (answer.ok ? answer.resultat : null));
  publish();
});
document.getElementById('zg-clic').addEventListener('click', () => { document.body.dataset.clic = String(Number(document.body.dataset.clic || 0) + 1); });
