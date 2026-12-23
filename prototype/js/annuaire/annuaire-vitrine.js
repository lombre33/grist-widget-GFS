// La carte « Vitrine » de l'annuaire (module Annuaire, demande du porteur du 04/12, lot 1 : « que l'annuaire ressemble à celui du PUI ») : un liseré en tête,
// l'avatar plein, le nom et le poste, l'adresse et le téléphone, puis une section par champ réglé « Carte » (son titre en capitales, ses valeurs en pastilles
// pleines). Une pastille d'un champ réglé en « Filtre » filtre l'annuaire d'un clic ; avec « une couleur par champ », chaque champ prend sa teinte
// (js/annuaire/annuaire-look.js), sinon tout garde la couleur d'accent. Sans le style Vitrine, la carte reste celle d'aujourd'hui (`personCard`) :
// `cardFactory` choisit. La carte n'est plus un seul bouton (une pastille en est un) : le nom ouvre la fiche, le clavier parcourt ces boutons-là
// (js/annuaire/annuaire-keys.js). Aucune couleur en dur : les jetons seulement (css/annuaire.css).

import { h } from '../ui/dom.js';
import { LIST_SHOWN } from '../ui/modal.js';
import { icon } from '../ui/icons.js';
import { emptyState } from '../ui/empty.js';
import { fieldLabel } from './annuaire-config.js';
import { telHref } from './annuaire-items.js';
import { mailHref } from './annuaire-mail.js';
import { avatarNode, logoNode } from './annuaire-images.js';
import { logoFilter } from './annuaire-logo-filter.js';
import { maskedPill } from './annuaire-tools.js';
import { FILTER_GENRES } from './annuaire-model.js';
import { personCard, personRow, shown, pathOf, who } from './annuaire-panes.js';
import { LOOK_DEFAULT, fieldTints, ribbonOf, isVitrine } from './annuaire-look.js';

// Les sections d'une carte, pour une personne : un champ « Carte » qui a au moins une valeur chez elle. Chaque pastille dit son texte (dans la langue de la
// personne), sa valeur brute (celle du filtre), si elle filtre (le champ est réglé « Filtre », d'un genre qui s'y prête, et la case « pastille » est allumée)
// et si son filtre est déjà choisi.
// `ctx` : { t, locale, config, genres, filters, look, tints }.
export function cardSections(person, ctx) {
  const { config, genres, filters, look, tints } = ctx;
  return config.fields.filter(field => field.card).map(field => {
    const values = person.fields[field.col] || [];
    const clickable = look.pills && Boolean(field.filter) && FILTER_GENRES.includes(genres[field.col]);
    const chosen = (filters && filters[field.col]) || new Set();
    return { col: field.col, title: fieldLabel(field), tint: tints.get(field.col) || '',
      pills: values.map(value => ({ value, text: shown(value, genres[field.col], ctx), clickable, active: chosen.has(value) })) };
  }).filter(section => section.pills.length > 0);
}

// Une pastille : un bouton qui filtre sur sa valeur (le même geste que la case du filtre, `data-act="filter"`), ou un simple texte.
function pillNode(section, pill, { t, tabStop }) {
  if (!pill.clickable) return h('span', { class: 'an-vc-pill' }, pill.text);
  return h('button', { type: 'button', class: `an-vc-pill${pill.active ? ' is-active' : ''}`, 'aria-pressed': String(pill.active),
    tabindex: tabStop ? '0' : '-1',
    title: t('an.vc.filterBy', { name: section.title, value: pill.text }),
    dataset: { act: 'filter', col: section.col, value: pill.value, fk: `fl:${section.col}:${pill.value}` } }, pill.text);
}

function sectionNode(section, opts) {
  const props = section.tint ? { 'data-tint': section.tint } : {};
  return h('section', { class: 'an-vc-sec', ...props }, h('h4', { class: 'an-vc-st' }, section.title),
    h('div', { class: 'an-vc-pills' }, ...section.pills.map(pill => pillNode(section, pill, opts))));
}

// La ligne libre (lot 3 : « une ligne à côté de l'e-mail ») : { label, text } (le nom du champ que `look.aside` désigne, ses valeurs séparées par une virgule),
// ou null quand le champ n'est plus un champ de l'annuaire ou que la personne n'a pas de valeur. Le nom du champ s'écrit pour qui lit à voix haute (et en
// infobulle).
export function asideText(person, ctx) {
  const { config, genres, look } = ctx;
  const field = look.aside ? config.fields.find(each => each.col === look.aside) : null;
  if (!field) return null;
  const text = (person.fields[field.col] || []).map(value => shown(value, genres[field.col], ctx)).filter(Boolean).join(', ');
  return text ? { label: fieldLabel(field), text } : null;
}

function asideNode(person, ctx) {
  const line = asideText(person, ctx);
  if (!line) return null;
  return h('span', { class: 'an-vc-line is-plain an-vc-aside', title: `${line.label} : ${line.text}` }, h('span', { class: 'sr-only' }, `${line.label} : `),
    h('span', null, line.text));
}

