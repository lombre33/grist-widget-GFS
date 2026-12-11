// Sonde ZI du labo (kit 0.50.0, module graphique rangé depuis Grist BI) : une app écrite avec le VRAI kit (ambiance, lien avec GFS, `js/graphique/`) et ECharts, comme le seront Grist-BI et Publipostage+. Elle n'agit que quand le labo
// appelle `window.sondeZi` : `montrer(type, langue)` dessine une des neuf formes dans la page, `ouvrirPanneau(langue)` monte le panneau « Ajouter une visualisation » sur deux tables (`Ventes`, `Clients`). Ce qu'elle a vu (refus de la
// politique de sécurité, erreurs, définitions ajoutées) se lit dans `document.body.dataset.sonde`. Le thème donné au module est lu sur les jetons de la page (qui suivent l'ambiance de GFS), jamais écrit en dur.
import { GfsLink } from '/kit/js/gfs-link.js';
import { Ambiance } from '/kit/js/ambiance.js';
import { creerGraphique, FORMES_DESSINEES } from '/kit/js/graphique/index.js';
import { creerPanneau } from '/kit/js/graphique/panneau.js';
import { colonnesDe, defautsDe, nettoyer } from '/kit/js/graphique/champs.js';

const seen = { hosted: GfsLink.hosted, contexte: false, ambiance: false, violations: [], erreurs: [], ajouts: [], annulations: 0 };
const publish = () => { seen.contexte = GfsLink.context() !== null; document.body.dataset.sonde = JSON.stringify(seen); };
document.addEventListener('securitypolicyviolation', event => { seen.violations.push(`${event.violatedDirective} ${event.blockedURI}`); publish(); });
window.addEventListener('error', event => { seen.erreurs.push(String(event.message)); publish(); });

const regions = ['Nord', 'Sud', 'Est', 'Ouest'];
const ventes = Array.from({ length: 60 }, (_, i) => ({
  id: i + 1, Region: regions[i % 4], Produit: ['A', 'B', 'C'][i % 3], Date: `2025-${String((i % 12) + 1).padStart(2, '0')}-10`,
  Montant: 100 + i * 5, Quantite: 1 + (i % 6), Marge: 0.1 + (i % 4) / 10, Remise: (i % 5) * 2,
}));
const clients = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, Nom: `Client ${i}`, Ville: ['Lyon', 'Paris', 'Nantes', 'Lille'][i % 4], Segment: ['Pro', 'Particulier'][i % 2], CA: 1000 + i * 90, Age: 25 + i }));
const tables = { Ventes: ventes, Clients: clients };
const source = { tables: [{ id: 'Ventes', nom: 'Ventes' }, { id: 'Clients', nom: 'Clients' }], charger: async id => ({ lignes: tables[id] }) };

// Une couleur de la page (celle que les jetons donnent, quelle que soit sa forme) en #rrggbb : le canvas fait la conversion.
const toile = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
const hex = jeton => {
  toile.clearRect(0, 0, 1, 1);
  toile.fillStyle = '#000000';
  toile.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(jeton).trim();
  toile.fillRect(0, 0, 1, 1);
  const [r, g, b] = toile.getImageData(0, 0, 1, 1).data;
  return `#${[r, g, b].map(value => value.toString(16).padStart(2, '0')).join('')}`;
};
const theme = () => ({ texte: hex('--text'), texteDiscret: hex('--text-muted'), fond: hex('--surface'), grille: hex('--border') });

const zone = document.getElementById('zone');
let panneau = null;
let dernier = null;
window.sondeZi = {
  formes: FORMES_DESSINEES,
  theme,
  // Une forme dans la page, sur ses réglages de départ : { ok } ou le refus du module.
  montrer(type, langue) {
    if (panneau) { panneau.detruire(); panneau = null; }
    if (dernier) { dernier.detruire(); dernier = null; }
    const graphique = creerGraphique({ echarts: window.echarts, langue, theme: theme() });
    const element = document.createElement('div');
    element.className = 'zi-graphique';
    zone.replaceChildren(element);
    const lignes = ventes;
    const definition = nettoyer(defautsDe(type, colonnesDe({ lignes }), lignes));
    const montee = graphique.monter(element, { definition, source: { lignes } });
    if (montee.ok) dernier = montee.vue;
    return { ok: montee.ok, raison: montee.raison || null, definition };
  },
  // Le panneau « Ajouter une visualisation » (le rappel `onAjouter` note la définition et la table).
  ouvrirPanneau(langue, definition) {
    if (dernier) { dernier.detruire(); dernier = null; }
    if (panneau) panneau.detruire();
    const graphique = creerGraphique({ echarts: window.echarts, langue, theme: theme() });
    panneau = creerPanneau({
      graphique,
      onAjouter: async (ajoutee, contexte) => { seen.ajouts.push({ definition: ajoutee, table: contexte && contexte.table }); publish(); return true; },
      onAnnuler: () => { seen.annulations += 1; publish(); },
    });
    zone.replaceChildren(panneau.element);
    panneau.definir({ source, langue, theme: theme(), definition });
    return true;
  },
};

// La barre de GFS recouvre le bord du cadre : l'app écarte d'elle son contenu (par une propriété de la page, jamais un style écrit d'après le message).
GfsLink.onBar(bar => document.documentElement.style.setProperty('--zi-barre', bar && /gauche|left/.test(bar.bord) ? `${Number(bar.epaisseur) + 6}px` : '0px'));
const ambiance = Ambiance.start();
ambiance.ready.then(() => { seen.ambiance = true; publish(); });
GfsLink.ready.then(publish);
publish();
// Ce que fait le script d'API de Grist au démarrage d'une app : `ready`, puis le thème (GFS montre alors le cadre).
window.parent.postMessage({ mtype: 5 }, '*');
window.parent.postMessage({ mtype: 4, data: { message: 'themeInitialized' } }, '*');
