// La fenêtre « Thème » (décision du porteur, 03/11) : les cinq ambiances en vignettes (chacune est le vrai décor de GFS à l'échelle d'une vignette, dans la
// couleur et le mode qui valent ; « Comme Grist » dans celles de l'instance), la couleur
// d'accent (celle de l'ambiance, ou la sienne ; « Comme Grist » garde celle de l'instance : le choix est grisé, avec sa raison dite sous lui), l'interrupteur
// « Accessibilité renforcée » (décision du 04/11, à part des ambiances), le contraste mesuré, le
// retour à l'origine. Un choix s'applique tout
// de suite : la fenêtre le rend au réglage (js/theme/theme.js), qui le retient ; la page et les apps le reçoivent par js/theme/theme-apply.js. Une fenêtre sur
// la base
// commune (js/ui/modal.js) : le titre et le pied
// restent en place, seul le corps défile.
// Les vignettes sont des boutons radio : Tab y entre une fois, les flèches choisissent. « La mienne » ouvre le sélecteur de couleur des documents, celui du kit
// (js/theme/theme-color.js) ; si le kit ne se charge
// pas, elle est grisée, avec sa raison dite sous elle : grisé, jamais masqué.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { AMBIANCES, GRIST, seedOf, weakestContrast, weakestEdge } from './ambiance.js';
import { previewMessage } from './theme.js';
import { paint } from './theme-apply.js';
import { ColorPicking } from './theme-color.js';
import { DocumentWindow } from './theme-document.js';

// La petite scène d'une vignette : le titre et un bouton plein, puis une carte à deux lignes (un avatar, un trait de texte, une pastille de type) ; elle prend
// les jetons de couleur et de forme de son ambiance.
function scene() {
  const row = (family, short) => h('div', { class: 'mn-r' }, h('i', { class: 'mn-av' }), h('span', { class: short ? 'mn-l s' : 'mn-l' }),
    h('i', { class: 'mn-p', 'data-fam': family }));
  return h('div', { class: 'amb-mini', 'aria-hidden': 'true' },
    h('div', { class: 'mn-head' }, h('b', { class: 'mn-t' }), h('i', { class: 'mn-btn' })),
    h('div', { class: 'mn-card' }, h('i', { class: 'mn-st' }), row('doc', false), row('grid', true)));
}

// Une vignette : un bouton radio sur toute sa surface, la scène, le nom, le mot qui la décrit, la coche de la vignette choisie.
function tile(id) {
  const input = h('input', { type: 'radio', name: 'amb', value: id, dataset: { fk: `amb:${id}` } });
  const mini = scene();
  const name = h('span', { class: 'amb-name' });
  const sub = h('span', { class: 'amb-sub' });
  return { id, input, mini, name, sub, node: h('label', { class: 'amb' }, input, mini, name, sub, icon('check', 'chk')) };
}

