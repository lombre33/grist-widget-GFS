// Le script Python que l'éditeur montre et le fichier qu'il garde (console, lot 3 du 23/12 : « les gens puissent aussi créer un script »). L'éditeur est tenu
// par le volet (js/console/console-python-pane.js) et son brouillon par `sessionStorage` : chaque caractère est gardé dès qu'il est tapé, même sans nom. Ce
// module décide du reste : quel fichier de l'explorateur le script est, s'il a changé depuis son dernier enregistrement, et ce qui se passe quand la personne
// en ouvre un autre. Une règle le tient : AUCUN texte tapé ne se perd. Ouvrir un autre script, ou en créer un, alors que le texte de l'éditeur n'est pas
// gardé dans un fichier, demande d'abord de l'enregistrer ; refuser laisse tout comme avant. Enregistrer ne se fait jamais tout seul.

import { TableDeclined, ScriptTooLong, ScriptReadOnly } from './script-store.js';
import { cleanScriptName, scriptKey } from '../files/script-files.js';

const sameName = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

export class ScriptSession {
  #o;
  #file = null; // { row, name } : le fichier de l'explorateur que l'éditeur montre, ou rien (un brouillon sans nom)
  #saved = ''; // le texte tel qu'il a été enregistré (ou ouvert)
  #busy = false;
  #restored = false;

  // opts : { store (js/console/script-store.js), t, code() -> le texte de l'éditeur, setCode(texte) (le met dans l'éditeur et le garde), paint({ name, dirty,
  //   busy }), ask(opts) -> Promise<boolean>, name(opts) -> Promise<nom | null>, notice(texte), writeBlock() -> texte ou null, fullAccess(), place(row) ->
  //   Promise (range le fichier neuf dans le dossier où la personne est, relit la liste), refresh(), show() (montre le volet), keep (le stockage de l'onglet) }
  constructor(opts) {
    this.#o = opts;
    const kept = opts.keep.read();
    if (kept) {
      try {
        const value = JSON.parse(kept);
        if (value && Number.isInteger(value.row) && typeof value.name === 'string') this.#file = { row: value.row, name: value.name };
      } catch (error) { /* un souvenir illisible : le script redevient un brouillon */ }
    }
  }

  get file() { return this.#file; }

  // La clé du fichier dans l'explorateur (pour le marquer), ou ''.
  get key() { return this.#file ? scriptKey(this.#file.row) : ''; }

  // Le texte a changé depuis le dernier enregistrement ; un brouillon sans nom qui n'est pas vide l'est toujours (rien ne l'a gardé dans un fichier).
  dirty(code = this.#o.code()) {
    return this.#file ? code !== this.#saved : code.trim() !== '';
  }

  paint() {
    const code = this.#o.code();
    this.#o.paint({ name: this.#file ? this.#file.name : '', dirty: this.dirty(code), busy: this.#busy });
  }

  // Après un rechargement de la page : le fichier dont l'éditeur se souvient est relu, pour savoir si le texte a changé depuis. Un fichier qui n'existe plus
  // laisse le texte en brouillon sans nom.
  async restore() {
    if (this.#restored || !this.#file) { this.#restored = true; return; }
    this.#restored = true;
    try {
      const script = await this.#o.store.read(this.#file.row);
      if (script) { this.#saved = script.code; this.#file = { row: script.row, name: script.name }; } else this.#forget();
    } catch (error) {
      console.warn('GFS : le script de la console ne se relit pas', error && error.message);
      this.#saved = this.#o.code();
    }
    this.paint();
  }

  #attach(file, code) {
    this.#file = file ? { row: file.row, name: file.name } : null;
    this.#saved = file ? code : '';
    this.#o.keep.write(file ? JSON.stringify(this.#file) : null);
    this.paint();
  }

  #forget() {
    this.#file = null;
    this.#saved = '';
    this.#o.keep.write(null);
  }

  // Les refus qui valent pour tout geste d'écriture : le document est en lecture seule, ou GFS n'a pas l'accès complet. Vrai quand le geste est refusé.
  #refused() {
    const { t } = this.#o;
    const blocked = this.#o.writeBlock();
    if (blocked) { this.#o.notice(blocked); return true; }
    if (!this.#o.fullAccess()) { this.#o.notice(t('cs.script.needsAccess')); return true; }
    return false;
  }

  // Avant de remplacer le texte de l'éditeur : s'il n'est gardé dans aucun fichier, la personne l'enregistre d'abord (« Enregistrer » ou rien ne change). Vrai
  // quand on peut continuer.
  async #guard() {
    if (!this.dirty()) return true;
    const { t } = this.#o;
    const yes = await this.#o.ask({ title: t('cs.script.guard.title'), message: t(this.#file ? 'cs.script.guard.file' : 'cs.script.guard.draft',
      { name: this.#file ? this.#file.name : '' }),
      confirmLabel: t('cs.script.save'), cancelLabel: t('table.cancel') });
    return yes ? this.save() : false;
  }

  // « Enregistrer » (le bouton, Ctrl+S) : le fichier du script, ou — sans fichier — un script nouveau sous le nom que la personne donne. Rend vrai quand le
  // texte est gardé dans un fichier.
  async save() {
    if (this.#busy || this.#refused()) return false;
    const { t } = this.#o;
    const code = this.#o.code();
    if (!this.#file && code.trim() === '') { this.#o.notice(t('cs.script.empty')); return false; }
    this.#busy = true;
    this.paint();
    try {
      if (this.#file) {
        let kept;
        try {
          kept = await this.#o.store.save(this.#file.row, code);
        } catch (error) {
          if (error instanceof ScriptReadOnly) return await this.#copyOfReadOnly(code);
          throw error;
        }
        if (kept) { this.#saved = code; this.#o.notice(t('cs.script.saved', { name: this.#file.name })); void this.#o.refresh(); return true; }
        const was = this.#file.name;
        this.#o.notice(t('cs.script.gone', { name: was }));
        this.#forget();
        return await this.#createFrom(code, was);
      }
      return await this.#createFrom(code, '');
    } catch (error) {
      this.#o.notice(this.#reason(error));
      return false;
    } finally {
      this.#busy = false;
      this.paint();
    }
  }

  // Le script est partagé à la personne en lecture seule : elle ne peut pas le changer, mais son texte ne se perd pas. Elle le garde comme un script à son nom
  // (une copie, que le nom libre suivant propose) ; refuser laisse tout comme avant, le texte dans l'éditeur.
  async #copyOfReadOnly(code) {
    const { t } = this.#o;
    const was = this.#file.name;
    const yes = await this.#o.ask({ title: t('cs.script.readonly.title'), message: t('cs.script.readonly.message', { name: was }),
      confirmLabel: t('cs.script.readonly.copy'), cancelLabel: t('table.cancel') });
    return yes ? this.#createFrom(code, was) : false;
  }

  #reason(error) {
    const { t } = this.#o;
    if (error instanceof TableDeclined) return t('cs.script.declined');
    if (error instanceof ScriptTooLong) return t('cs.script.tooLong');
    console.warn('GFS : le script ne s’enregistre pas', error);
    return t('cs.script.failed', { reason: String((error && error.message) || error).slice(0, 160) });
  }

