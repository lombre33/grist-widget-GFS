// Le contexte que GFS rend à une app (contrats 5.2) : un objet construit d'après ce que le contrôleur sait. Du code sans effet de bord.
// Le contexte est demandé par l'appel `contexte`, dès le démarrage de l'app : il ne dépend ni de sa page ni de son adresse (5.2, point 1).

import { CONTRACT } from '../apps/manifest.js';
import { NOMS, namesFor } from '../../kit/js/noms.js';

// Le nom vient du kit, seul endroit où il s'écrit (kit/js/noms.js) ; avec `marque=0`, le contexte dit « Explorateur+ » (aucune app ne l'affiche : elle met ses
// propres noms par `{nom.gfs}`).
export const HOST = Object.freeze({ nom: NOMS.suite, version: '0.2.0-proto' });
const HOST_WHITE = Object.freeze({ ...HOST, nom: namesFor({ whiteLabel: true, lang: 'fr' }).suite });
const hostFor = params => (params.whiteLabel ? HOST_WHITE : HOST);

// L'instance de Grist : l'origine de la page qui porte GFS (le référent de son cadre). Provisoire : le kit la calculera (cahier 5.6, la
// correction de l'adresse de base de Publipostage+, qui sait aussi les instances sous un préfixe), à l'étape 3.
export function instanceOf(referrer) {
  try { return referrer ? new URL(referrer).origin : null; } catch (error) { return null; }
}

// La page de Grist, au mieux : `/p/<numéro>` dans l'adresse de la page qui porte GFS (5.2 : « au mieux »).
export function pageOf(referrer) {
  try {
    const found = referrer ? /\/p\/(\d+)(?:\/|$)/.exec(new URL(referrer).pathname) : null;
    return found ? Number(found[1]) : null;
  } catch (error) { return null; }
}

// L'identité que GFS donne à une app (contrats 5.2, point 9) : l'adresse e-mail de la personne et, quand Grist le sait, son nom, `{ email, nom? }`, seulement à
// l'app qui l'a déclarée (`permissions.identite`, 3.4, point 6) et quand GFS la connaît (6.4, point 6) ; `null` dans tous les autres cas, sans que l'app puisse
// distinguer « pas déclarée » de « GFS ne la connaît pas ». `address` : celle que GFS a apprise, '' tant qu'il l'ignore ; `name` : le nom que Grist a donné
// avec elle.
export function identityFor(policy, address, name = '') {
  const email = typeof address === 'string' ? address.trim() : '';
  const nom = typeof name === 'string' ? name.trim() : '';
  return policy && policy.identite && email ? { email, ...(nom ? { nom } : {}) } : null;
}

// `facts` : ce que le contrôleur a lu (instance, page, document, adresse du widget), `session` : { access, extensions, libraries, opening, storage, bar,
//   identity, players, ambiance, correcteurs }.
export function buildContext(facts, session, params) {
  const { preferences, readonly } = params;
  return {
    contrat: CONTRACT,
    hote: hostFor(params),
    instance: facts.instance,
    document: facts.document,
    page: facts.page,
    section: null, // Grist ne le dit pas au widget (5.2)
    adresseWidget: facts.widgetAddress,
    langue: preferences.language || null,
    culture: preferences.culture || null,
    fuseau: preferences.timeZone || null,
    devise: preferences.currency || null,
    lectureSeule: Boolean(readonly),
    acces: session.access,
    extensions: session.extensions,
    bibliotheques: session.libraries,
    // les copies figées des bibliothèques natives que la personne a choisies, `{ id: { version, src, integrite, forme } }` ; `{}` : l'app charge tout par son
    // CDN (5.2, point 12)
    natives: session.natives || {},
    // la copie de GFS de ce que l'app charge par un CDN, `{ id: { version, src, integrite, forme } }` : l'app l'essaie quand le CDN échoue ou tarde ; `{}` :
    // pas de secours (5.2, point 14)
    secours: session.secours || {},
    ouverture: session.opening || null,
    stockage: session.storage || {}, // la copie de l'espace de CETTE app dans le navigateur de GFS (5.3)
    barre: session.bar || null, // la barre de GFS qui recouvre le cadre : { bord, epaisseur, zone }, ou `null` quand rien ne le recouvre (5.2, point 7)
    // les sites de vidéos dont GFS pose le lecteur pour cette app, ceux qu'elle a déclarés (`permissions.lecteurs`) : `[]` sinon, l'app ouvre alors la vidéo
    // sur son site (5.2, point 11)
    lecteurs: session.players || [],
    // l'adresse e-mail de la personne et son nom, `{ email, nom? }`, pour l'app qui l'a déclarée et quand GFS la connaît (5.2, point 9)
    identite: session.identity || null,
    // l'ambiance et la couleur que la personne a choisies pour GFS et ses apps (js/theme/theme.js), ou `null` : l'app garde ses couleurs (5.2, point 10)
    ambiance: session.ambiance || null,
    // LanguageTool est-il coupé dans les apps (le bouton de la barre, js/shell/correcteurs.js) : `{ coupes }`, jamais `null` ; faux tant que la personne n'a
    // pas voulu le bouton (5.2, point 13)
    correcteurs: session.correcteurs || { coupes: false },
    // ce que GFS a prouvé de la personne : propriétaire (true/false/null) et espaces dont elle est responsable (5.2, point 8) ; pour griser, jamais pour
    // décider
    role: session.role || { proprietaire: null, responsableDe: [] },
  };
}
