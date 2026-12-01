// « Importer » en coulisse (contrats 5.4, point 1 ; choix du porteur du 01/12, « Un modèle déjà fait ») : un fichier d'app (un Excel, un Word, un Markdown)
// déposé dans l'explorateur devient un modèle enregistré, sans que rien ne s'ouvre. GFS démarre l'app derrière l'explorateur (son cadre reste caché) si elle
// n'est pas la seule ouverte, lui envoie le fichier par l'appel `ouvrir` (`raison: importer-en-coulisse`) et attend sa réponse : `{ ouvert: true }` quand le
// modèle est enregistré, `{ ouvert: false }` quand le fichier est refusé (rien d'écrit). Le modèle neuf se range dans le dossier du dépôt comme après
// « Nouveau »
// (js/broker/created-files.js : le premier ajout à une table de fichiers de l'app). Un fichier à la fois : la liste d'import (js/files/import-queue.js) les
//   envoie dans l'ordre. Une app qui répond « ouvert » sans rien écrire est dite en échec : elle n'a pas fait ce qu'elle avait déclaré (`enCoulisse`, contrats
//   2.7).

import { importOpening } from '../files/import-file.js';
import { ERR } from './filter.js';

const REASON = 'importer-en-coulisse';
const POLL_MS = 150;
const START_MS = 90000; // l'app démarre derrière l'explorateur : ses bibliothèques peuvent venir de loin
const ANSWER_MS = 120000; // lire et enregistrer un gros classeur
const REASON_MAX = 120;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// Attend `promise` au plus `ms` : rejette avec `late` passé ce délai ; le minuteur s'arrête avec la réponse.
function within(promise, ms) {
  let timer;
  const late = new Promise((resolve, reject) => { timer = setTimeout(() => reject(Object.assign(new Error('délai'), { late: true })), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

export class QuietImport {
  #opts;

  // opts : { c (le contrôleur : appName, isOpen, contextServed, session, activateBehind, showExplorer, explorer, t), leave(raison, appId) -> Promise<bool>
  //   (quitter l'app active : js/broker/openings.js), created (js/broker/created-files.js), timing? : { poll, start, answer } en millisecondes (les essais) }
  constructor(opts) {
    this.#opts = { ...opts, timing: { poll: POLL_MS, start: START_MS, answer: ANSWER_MS, ...(opts.timing || {}) } };
  }

  // Un fichier : rend { state: 'done' | 'failed', how, text } comme la liste d'import l'attend (js/files/import-queue.js). `file` est le `File` déposé.
  async run(entry, file, folder) {
    const { c, created, timing } = this.#opts;
    const say = (key, vars = {}) => c.t(key, { name: file.name, app: c.appName(entry.app), ...vars });
    const failed = text => ({ state: 'failed', text });
    const started = await this.#start(entry.app);
    if (started !== true) return failed(say(started));
    const session = c.session;
    const opening = { ...importOpening(entry, file, folder), raison: REASON };
    created.opened(entry.app, opening, session);
    let answer;
    try {
      answer = await within(session.openFile(opening), timing.answer);
    } catch (error) {
      created.cancel();
      if (error && error.late) return failed(say('ex.imp.silent'));
      if (error && error.code === ERR.INCONNU) return failed(say('ex.imp.unknown'));
      return failed(say('ex.imp.error', { reason: String((error && error.message) || '').slice(0, REASON_MAX) }));
    }
    const wrote = !created.waiting; // le premier ajout à la table de fichiers de l'app a été vu : le modèle est écrit
    await created.settled();
    created.cancel();
    if (!answer || answer.ouvert !== true) return failed(say('ex.imp.refused'));
    return wrote ? { state: 'done', how: 'added' } : failed(say('ex.imp.noWrite'));
  }

  // L'app est là, son contexte servi, derrière l'explorateur. Rend `true`, ou la clé de la phrase qui dit pourquoi non. Une autre app active est d'abord
  // invitée à se fermer, comme pour tout « ouvrir » (contrats 5.4, point 3) : si elle pose sa question, l'explorateur se referme pour qu'on la voie, puis
  // revient.
  async #start(appId) {
    const { c, leave, timing } = this.#opts;
    if (!c.isOpen(appId)) {
      const shown = c.explorer.isOpen;
      if (!(await leave(REASON, appId))) return 'ex.imp.stay';
      if (shown && !c.explorer.isOpen) c.showExplorer();
      if (!c.activateBehind(appId)) return 'ex.imp.noStart';
    }
    for (let waited = 0; waited <= timing.start; waited += timing.poll) {
      if (c.isOpen(appId) && c.contextServed) return true;
      if (c.session && c.session.id !== appId) return 'ex.imp.noStart'; // la personne a ouvert autre chose entre-temps
      await wait(timing.poll);
    }
    return 'ex.imp.noStart';
  }
}
