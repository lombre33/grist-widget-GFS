// « Importer » en coulisse (contrats 5.4, point 1 ; choix du porteur du 01/12, « Un modèle déjà fait ») : un fichier d'app (un Excel, un Word, un Markdown)
// déposé dans l'explorateur devient un modèle enregistré, sans que rien ne s'ouvre. GFS démarre l'app derrière l'explorateur (son cadre reste caché) si elle
// n'est pas la seule ouverte, lui envoie le fichier par l'appel `ouvrir` (`raison: importer-en-coulisse`) et attend sa réponse : `{ ouvert: true }` quand le
// modèle est enregistré, `{ ouvert: false }` quand le fichier est refusé (rien d'écrit ; `raison`, une phrase de l'app, dit pourquoi). Le modèle neuf se
// range dans le dossier du dépôt comme après « Nouveau »
// (js/broker/created-files.js : le premier ajout à une table de fichiers de l'app). Un fichier à la fois : la liste d'import (js/files/import-queue.js) les
//   envoie dans l'ordre. Une app qui répond « ouvert » sans rien écrire est dite en échec : elle n'a pas fait ce qu'elle avait déclaré (`enCoulisse`, contrats
//   2.7).

import { importOpening } from '../files/import-file.js';
import { ERR } from './filter.js';
import { tablesQuestion } from './quiet-tables-window.js';
import { wait, within } from './within.js';

const REASON = 'importer-en-coulisse';
const POLL_MS = 150;
const START_MS = 90000; // l'app démarre derrière l'explorateur : ses bibliothèques peuvent venir de loin
const ANSWER_MS = 120000; // lire et enregistrer un gros classeur
const REASON_MAX = 120;
const WHY_MAX = 240; // la phrase qu'une app joint à son refus : une ligne de la liste d'import, pas un paragraphe
const noop = () => {};

// La phrase que l'app joint à un refus (`{ ouvert: false, raison }`, contrats 5.4 point 1) : du texte seulement, sur une ligne, au plus WHY_MAX signes ; chaîne
// vide quand l'app n'en donne pas (GFS garde alors sa phrase générale). Elle vient d'une app : GFS ne la lit jamais comme du HTML (la liste l'écrit en texte).
function whyOf(answer) {
  const text = answer && typeof answer.raison === 'string' ? answer.raison.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim() : '';
  return text.length > WHY_MAX ? `${text.slice(0, WHY_MAX - 1)}…` : text;
}

export class QuietImport {
  #opts;
  #job = null; // l'import en cours : { app }
  #verdict = null; // la réponse de la personne à la question des tables, pour le dernier fichier déposé : une promesse, une seule question
  #declined = false;
  #asking = 0; // fenêtres ouvertes : le délai de l'app ne court pas pendant ce temps
  #last = ''; // le dernier fichier déposé, que la question nomme
  #report = noop; // où en est le fichier en cours, pour la liste d'import (js/files/import-queue.js) : `report({ key, vars })`
  #step = null; // la dernière étape dite : { key, vars }, redite quand la fenêtre des tables se ferme

  // opts : { c (le contrôleur : appName, isOpen, contextServed, session, activateBehind, showExplorer, explorer, ask, t), leave(raison, appId) -> Promise<bool>
  //   (quitter l'app active : js/broker/openings.js), created (js/broker/created-files.js), timing? : { poll, start, answer } en millisecondes (les essais) }
  constructor(opts) {
    this.#opts = { ...opts, timing: { poll: POLL_MS, start: START_MS, answer: ANSWER_MS, ...(opts.timing || {}) } };
  }

  // Un fichier : rend { state: 'done' | 'failed', how, text } comme la liste d'import l'attend (js/files/import-queue.js). `file` est le `File` déposé ;
  // `report` dit où il en est (démarrage de l'app, attente de la personne, lecture, enregistrement du modèle) : une phrase de la liste d'import par étape.
  async run(entry, file, folder, report = noop) {
    this.#job = { app: entry.app };
    this.#verdict = null;
    this.#declined = false;
    this.#last = file.name;
    this.#report = report;
    this.#step = null;
    try {
      return await this.#run(entry, file, folder);
    } finally {
      this.#job = null;
      this.#report = noop;
    }
  }

  // L'étape où en est l'import (la clé de sa phrase, `app` y est le nom de l'app) : dite une fois, et pas pendant que la personne lit la fenêtre des tables
  // (celle-ci a la sienne ; l'étape revient à sa fermeture).
  #say(key) {
    if (!this.#job || (this.#step && this.#step.key === key)) return;
    const { c } = this.#opts;
    this.#step = { key, vars: { app: c.appName(this.#job.app) } };
    if (!this.#asking) this.#report(this.#step);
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
      if (this.#job) this.#report({ key: 'ex.imp.step.asking' });
      this.#verdict = Promise.resolve(c.ask(tablesQuestion({ t: c.t, app: c.appName(session.id), name: this.#last, tables: names,
        role: c.appTableRole })))
        .catch(() => false)
        .then(agreed => {
          this.#asking -= 1;
          this.#declined = !agreed;
          if (!this.#asking && this.#step) this.#report(this.#step);
          return Boolean(agreed);
        });
    }
    return this.#verdict;
  }

  async #run(entry, file, folder) {
    const { c, created } = this.#opts;
    const say = (key, vars = {}) => c.t(key, { name: file.name, app: c.appName(entry.app), ...vars });
    // Un échec porte son bouton (« Jamais d'impasse ») : « Importer par le menu… » ouvre l'app à l'écran, où elle dit elle-même ce qui ne va pas (en coulisse,
    // elle se tait). Sauf quand la personne a refusé que l'app crée ses tables : c'est son choix, le fichier n'est pas importé.
    const failed = text => (this.#declined ? { state: 'failed', text: say('ex.imp.noTables') } :
      { state: 'failed', text, help: { label: 'ex.imp.viaMenu', entry } });
    const started = await this.#start(entry.app);
    if (started !== true) return failed(say(started));
    const session = c.session;
    this.#say('ex.imp.step.reading');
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
    this.#say('ex.imp.step.saving');
    await created.settled();
    created.cancel();
    if (!answer || answer.ouvert !== true) {
      const why = whyOf(answer);
      return failed(why ? say('ex.imp.refusedWhy', { reason: why }) : say('ex.imp.refused'));
    }
    return wrote ? { state: 'done', how: 'added' } : failed(say('ex.imp.noWrite'));
  }

  // Attend `promise` au plus `limit` millisecondes d'attente de l'app : le temps où la personne lit une fenêtre de GFS ne compte pas. Dès que l'app a écrit
  // son modèle (le premier ajout à sa table de fichiers), l'étape passe à « Enregistrement du modèle ».
  #within(promise, limit) {
    const { created } = this.#opts;
    return within(promise, limit, { poll: this.#opts.timing.poll, paused: () => this.#asking > 0,
      tick: () => { if (!created.waiting) this.#say('ex.imp.step.saving'); } });
  }

  // L'app est là, son contexte servi, derrière l'explorateur. Rend `true`, ou la clé de la phrase qui dit pourquoi non. Une autre app active est d'abord
  // invitée à se fermer, comme pour tout « ouvrir » (contrats 5.4, point 3) : si elle pose sa question, l'explorateur se referme pour qu'on la voie, puis
  // revient.
  async #start(appId) {
    const { c, leave, timing } = this.#opts;
    if (!(c.isOpen(appId) && c.contextServed)) this.#say('ex.imp.step.starting');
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
