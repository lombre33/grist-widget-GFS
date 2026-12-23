// Le contenu des cartes de l'organigramme (module Annuaire, demande du porteur du 22/12 : cinq cartes harmonisées, Classique, Vitrine, Détaillée, Profil,
// Étiquette). Le dessin (js/annuaire/annuaire-org-view.js) place les cartes ; ce module dit ce qu'elles portent, d'après le réglage (`shown`,
// js/annuaire/annuaire-org-look.js). La mise en forme est à css/annuaire-org.css. Une carte est un bouton ; les liens d'écriture et d'appel, qu'un bouton ne
// peut pas contenir, sont posés sur lui dans un voisin (`acts`), à l'endroit que la carte leur réserve.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { avatarNode, logoNode } from './annuaire-images.js';
import { initials, telHref } from './annuaire-items.js';
import { mailHref } from './annuaire-mail.js';
import { fieldLabel } from './annuaire-config.js';

// Le visuel d'une carte : le visage (d'une personne, ou du responsable d'une structure), les initiales de la structure en carré ou en rond (le logo posé les
// recouvre), ou rien. `badge` : le logo quand le visuel ne le porte pas, en haut à droite de la carte.
function visual(card, show, person) {
  const none = show.visual === 'none';
  const shape = show.visual === 'square' ? ' is-square' : '';
  if (none) return { node: null, badge: logoNode(card.logo) };
  if (person || (show.visual === 'face' && card.who)) return { node: avatarNode({ id: card.avatar, text: card.initials, cls: `an-oc-vis${shape}` }),
    badge: logoNode(card.logo) };
  const node = avatarNode({ text: initials(card.title), cls: `an-oc-vis${shape}` });
  const logo = logoNode(card.logo, 'an-oc-logo');
  if (logo) node.append(logo);
  return { node, badge: null };
}

// Le nombre de personnes, dans la forme choisie (pastille, texte, jauge de sa part de l'annuaire) ; rien quand il n'y a personne.
function countNode(card, show, t) {
  if (!card.count || show.number === 'none') return null;
  const full = t('an.org.card.people', { n: card.count });
  if (show.number === 'text') return h('span', { class: 'an-oc-num' }, full);
  if (show.number === 'gauge') {
    return h('span', { class: 'an-oc-gauge', title: full }, h('span', { class: 'an-oc-track', 'aria-hidden': 'true' },
      h('span', { class: 'an-oc-fill', vars: { '--g': `${Math.round((card.share || 0) * 100)}%` } })), h('span', { class: 'an-oc-num' }, String(card.count)));
  }
  return h('span', { class: 'an-pill', title: full }, icon('users'), String(card.count));
}

// Les coordonnées d'une personne : [{ glyph, text, href (rien quand le numéro ne s'appelle pas), title }].
function contactsOf(who, show, t) {
  if (!show.contact || !who) return [];
  const out = [];
  if (who.email) out.push({ glyph: 'mail', text: who.email, href: mailHref(who.email), title: t('an.writeTo', { name: who.name }) });
  if (who.phone) out.push({ glyph: 'phone', text: who.phone, href: telHref(who.phone), title: t('an.call', { what: who.phone }) });
  return out;
}

const actNode = ({ glyph, text, href, title }, icons) => h(href ? 'a' : 'span', { class: 'an-oc-act',
  ...(href ? { href, target: '_blank', rel: 'noopener' } : {}),
  title, 'aria-label': icons ? title : null }, icon(glyph), icons ? null : h('span', null, text));

// Le libellé du champ que les cartes écrivent (réglage « Champ au choix »), ou rien s'il n'est plus là.
export function orgFieldLabel(config) {
  const col = ((config.look || {}).org || {}).field;
  const field = col && config.fields.find(each => each.col === col);
  return field ? fieldLabel(field) : '';
}

// Le champ choisi, en une ligne « Libellé : valeur », ou rien.
function fieldNode(who, show, ctx) {
  const value = who && show.field ? ((who.fields || {})[show.field] || []).join(', ') : '';
  return value ? h('span', { class: 'an-oc-field', title: value }, ctx.t('an.org.card.field', { label: ctx.fieldLabel, value })) : null;
}

const titleNode = card => h('span', { class: 'an-oc-title' }, card.title);
const typeNode = (card, show) => (show.type && card.sub ? h('span', { class: 'an-oc-sub' }, card.sub) : null);
const respNode = (card, show) => (show.resp && card.head ? h('span', { class: 'an-oc-resp' }, card.head) : null);

// Le type et le nombre sur une ligne, le nombre à droite.
function metaNode(card, show, t) {
  const type = typeNode(card, show);
  const count = countNode(card, show, t);
  return type || count ? h('span', { class: 'an-oc-meta' }, type, count) : null;
}

// Le pied de la carte « Détaillée » : le responsable (son petit visage et son nom) et la place des icônes d'écriture et d'appel.
function footNode(card, show, acts) {
  const name = show.resp ? card.head : '';
  if (!name && !acts.length) return null;
  return h('span', { class: 'an-oc-foot' }, name ? avatarNode({ id: card.avatar, text: card.initials, cls: 'an-av-s' }) : null,
    h('span', { class: 'an-oc-resp' }, name), acts.length ? h('span', { class: 'an-oc-room', vars: { '--n': acts.length } }) : null);
}

