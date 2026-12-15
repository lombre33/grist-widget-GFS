// Le format du numéro de téléphone dans le réglage de l'annuaire (onglet « Personnes », demande du porteur du 15/12 : « un format français par défaut, mais
// prévoir dans les paramètres du champ téléphone de pouvoir changer : l'indicatif par défaut, le format US, etc. »). Deux lignes sous la colonne du téléphone :
// le pays (une liste avec recherche : France au départ, ou « Aucun format », le numéro reste tel qu'il est saisi) et l'interrupteur « Écrire l'indicatif » ;
// puis un exemple qui suit les deux. Le choix s'écrit quand la personne clique sur « Enregistrer » (`config.phoneFormat`, js/annuaire/annuaire-phone.js).
// `host` : voir js/annuaire/annuaire-setup.js.

import { h } from '../ui/dom.js';
import { chooser, formRow, switchButton } from './annuaire-setup-shared.js';
import { PHONE_COUNTRIES, PHONE_CHOICES, PHONE_NONE, formatPhone, phoneActive, phoneFormatOf } from './annuaire-phone.js';

// Le nom du choix dans la liste : le pays, ou « Aucun format ».
const nameOf = (t, country) => t(`an.phone.fmt.${country}`);

// L'exemple d'un pays, avec ou sans indicatif (« 06 12 34 56 78 », « +33 6 12 34 56 78 »).
const sampleOf = (country, intl) => (PHONE_COUNTRIES[country] ? formatPhone(PHONE_COUNTRIES[country].sample, { country, intl }) : '');

// Les deux lignes et l'exemple : le pays du numéro, l'indicatif. Sans format, l'indicatif est grisé avec sa raison (jamais masqué).
export function phoneRows(host) {
  const { t, draft } = host;
  const format = phoneFormatOf(draft.config);
  const on = phoneActive(format);
  const example = on ? t('an.set.phoneExample', { sample: sampleOf(format.country, format.intl) }) : t('an.set.phoneExampleNone');
  return [
    formRow(t('an.set.phoneFmt'), chooser(t, 'phone-fmt', nameOf(t, format.country), { act: 'pick-phone-fmt' }), t('an.set.phoneFmtHint')),
    formRow(t('an.set.phoneIntl'), switchButton({ on: on && format.intl, label: t('an.set.phoneIntl'), fk: 'phone-intl', data: { act: 'phone-intl' },
      disabled: !on,
      title: on ? '' : t('an.set.phoneIntlOff') }), t(on ? 'an.set.phoneIntlHint' : 'an.set.phoneIntlOff',
        { dial: on ? PHONE_COUNTRIES[format.country].dial : '' })),
    h('p', { class: 'an-set-example', 'aria-live': 'polite', dataset: { fk: 'phone-example' } }, example)];
}

// Écrit le réglage dans le brouillon : rien dans le document avant « Enregistrer ».
function setFormat(host, change) {
  const { draft } = host;
  draft.config.phoneFormat = { ...phoneFormatOf(draft.config), ...change };
  host.changed();
}

// Les gestes de ces lignes (ajoutés à ceux de l'onglet « Personnes »).
export const PHONE_ACTS = Object.freeze({
  'pick-phone-fmt': host => void pickFormat(host),
  'phone-intl': host => {
    const format = phoneFormatOf(host.draft.config);
    if (phoneActive(format)) setFormat(host, { intl: !format.intl });
  },
});

async function pickFormat(host) {
  const { t, draft } = host;
  const format = phoneFormatOf(draft.config);
  const items = PHONE_CHOICES.map(country => ({ value: country, label: nameOf(t, country), glyph: 'phone',
    hint: country === PHONE_NONE ? t('an.set.phoneNoneHint') : t('an.set.phoneDial', { dial: PHONE_COUNTRIES[country].dial }),
    sample: sampleOf(country, format.intl) }));
  const chosen = await host.list({ title: t('an.set.phoneFmt'), text: t('an.set.phoneFmtHint'), items, current: format.country,
    none: t('an.set.phoneNoMatch') });
  if (chosen !== null && chosen !== format.country) setFormat(host, { country: chosen });
}
