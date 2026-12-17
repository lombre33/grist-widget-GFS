// Les gestes de groupes de « Gérer les partages » (js/sharing/manage-window.js) : créer un groupe tapé dans GFS, le modifier, créer un groupe depuis un espace
// et l'y ranger. Le formulaire est celui de la fenêtre (`groupForm`) ; ces gestes l'ouvrent, l'écrivent et le referment. Chacun rend la main à la fenêtre
// (`draw`, `write`) et dit dans le pied (`say`) ce qui s'est passé. `opts` : les `on…` de la fenêtre.

import { groupName } from './sharing-model.js';
import { splitAddresses } from './group-suggest.js';

// La phrase du pied quand un groupe vient d'être créé depuis un espace : combien de personnes il a, ou où en ajouter quand il n'en a aucune.
function createdNote(t, values) {
  const name = groupName(values.name) || values.name;
  const n = splitAddresses(values.people).good.length;
  return n ? t('manage.spaces.created.people', { name, n }) : t('manage.spaces.created', { name, tab: t('manage.tab.groups') });
}

export function groupGestures(ctx, opts, { body, draw, write }) {
  const { t } = ctx;
  const focusPeople = () => { const field = body.querySelector('[data-fk="manage-group-people"]'); if (field) field.focus({ preventScroll: true }); };
  // Un groupe de l'espace : celui qu'on choisit, ou celui qu'on crée là : le nom tapé dans la liste ouvre le formulaire à pastilles, la personne y saisit
  // ses personnes (ou aucune) ; « Créer le groupe » l'écrit et l'entre dans l'espace en lecture seule, en une seule fois.
  ctx.addGroupTo = async space => {
    const group = await opts.onPickGroup(ctx.state, space);
    if (!group) return;
    if (!group.create) return void (await write(() => opts.onSpaceGroup(ctx.state, space, group, 'lecture')));
    ctx.draft = { space: space.key, name: group.create };
    draw();
    focusPeople();
  };
  ctx.leaveDraft = () => { ctx.draft = null; draw(); };
  ctx.saveSpaceGroup = async (draft, values) => {
    const answer = await write(() => opts.onNewSpaceGroup(ctx.state, ctx.state.spaces.find(item => item.key === draft.space), values));
    if (answer && answer.ok) ctx.say(createdNote(t, values));
  };
  ctx.spaceGroup = (space, group, right) => write(() => opts.onSpaceGroup(ctx.state, space, group, right));
  ctx.edit = group => {
    ctx.editing = group === null ? null : group; draw(); const field = body.querySelector('[data-fk="manage-group-name"]');
    if (field) (field.disabled ? body.querySelector('[data-fk="manage-group-people"]') : field).focus({ preventScroll: true }); };
  ctx.saveGroup = (group, values) => write(() => (group ? opts.onUpdateGroup(group.id, values.people) : opts.onAddGroup(ctx.state, values)));
}