// L'adresse (un lien « Écrire »), la ligne libre, puis le numéro (un lien d'appel quand c'en est un).
function contactNodes(person, ctx) {
  const { t } = ctx;
  const aside = asideNode(person, ctx);
  const call = telHref(person.phone);
  const mail = person.email ? h('a', { class: 'an-vc-line', href: mailHref(person.email), target: '_blank', rel: 'noopener',
    title: t('an.writeTo', { name: person.name }) },
    icon('mail'), h('span', null, person.email)) : null;
  const tel = !person.phone ? null : (call ? h('a', { class: 'an-vc-line', href: call, target: '_blank', rel: 'noopener',
    title: t('an.call', { what: person.phone }) },
    icon('phone'), h('span', null, person.phone)) : h('span', { class: 'an-vc-line is-plain' }, icon('phone'), h('span', null, person.phone)));
  return mail || tel || aside ? [h('div', { class: 'an-vc-contact' }, mail, aside, tel)] : [];
}

function vitrineCard(person, { selected, tabStop, extra = [], masked = false }, ctx) {
  const { t } = ctx;
  const opts = { t, tabStop };
  const sections = cardSections(person, ctx);
  // une personne sans valeur dans les champs de la carte garde les pastilles de la carte « Classique » (ses deux derniers niveaux et les champs « Liste ») :
  // jamais une carte vide
  const plain = sections.length ? [] : [h('span', { class: 'an-pe-pills' }, ...[...pathOf(person).slice(-2), ...extra].slice(0,
    4).map(value => h('span', { class: 'an-pill' }, value)))];
  // le logo d'une structure de la hiérarchie filtre l'annuaire sur elle, comme une pastille ; celui d'une personne reste une image
  const logo = logoNode(person.logo, '', logoFilter(person.logoLevel, (person.levels || [])[person.logoLevel], ctx, tabStop));
  return h('article', { class: `an-vcard${selected ? ' is-selected' : ''}${masked ? ' is-masked' : ''}${logo ? ' has-logo' : ''}`,
    vars: ctx.ribbon ? { '--rib': ctx.ribbon } : {} },
    ctx.look.ribbon ? h('span', { class: 'an-vc-rib', 'aria-hidden': 'true' }) : null,
    h('div', { class: 'an-vc-body' },
      h('button', { type: 'button', class: 'an-vc-open', 'aria-pressed': String(selected), tabindex: tabStop ? '0' : '-1',
        dataset: { act: 'person', row: String(person.row), fk: `pe:${person.row}` } },
      avatarNode({ id: person.avatar, text: who(person), cls: 'an-av-l' }),
      h('span', { class: 'an-vc-id' }, h('span', { class: 'an-pe-name' }, person.name),
        person.title ? h('span', { class: 'an-vc-post' }, person.title) : null)),
      logo, masked ? maskedPill(t) : null, ...contactNodes(person, ctx), ...plain, ...sections.map(section => sectionNode(section, opts))));
}

// La fonction qui dessine une carte, d'après l'apparence de l'annuaire : la carte « Classique » (celle d'aujourd'hui) ou la Vitrine. `ctx` : { t, locale,
// config, genres (les genres des champs : `fieldGenres`), filters (les valeurs choisies) }.
export function cardFactory(ctx) {
  const { config } = ctx;
  if (!isVitrine(config)) return personCard;
  const look = config.look || LOOK_DEFAULT;
  const tints = look.colors ? fieldTints(config.fields) : new Map();
  const full = { ...ctx, look, tints, ribbon: ribbonOf(tints) };
  return (person, opts) => vitrineCard(person, opts, full);
}

// La fonction qui dessine une ligne (la liste) ou une carte (les cartes) : `ctx` comme `cardFactory`.
export const rowFactory = (cards, ctx) => (cards ? cardFactory(ctx) : personRow);

// La forme de la liste : sa classe (la grille des cartes, celle de la Vitrine a ses colonnes, les colonnes réglées, la table des lieux) et le nombre de ses
// colonnes réglées.
export function frameList(list, { cards, config, columns, places }) {
  const parts = ['an-list', cards && 'an-grid', cards && isVitrine(config) && 'is-vitrine', columns.length && 'has-cols', places && 'is-places'];
  list.className = parts.filter(Boolean).join(' ');
  list.style.setProperty('--n', String(columns.length));
  // la taille des logos et le nombre de cartes par ligne ne valent que pour la grille Vitrine (les autres vues ne portent pas ces attributs)
  const vitrine = cards && isVitrine(config);
  if (vitrine) list.dataset.logo = config.look.logoSize;
  else delete list.dataset.logo;
  if (vitrine && config.look.cols) list.dataset.cols = String(config.look.cols);
  else delete list.dataset.cols;
}

// Les phrases au pied de la liste : « il y en a d'autres » quand elle est tronquée, « rien ne correspond », « personne n'est rangé ici » (une structure sans
// personne) ou « l'annuaire est vide » quand elle n'a personne.
export function listNotes({ shown, found, people, nobody = false, t }) {
  if (found > shown) return [h('p', { class: 'an-note' }, t('work.more', { n: LIST_SHOWN, total: found }))];
  return found ? [] : [emptyState({ glyph: nobody || !people ? 'users' : 'search',
    title: t(nobody ? 'an.list.nobody' : (people ? 'an.list.none' : 'an.list.empty')) })];
}