  // Un script neuf : la personne le nomme (un nom libre est proposé), puis il est écrit avec `code` et devient le fichier de l'éditeur. Faux quand elle
  // renonce.
  async #createFrom(code, base) {
    const { t, store } = this.#o;
    const taken = (await store.list()).map(each => each.name);
    const name = await this.#o.name({ title: t('cs.script.name.title'), label: t('cs.script.name.label'),
      value: await store.freeName(base || t('cs.script.base')),
      confirmLabel: t('cs.script.save'), clean: cleanScriptName,
      refuse: wanted => (!wanted ? t('cs.script.name.empty') : taken.some(each => sameName(each, wanted)) ? t('cs.script.name.taken', { name: wanted }) :
        null) });
    if (!name) return false;
    const row = await store.create(name, code);
    if (row === null) throw new Error('Grist n’a pas rendu le numéro du script.');
    this.#attach({ row, name }, code);
    await this.#o.place(row);
    this.#o.notice(t('cs.script.created', { name }));
    return true;
  }

  // « Nouveau script » : un fichier vide, nommé, que l'éditeur montre. Le texte d'avant est gardé d'abord (`#guard`).
  async create() {
    if (this.#busy || this.#refused() || !(await this.#guard())) return false;
    this.#busy = true;
    this.paint();
    try {
      const created = await this.#createFrom('', '');
      if (created) { this.#o.setCode(''); this.#o.show(); }
      return created;
    } catch (error) {
      this.#o.notice(this.#reason(error));
      return false;
    } finally {
      this.#busy = false;
      this.paint();
    }
  }

  // Le script de la ligne `row` (double-clic dans l'explorateur) : son texte prend la place de celui de l'éditeur, qui est gardé d'abord s'il ne l'est pas
  // déjà.
  async open(row) {
    const { t } = this.#o;
    if (this.#busy) return false;
    if (!this.#o.fullAccess()) { this.#o.notice(t('cs.script.needsAccess')); return false; }
    let script;
    try {
      script = await this.#o.store.read(row);
    } catch (error) {
      this.#o.notice(this.#reason(error));
      return false;
    }
    if (!script) { this.#o.notice(t('cs.script.goneRow')); return false; }
    if (!this.#file || this.#file.row !== script.row) {
      if (!(await this.#guard())) return false;
      this.#attach(script, script.code);
      this.#o.setCode(script.code);
    } else {
      this.#file = { row: script.row, name: script.name };
      this.#o.keep.write(JSON.stringify(this.#file));
      if (!this.dirty()) { this.#saved = script.code; this.#o.setCode(script.code); } else this.#saved = script.code;
    }
    this.#o.show();
    this.paint();
    return true;
  }
}

