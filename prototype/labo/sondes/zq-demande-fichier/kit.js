// Sonde Q du labo (contrats 5.4, point 20) : l'app qui DEMANDE un fichier à une autre, comme le fera Calendrier+. Elle parle à GFS par le VRAI client du kit (`GfsLink.fabriquer`,
// le sous-module `prototype/kit`). Le labo lui commande une demande (`window.sondeQ.fabriquer(demande)`) ; chaque réponse, dans l'ordre où elle arrive, est écrite dans
// `document.body.dataset.sonde` : `{ ok: true, nom, type, taille, nomDuFichier, mime, entete (les 8 premiers octets), modele }` ou `{ ok: false, code, message }`.
import { GfsLink } from '../../../kit/js/gfs-link.js';

const received = { contexte: false, resultats: [] };
const publish = () => { document.body.dataset.sonde = JSON.stringify(received); };
const hex = bytes => [...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('');

window.sondeQ = {
  // `demande` : la demande telle que l'app l'écrit ; `brut` : une demande hors règle donnée telle quelle.
  fabriquer: async (demande, label = 'fabriquer') => {
    let result;
    try {
      const answer = await GfsLink.fabriquer(demande);
      const head = answer.fichier ? new Uint8Array(await answer.fichier.slice(0, 8).arrayBuffer()) : [];
      result = { label, ok: true, nom: answer.nom, type: answer.type, taille: answer.fichier ? answer.fichier.size : 0, nomDuFichier: answer.fichier ? answer.fichier.name : null,
        mime: answer.fichier ? answer.fichier.type : null, entete: hex(head), modele: answer.modele, estUnFile: answer.fichier instanceof File };
    } catch (error) {
      result = { label, ok: false, code: error.code, message: error.message };
    }
    received.resultats.push(result);
    publish();
    return result;
  },
  // Ce que GFS répond à un appel que cette app n'a pas le droit de faire (une app qui demande n'a pas `onFabriquer`).
  recu: () => received,
};

// Ce que fait le script d'API de Grist au démarrage d'une app : `ready`, puis le thème (c'est alors que GFS montre le cadre).
window.parent.postMessage({ mtype: 5 }, '*');
window.parent.postMessage({ mtype: 4, data: { message: 'themeInitialized' } }, '*');
GfsLink.ready.then(() => {
  received.contexte = GfsLink.hosted && GfsLink.context() !== null;
  document.getElementById('state').textContent = 'Prête à demander';
  publish();
});
publish();
