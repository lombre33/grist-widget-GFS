// La lecture et l'écriture des scripts Python enregistrés (console, lot 3 du 23/12). Un script est une ligne de `GFS_Scripts`, table de GFS que la personne
// accepte de créer au premier script (js/files/own-table.js ; rien ne s'écrit avant son accord). Lire ne crée rien. Les gestes d'écriture s'enchaînent l'un
// après l'autre : deux enregistrements qui partent ensemble ne s'écrasent pas.

import { TableDeclined } from '../files/own-table.js';
import { scriptTable, scriptsOf } from '../files/script-table.js';
import { SCRIPT_MAX, freeScriptName } from '../files/script-files.js';

export { TableDeclined };

// Le texte est plus long que ce que la table garde : rien n'est écrit.
export class ScriptTooLong extends Error {
  code = 'GFS_SCRIPT_TROP_LONG';
  constructor(size) {
    super(`Le script a ${size} signes ; la table en garde ${SCRIPT_MAX} au plus.`);
    this.size = size;
  }
}

// Grist refuse d'écrire ce script : il est partagé à la personne en lecture seule (ou son accès a été retiré), le partage de GFS ferme la ligne
// (js/sharing/sharing-model.js, `fileRules`). Rien n'a été écrit : le texte reste à la personne, qui l'enregistre comme un script à son nom.
export class ScriptReadOnly extends Error {
  code = 'GFS_SCRIPT_LECTURE_SEULE';
  constructor(row) {
    super(`Le script ${row} est en lecture seule pour cette personne.`);
    this.row = row;
  }
}

// Une écriture que les règles d'accès de Grist ont refusée (le texte de la réponse de Grist, mesuré : labo/run-partager-scripts.mjs).
const refusedByRules = error => /access rules|blocked by|not (authorized|allowed)|denied|forbidden|permission/i.test(String((error && error.message) || error));

const sameName = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

export class ScriptStore {
  #port;
  #own;
  #now;
  #queue = Promise.resolve();

  // opts : { port ({ doc }), consent() -> Promise<boolean> (créer `GFS_Scripts` ?), now() -> millisecondes }
  constructor({ port, consent, now = () => Date.now() }) {
    this.#port = port;
    this.#now = now;
    this.#own = scriptTable({ port, consent });
  }

  #then(task) {
    const run = this.#queue.then(task);
    this.#queue = run.catch(() => {});
    return run;
  }

  // Les scripts du document : [{ row, name, code, date }] ; vide quand la table n'existe pas (lire ne la crée jamais).
  async list() {
    const state = await this.#own.existing();
    return state ? scriptsOf(state.data) : [];
  }

  // Le script de la ligne `row`, ou null quand il n'y est plus (supprimé, ou à la corbeille).
  async read(row) {
    return (await this.list()).find(each => String(each.row) === String(row)) || null;
  }

  // Le premier nom libre d'après `base` : « Script », « Script (2) »…
  async freeName(base) {
    return freeScriptName(base, (await this.list()).map(each => each.name));
  }

  // Un nom que la personne a tapé : refusé quand un autre script le porte déjà (casse et blancs ignorés). `except` : la ligne qui le porte déjà, elle-même.
  async taken(name, except = null) {
    return (await this.list()).some(each => String(each.row) !== String(except) && sameName(each.name, name));
  }

  // Un script neuf : la table naît avec l'accord de la personne (TableDeclined quand elle refuse). Rend le numéro de ligne que Grist a donné.
  create(name, code) {
    return this.#then(async () => {
      if (code.length > SCRIPT_MAX) throw new ScriptTooLong(code.length);
      await this.#own.ready(['Name', 'Code', 'Date'], { data: false });
      const result = await this.#port.doc.applyUserActions([['AddRecord', this.#own.id, null,
        { Name: name, Code: code, Date: Math.floor(this.#now() / 1000) }]]);
      const row = result && Array.isArray(result.retValues) ? result.retValues[0] : null;
      return Number.isInteger(row) ? row : null;
    });
  }

  // Enregistre le texte du script de la ligne `row`. Rend false quand la ligne n'y est plus (rien n'est écrit : la personne choisit où garder son texte).
  save(row, code) {
    return this.#then(async () => {
      if (code.length > SCRIPT_MAX) throw new ScriptTooLong(code.length);
      const state = await this.#own.existing(['Name', 'Code', 'Date']);
      if (!state || !scriptsOf(state.data).some(each => String(each.row) === String(row))) return false;
      try {
        await this.#port.doc.applyUserActions([['UpdateRecord', this.#own.id, Number(row), { Code: code, Date: Math.floor(this.#now() / 1000) }]]);
      } catch (error) {
        throw refusedByRules(error) ? new ScriptReadOnly(row) : error;
      }
      return true;
    });
  }
}
