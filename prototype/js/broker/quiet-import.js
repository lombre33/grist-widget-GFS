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
import { tablesQuestion } from './quiet-tables-window.js';

const REASON = 'importer-en-coulisse';
const POLL_MS = 150;
const START_MS = 90000; // l'app démarre derrière l'explorateur : ses bibliothèques peuvent venir de loin
const ANSWER_MS = 120000; // lire et enregistrer un gros classeur
const REASON_MAX = 120;

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

export class QuietImport {
  #opts;
  #job = null; // l'import en cours : { app }
  #verdict = null; // la réponse de la personne à la question des tables, pour le dernier fichier déposé : une promesse, une seule question
  #declined = false;
  #asking = 0; // fenêtres ouvertes : le délai de l'app ne court pas pendant ce temps
  #last = ''; // le dernier fichier déposé, que la question nomme

  // opts : { c (le contrôleur : appName, isOpen, contextServed, session, activateBehind, showExplorer, explorer, ask, t), leave(raison, appId) -> Promise<bool>
  //   (quitter l'app active : js/broker/openings.js), created (js/broker/created-files.js), timing? : { poll, start, answer } en millisecondes (les essais) }
  constructor(opts) {
    this.#opts = { ...opts, timing: { poll: POLL_MS, start: START_MS, answer: ANSWER_MS, ...(opts.timing || {}) } };
  }

  // Un fichier : rend { state: 'done' | 'failed', how, text } comme la liste d'import l'attend (js/files/import-queue.js). `file` est le `File` déposé.
  async run(entry, file, folder) {
    this.#job = { app: entry.app };
    this.#verdict = null;
    this.#declined = false;
    this.#last = file.name;
    try {
      return await this.#run(entry, file, folder);
    } finally {
      this.#job = null;
    }
  }

  // L'app que la personne ne voit pas veut créer ces tables (le courtier l'appelle avant tout lot qui contient `AddTable`) : GFS le lui demande, une seule fois
  // par fichier déposé (les tables que l'app crée ensuite passent). Refusé, tout autre lot qui crée une table est refusé sans reposer la question. Sont
  // concernées l'app de l'import en cours, et l'app que cet import a démarrée en coulisse tant que la personne ne l'a pas montrée (`session.behind` : elle
  // finit son démarrage après sa réponse).
  agreeTables(session, names) {
    const watched = (this.#job && this.#job.app === session.id) || session.behind === true;
    if (!watched) return Promise.resolve(true);
    if (!this.#verdict) {
      const { c } = this.#opts;
      this.#asking += 1;
      this.#verdict = Promise.resolve(c.ask(tablesQuestion({ t: c.t, app: c.appName(session.id), name: this.#last, tables: names })))
        .catch(() => false)
        .then(agreed => { this.#asking -= 1; this.#declined = !agreed; return Boolean(agreed); });
    }
    return this.#verdict;
  }

  async #run(entry, file, folder) {
    const { c, created } = this.#opts;
    const say = (key, vars = {}) => c.t(key, { name: file.name, app: c.appName(entry.app), ...vars });
    const failed = text => ({ state: 'failed', text: this.#declined ? say('ex.imp.noTables') : text });
    const started = await this.#start(entry.app);
    if (started !== true) return failed(say(started));
    const session = c.session;
    const opening = { ...importOpening(entry, file, folder), raison: REASON };
    created.opened(entry.app, opening, session);
    let answer;
    try {
      answer = await this.#within(session.openFile(opening), this.#opts.timing.answer);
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

  // Attend `promise` au plus `limit` millisecondes d'attente de l'app : le temps où la personne lit une fenêtre de GFS ne compte pas.
  #within(promise, limit) {
    const { poll } = this.#opts.timing;
    return new Promise((resolve, reject) => {
      let spent = 0;
      const timer = setInterval(() => {
        if (!this.#asking) spent += poll;
        if (spent > limit) { clearInterval(timer); reject(Object.assign(new Error('délai'), { late: true })); }
      }, poll);
      promise.then(value => { clearInterval(timer); resolve(value); }, error => { clearInterval(timer); reject(error); });
    });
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
    for (let waited = 0; waited <= timing.start;) {
      if (c.isOpen(appId) && c.contextServed) return true;
      if (c.session && c.session.id !== appId) return 'ex.imp.noStart'; // la personne a ouvert autre chose entre-temps
      await wait(timing.poll);
      if (!this.#asking) waited += timing.poll;
    }
    return 'ex.imp.noStart';
  }
}
