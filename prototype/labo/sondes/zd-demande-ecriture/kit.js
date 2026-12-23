// Sonde D du labo (contrats 5.4, point 30) : l'app qui DEMANDE à une autre d'écrire chez elle, comme le fera Board+ quand elle créera des événements dans Calendar+. Elle parle à GFS par le VRAI
// client du kit (`GfsLink.demander`, le sous-module `prototype/kit`). Le labo lui commande une demande (`window.sondeD.demander(demande)`) ; chaque réponse, dans l'ordre où elle arrive, est écrite
// dans `document.body.dataset.sonde` : `{ ok: true, crees, refuses }` ou `{ ok: false, code, message }`.
import { GfsLink } from '../../../kit/js/gfs-link.js';

const received = { contexte: false, resultats: [], onDemande: null };
const publish = () => { document.body.dataset.sonde = JSON.stringify(received); };

window.sondeD = {
  // `demande` : la demande telle que l'app l'écrit ; `label` : le nom de l'essai dans la liste des résultats.
  demander: async (demande, label = 'demander') => {
    let result;
    try {
      const answer = await GfsLink.demander(demande);
      result = { label, ok: true, crees: answer.crees, refuses: answer.refuses };
    } catch (error) {
      result = { label, ok: false, code: error.code, message: error.message };
    }
    received.resultats.push(result);
    publish();
    return result;
  },
  // Une app qui demande n'a pas `onDemande` : ce qu'une demande de GFS lui ferait (rien : le kit ne la voit pas sans abonné).
  recu: () => received,
};

// Ce que fait le script d'API de Grist au démarrage d'une app : `ready`, puis le thème (c'est alors que GFS montre le cadre).
window.parent.postMessage({ mtype: 5 }, '*');
window.parent.postMessage({ mtype: 4, data: { message: 'themeInitialized' } }, '*');
GfsLink.ready.then(() => {
  received.contexte = GfsLink.hosted && GfsLink.context() !== null;
  document.getElementById('state').textContent = 'Prête à demander une écriture';
  publish();
});
publish();
