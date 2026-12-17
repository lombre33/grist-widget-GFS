// La fenêtre « Un créneau précis » du filtre « Libre … » de l'annuaire des lieux (décision du porteur du 04/12) : un jour et deux heures, sur la base commune
// des fenêtres (js/ui/modal.js : titre et boutons fixes, Échap ferme, un clic à côté ne ferme rien). La promesse vaut { from, to } (secondes) ou null quand la
// personne renonce. Le calcul du créneau est à js/annuaire/annuaire-slot.js.

import { h } from '../ui/dom.js';
import { openModal } from '../ui/modal.js';
import { leaveGuard } from '../ui/leave-guard.js';
import { fieldsChanged } from '../ui/leave-fields.js';
import { dayText, timeText, defaultSlot, slotFromInputs } from './annuaire-slot.js';

// opts : { container, inertTargets() -> [élément], t, now (secondes), current ({ from, to } ou null : le créneau déjà choisi), labels ({ title, go, note } :
//   les textes déjà dits, ceux du filtre sans eux : « Réserver » les change), check(créneau) -> le texte qui refuse ce créneau (la fenêtre reste ouverte et le
//   dit), ou '' }
export function askSlot({ container, inertTargets, t, now, current = null, labels = {}, check = null }) {
  const slot = defaultSlot(now, current);
  const field = (kind, key, value) => h('input', { type: kind, value, required: true, 'aria-label': t(`an.pl.slot.${key}`), dataset: { fk: `slot-${key}` } });
  const day = field('date', 'day', dayText(slot.from));
  const from = field('time', 'from', timeText(slot.from));
  const to = field('time', 'to', timeText(slot.to));
  const error = h('p', { class: 'an-tslot-err', role: 'alert' });
  const label = (key, input) => h('label', { class: 'an-tslot-f' }, h('span', null, t(`an.pl.slot.${key}`)), input);
  const yes = h('button', { type: 'button', class: 'btn primary', dataset: { fk: 'slot-go' } }, labels.go || t('an.pl.slot.go'));
  const no = h('button', { type: 'button', class: 'btn', dataset: { fk: 'slot-cancel' } }, t('table.cancel'));
  const section = h('section', { class: 'mod ask an-tslot', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'an-slot-title' },
    h('header', { class: 'mod-head' }, h('h2', { id: 'an-slot-title' }, labels.title || t('an.pl.slot.title'))),
    h('div', { class: 'ask-body' }, h('div', { class: 'an-tslot-row' }, label('day', day), label('from', from), label('to', to)), error,
      h('p', { class: 'ask-note' }, labels.note || t('an.pl.slot.note'))),
    h('footer', { class: 'mod-foot ask-foot' }, no, yes));
  const guard = leaveGuard({ container, inertTargets, t, dirty: fieldsChanged(section) });
  const { done, result } = openModal({ container, section, inertTargets, first: day, cancel: null, keepOpen: () => guard.hold(() => done(null)) });
  const go = () => {
    const found = slotFromInputs(day.value, from.value, to.value);
    const refused = found.error ? t(found.error) : check ? check(found) : '';
    if (refused) { error.textContent = refused; return; }
    done(found);
  };
  yes.addEventListener('click', go);
  no.addEventListener('click', () => guard.request(() => done(null)));
  section.addEventListener('keydown', event => { if (event.key === 'Enter' && event.target.tagName === 'INPUT') { event.preventDefault(); go(); } });
  return result;
}
