// Le champ « postes » du formulaire d'un groupe (23/12, « Gérer les partages » : « laisser le choix entre entrer des e-mails ou des postes, et l'autocomplétion
// sur les deux ») : à côté des adresses, des pastilles de postes qu'on cherche en tapant (js/ui/suggest-list.js). Le groupe prend alors, en plus des adresses,
// les personnes dont la fiche tient ces postes ; changer le poste d'une fiche change l'accès de la personne, sans toucher au groupe. Un poste se reconnaît à
// sa ligne, jamais à son nom (renommer un poste ne casse rien). Rien ici ne parle à Grist : la lecture des postes (l'annuaire, la table des postes) est à
// js/annuaire/annuaire-groups-control.js, qui rend `source` ; grisé, jamais masqué : sans poste lisible, le champ dit pourquoi et offre le bouton qui y mène.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { attachMulti } from '../ui/suggest-multi.js';
import { holdersTip } from './holders-tip.js';

// La pastille d'un poste : son libellé et le bouton qui le retire.
function chipOf(t, poste, remove) {
  const label = t('manage.groups.postes.removeOne', { label: poste.label });
  const button = h('button', { type: 'button', class: 'mg-chip-x', title: label, 'aria-label': label, dataset: { fk: `manage-poste-remove-${poste.id}` } },
    icon('x'));
  button.addEventListener('click', () => remove(poste.id));
  return h('li', { class: 'mg-chip', title: holdersTip(poste.names, t) || null, dataset: { poste: String(poste.id) } }, h('span', null, poste.label), button);
}

// Au-delà de six pastilles, le champ en montre quatre et « + n autres… » : le mur de pastilles ne se lit pas, la liste propre (`more`) s'ouvre d'un clic.
const CHIPS_MAX = 6;
const CHIPS_SHOWN = 4;

// « + n autres… » : ce qui ne tient pas dans le champ se voit et se modifie dans la liste du choix à cases (« Cochés »).
function moreChip(t, n, open) {
  const button = h('button', { type: 'button', class: 'mg-chip-more', title: t('gp.more.tip'), dataset: { fk: 'manage-poste-more' } }, t('gp.more', { n }));
  button.addEventListener('click', open);
  return h('li', { class: 'mg-chip is-more' }, button);
}

// La pastille d'un service suivi (« Direction des finances · suit le service ») : le groupe suit toutes les personnes rangées à ce nœud ou dessous.
function followChip(t, name, remove) {
  const label = t('manage.groups.postes.removeFollow', { name });
  const button = h('button', { type: 'button', class: 'mg-chip-x', title: label, 'aria-label': label, dataset: { fk: `manage-follow-remove-${name}` } },
    icon('x'));
  button.addEventListener('click', remove);
  return h('li', { class: 'mg-chip is-follow', dataset: { follow: name } }, h('span', null, t('manage.groups.postes.followChip', { name })), button);
}

// Le nom d'un service suivi : celui de son nœud dans l'organigramme lu, sinon la valeur que le chemin porte (un service renommé dans la table ne disparaît pas
// de la pastille).
const fallbackName = id => String(id).split('\x1f').pop().replace(/^\d+:/, '');

// Combien de personnes le groupe prend aujourd'hui par ses postes et ses services (chacune une fois : un poste d'un service suivi ne compte pas deux fois).
function countPeople(tree, { picked, chosen, followed }) {
  if (!followed.length || !tree) return picked.reduce((sum, poste) => sum + poste.holders, 0);
  const rows = new Set();
  for (const poste of tree.postes.filter(each => chosen.includes(each.id))) poste.holders.forEach(holder => rows.add(holder.row));
  for (const node of tree.nodes.filter(each => followed.includes(each.id))) node.people.forEach(row => rows.add(row));
  return rows.size;
}

// Ferme (ou rouvre) la zone de texte. Si le clavier y était, il passe au bouton qui sort de là (« Créer un annuaire… »), au lieu de se perdre.
function shut(input, note, closed) {
  const held = closed && input.ownerDocument.activeElement === input;
  input.disabled = closed;
  const button = held ? note.querySelector('button') : null;
  if (button) button.focus({ preventScroll: true });
}

