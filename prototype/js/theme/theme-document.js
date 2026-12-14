// La fenêtre « Thème du document » (décision du porteur, 14/12 ; contrats 5.2, point 10), posée par-dessus la fenêtre « Thème » : ce que l'administrateur a
// posé pour le document, si la personne le suit, et les trois gestes (le reprendre ; le poser pour le document, réservé aux propriétaires ; le retirer). Elle
// est à part pour que la fenêtre « Thème » tienne dans 700 × 400 avec l'accessibilité renforcée. Chaque geste grisé garde sa place et dit pourquoi : grisé,
// jamais masqué. Sur la base commune des fenêtres (js/ui/modal.js) : Échap ne ferme que celle-ci.

import { h } from '../ui/dom.js';
import { openModal } from '../ui/modal.js';

export class DocumentWindow {
  #opts;
  #refs = null;
  #modal = null;
  #owner = null; // la personne est propriétaire du document (null : pas encore su) : seule à poser le thème du document
  #note = null; // la phrase d'un geste (posé, retiré, refusé), jusqu'au geste suivant
  #stops = [];

  // opts : { container, i18n() → { t }, setting (ThemeSetting), sync (ThemeSync : isOwner(), setDocument(thème | null)), inertTargets() → [élément],
  //   host() → le voile de la fenêtre « Thème » (rendu inerte avec le fond), onChoice(retenu) : la fenêtre « Thème » se redessine, onClose() }
  constructor(opts) { this.#opts = opts; }

  get isOpen() { return this.#modal !== null; }

  open() {
    if (this.#modal) return;
    const { container, setting, inertTargets, host } = this.#opts;
    const refs = this.#build();
    this.#refs = refs;
    this.#note = null;
    this.#owner = null;
    this.#label();
    this.refresh();
    this.#bind(refs);
    this.#modal = openModal({ container, section: refs.section, inertTargets: () => [...inertTargets(), host()].filter(Boolean), first: refs.use,
      cancel: null });
    this.#stops = [setting.onChange(() => this.refresh()), setting.onLayers(() => this.refresh())];
    void this.#opts.sync.isOwner().then(owner => { this.#owner = owner; this.refresh(); });
    void this.#modal.result.then(() => this.#closed());
  }

  close() { if (this.#modal) this.#modal.done(null); }

  #closed() {
    for (const stop of this.#stops) stop();
    this.#stops = [];
    this.#modal = null;
    this.#refs = null;
    if (this.#opts.onClose) this.#opts.onClose();
  }

  // La langue a changé : une fenêtre ouverte réécrit ses textes.
  relocalize() {
    if (!this.#refs) return;
    this.#label();
    this.refresh();
  }

  #build() {
    const button = fk => h('button', { type: 'button', class: 'btn', dataset: { fk } });
    const refs = { title: h('h2', { id: 'thd-title' }), text: h('p', { class: 'mod-count' }), state: h('p', { class: 'th-doc-d' }),
      why: h('p', { class: 'th-doc-w' }),
      note: h('p', { class: 'mod-note', 'aria-live': 'polite' }), use: button('doc:use'), set: button('doc:set'), clear: button('doc:clear'),
      close: h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'doc:close' } }) };
    refs.section = h('section', { class: 'mod th-docwin', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'thd-title' },
      h('header', { class: 'mod-head' }, refs.title, refs.text),
      h('div', { class: 'mod-body th-doc-body' }, refs.state, h('div', { class: 'th-doc-b' }, refs.use, refs.set, refs.clear), refs.why),
      h('footer', { class: 'mod-foot' }, refs.note, refs.close));
    return refs;
  }

  // Les trois gestes : reprendre celui du document, le poser (ambiance et couleur de la page ; jamais l'accessibilité, qui reste à chacun), le retirer. Un
  // geste grisé ne fait rien : sa raison est dite dans la fenêtre.
  #bind(refs) {
    const { setting, sync, onChoice } = this.#opts;
    const guarded = (button, run) => button.addEventListener('click', () => { if (button.getAttribute('aria-disabled') !== 'true') run(); });
    guarded(refs.use, () => { this.#note = null; onChoice(setting.useDocument()); this.refresh(); });
    const write = async theme => {
      const done = await sync.setDocument(theme);
      this.#note = done ? (theme ? 'theme.doc.set.ok' : 'theme.doc.clear.ok') : 'theme.doc.fail';
      this.refresh();
    };
    guarded(refs.set, () => void write({ ambiance: setting.ambiance, color: setting.color }));
    guarded(refs.clear, () => void write(null));
    refs.close.addEventListener('click', () => this.close());
  }

  #label() {
    const { t } = this.#opts.i18n();
    const refs = this.#refs;
    refs.title.textContent = t('theme.doc.title');
    refs.text.textContent = t('theme.doc.text');
    refs.use.textContent = t('theme.doc.use');
    refs.set.textContent = t('theme.doc.set');
    refs.clear.textContent = t('theme.doc.clear');
    refs.close.textContent = t('theme.close');
  }

  // Sa phrase, et chaque geste avec sa raison quand il est grisé.
  refresh() {
    const refs = this.#refs;
    if (!refs) return;
    const { t } = this.#opts.i18n();
    const { setting } = this.#opts;
    const doc = setting.documentTheme;
    const name = doc ? `${t(`theme.amb.${doc.ambiance}`)}${doc.color ? ` · ${doc.color.toUpperCase()}` : ''}` : '';
    const owner = this.#owner === true;
    const off = (button, reason) => {
      button.setAttribute('aria-disabled', String(Boolean(reason)));
      button.title = reason || '';
    };
    refs.state.textContent = doc ? t(setting.followsDocument ? 'theme.doc.following' : 'theme.doc.own', { name }) : t('theme.doc.none');
    off(refs.use, !doc ? t('theme.doc.use.none') : (setting.followsDocument ? t('theme.doc.use.done') : ''));
    off(refs.set, owner ? (setting.matchesDocument ? t('theme.doc.set.done') : '') : t('theme.doc.ownerOnly'));
    off(refs.clear, owner ? (doc ? '' : t('theme.doc.clear.none')) : t('theme.doc.ownerOnly'));
    refs.why.textContent = owner ? '' : t('theme.doc.ownerOnly');
    refs.why.hidden = owner;
    refs.note.textContent = this.#note ? t(this.#note) : '';
  }
}
