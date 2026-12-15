// Le numéro de téléphone (module Annuaire, demande du porteur du 15/12 : « un format français par défaut qui saute tous les 2 caractères, mais prévoir dans les
// paramètres du champ téléphone de pouvoir changer : activer l'indicatif par défaut, format US, etc. »). Des fonctions sans effet de bord, essayées sous Node
// (test/annuaire-phone.test.mjs) : le format s'applique à la frappe dans « Modifier » (`typePhone`, `applyTyping`) et à l'affichage (`formatPhone`).
//
// Le réglage est `config.phoneFormat` : { country, intl }. `country` : le pays par défaut (FR, la valeur de départ), `none` : aucun format, le numéro reste tel
// que saisi ; `intl` : écrire l'indicatif (« +33 6 12 34 56 78 »). Un pays de plus est une ligne de `PHONE_COUNTRIES`.
//
// Prudence : un numéro qu'on ne sait pas lire n'est jamais touché (un poste « 4321 », un texte, « 06 12 34 56 78 poste 12 », le numéro d'un autre pays) et rien
// n'est réécrit dans Grist sans un geste : à l'affichage et à l'ouverture de « Modifier », le numéro se lit formaté, la table garde ce qu'elle a jusqu'à ce que
// la personne le change.

// `trunk` : le zéro de tête qu'on compose chez soi ; `nsn` : le nombre de chiffres du numéro sans lui ni l'indicatif ; `national` et `intl` : le masque
//   (« # » : un chiffre) du numéro composé chez soi (zéro compris) et de celui qui suit l'indicatif ; `sample` : l'exemple que le réglage montre.
export const PHONE_COUNTRIES = Object.freeze({
  FR: { dial: '33', trunk: '0', nsn: 9, national: '## ## ## ## ##', intl: '# ## ## ## ##', sample: '0612345678' },
  CH: { dial: '41', trunk: '0', nsn: 9, national: '### ### ## ##', intl: '## ### ## ##', sample: '0791234567' },
  ES: { dial: '34', trunk: '', nsn: 9, national: '### ## ## ##', intl: '### ## ## ##', sample: '612345678' },
  US: { dial: '1', trunk: '', nsn: 10, national: '(###) ###-####', intl: '(###) ###-####', sample: '5551234567' },
});
export const PHONE_NONE = 'none';
// Les choix de la liste du réglage, dans l'ordre où elle les montre.
export const PHONE_CHOICES = Object.freeze([...Object.keys(PHONE_COUNTRIES), PHONE_NONE]);
export const DEFAULT_PHONE = Object.freeze({ country: 'FR', intl: false });

// Le réglage tel que la configuration le dit : un pays connu (ou « none »), l'indicatif en oui/non ; le reste vaut la valeur de départ.
export function readPhoneFormat(input) {
  const raw = input && typeof input === 'object' ? input : {};
  return { country: PHONE_CHOICES.includes(raw.country) ? raw.country : DEFAULT_PHONE.country, intl: raw.intl === true };
}

// Le réglage d'une configuration (`config.phoneFormat` n'est écrit que quand il n'est pas celui de départ).
export const phoneFormatOf = config => readPhoneFormat(config && config.phoneFormat);

// Le format s'applique-t-il ? (« aucun format » : non.)
export const phoneActive = format => Boolean(format && PHONE_COUNTRIES[format.country]);

// Le réglage que porte la configuration : rien tant qu'il est celui de départ (une configuration écrite avant se relit à l'identique).
export function phoneFormatPart(input) {
  const format = readPhoneFormat(input && input.phoneFormat);
  return format.country === DEFAULT_PHONE.country && !format.intl ? {} : { phoneFormat: format };
}

// Remplit un masque de chiffres : « 0612 » dans « ## ## ## ## ## » donne « 06 12 ». Les signes du masque ne s'écrivent que quand un chiffre les suit (« (5 »,
// pas « (5) »), les chiffres en trop se posent après un espace.
function fill(mask, digits) {
  let out = '';
  let at = 0;
  let pending = '';
  for (const sign of mask) {
    if (sign !== '#') { pending += sign; continue; }
    if (at >= digits.length) break;
    out += pending + digits[at];
    at += 1;
    pending = '';
  }
  const rest = digits.slice(at);
  return rest ? `${out} ${rest}` : out;
}

// Ce qu'un texte dit : { kind: 'text' } (des lettres ou des signes : un texte, pas un numéro), ou { plus, digits } (`plus` : écrit avec « + » ou « 00 »).
function read(text) {
  const raw = String(text ?? '').trim();
  const lead = raw.startsWith('+');
  const body = lead ? raw.slice(1).replace(/\(0\)/g, '') : raw;
  const compact = body.replace(/[\s.\-/()]/g, '');
  if (/\D/.test(compact)) return { kind: 'text' };
  if (lead) return { kind: 'number', plus: true, digits: compact };
  return compact.startsWith('00') ? { kind: 'number', plus: true, digits: compact.slice(2) } : { kind: 'number', plus: false, digits: compact };
}