// opts : { t, host (où se pose la liste), ids (les postes déjà du groupe, par leur ligne), follow (les services déjà suivis, par leur nœud), fix(fix) (le geste
//   du bouton d'une source qui ne se lit pas : il
//   rend
//   la promesse du réglage fait ; le champ se relit alors), need() (demande la lecture des postes) }.
// Rend { node, ids(), setIds(ids), follow(), setFollow(nodes), changed(), focus(), setSource(source), reading(), wait() } :
//   `source` : null (pas encore lu), { ok: true, postes: [{ id, label, holders }], annuaire, org (l'organigramme des postes : nœuds, postes, personnes) } ou
//   { ok: false, why, fix?: { label, run } } ;
//   `ids()` les lignes des postes choisis ; `changed()` vrai quand elles ne sont plus celles de l'ouverture ; `reading()` vrai tant que la lecture dure.
export function posteField({ t, host, ids = [], follow = [], fix = null, need = () => {} }) {
  let source = null;
  let reading = true;
  let chosen = [...new Set(ids.map(Number))];
  let followed = [...new Set(follow)];
  const hooks = { people: null, more: null };
  const start = `${chosen.join(',')}|${followed.join(',')}`;
  const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': t('manage.groups.postes.label'),
    placeholder: t('manage.groups.postes.placeholder'), dataset: { fk: 'manage-group-postes' } });
  const chips = h('ul', { class: 'mg-chips', 'aria-label': t('manage.groups.postes.label') });
  const box = h('div', { class: 'field mg-chipbox mg-postebox', title: t('manage.groups.postes.tip') }, icon('annuaire'),
    h('div', { class: 'mg-wrap' }, chips, input));
  const note = h('p', { class: 'fine mg-poste-note', 'aria-live': 'polite', hidden: true });
  const known = () => (source && source.ok ? source.postes : []);
  const posteOf = id => known().find(poste => poste.id === id) || { id, label: reading ? '…' : `#${id}`, holders: 0 };
  const drop = id => { chosen = chosen.filter(item => item !== id); paint(); menu.focusQuietly(); };
  const nameOf = id => ((source && source.ok && source.org ? source.org.nodes : []).find(node => node.id === id) || { name: fallbackName(id) }).name;
  const unfollow = id => { followed = followed.filter(item => item !== id); paint(); menu.focusQuietly(); };
  const peopleOf = picked => countPeople(source && source.ok ? source.org : null, { picked, chosen, followed });
  const holdersText = poste => (poste.holders ? t('an.pgrp.holders', { n: poste.holders }) : t('an.pgrp.vacant'));
  // La phrase sous le champ : la lecture en cours, la raison d'une source qui ne se lit pas (avec son bouton), ou ce que les postes choisis donnent.
  function sentence() {
    if (reading) return [t('manage.groups.postes.loading')];
    if (source && !source.ok) {
      const button = source.fix ? h('button', { type: 'button', class: 'btn sm', dataset: { fk: 'manage-poste-fix' } }, source.fix.label) : null;
      if (button) button.addEventListener('click', () => void (fix ? fix(source.fix) : source.fix.run()));
      return [button, source.why]; // le bouton d'abord : il se voit sans défiler à 700 × 400
    }
    const picked = chosen.map(posteOf);
    if (!picked.length && !followed.length) return [];
    const people = peopleOf(picked);
    const vacant = picked.filter(poste => !poste.holders).length;
    const list = hooks.people ? h('button', { type: 'button', class: 'btn sm', title: source.org ? t('gp.open.tip') : t('orgpick.noLevels'),
      'aria-disabled': source.org ? null : 'true',
      dataset: { fk: 'manage-poste-people' } }, t('gp.open')) : null;
    if (list) list.addEventListener('click', () => hooks.people());
    return [t('manage.groups.postes.people', { n: people }), vacant ? ` ${t('an.pgrp.vacantWarn', { n: vacant })}` : '', ' ', list];
  }
  function paint() {
    const all = [...followed.map(id => followChip(t, nameOf(id), () => unfollow(id))), ...chosen.map(id => chipOf(t, posteOf(id), drop))];
    chips.replaceChildren(...(all.length > CHIPS_MAX ? [...all.slice(0, CHIPS_SHOWN), moreChip(t, all.length - CHIPS_SHOWN, () => hooks.more && hooks.more())] :
      all));
    box.scrollTop = box.scrollHeight;
    const parts = sentence().filter(part => part !== null && part !== '');
    note.hidden = !parts.length;
    note.replaceChildren(...parts);
    const closed = Boolean(source) && !source.ok;
    shut(input, note, closed);
    box.setAttribute('aria-disabled', closed ? 'true' : 'false');
  }
  // La liste est à cocher et reste ouverte (23/12, « plusieurs postes à la fois ») : les postes déjà du groupe y sont cochés, un clic en retire.
  const menu = attachMulti({ input, host, label: t('manage.groups.postes.label'), hint: t('manage.groups.postes.multi'), done: t('manage.groups.postes.done'),
    none: () => t(known().length || reading ? 'an.pgrp.noPoste' : 'an.pgrp.empty'), loading: () => (reading ? t('manage.groups.postes.loading') : ''),
    all: n => t('manage.groups.postes.all', { n }),
    items: () => known().map(poste => ({ value: poste.id, label: poste.label, hint: holdersText(poste), title: holdersTip(poste.names, t),
      checked: chosen.includes(poste.id) })),
    toggle: (values, on) => { chosen = on ? [...new Set([...chosen, ...values])] : chosen.filter(id => !values.includes(id)); paint(); } });
  input.addEventListener('focus', () => need());
  paint();
  return {
    node: h('div', { class: 'mg-postes' }, box, note),
    ids: () => [...chosen],
    // Remplace les postes choisis (ceux que la fenêtre « Choisir dans l'organigramme » a cochés) ; le champ se redessine, le clavier ne bouge pas.
    setIds(next) { chosen = [...new Set(next.map(Number))]; paint(); menu.refresh(); },
    follow: () => [...followed],
    // Remplace les services suivis (ceux que la fenêtre « Choisir dans l'organigramme » a suivis, « Service entier »).
    setFollow(next) { followed = [...new Set(next)]; paint(); },
    // Les deux gestes que le formulaire branche une fois ses autres champs faits : `people()` (la liste des personnes du groupe), `more()` (les postes à voir
    // tous).
    on(next) { Object.assign(hooks, next); paint(); },
    changed: () => `${chosen.join(',')}|${followed.join(',')}` !== start,
    focus: () => input.focus({ preventScroll: true }),
    reading: () => reading,
    setSource(next) { source = next; reading = false; paint(); menu.refresh(); },
    wait() { reading = true; paint(); },
  };
}
