// Ce que le contrôleur fait des fichiers sans auteur (js/sharing/authorless.js ; contrats 11.7, point 13.p) : le bouton de l'onglet Options de « Gérer les
// partages » (tous les fichiers sans auteur du document) et la proposition qui suit un lien ou un partage de dossier de « Moi » (ceux de ce dossier). Seul un
// propriétaire écrit l'auteur d'une ligne (les règles de GFS le refusent aux autres) ; la question dit l'adresse qui devient l'auteur, et rien ne s'écrit avant
// son « oui ». Jamais une
// impasse : refuser la proposition renvoie au bouton des Options, dit dans la phrase.

import { writeActions } from '../rights/rights-actions.js';
import { ask } from '../ui/ask-window.js';
import { authorTargets, planAuthorless } from './authorless.js';

export class AuthorlessControl {
  #o;
  #later = new Set(); // les dossiers dont la personne a dit « Plus tard » : la proposition ne revient pas à chaque ouverture de la fenêtre « Partager »

  // opts : { port, reader, targets() → les tables de fichiers (js/sharing/sharing-model.js, `targetsOf`), files() → les fichiers montrés, t, container,
  //   inertTargets,
  //   identity() → l'adresse de la personne, rangement? (`identify()` l'apprend quand GFS ne la connaît pas encore), refresh?() → relire les fichiers de
  //   l'explorateur,
  //   writeBlock(), ask?(options) (la question ; par défaut la fenêtre du widget, js/ui/ask-window.js) }
  constructor(opts) { this.#o = opts; }

  async #address() {
    const { identity, rangement } = this.#o;
    return (identity ? identity() : '') || (rangement ? await rangement.identify() : '') || '';
  }

  // Les tables lues, `only` : celles que les fichiers du dossier nomment (null : toutes celles de fichiers). Une table absente du document est laissée.
  async #tables(only = null) {
    const out = {};
    for (const target of authorTargets(this.#o.targets()).filter(item => !only || only.has(item.table))) {
      try { out[target.table] = await this.#o.port.doc.fetchTable(target.table); } catch (error) { /* la table n'est pas dans le document */ }
    }
    return out;
  }

  async #question(options) {
    const { container, inertTargets } = this.#o;
    return (this.#o.ask || ask)({ container, inertTargets, safeFirst: true, ...options });
  }

  // Écrit, puis fait relire les fichiers de l'explorateur : le fichier se voit tout de suite dans le dossier lié ou partagé.
  async #write(plan, address) {
    const { t } = this.#o;
    const done = await writeActions(this.#o, plan.actions);
    if (!done.ok) return done;
    if (this.#o.refresh) await Promise.resolve(this.#o.refresh()).catch(error => console.warn('GFS : la relecture après l’attribution a échoué', error));
    return { ok: true, note: t('authorless.done', { n: plan.count, address }) };
  }

  // Le bouton des Options : tous les fichiers sans auteur du document, à l'adresse de la personne, après la question. Rend { ok, note?, message? }, ou null
  // quand la personne renonce.
  async run() {
    const { t } = this.#o;
    const address = await this.#address();
    if (!address) return { ok: false, message: t('authorless.noAddress') };
    const plan = planAuthorless({ targets: this.#o.targets(), tables: await this.#tables(), address });
    if (!plan.ok) return { ok: true, note: t('authorless.none') };
    const yes = await this.#question({ title: t('authorless.ask.title', { n: plan.count }), message: t('authorless.ask.message', { address }),
      confirmLabel: t('authorless.ask.confirm'), cancelLabel: t('rights.ask.cancel') });
    return yes ? this.#write(plan, address) : null;
  }

  // La proposition de l'ouverture (js/sharing/upkeep-control.js, 11/12 : « bien plus fluide ») : la lecture légère a compté `count` fichiers sans auteur ; une
  // seule question, sur tous. Rend 'later' quand la personne dit « Plus tard » (celui qui appelle s'en souvient), null quand GFS n'a pas l'adresse ou qu'il n'y
  // a plus rien à attribuer, sinon { ok, note } comme `offer`.
  async suggest(count) {
    const { t } = this.#o;
    const address = await this.#address();
    if (!address) return null;
    const yes = await this.#question({ title: t('authorless.start.title'), message: t('authorless.start.message', { n: count, address }),
      confirmLabel: t('authorless.ask.confirm'), cancelLabel: t('authorless.later') });
    if (!yes) return 'later';
    const plan = planAuthorless({ targets: this.#o.targets(), tables: await this.#tables(), address });
    if (!plan.ok) return null;
    const done = await this.#write(plan, address);
    return { ok: done.ok, note: done.ok ? done.note : done.message };
  }

  // Les fichiers que l'explorateur montre dans ce dossier de « Moi » (sous-dossiers compris), par table : { table: ensemble de numéros de ligne }. Ni ceux d'un
  // espace, ni les copies d'un lien, ni ceux qu'on a donnés par leur adresse : ce ne sont pas les siens à ranger.
  #inside(path) {
    const wanted = {};
    for (const file of this.#o.files ? this.#o.files() : []) {
      const here = file.folder === path || String(file.folder).startsWith(`${path}/`);
      if (here && file.table && !file.space && !file.linked && !file.direct) (wanted[file.table] ||= new Set()).add(file.row);
    }
    return wanted;
  }

  // La proposition après un lien ou un partage du dossier `path` de « Moi » : les fichiers de ce dossier qui n'ont pas d'auteur ne le suivraient pas. Rien
  // quand il n'y en a aucun, que la personne n'est pas propriétaire, ou qu'elle a déjà dit « Plus tard » pour ce dossier. Rend null quand rien n'est écrit,
  // sinon { ok, note } : la phrase du résultat (celui qui appelle la dit, après la fenêtre : une phrase du pied posée avant couvrirait les boutons de la
  // question à 700 × 400).
  async offer(path, name) {
    const { t } = this.#o;
    if (!path || this.#later.has(path) || (await this.#o.reader.owner()) !== true) return null;
    const wanted = this.#inside(path);
    if (!Object.keys(wanted).length) return null;
    const address = await this.#address();
    const plan = planAuthorless({ targets: this.#o.targets(), tables: await this.#tables(new Set(Object.keys(wanted))), address, wanted });
    if (!plan.ok) return null;
    const yes = await this.#question({ title: t('authorless.offer.title', { name }), message: t('authorless.offer.message', { n: plan.count, address }),
      confirmLabel: t('authorless.ask.confirm'), cancelLabel: t('authorless.later') });
    if (!yes) { this.#later.add(path); return null; }
    const done = await this.#write(plan, address);
    return { ok: done.ok, note: done.ok ? done.note : done.message };
  }
}
