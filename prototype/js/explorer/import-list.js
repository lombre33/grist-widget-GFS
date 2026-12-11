// La liste d'import, vue dans l'explorateur (demande du porteur, 30/11 : « bien liste d'import comme sur Gdrive ») : un panneau en bas à droite de la liste,
// avec un titre qui compte (« Import en cours · 2 sur 3 »), un bouton pour le réduire, « Annuler les suivants » tant qu'un fichier attend, et sa fermeture
// quand tout est fini ; puis une ligne par fichier (son format, son nom, où en est son import). Elle ne fait que montrer la file de js/files/import-queue.js :
// les fichiers partent un par un, que l'explorateur soit ouvert ou non. Le panneau reste d'un dossier à l'autre (il n'est pas dans la liste, que l'on
// redessine). Le fichier qui part dit où il en est (demande du porteur du 11/12 : « savoir si c'est bloqué ou en progression ») : son étape (« Démarrage de
// Publipostage+… », « Lecture… », « Enregistrement du modèle… », « Envoi… 45 % »), les secondes écoulées dès la troisième, et une barre, qui avance pour un
// envoi mesuré et tourne pour le reste (jamais un pourcentage inventé). Le nombre, la phrase d'étape, la barre et le temps se mettent à jour SUR PLACE
// (`#patch`) tant que rien d'autre ne change : redessiner le panneau à chaque pourcentage ferait perdre son clic à la souris qui descend sur un bouton et
// remonte un instant plus tard (mesuré le 11/12, labo/run-import-avancement.mjs).

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { folderLabel } from '../sharing/spaces-filing.js';

const BUSY = ['waiting', 'sending'];
const STATE_ICON = { waiting: 'clock', sending: 'refresh', done: 'check', skipped: 'minus', failed: 'warning' };
const TIME_FROM_S = 3; // le temps écoulé ne se montre qu'à partir de là : un import court n'a pas de compteur
const TICK_MS = 1000;

// Le temps écoulé d'un fichier qui part, en millisecondes, dit comme la liste le montre : « 12 s », « 1 min 05 s » ; rien avant la troisième seconde.
export function elapsedText(ms, t) {
  const seconds = Math.floor(ms / 1000);
  if (!Number.isFinite(seconds) || seconds < TIME_FROM_S) return '';
  return seconds < 60 ? t('ex.imp.sec', { s: seconds }) : t('ex.imp.minSec', { m: Math.floor(seconds / 60), s: String(seconds % 60).padStart(2, '0') });
}

export class ImportList {
  #opts;
  #root;
  #collapsed = false;
  #timer = null;
  #shape = ''; // ce qui fait la forme du panneau : un changement de forme le redessine, un changement de nombre ou de temps se met à jour sur place

  // opts : { host (l'élément qui la porte, positionné), queue (js/files/import-queue.js), t(clé, variables), focus() (rend le clavier à la liste quand le
  //   panneau se ferme), onHelp(item) (le bouton d'une ligne échouée : « Jamais d'impasse », js/explorer/explorer-drop.js), now() -> millisecondes (le temps
  //   écoulé d'un fichier qui part ; les essais le donnent) }
  constructor(opts) {
    this.#opts = { now: () => Date.now(), ...opts };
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
    if (item.state === 'sending') return item.step ? t(item.step.key, item.step.vars) : t('ex.imp.sending');
    return t('ex.imp.waiting');
  }

  #elapsed(item) { return elapsedText(this.#opts.now() - item.since, this.#opts.t); }