// Les chiffres d'un numéro écrit chez soi, sans le zéro de tête (le chiffre « 1 » d'un numéro américain de 11 chiffres compris).
function homeDigits(digits, country) {
  if (country.trunk && digits.startsWith(country.trunk)) return digits.slice(country.trunk.length);
  return country.dial === '1' && digits.length === country.nsn + 1 && digits.startsWith('1') ? digits.slice(1) : digits;
}

// Les chiffres d'un numéro écrit avec l'indicatif du pays (sans l'indicatif ni le zéro de tête qu'on y met parfois), ou null pour celui d'un autre pays.
function overseasDigits(digits, country) {
  if (!digits.startsWith(country.dial)) return null;
  const rest = digits.slice(country.dial.length);
  return country.trunk && rest.startsWith(country.trunk) && rest.length === country.nsn + country.trunk.length ? rest.slice(country.trunk.length) : rest;
}

const nationalText = (country, nsn) => fill(country.national, country.trunk + nsn);
const intlText = (country, nsn) => `+${country.dial} ${fill(country.intl, nsn)}`;

// Un numéro complet, tel qu'il s'affiche : « 0612345678 » devient « 06 12 34 56 78 » (ou « +33 6 12 34 56 78 » avec l'indicatif). Un texte qui n'est pas un
// numéro de ce pays, ou qui n'a pas ses chiffres, ressort tel qu'il est. Avec le réglage « national », un numéro écrit avec « + » n'est pas touché ; avec
// l'indicatif, on l'écrit comme les autres.
export function formatPhone(text, format = DEFAULT_PHONE) {
  const source = String(text ?? '');
  const country = phoneActive(format) ? PHONE_COUNTRIES[format.country] : null;
  if (!country || !source.trim()) return source;
  const number = read(source);
  if (number.kind !== 'number') return source;
  let nsn;
  if (number.plus) nsn = format.intl ? overseasDigits(number.digits, country) : null;
  else nsn = homeDigits(number.digits, country);
  if (nsn === null || nsn.length !== country.nsn) return source;
  return format.intl ? intlText(country, nsn) : nationalText(country, nsn);
}

// La frappe, avec le format « national » : les chiffres se groupent comme le pays les écrit chez lui ; un numéro tapé avec « + » n'est pas touché.
function typeNational(country, number, source) {
  return number.plus ? source : fill(country.national, number.digits);
}

// La frappe, avec l'indicatif : « +33 » dès le premier chiffre, le zéro de tête en moins ; l'indicatif d'un autre pays n'est pas touché. `deleting` : un numéro
// vidé jusqu'à l'indicatif se vide tout à fait.
function typeIntl(country, number, source, deleting) {
  let nsn;
  if (number.plus) {
    if (number.digits.length < country.dial.length && country.dial.startsWith(number.digits)) return source;
    nsn = overseasDigits(number.digits, country);
    if (nsn === null) return source;
  } else nsn = homeDigits(number.digits, country);
  if (nsn) return intlText(country, nsn);
  return deleting ? '' : `+${country.dial} `;
}

// Ce que la frappe donne : le texte tel qu'il est tapé, remis au format à chaque caractère. Un texte qui n'est pas un numéro, ou qui est celui d'un autre pays,
// n'est pas touché.
export function typePhone(text, format = DEFAULT_PHONE, { deleting = false } = {}) {
  const source = String(text ?? '');
  const country = phoneActive(format) ? PHONE_COUNTRIES[format.country] : null;
  if (!country || !source.trim()) return source;
  const number = read(source);
  if (number.kind !== 'number') return source;
  return format.intl ? typeIntl(country, number, source, deleting) : typeNational(country, number, source);
}

const digitCount = text => (String(text).match(/\d/g) || []).length;

// La frappe d'un champ de saisie : remet son texte au format et garde le curseur devant les mêmes chiffres. `previous` : le texte d'avant la frappe. Un
// effacement qui n'a ôté qu'un séparateur (« 06 |12 », Retour arrière) ôte le chiffre d'avant : sans cela le format remettrait l'espace et la touche ne ferait
// rien.
export function applyTyping(input, event, format, previous = '') {
  if (!phoneActive(format)) return;
  const deleting = Boolean(event && typeof event.inputType === 'string' && event.inputType.startsWith('delete'));
  let value = String(input.value);
  let caret = typeof input.selectionStart === 'number' ? input.selectionStart : value.length;
  if (deleting && value.length < String(previous).length && digitCount(value) === digitCount(previous)) {
    const head = value.slice(0, caret);
    const last = head.search(/\d\D*$/);
    if (last >= 0) {
      value = head.slice(0, last) + head.slice(last + 1) + value.slice(caret);
      caret = last;
    }
  }
  const after = digitCount(value.slice(caret));
  const text = typePhone(value, format, { deleting });
  input.value = text;
  if (typeof input.setSelectionRange !== 'function') return;
  let at = text.length;
  for (let seen = 0; at > 0 && seen < after; at -= 1) if (/\d/.test(text[at - 1])) seen += 1;
  input.setSelectionRange(at, at);
}
