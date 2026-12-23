// Ce que la fenêtre de l'annuaire dit quand elle n'a rien à montrer : la lecture en cours, aucun annuaire encore (avec le moyen d'en créer un), ou ce qui a mal
// tourné. Sorti de js/annuaire/annuaire-window.js, qui frôle les 600 lignes.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';

// Les nœuds de l'état `show` ({ state, error }) ; `t` : le traducteur.
export function stateNodes({ state, error }, t) {
  const create = () => h('button', { type: 'button', class: 'btn primary', dataset: { act: 'new', fk: 'new' } }, icon('plus'), t('an.new'));
  const fix = () => h('button', { type: 'button', class: 'btn', dataset: { act: 'configure', fk: 'fix' } }, icon('sliders'), t('an.configure'));
  const [glyph, head, text, action] = {
    loading: ['clock', t('an.loading'), '', null],
    none: ['annuaire', t('an.none.title'), t('an.none.text'), create()],
    error: ['warning', t('an.error.title'), error, state === 'error' ? fix() : null],
  }[state] || ['clock', '', '', null];
  // sans phrase ni bouton (la lecture en cours), rien : un `null` donné au navigateur s'écrirait « null »
  return [icon(glyph, 'an-state-ic'), h('p', { class: 'an-state-title' }, head), text ? h('p', { class: 'an-note' }, text) : null, action].filter(Boolean);
}

// La pastille « copie verrouillée » d'un sous-annuaire (js/annuaire/annuaire-sub.js) : cachée sans `sub`.
export function paintTag(tag, sub, t) {
  tag.hidden = !sub;
  tag.replaceChildren(...(sub ? [icon('lock'), h('span', { class: 'an-tb-t' }, t('an.sub.tag'))] : []));
  tag.title = sub ? t('an.sub.of', { name: sub.parent }) : '';
}

// Le bouton « Régler l'annuaire » : grisé, avec sa raison, sur une liste fusionnée (elle n'a pas de réglage à elle).
export function paintConfig(config, merged, t) {
  const label = merged ? t('an.merge.noConfig') : t('an.configure');
  config.title = label;
  config.setAttribute('aria-label', label);
  if (merged) config.setAttribute('aria-disabled', 'true'); else config.removeAttribute('aria-disabled');
}