  // La barre d'un fichier qui part : pleine d'un nombre quand l'envoi se mesure, sinon qui tourne.
  #bar(item) {
    const label = this.#status(item);
    return h('progress', { class: 'imp-bar', max: 100, ...(Number.isFinite(item.percent) ? { value: item.percent } : {}), 'aria-label': label });
  }

  // Une fois par seconde tant qu'un fichier part : le temps de chaque ligne, sur place. S'arrête de lui-même quand plus rien ne part.
  #clock(sending) {
    if (!sending) {
      if (this.#timer !== null) this.#timer.clear();
      this.#timer = null;
      return;
    }
    if (this.#timer !== null) return;
    const view = this.#root.ownerDocument.defaultView || globalThis;
    const id = view.setInterval(() => this.#tick(), TICK_MS);
    this.#timer = { clear: () => view.clearInterval(id) };
  }

  #tick() { this.#patch(this.#opts.queue.items); }

  // Ce qui change sans changer la forme du panneau, mis à jour sur place : la phrase d'étape, la barre et les secondes des fichiers qui partent.
  #patch(items) {
    for (const item of items) {
      if (item.state !== 'sending') continue;
      const row = this.#root.querySelector(`[data-id="${item.id}"]`);
      if (!row) continue;
      const text = this.#status(item);
      const step = row.querySelector('.imp-step');
      if (step && step.textContent !== text) step.textContent = text;
      const time = row.querySelector('.imp-time');
      if (time) time.textContent = this.#timeText(item);
      const bar = row.querySelector('.imp-bar');
      if (!bar) continue;
      if (Number.isFinite(item.percent)) bar.setAttribute('value', String(item.percent)); else bar.removeAttribute('value');
      bar.setAttribute('aria-label', text);
    }
  }

  #timeText(item) {
    const time = this.#elapsed(item);
    return time ? ` · ${time}` : '';
  }

  // La forme du panneau : tout ce qui, en changeant, demande de le redessiner (une ligne de plus, un état, une phrase d'échec, un bouton). Ni l'étape, ni le
  // nombre, ni les secondes n'y sont : `#patch` les met à jour sur place, car un panneau redessiné sous la souris perd le clic dont le bouton a été enfoncé
  // avant (mesuré dans un vrai Grist : l'envoi passe de « Envoi… n % » à « Enregistrement du fichier… » en cent millisecondes).
  #shapeOf(items, busy) {
    return JSON.stringify([this.#collapsed, busy, items.map(item => [item.id, item.state, item.how, item.finalName, item.text, item.warning,
      item.help ? item.help.label : ''])]);
  }

  #row(item) {
    const { t } = this.#opts;
    const where = item.folder ? folderLabel(t, item.folder) : t('ex.me');
    const sending = item.state === 'sending';
    return h('li', { class: 'imp-row', dataset: { state: item.state, id: String(item.id) }, title: `${item.name} · ${t('ex.imp.into', { folder: where })}` },
      icon('pdf', 'imp-kind'),
      h('span', { class: 'imp-text' },
        h('span', { class: 'imp-name' }, item.name),
        h('span', { class: 'imp-state' }, h('span', { class: 'imp-step' }, this.#status(item)),
          sending ? h('span', { class: 'imp-time' }, this.#timeText(item)) : null),
        sending ? this.#bar(item) : null,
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
    const shape = this.#shapeOf(items, queue.busy);
    if (items.length && shape === this.#shape) { this.#patch(items); return; }
    this.#shape = shape;
    const active = this.#root.ownerDocument.activeElement;
    const held = active && this.#root.contains(active) ? active.dataset.fk : null;
    this.#root.hidden = !items.length;
    this.#root.replaceChildren();
    this.#clock(!this.#collapsed && items.some(item => item.state === 'sending'));
    if (!items.length) { if (held) this.#opts.focus(); return; }
    this.#root.setAttribute('aria-label', t('ex.imp.region'));
    this.#root.append(this.#head(items, queue.busy));
    if (!this.#collapsed) this.#root.append(h('ul', { class: 'imp-list' }, ...items.map(item => this.#row(item))));
    if (!held) return;
    const again = this.#root.querySelector(`[data-fk="${held}"]`);
    if (again) again.focus(); else this.#opts.focus();
  }
}
