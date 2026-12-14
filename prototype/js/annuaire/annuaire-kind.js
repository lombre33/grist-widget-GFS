// Les mots d'un répertoire qui n'est pas fait de personnes (14/12, première version du répertoire : « annuaire devient répertoire, mais c'est transparent ») :
// une définition qui dit `kind: 'items'` parle de fiches, pas de personnes. Aucun autre effet : la hiérarchie, les filtres, l'organigramme, les cartes et
// « Modifier » sont ceux de l'annuaire. Une définition sans `kind` (toutes celles d'avant) parle comme avant ; un annuaire des lieux garde ses mots de lieux
// (js/annuaire/annuaire-places.js). Du code sans effet de bord, essayé sous Node (test/annuaire-kind.test.mjs).

import { placesWording } from './annuaire-places.js';

// La seule valeur de `config.kind` (clé additive, écrite seulement quand le répertoire n'est pas fait de personnes : `readConfig`).
export const KIND_ITEMS = 'items';

export const isItems = data => Boolean(data && data.config && data.config.kind === KIND_ITEMS && !data.places);

// Les mots de la fenêtre qui parlaient de personnes : la clé du texte pour une fiche.
export const ITEMS_WORDS = Object.freeze({ 'an.title': 'an.it.title', 'an.searchLabel': 'an.it.searchLabel', 'an.count': 'an.it.count',
  'an.foot.all': 'an.it.foot.all',
  'an.foot.some': 'an.it.foot.some', 'an.list.none': 'an.it.list.none', 'an.list.empty': 'an.it.list.empty', 'an.fiche.bare': 'an.it.fiche.bare',
  'an.add.tip': 'an.it.add.tip', 'an.mail.noAddress': 'an.it.mail.noAddress', 'an.add.whyAdmins': 'an.it.add.whyAdmins',
    'an.add.noMerged': 'an.it.add.noMerged',
  'an.add.noSub': 'an.it.add.noSub', 'an.add.title': 'an.it.add.title', 'an.add.drafts': 'an.it.add.drafts', 'an.add.draft': 'an.it.add.draft',
  'an.add.draftN': 'an.it.add.draftN', 'an.add.another': 'an.it.add.another', 'an.add.count': 'an.it.add.count', 'an.add.reviewText': 'an.it.add.reviewText',
  'an.add.go': 'an.it.add.go', 'an.add.refused': 'an.it.add.refused', 'an.add.done': 'an.it.add.done', 'an.add.dupNameDir': 'an.it.add.dupNameDir',
  'an.edit.tip': 'an.it.edit.tip', 'an.edit.errName': 'an.it.edit.errName', 'an.seePeople': 'an.it.seePeople', 'an.org.none': 'an.it.org.none',
  'an.org.people': 'an.it.org.people', 'an.org.peopleTip': 'an.it.org.peopleTip', 'an.org.peopleMany': 'an.it.org.peopleMany' });
export const itemsT = t => (key, vars) => t(ITEMS_WORDS[key] || key, vars);

// Ce que la fenêtre emploie pour parler à la personne : sa fonction de traduction et ses données, aux mots des lieux dans un annuaire des lieux, à ceux des
// fiches dans un répertoire qui n'est pas fait de personnes, comme avant sinon. `data` : une lecture ({ config, places… }) ou rien.
export function wording(t, data) {
  return isItems(data) ? { t: itemsT(t), data } : placesWording(t, data);
}

// Pourquoi « Écrire » est grisé quand la liste n'a rien à écrire à : un lieu, ou une fiche d'un répertoire qui n'a pas de colonne d'adresse e-mail (le texte
// dit pourquoi) ; null sinon.
export const mailBlock = (data, t) => (data && (data.places || (isItems(data) && !data.config.email)) ? t('an.mail.noAddress') : null);
