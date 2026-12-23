// Le champ « postes » du formulaire d'un groupe (23/12, « Gérer les partages » : « laisser le choix entre entrer des e-mails ou des postes, et l'autocomplétion
// sur les deux ») : à côté des adresses, des pastilles de postes qu'on cherche en tapant (js/ui/suggest-list.js). Le groupe prend alors, en plus des adresses,
// les personnes dont la fiche tient ces postes ; changer le poste d'une fiche change l'accès de la personne, sans toucher au groupe. Un poste se reconnaît à
// sa ligne, jamais à son nom (renommer un poste ne casse rien). Rien ici ne parle à Grist : la lecture des postes (l'annuaire, la table des postes) est à
// js/annuaire/annuaire-groups-control.js, qui rend `source` ; grisé, jamais masqué : sans poste lisible, le champ dit pourquoi et offre le bouton qui y mène.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { attachMulti } from '../ui/suggest-multi.js';

// La pastille d'un poste : son libellé et le bouton qui le retire.
function chipOf(t, poste, remove) {
  const label = t('manage.groups.postes.removeOne', { label: poste.label });
  const button = h('button', { type: 'button', class: 'mg-chip-x', title: label, 'aria-label': label, dataset: { fk: `manage-poste-remove-${poste.id}` } },
    icon('x'));
  button.addEventListener('click', () => remove(poste.id));
  return h('li', { class: 'mg-chip', dataset: { poste: String(poste.id) } }, h('span', null, poste.label), button);
}

// opts : { t, host (où se pose la liste), ids (les postes déjà du groupe, par leur ligne), fix(fix) (le geste du bouton d'une source qui ne se lit pas : il
//   rend
//   la promesse du réglage fait ; le champ se relit alors), need() (demande la lecture des postes) }.
// Rend { node, ids(), setIds(ids), changed(), focus(), setSource(source), reading(), wait() } :
//   `source` : null (pas encore lu), { ok: true, postes: [{ id, label, holders }], annuaire } ou { ok: false, why, fix?: { label, run } } ;
//   `ids()` les lignes des postes choisis ; `changed()` vrai quand elles ne sont plus celles de l'ouverture ; `reading()` vrai tant que la lecture dure.
export function posteField({ t, host, ids = [], fix = null, need = () => {} }) {
  let source = null;
  let reading = true;
  let chosen = [...new Set(ids.map(Number))];
  const start = chosen.join(',');
  const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', 'aria-label': t('manage.groups.postes.label'),
    placeholder: t('manage.groups.postes.placeholder'), dataset: { fk: 'manage-group-postes' } });
  const chips = h('ul', { class: 'mg-chips', 'aria-label': t('manage.groups.postes.label') });
  const box = h('div', { class: 'field mg-chipbox mg-postebox', title: t('manage.groups.postes.tip') }, icon('annuaire'),
    h('div', { class: 'mg-wrap' }, chips, input));
  const note = h('p', { class: 'fine mg-poste-note', 'aria-live': 'polite', hidden: true });
  const known = () => (source && source.ok ? source.postes : []);
  const posteOf = id => known().find(poste => poste.id === id) || { id, label: reading ? '…' : `#${id}`, holders: 0 };
  const drop = id => { chosen = chosen.filter(item => item !== id); paint(); menu.focusQuietly(); };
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
    if (!picked.length) return [];
    const people = picked.reduce((sum, poste) => sum + poste.holders, 0);
    const vacant = picked.filter(poste => !poste.holders).length;
    return [t('manage.groups.postes.people', { n: people }), vacant ? ` ${t('an.pgrp.vacantWarn', { n: vacant })}` : ''];
  }
  function paint() {
    chips.replaceChildren(...chosen.map(id => chipOf(t, posteOf(id), drop)));
    box.scrollTop = box.scrollHeight;
    const parts = sentence().filter(part => part !== null && part !== '');
    note.hidden = !parts.length;
    note.replaceChildren(...parts);
    const closed = Boolean(source) && !source.ok;
    input.disabled = closed;
    box.setAttribute('aria-disabled', closed ? 'true' : 'false');
  }
  // La liste est à cocher et reste ouverte (23/12, « plusieurs postes à la fois ») : les postes déjà du groupe y sont cochés, un clic en retire.
  const menu = attachMulti({ input, host, label: t('manage.groups.postes.label'), hint: t('manage.groups.postes.multi'), done: t('manage.groups.postes.done'),
    none: () => t(known().length || reading ? 'an.pgrp.noPoste' : 'an.pgrp.empty'), loading: () => (reading ? t('manage.groups.postes.loading') : ''),
    all: n => t('manage.groups.postes.all', { n }),
    items: () => known().map(poste => ({ value: poste.id, label: poste.label, hint: holdersText(poste), checked: chosen.includes(poste.id) })),
    toggle: (values, on) => { chosen = on ? [...new Set([...chosen, ...values])] : chosen.filter(id => !values.includes(id)); paint(); } });
  input.addEventListener('focus', () => need());
  paint();
  return {
    node: h('div', { class: 'mg-postes' }, box, note),
    ids: () => [...chosen],
    // Remplace les postes choisis (ceux que la fenêtre « Choisir dans l'organigramme » a cochés) ; le champ se redessine, le clavier ne bouge pas.
    setIds(next) { chosen = [...new Set(next.map(Number))]; paint(); menu.refresh(); },
    changed: () => chosen.join(',') !== start,
    focus: () => input.focus({ preventScroll: true }),
    reading: () => reading,
    setSource(next) { source = next; reading = false; paint(); menu.refresh(); },
    wait() { reading = true; paint(); },
  };
}