// Le profil : le visage en tête, puis le nom, le type, le responsable et le nombre, centrés.
function profileBody(card, { node, badge }, ctx) {
  const { show, t } = ctx;
  return [node, badge, titleNode(card), typeNode(card, show), respNode(card, show), countNode(card, show, t)];
}

// L'étiquette : une ligne.
const labelBody = (card, { node, badge }, ctx) => [node, badge, titleNode(card), countNode(card, ctx.show, ctx.t)];

// La tête d'une carte « Classique », « Vitrine » ou « Détaillée » : le visuel, puis le nom et la ligne du type ; à bandeau plein (Vitrine), le nom et le nombre
// sur la teinte, le type dessous.
function headBody(card, { node, badge }, ctx, framed) {
  const { show, look, t } = ctx;
  if (show.banner) {
    return [badge, h('span', { class: 'an-oc-band' }, titleNode(card), countNode(card, show, t)), framed ? null : typeNode(card, show)];
  }
  const resp = !framed && look.style !== 'detail' ? respNode(card, show) : null;
  return [badge, h('span', { class: 'an-oc-top' }, node, h('span', { class: 'an-oc-text' }, titleNode(card), metaNode(card, show, t), resp))];
}

const slotNode = contacts => (contacts.length ? h('span', { class: 'an-oc-slot', vars: { '--n': contacts.length } }) : null);

const actsNode = (contacts, icons) => (contacts.length ? h('span', { class: `an-oc-acts${icons ? ' is-icons' : ''}` },
  ...contacts.map(each => actNode(each, icons))) : null);

// Sous la tête : les petites lignes de relation, le champ choisi, puis le pied (Détaillée) ou les coordonnées (Classique, Vitrine).
function tailBody(card, contacts, ctx) {
  const { show, look } = ctx;
  const lines = (card.lines || []).map(text => h('span', { class: 'an-oc-line', title: text }, text));
  const foot = look.style === 'detail' ? footNode(card, show, contacts) : slotNode(contacts);
  return [...lines, fieldNode(card.who, show, ctx), foot];
}

// La carte d'une structure, ou d'une personne de l'organigramme des responsables : { body (le bouton), acts (les liens posés dessus, ou rien) }.
// `ctx` : { t, look, show, selected, lineage (les identifiants de la lignée choisie, ou null), fieldLabel, preview }. `preview` : la carte d'une vignette du
// réglage (js/annuaire/annuaire-setup-org-previews.js), ni bouton ni lien, la vignette étant déjà un bouton.
export function structureCard(entry, ctx) {
  const { item } = entry;
  const { card } = item;
  const { show, look } = ctx;
  const framed = show.inside && entry.stack > 0;
  const parts = visual(card, show, item.pick && item.pick.person !== undefined);
  const contacts = framed ? [] : contactsOf(card.who, show, ctx.t).map(each => (ctx.preview ? { ...each, href: '' } : each));
  let content;
  if (look.style === 'label') content = labelBody(card, parts, ctx);
  else if (look.style === 'profile') content = profileBody(card, parts, ctx);
  else content = [...headBody(card, parts, ctx, framed), ...(framed ? [] : tailBody(card, contacts, ctx))];
  return { body: button(entry, ctx, `an-oc${card.dim ? ' is-dim' : ''}`, content), acts: actsNode(contacts, look.style === 'detail') };
}

// La carte d'une personne rangée sous sa structure, ou posée à côté d'elle : son visage, son nom, son poste.
export function personCard(entry, ctx) {
  const { card } = entry.item;
  const face = avatarNode({ id: card.avatar, text: card.initials, cls: 'an-oc-vis' });
  const content = [face, h('span', { class: 'an-oc-text' }, titleNode(card), card.sub ? h('span', { class: 'an-oc-sub' }, card.sub) : null)];
  return { body: button(entry, ctx, 'an-oc is-person', content, [card.title, card.sub].filter(Boolean).join(' · ')), acts: null };
}

// Le bouton d'une carte : choisi (`aria-pressed`), estompé hors de la lignée choisie.
function button(entry, ctx, klass, content, title = null) {
  if (ctx.preview) return h('span', { class: klass }, ...content);
  const { id } = entry.item;
  const off = ctx.lineage && !ctx.lineage.has(id) ? ' is-off-line' : '';
  return h('button', { type: 'button', class: `${klass}${off}`, 'aria-pressed': String(id === ctx.selected), title,
    dataset: { act: 'org-pick', id, fk: entry.side ? `ol:${entry.group}:${id}` : `oc:${id}` } }, ...content);
}

// La lignée de l'élément choisi : lui, ses ancêtres, tout ce qu'il porte (les personnes aussi). null sans élément choisi ou quand il n'est pas là.
export function lineageOf(roots, selected) {
  if (!selected) return null;
  const found = new Set();
  const under = item => [...item.ch, ...(item.people || []), ...(item.sides || []).map(side => side.item)];
  const all = item => { found.add(item.id); under(item).forEach(all); };
  const walk = item => {
    if (item.id === selected) { all(item); return true; }
    if (!under(item).some(walk)) return false;
    found.add(item.id);
    return true;
  };
  return roots.some(walk) ? found : null;
}
