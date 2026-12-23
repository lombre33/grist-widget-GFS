// Le sous-cadre d'une app : son adresse et son élément (contrats 1.3).

import { CONTRACT } from '../apps/manifest.js';

// Ce que Grist ajoute à l'adresse d'un widget, GFS le donne à l'app sous les mêmes noms (1.3, point 3) ; `access` est le niveau de l'APP.
const PREFERENCES = ['language', 'culture', 'timeZone', 'currency'];

// Les droits d'un cadre d'app : jamais `allow-same-origin`, et plus `allow-popups` (audit de sécurité du 23/12 : une app compromise ouvrait une fenêtre vers
// une adresse qui portait ce qu'elle savait, même sous une politique de sécurité fermée ; sans ce droit, rien ne sort, mesuré dans Chromium et Firefox). Une
// app qui veut ouvrir un lien le demande à GFS (`ouvrirLien`, contrats 5.4 point 31), qui montre l'adresse entière. `allow-downloads` reste : un export est un
// téléchargement.
export const SANDBOX = 'allow-scripts allow-forms allow-modals allow-downloads';
export const SANDBOX_WINDOWS = `${SANDBOX} allow-popups`;

// Les cadres qui gardent le droit d'ouvrir des fenêtres : la ligne du catalogue de GFS dit `fenetres` (js/apps/catalogue.js), jamais le manifeste de l'app ni
// un
// message : une app piratée ne peut pas se le redonner. Aucune ligne, aucun droit.
export const sandboxFor = entry => (entry && entry.fenetres ? SANDBOX_WINDOWS : SANDBOX);

// Les essais servent l'app telle qu'elle est en ligne, sur son propre site (le porteur, 22/10) ; `?live=0` dans l'adresse du widget ramène à la copie figée (le
// sous-module).
export const liveSwitch = search => new URLSearchParams(search).get('live') !== '0';

// L'adresse est calculée à partir du catalogue et du manifeste livrés avec GFS : jamais lue dans un réglage, une table ou un message. Le site vivant est à la
// racine de l'origine de GFS (`frame-src 'self'` le laisse passer ; un autre site ferait mourir le cadre, contrats 1.4) ; une app qui n'en a pas garde sa
// copie. `copies` : voir `copiesInApp` (js/apps/natives.js).
export function frameUrl({ entry, manifest, access, readonly, preferences, base, live, copies = [], whiteLabel = false }) {
  const path = live && entry.site ? `/${entry.site}${manifest.entree}` : entry.dossier + manifest.entree;
  const url = new URL(path, base);
  url.searchParams.set('access', access);
  url.searchParams.set('readonly', String(Boolean(readonly)));
  for (const key of PREFERENCES) {
    if (preferences && preferences[key]) url.searchParams.set(key, preferences[key]);
  }
  url.searchParams.set('gfs', String(CONTRACT));
  // Les fonctions dont la copie figée est rangée dans l'app (l'éditeur) : sa page pose sa carte d'importation avant la réponse de GFS, elle doit donc le savoir
  // tout de suite (contrats 1.3, 2.6 point 14).
  if (copies.length) url.searchParams.set('copie', copies.join(','));
  // La marque blanche (décision du porteur, 04/12) : `marque=0` dans l'adresse de GFS passe à l'adresse du cadre de chaque app, qui le lit comme `gfs` et
  // `copie` (kit 0.43.0, `whiteLabel`) ; sans lui, l'adresse est celle d'avant. GFS ne peut rien retirer dans un cadre isolé : c'est l'app qui retire son logo.
  if (whiteLabel) url.searchParams.set('marque', '0');
  return url.href;
}

// Les préférences de la personne : Grist les met dans l'adresse de GFS lui-même.
export function readPreferences(search) {
  const params = new URLSearchParams(search);
  const out = {};
  for (const key of PREFERENCES) if (params.get(key)) out[key] = params.get(key);
  return out;
}

export function buildFrame(url, title, sandbox = SANDBOX) {
  const frame = document.createElement('iframe');
  frame.className = 'app-frame';
  frame.title = title;
  frame.setAttribute('sandbox', sandbox);
  frame.setAttribute('allow', 'clipboard-write');
  frame.src = url;
  return frame;
}
