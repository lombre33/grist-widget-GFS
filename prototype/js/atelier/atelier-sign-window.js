// La fenêtre « Votre signature » de l'atelier PDF (lot 4b, demande du porteur du 09/12 : une signature simple) : on dessine sa signature à la souris, au stylet
// ou au doigt, dans un cadre (js/atelier/atelier-sign-pad.js) ; « Placer sur la page » en fait une image transparente, rognée sur le tracé, que la fenêtre
// « Modifier la page » pose sur la page comme une image (js/atelier/atelier-edit-insert.js). Ce n'est PAS une signature électronique au sens légal (aucun
// certificat, aucun horodatage) : la fenêtre le dit. Sans souris ni stylet, une image de sa signature se pose avec « Poser une image ». Une fenêtre sur la base
// commune (js/ui/modal.js) ; rend { blob } (« Placer »), { reuse: true } (« Reprendre la dernière ») ou null (« Annuler », Échap). Le tracé est un dessin,
// jamais un texte tapé : il n'est gardé qu'une fois posé.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openModal } from '../ui/modal.js';
import { SignPad } from './atelier-sign-pad.js';
import { ColorField, ColorMenus } from './atelier-color-field.js';

const INK = '#000000'; // l'encre de départ ; n'importe quelle autre se prend avec le sélecteur de couleur de GFS

// opts : { container, inertTargets(), t, lang() (le sélecteur de couleur), previous (vrai quand une signature a déjà été dessinée dans ce travail) }
export function openSignWindow({ container, inertTargets, t, lang = () => 'fr', previous = false }) {
  const status = h('p', { class: 'mod-note at-sg-status', 'aria-live': 'polite' });
  const button = (key, text, extra = {}) => h('button', { type: 'button', class: 'btn', dataset: { fk: `at-sg-${key}` }, ...extra }, ...text);
  const clear = button('clear', [t('at.sg.clear')]);
  const reuse = button('reuse', [t('at.sg.reuse')], { title: t('at.sg.reuseTitle') });
  const cancel = button('cancel', [t('at.cancel')]);
  const place = button('place', [icon('check'), t('at.sg.place')], { class: 'btn primary' });
  const pad = new SignPad({ ink: INK, label: t('at.sg.pad'), onChange: () => { status.textContent = ''; paint(); } });
  const colors = new ColorMenus({ lang, container, inertTargets, host: () => section.parentNode });
  const ink = new ColorField({ t, menus: colors, label: t('at.ed.color'), fk: 'at-sg-ink', noneLabel: null,
    onChoose: color => { pad.setInk(color); ink.sync(color); paint(); } });
  ink.sync(INK);
  const section = h('section', { class: 'mod at-sg', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'at-sg-title' },
    h('header', { class: 'mod-head' }, h('h2', { id: 'at-sg-title' }, t('at.sg.title'))),
    h('div', { class: 'mod-body at-sg-body' }, h('p', { class: 'mod-note' }, t('at.sg.text')),
      h('div', { class: 'at-sg-frame' }, pad.element, h('span', { class: 'at-sg-line', 'aria-hidden': 'true' })),
      h('div', { class: 'at-ed-row at-sg-inks' }, ink.element), status,
        h('p', { class: 'mod-note' }, t('at.sg.law'))),
    h('footer', { class: 'mod-foot' }, clear, reuse, h('span', { class: 'at-grow' }), cancel, place));
  const modal = openModal({ container, section, inertTargets, first: pad.element, cancel: null });
  void modal.result.then(() => colors.close());

  // Ce qui est grisé (jamais caché) : « Effacer » et « Placer » sans tracé, « Reprendre » sans signature déjà dessinée ; un clic sur l'un d'eux dit pourquoi.
  function paint() {
    const grey = (node, off) => { node.setAttribute('aria-disabled', String(off)); node.classList.toggle('is-off', off); };
    grey(clear, pad.empty);
    grey(place, pad.empty);
    grey(reuse, !previous);
  }
  clear.addEventListener('click', () => { pad.clear(); paint(); pad.element.focus(); });
  reuse.addEventListener('click', () => { if (previous) modal.done({ reuse: true }); else status.textContent = t('at.sg.noPrevious'); });
  cancel.addEventListener('click', () => modal.done(null));
  place.addEventListener('click', async () => {
    const blob = await pad.blob();
    if (blob) modal.done({ blob }); else status.textContent = t(pad.empty ? 'at.sg.empty' : 'at.sg.failed');
  });
  paint();
  return modal.result;
}
