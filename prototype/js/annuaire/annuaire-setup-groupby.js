// « Regrouper par » d'un niveau, dans l'onglet « Hiérarchie » du réglage de l'annuaire (module Annuaire, 22/12, « regrouper les établissements », décision du
// porteur : « un champ où l'on sélectionne les groupes que l'on souhaite pour le regroupement d'un niveau »). Les groupes sont ceux de GFS (les groupes des
// partages) : ils forment l'étage juste au-dessus du niveau, dans le volet et dans l'organigramme (js/annuaire/annuaire-group-layer.js). Le champ reste là,
// grisé avec sa raison, quand la personne n'est pas propriétaire (les adresses d'un groupe ne se lisent que d'eux), que l'annuaire n'est pas encore enregistré,
// ou que l'adresse n'est pas une colonne de la
// table : jamais masqué. À « Enregistrer », la colonne d'aide est posée ou mise à jour (js/annuaire/annuaire-groupby-plan.js), avec l'accord de la personne.
// `host` : voir js/annuaire/annuaire-setup.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { iconButton } from './annuaire-setup-shared.js';
import { chosenOf } from './annuaire-group-layer.js';
import { emailColumn } from './annuaire-groupby-plan.js';
import { openGroupByWindow } from './annuaire-groupby-window.js';
import { levelLabel } from './annuaire-items.js';

const MAX_GROUPS = 12; // combien de groupes un niveau range (voir `readGroupBy`)

// Pourquoi « Regrouper par » est grisé : le texte, ou ''.
export function whyOff(host) {
  const { t, editing, regroup, draft, schema } = host;
  if (!editing || !regroup) return t('an.gb.new');
  if (regroup.why) return regroup.why;
  return emailColumn(draft.config, draft.table, schema) ? '' : t('an.gb.noEmail');
}

// La ligne d'un niveau : « Regrouper par », ses groupes (chacun se retire), le bouton qui en ajoute ; la raison dessous quand c'est grisé.
export function groupByRow(host, level, at) {
  const { t } = host;
  const why = whyOff(host);
  const names = level.groupBy || [];
  const full = names.length >= MAX_GROUPS;
  const chips = names.map((name, i) => h('span', { class: 'an-gb-chip', title: name }, h('span', { class: 'an-gb-name' }, name),
    iconButton(t, { glyph: 'x', label: t('an.gb.remove', { name }), fk: `gx:${at}:${i}`, data: { act: 'gb-remove', index: String(at), at: String(i) },
      disabled: Boolean(why) })));
  const add = h('button', { type: 'button', class: 'an-gb-add', 'aria-disabled': why || full ? 'true' : null, title: why ||
    (full ? t('an.gb.full') : t('an.gb.addHint')),
    dataset: { act: 'gb-add', index: String(at), fk: `ga:${at}` } }, icon('plus'), t(names.length ? 'an.gb.addMore' : 'an.gb.add'));
  return h('div', { class: `an-lv-gb${why ? ' is-off' : ''}` }, h('span', { class: 'an-gb-label' }, t('an.gb.label')), ...chips, add,
    why ? h('span', { class: 'an-set-hint an-gb-why' }, why) : null);
}

// Ajoute un groupe à un niveau : la liste avec recherche des groupes du document (sans ceux que le niveau a déjà). Rien à choisir : le bouton qui mène aux
// groupes.
export async function addGroup(host, at) {
  const { t, draft } = host;
  const level = draft.config.levels[at];
  if (!level || whyOff(host) || (level.groupBy || []).length >= MAX_GROUPS) return;
  const groups = await host.regroup.list();
  if (groups === null || !groups.length) { await host.regroup.offer(groups === null); return; }
  const taken = new Set(level.groupBy || []);
  const items = groups.filter(group => !taken.has(group.name)).map(group => ({ value: group.name, label: group.name, glyph: 'users',
    hint: t('an.count', { n: group.count }) }));
  const chosen = await host.list({ title: t('an.gb.pickTitle', { level: levelLabel(level) || t('an.set.levelName') }), text: t('an.gb.pickText'), items,
    none: t('an.gb.allTaken') });
  if (chosen === null) return;
  level.groupBy = [...(level.groupBy || []), chosen];
  host.changed();
  host.focus(`ga:${at}`);
}

// Retire un groupe d'un niveau ; sans groupe, le niveau redevient ce qu'il était (rien n'est écrit dans le réglage).
export function removeGroup(host, at, index) {
  const level = host.draft.config.levels[at];
  if (!level || whyOff(host) || !level.groupBy) return;
  level.groupBy.splice(index, 1);
  if (!level.groupBy.length) delete level.groupBy;
  host.changed();
  host.focus(`ga:${at}`);
}

// Ce que la clé de la phrase dit d'une colonne d'aide qui ne se pose pas.
const REASONS = Object.freeze({ 'no-email': 'an.gb.noEmail', 'no-table': 'an.gb.noTable', taken: 'an.gb.taken', unreadable: 'an.gb.unreadable' });

// À « Enregistrer » : la colonne d'aide du regroupement, quand un niveau choisit des groupes. Rend vrai quand le réglage peut s'enregistrer : rien à poser, ou
// posée avec l'accord de la personne ; faux quand elle renonce ou que la colonne ne se pose pas (la raison est dite dans le pied de la fenêtre).
export async function regroupStep(host) {
  const { t, regroup, draft } = host;
  if (!regroup || regroup.why || !chosenOf(draft.config.levels).length) return true;
  const plan = await regroup.plan(draft.config, draft.table);
  if (!plan.ok) { host.say(t(REASONS[plan.reason] || 'an.gb.failed', { reason: plan.reason })); return false; }
  if (!plan.actions.length) return true;
  const groups = (await regroup.list()) || [];
  const accepted = await openGroupByWindow({ container: host.container, inertTargets: host.inertTargets, t, plan, annuaire: draft.name.trim() || t('an.title'),
    table: draft.table, groups });
  if (!accepted) return false;
  try {
    await regroup.apply(plan);
    host.wrote();
    return true;
  } catch (error) {
    host.say(t('an.gb.failed', { reason: String((error && error.message) || error).slice(0, 200) }));
    return false;
  }
}
