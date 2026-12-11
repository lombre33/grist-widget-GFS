// La remise en ordre d'un document déjà partagé, à l'ouverture (11/12, demande du porteur après deux retours de suite : « le dossier se voit mais pas les
// fichiers », puis « j'aimerais que ça soit bien plus fluide » : un document d'avant ne devait pas demander à son propriétaire de trouver deux boutons dans les
// Options ; contrats 11.7, point 13.p). Deux choses, une fois par ouverture, pour le propriétaire seulement (les règles de GFS refusent l'écriture aux autres)
// et quand le partage est activé :
//   1. EN SILENCE : la formule de `GFS_Folder` des fichiers que leur app range elle-même, quand la table de l'app est arrivée après le partage (une colonne
//   d'aide
//      de GFS, que le propriétaire a déjà acceptée en activant le partage ; ni règle, ni table, ni page rechargée) ; une phrase le dit ;
//   2. UNE SEULE QUESTION, seulement s'il y en a : les fichiers sans auteur (comptés par une lecture légère, jamais la table en entier). « Plus tard » se
//   retient
//      pour ce document sur ce navigateur, une semaine : la question ne revient pas à chaque ouverture ; le bouton des Options reste.
// Rien ne bloque l'ouverture : tout part quelques secondes après la liste, et se tait si une fenêtre est ouverte (jamais une question par-dessus une autre).
// Du code qui ne lève jamais : un échec se dit dans la console, le bouton « Renforcer le partage… » et celui des Options restent.

import { writeActions } from '../rights/rights-actions.js';
import { appFolderPlan } from './sharing-model.js';
import { countAuthorless, postponed } from './upkeep.js';

export const UPKEEP_WAIT_MS = 2500; // la liste d'abord : la remise en ordre ne retarde rien
export const UPKEEP_RETRY_MS = 3000; // une fenêtre est ouverte : on repasse dans trois secondes, trois fois
export const UPKEEP_TRIES = 3;

export class UpkeepControl {
  #o;
  #started = false;
  #postponed = false; // « Plus tard » dit sur cette page, quand le navigateur ne retient rien

  // opts : { reader, targets(), authorless (js/sharing/authorless-control.js), sql(instruction) → les lignes (la lecture légère), t, notice(texte),
  //   writeBlock(),
  //   port, container, store() → (promesse de) { read(), write(valeur | null) } ou null (le souvenir de « Plus tard », par document), now(), delay?(ms) →
  //   promesse }
  constructor(opts) { this.#o = opts; }

  // Le souvenir de « Plus tard » de ce document sur ce navigateur ; null quand il n'y en a pas (pas d'identifiant, pas de stockage).
  async #memory() {
    try { return this.#o.store ? (await this.#o.store()) || null : null; } catch (error) { return null; }
  }

  // L'attente ne retient pas un processus qui voudrait finir (les essais) : `unref` n'existe que hors du navigateur.
  #wait(ms) {
    const sleep = time => new Promise(resolve => { const timer = setTimeout(resolve, time); if (timer && timer.unref) timer.unref(); });
    return (this.#o.delay || sleep)(ms);
  }

  // Une fenêtre du widget est-elle ouverte ? La question attend qu'elle se ferme (au plus trois essais) : rien ne passe par-dessus ce que la personne fait.
  async #free() {
    const { container } = this.#o;
    for (let tries = 0; tries < UPKEEP_TRIES; tries++) {
      if (!container || !container.querySelector('.mod')) return true;
      await this.#wait(UPKEEP_RETRY_MS);
    }
    return !container || !container.querySelector('.mod');
  }

  // La première chose : rendre à GFS la lecture du dossier que l'app a rangé. Rend 'inactive' (le partage n'est pas activé : rien à remettre en ordre), 'same'
  // (déjà à jour), 'wrote' ou 'failed' (l'écriture est refusée : la suite n'a plus de sens).
  async #refreshFolders(existing) {
    const { t, notice } = this.#o;
    const plan = appFolderPlan(existing, existing.targets);
    if (!plan.ok) return plan.reason === 'inactive' ? 'inactive' : 'same';
    const done = await writeActions(this.#o, plan.actions);
    if (!done.ok) { console.warn('GFS : la remise à jour des dossiers rangés par les apps a échoué', done.message); return 'failed'; }
    notice(t('upkeep.appfolder.done'));
    return 'wrote';
  }

  // La seconde : les fichiers sans auteur, une question. `count` : combien la lecture légère en a trouvé.
  async #askAuthorless(count) {
    const { authorless, notice, now } = this.#o;
    if (!(await this.#free())) return;
    const answer = await authorless.suggest(count);
    if (answer === 'later') {
      this.#postponed = true;
      const memory = await this.#memory();
      if (memory) memory.write(String(now()));
    } else if (answer && answer.note) notice(answer.note);
    else if (answer && !answer.ok) console.warn('GFS : l’attribution des fichiers sans auteur a échoué');
  }

  // La remise en ordre de cette ouverture, une fois. Rend ce qui a été fait ({ folders, asked }) pour les essais ; ne lève jamais.
  async once() {
    if (this.#started) return null;
    this.#started = true;
    const out = { folders: false, asked: 0 };
    try {
      await this.#wait(UPKEEP_WAIT_MS);
      if (this.#o.writeBlock() || (await this.#o.reader.owner()) !== true) return out;
      const existing = await this.#o.reader.raw({ files: false });
      if (!existing) return out;
      const folders = await this.#refreshFolders(existing);
      if (folders === 'inactive' || folders === 'failed') return out;
      out.folders = folders === 'wrote';
      const memory = await this.#memory();
      if (this.#postponed || postponed(memory ? memory.read() : null, this.#o.now())) return out;
      const count = await countAuthorless(existing, this.#o.targets(), this.#o.sql);
      if (count > 0) { out.asked = count; await this.#askAuthorless(count); }
    } catch (error) {
      console.warn('GFS : la remise en ordre à l’ouverture a échoué', error);
    }
    return out;
  }
}
