// La remise en ordre d'un document déjà partagé, à l'ouverture (11/12, demande du porteur après deux retours de suite : « le dossier se voit mais pas les
// fichiers », puis « j'aimerais que ça soit bien plus fluide » ; contrats 11.7, point 13.p). EN SILENCE, sans question ni phrase (choix du porteur : « Sans
// question », puis « sans message » ; GFS n'est encore déployé que chez lui). Une fois par ouverture, pour le propriétaire seulement (les règles de GFS
// refusent l'écriture aux autres) et quand le partage est activé :
//   1. la formule de `GFS_Folder` des fichiers que leur app range elle-même, quand la table de l'app est là et que la formule ne la lit pas (une colonne d'aide
//   de GFS,
//      que le propriétaire a déjà acceptée en activant le partage ; ni règle, ni table, ni page rechargée) ;
//   2. les fichiers sans auteur, comptés par une lecture légère (jamais la table en entier), puis attribués à l'adresse du propriétaire : sans auteur, un
//   fichier ne suit
//      ni le partage ni le lien d'un dossier de « Moi ».
// Tout part quelques secondes après la liste : rien ne retarde l'ouverture. Aucune phrase : un échec se dit dans la console, et les boutons « Renforcer le
// partage… » et « Attribuer les fichiers sans auteur… » de « Gérer les partages » (onglet Options) restent le seul endroit où la personne règle le partage.
// Jamais une impasse.

import { writeActions } from '../rights/rights-actions.js';
import { appFolderPlan } from './sharing-model.js';
import { countAuthorless } from './upkeep.js';

export const UPKEEP_WAIT_MS = 2500; // la liste d'abord : la remise en ordre ne retarde rien

export class UpkeepControl {
  #o;
  #started = false;

  // opts : { reader, targets(), authorless (js/sharing/authorless-control.js), sql(instruction) → les lignes (la lecture légère), writeBlock(), port,
  //   delay?(ms) → promesse }
  constructor(opts) { this.#o = opts; }

  // L'attente ne retient pas un processus qui voudrait finir (les essais) : `unref` n'existe que hors du navigateur.
  #wait(ms) {
    const sleep = time => new Promise(resolve => { const timer = setTimeout(resolve, time); if (timer && timer.unref) timer.unref(); });
    return (this.#o.delay || sleep)(ms);
  }

  // La première chose : rendre à GFS la lecture du dossier que l'app a rangé. Rend 'inactive' (le partage n'est pas activé : rien à remettre en ordre), 'same'
  // (déjà à jour), 'wrote' ou 'failed' (l'écriture est refusée : la suite n'a plus de sens).
  async #refreshFolders(existing) {
    const plan = appFolderPlan(existing, existing.targets);
    if (!plan.ok) return plan.reason === 'inactive' ? 'inactive' : 'same';
    const done = await writeActions(this.#o, plan.actions);
    if (!done.ok) console.warn('GFS : la remise à jour des dossiers rangés par les apps a échoué', done.message);
    return done.ok ? 'wrote' : 'failed';
  }

  // La remise en ordre de cette ouverture, une fois. Rend ce qui a été fait ({ folders, assigned }) pour les essais ; ne lève jamais.
  async once() {
    if (this.#started) return null;
    this.#started = true;
    const out = { folders: false, assigned: 0 };
    try {
      await this.#wait(UPKEEP_WAIT_MS);
      if (this.#o.writeBlock() || (await this.#o.reader.owner()) !== true) return out;
      const existing = await this.#o.reader.raw({ files: false });
      if (!existing) return out;
      const folders = await this.#refreshFolders(existing);
      if (folders === 'inactive' || folders === 'failed') return out;
      out.folders = folders === 'wrote';
      if (!((await countAuthorless(existing, this.#o.targets(), this.#o.sql)) > 0)) return out;
      const assigned = await this.#o.authorless.assign();
      if (assigned === null) console.warn('GFS : l’attribution des fichiers sans auteur a échoué');
      else out.assigned = assigned;
    } catch (error) {
      console.warn('GFS : la remise en ordre à l’ouverture a échoué', error);
    }
    return out;
  }
}
