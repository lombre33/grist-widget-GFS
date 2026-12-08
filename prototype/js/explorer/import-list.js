// La liste d'import, vue dans l'explorateur (demande du porteur, 30/11 : « bien liste d'import comme sur Gdrive ») : un panneau en bas à droite de la liste,
// avec un titre qui compte (« Import en cours · 2 sur 3 »), un bouton pour le réduire, « Annuler les suivants » tant qu'un fichier attend, et sa fermeture
// quand tout est fini ; puis une ligne par fichier (son format, son nom, où en est son import). Elle ne fait que montrer la file de js/files/import-queue.js :
// les fichiers partent un par un, que l'explorateur soit ouvert ou non. Le panneau reste d'un dossier à l'autre (il n'est pas dans la liste, que l'on
// redessine).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { folderLabel } from '../sharing/spaces-filing.js';

const BUSY = ['waiting', 'sending'];
const STATE_ICON = { waiting: 'clock', sending: 'refresh', done: 'check', skipped: 'minus', failed: 'warning' };

export class ImportList {
  #opts;
  #root;
  #collapsed = false;

  // opts : { host (l'élément qui la porte, positionné), queue (js/files/import-queue.js), t(clé, variables), focus() (rend le clavier à la liste quand le
  //   panneau se ferme), onHelp(item) (le bouton d'une ligne échouée : « Jamais d'impasse », js/explorer/explorer-drop.js) }
  constructor(opts) {
    this.#opts = opts;
    this.#root = h('section', { class: 'imp', hidden: true, dataset: { fk: 'import-list' } });
    opts.host.append(this.#root);
    opts.queue.onChange(() => this.render());
  }

  // Ce que dit une ligne de l'état de son fichier : le mot de l'état, et pour un échec la phrase qui dit pourquoi.
  #status(item) {
    const { t } = this.#opts;
    if (item.state === 'failed') return item.text;
    if (item.state === 'skipped') return t(item.how === 'cancelled' ? 'ex.imp.cancelled' : 'ex.imp.skipped');
    if (item.state === 'done') return t(`ex.imp.${item.how}`, { name: item.finalName });
    return t(item.state === 'sending' ? 'ex.imp.sending' : 'ex.imp.waiting');
  }

  #row(item) {
    const { t } = this.#opts;
    const where = item.folder ? folderLabel(t, item.folder) : t('ex.me');
    return h('li', { class: 'imp-row', dataset: { state: item.state }, title: `${item.name} · ${t('ex.imp.into', { folder: where })}` },
      icon('pdf', 'imp-kind'),
      h('span', { class: 'imp-text' },
        h('span', { class: 'imp-name' }, item.name),
        h('span', { class: 'imp-state' }, this.#status(item)),
        item.warning ? h('span', { class: 'imp-state imp-warn' }, item.warning) : null,
        this.#help(item)),
      icon(STATE_ICON[item.state], `imp-mark${item.state === 'sending' ? ' is-sending' : ''}`));
  }

  // Un échec qui a un geste à proposer (choisir le fichier converti, un autre fichier, ou passer par le menu « Importer ») le porte : jamais une phrase seule.
  #help(item) {
    const { t, onHelp } = this.#opts;
    if (item.state !== 'failed' || !item.help || !onHelp) return null;
    return h('button', { type: 'button', class: 'btn sm imp-help', dataset: { fk: 'import-help' }, on: { click: () => onHelp(item) } }, t(item.help.label));
  }

  #head(items, busy) {
    const { t, queue } = this.#opts;
    const finished = items.filter(item => !BUSY.includes(item.state)).length;
    const waiting = items.some(item => item.state === 'waiting');
    const button = (key, name, label, run) => h('button', { type: 'button', class: 'rb', 'aria-label': label, title: label, dataset: { fk: key },
      on: { click: run } }, icon(name));
    return h('header', { class: 'imp-head' },
      h('h2', { class: 'imp-title', 'aria-live': 'polite' },
        busy ? t('ex.imp.running', { done: finished, n: items.length }) : t('ex.imp.finished', { n: items.length })),
      waiting ? h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'import-cancel' }, on: { click: () => queue.cancelWaiting() } },
        t('ex.imp.cancel')) : null,
      button('import-fold', this.#collapsed ? 'chev-up' : 'chev-down', t(this.#collapsed ? 'ex.imp.expand' : 'ex.imp.collapse'), () => {
        this.#collapsed = !this.#collapsed;
        this.render();
      }),
      busy ? null : button('import-close', 'x', t('ex.imp.close'), () => {
        queue.clear();
      }));
  }

  // Redessine le panneau : caché quand la file est vide. Le bouton qui avait le clavier le garde ; s'il disparaît (« Annuler les suivants » une fois les
  // fichiers partis), le clavier revient à la liste.
  render() {
    const { queue, t } = this.#opts;
    const items = queue.items;
    const active = this.#root.ownerDocument.activeElement;
    const held = active && this.#root.contains(active) ? active.dataset.fk : null;
    this.#root.hidden = !items.length;
    this.#root.replaceChildren();
    if (!items.length) { if (held) this.#opts.focus(); return; }
    this.#root.setAttribute('aria-label', t('ex.imp.region'));
    this.#root.append(this.#head(items, queue.busy));
    if (!this.#collapsed) this.#root.append(h('ul', { class: 'imp-list' }, ...items.map(item => this.#row(item))));
    if (!held) return;
    const again = this.#root.querySelector(`[data-fk="${held}"]`);
    if (again) again.focus(); else this.#opts.focus();
  }
}