// La couleur d'accent : « celle de l'ambiance » (avec sa pastille) ou « la mienne » (avec le bouton du sélecteur de couleur).
function colorBox() {
  const refs = {
    amb: h('input', { type: 'radio', name: 'col', value: 'amb', dataset: { fk: 'col:amb' } }),
      own: h('input', { type: 'radio', name: 'col', value: 'own', dataset: { fk: 'col:own' } }),
    legend: h('legend'), ambText: h('span'), ownText: h('span'), dot: h('i', { class: 'dot' }), swatch: h('i', { class: 'sw' }), pickText: h('span'),
  };
  refs.pick = h('button', { type: 'button', class: 'btn sm th-pick', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', dataset: { fk: 'col:pick' } },
    refs.swatch, refs.pickText, icon('chev-down'));
  refs.node = h('fieldset', { class: 'th-col' }, refs.legend,
    h('label', { class: 'rd' }, refs.amb, h('span', { class: 'rd-text' }, h('span', { class: 'rd-label' }, refs.ambText, refs.dot))),
    h('label', { class: 'rd' }, refs.own, h('span', { class: 'rd-text' }, h('span', { class: 'rd-label' }, refs.ownText))),
    refs.pick);
  return refs;
}

// L'accessibilité renforcée : un interrupteur (une case à cocher au rôle « switch » sur toute la ligne, comme une vignette), son nom et ce qu'il change. Il ne
// fait pas partie des ambiances : il se pose sur celle qu'on a choisie, avec ou sans couleur à soi.
function accessBox() {
  const refs = { input: h('input', { type: 'checkbox', role: 'switch', dataset: { fk: 'acces' } }), title: h('span', { class: 'th-acc-t' }),
    text: h('span', { class: 'th-acc-d' }) };
  refs.node = h('label', { class: 'th-acc' }, refs.input, h('span', { class: 'th-acc-sw', 'aria-hidden': 'true' }),
    h('span', { class: 'th-acc-txt' }, refs.title, refs.text));
  return refs;
}

// La fenêtre entière, sans texte ni état : `#label` et `refresh` les posent.
function buildWindow() {
  const tiles = AMBIANCES.map(tile);
  const line = (cls, glyph, text) => ({ text, node: h('p', { class: cls }, icon(glyph), text) });
  const refs = {
    tiles, color: colorBox(), access: accessBox(), title: h('h2', { id: 'th-title' }), text: h('p', { class: 'mod-count' }),
      note: h('p', { class: 'mod-note', 'aria-live': 'polite' }),
    grid: h('div', { class: 'amb-grid', role: 'radiogroup' }, ...tiles.map(item => item.node)),
    check: line('th-check', 'check', h('span')), adjusted: line('th-adj', 'info', h('span')), later: line('th-adj', 'info', h('span')),
    docOpen: h('button', { type: 'button', class: 'btn sm th-doc-open', 'aria-haspopup': 'dialog', dataset: { fk: 'doc:open' } }),
    reset: h('button', { type: 'button', class: 'btn', dataset: { fk: 'reset' } }),
      close: h('button', { type: 'button', class: 'btn', dataset: { fk: 'close' } }),
  };
  refs.section = h('section', { class: 'mod th-win', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'th-title' },
    h('header', { class: 'mod-head' }, refs.title, refs.text),
    h('div', { class: 'mod-body th-body' }, refs.grid, refs.color.node, h('div', { class: 'th-line' }, refs.access.node, refs.docOpen), refs.check.node,
      refs.adjusted.node, refs.later.node),
    h('footer', { class: 'mod-foot' }, refs.note, refs.reset, refs.close));
  return refs;
}

export class ThemeWindow {
  #opts;
  #refs = null;
  #modal = null;
  #kept = true; // le navigateur a retenu le dernier choix (sinon la fenêtre le dit : il vaut pour la page)
  #picking = null; // le sélecteur de couleur du kit (js/theme/theme-color.js), le temps que la fenêtre est ouverte
  #document = null; // la fenêtre « Thème du document » (js/theme/theme-document.js), posée par-dessus celle-ci
  #stops = []; // ce que la fenêtre écoute (le choix, les couches) le temps qu'elle est ouverte

  // opts : { container, i18n, locale, setting (ThemeSetting), sync (ThemeSync : isOwner(), setDocument(thème | null)), mode() → 'clair' | 'sombre' (celui que
  //   montre
  //   la page), inertTargets() → [élément], onClose()? }
  constructor(opts) { this.#opts = opts; }

  get isOpen() { return this.#modal !== null; }
  // Le fond de la fenêtre, pour qu'une question posée par-dessus (ask-window.js) le rende inerte.
  get element() { return this.#refs ? this.#refs.section.parentNode : null; }

  open() {
    if (this.#modal) { this.refresh(); return; }
    const { setting, container, inertTargets } = this.#opts;
    const refs = buildWindow();
    this.#refs = refs;
    this.#kept = true;
    this.#document = this.#documentFor();
    this.#picking = this.#pickingFor();
    this.#label();
    this.refresh();
    this.#bind(refs);
    this.#modal = openModal({ container, section: refs.section, inertTargets, first: refs.tiles.find(item => item.id === setting.ambiance).input,
      cancel: null });
    // le choix change de l'extérieur (le thème du document arrive, le document refuse un choix) : la fenêtre se redessine
    this.#stops = [setting.onChange(() => this.refresh()), setting.onLayers(() => this.refresh()),
      setting.onUnsaved(() => { this.#kept = false; this.refresh(); })];
    void this.#picking.load(); // le sélecteur de couleur du kit : chargé maintenant, pour qu'il soit prêt au premier clic
    void this.#modal.result.then(() => this.#closed());
  }

  close() {
    if (this.#picking) this.#picking.close();
    if (this.#document) this.#document.close();
    if (this.#modal) this.#modal.done(null);
  }

  // Le sélecteur de couleur, relié à cette fenêtre : il lit son réglage, sa langue et son mode, se pose sous son bouton et lui rend ce que la personne a
  // choisi.
  #pickingFor() {
    const { setting, container, inertTargets, mode } = this.#opts;
    return new ColorPicking({
      setting, container, mode, inertTargets, i18n: () => this.#opts.i18n, anchor: () => (this.#refs ? this.#refs.color.pick : null), host: () => this.element,
      onState: () => this.refresh(), onChoice: kept => { this.#kept = kept; this.refresh(); },
    });
  }

  // La fenêtre du thème du document, reliée à celle-ci : elle lit le même réglage et la même langue, se pose par-dessus et redit à celle-ci si le choix a été
  // gardé.
  #documentFor() {
    const { setting, sync, container, inertTargets } = this.#opts;
    return new DocumentWindow({ setting, sync, container, inertTargets, i18n: () => this.#opts.i18n, host: () => this.element,
      onChoice: kept => { this.#kept = kept; this.refresh(); } });
  }

  #closed() {
    this.#picking = null;
    this.#document = null;
    for (const stop of this.#stops) stop();
    this.#stops = [];
    this.#modal = null;
    this.#refs = null;
    if (this.#opts.onClose) this.#opts.onClose();
  }

  // La langue de GFS a changé : une fenêtre ouverte réécrit ses textes ; une fenêtre fermée prendra les nouveaux à son ouverture.
  relocalize({ i18n, locale }) {
    this.#opts = { ...this.#opts, i18n, locale };
    if (!this.#refs) return;
    this.#picking.close();
    this.#document.relocalize();
    this.#label();
    this.refresh();
  }

  #bind(refs) {
    const { setting } = this.#opts;
    refs.section.addEventListener('change', ({ target }) => {
      if (target.name === 'col') { if (target.value === 'amb') this.#picking.release(); else this.#picking.own(); return; }
      if (target === refs.access.input) this.#kept = setting.chooseAccess(target.checked);
      if (target.name === 'amb') this.#kept = setting.choose(target.value);
      this.refresh();
    });
    refs.color.pick.addEventListener('click', () => { if (setting.ambiance !== GRIST) void this.#picking.toggle(); });
    refs.reset.addEventListener('click', () => { this.#kept = setting.reset(); this.refresh(); });
    refs.docOpen.addEventListener('click', () => this.#document.open());
    refs.close.addEventListener('click', () => this.close());
  }

  // Les textes, dans la langue qui vaut.
  #label() {
    const { t } = this.#opts.i18n;
    const { tiles, color } = this.#refs;
    const refs = this.#refs;
    refs.access.title.textContent = t('theme.acces');
    refs.access.text.textContent = t('theme.acces.d');
    refs.access.node.title = t('theme.acces.tip');
    refs.title.textContent = t('theme.title');
    refs.text.textContent = t('theme.text');
    refs.grid.setAttribute('aria-label', t('theme.ambiances'));
    for (const item of tiles) {
      item.name.textContent = t(`theme.amb.${item.id}`);
      item.sub.textContent = t(`theme.amb.${item.id}.sub`);
      item.mini.querySelector('.mn-t').textContent = t('theme.mini');
    }
    color.ambText.textContent = t('theme.color.amb');
    color.ownText.textContent = t('theme.color.own');
    refs.docOpen.textContent = t('theme.doc.open');
    refs.reset.textContent = t('theme.reset');
    refs.close.textContent = t('theme.close');
  }

  // L'état d'après le réglage : la vignette choisie, la couleur, l'interrupteur, les vignettes repeintes (dans la couleur choisie, avec l'accessibilité
  // renforcée si elle est allumée, et dans le mode de la page), la mesure du contraste.
  refresh() {
    const refs = this.#refs;
    if (!refs) return;
    const { setting, i18n } = this.#opts;
    const mode = this.#opts.mode();
    for (const item of refs.tiles) {
      item.input.checked = item.id === setting.ambiance;
      paint(item.mini, previewMessage(item.id, setting.color, setting.access, setting.grist), mode);
    }
    this.#refreshColor(refs.color, setting);
    refs.access.input.checked = setting.access;
    const message = setting.message() || previewMessage('defaut', null);
    refs.check.text.textContent = this.#checkText(setting, message);
    refs.adjusted.node.hidden = !(message.couleur && message.ajustee);
    if (!refs.adjusted.node.hidden) refs.adjusted.text.textContent = i18n.t('theme.adjusted', { hex: message.clair['--accent-solid'].toUpperCase() });
    refs.note.textContent = i18n.t(this.#kept ? 'theme.saved' : 'theme.notKept');
    refs.reset.setAttribute('aria-disabled', String(!setting.hasOwnLook));
    refs.reset.title = setting.hasOwnLook ? '' : i18n.t('theme.resetNone');
  }

  // La mesure sous les choix : le plus faible contraste du texte, et des traits quand l'accessibilité renforcée est allumée (la norme y demande 7:1 et 3:1).
  #checkText(setting, message) {
    const { t } = this.#opts.i18n;
    const ratio = this.#ratio(weakestContrast(message));
    if (setting.access) return t('theme.check.strict', { ratio, edge: this.#ratio(weakestEdge(message)) });
    return t(setting.isOrigin ? 'theme.check.origin' : 'theme.check', { ratio });
  }

  // « 4,63 » → « 4,6 » : le contraste annoncé est celui qu'on tient, arrondi vers le bas (jamais plus beau que la mesure).
  #ratio(value) {
    const format = new Intl.NumberFormat(this.#opts.locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return format.format(Math.floor(value * 10) / 10);
  }

  // La couleur d'accent. Sans le sélecteur de couleur du kit (il ne s'est pas chargé), « la mienne » est grisée (le bouton aussi) et sa raison est dite sous
  // elle ; une couleur déjà retenue reste visible. Avec « Comme Grist », elle l'est aussi (les couleurs sont celles de l'instance) : la raison est dite par le
  // titre du groupe, sans ligne de plus (la fenêtre tient dans 700 × 400 avec l'accessibilité renforcée), et par l'info-bulle ; la couleur retenue reste
  // gardée pour les autres ambiances.
  #refreshColor(box, setting) {
    const { t } = this.#opts.i18n;
    const locked = setting.ambiance === GRIST;
    const color = locked ? null : setting.color;
    const missing = this.#picking.state === 'missing';
    box.amb.checked = color === null;
    box.own.checked = color !== null;
    box.own.disabled = missing || locked;
    box.pick.setAttribute('aria-disabled', String(missing || locked));
    this.#refs.later.node.hidden = !missing || locked;
    this.#refs.later.text.textContent = t('theme.color.missing');
    box.legend.textContent = t(locked ? 'theme.color.grist' : 'theme.color');
    box.pick.title = t(locked ? 'theme.color.grist.tip' : 'theme.color.pick');
    box.own.closest('label').title = locked ? t('theme.color.grist.tip') : '';
    box.dot.style.setProperty('background-color', seedOf(setting.ambiance, this.#opts.mode(), setting.grist));
    box.swatch.style.setProperty('background-color', color || 'transparent');
    box.pickText.textContent = color ? color.toUpperCase() : t('theme.color.pick');
  }
}
