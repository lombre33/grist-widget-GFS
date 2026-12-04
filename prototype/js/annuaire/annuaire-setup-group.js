// « Personnes d'un groupe » du réglage de l'annuaire, dans « Modification des fiches » (module Annuaire ; 03/12, suite des groupes de l'organigramme : « qui
// modifie les fiches » accepte un groupe, maquette du porteur). Un groupe de l'organigramme de CET annuaire se choisit dans une liste avec recherche ; les
// personnes qu'il réunit modifient alors toutes les fiches, et changent avec l'annuaire. Le groupe reste là, grisé, avec sa raison, quand la personne n'est pas
// propriétaire (les adresses d'un groupe ne se lisent que d'eux) ou que l'annuaire n'est pas encore enregistré : jamais masqué. La règle de GFS :
// js/annuaire/annuaire-edit-rights.js ; le verrou : js/annuaire/annuaire-lock.js ; les groupes : js/annuaire/annuaire-groups-control.js (`forSetup`). `host` :
// voir js/annuaire/annuaire-setup.js.

import { chooser, formRow } from './annuaire-setup-shared.js';
import { SEP } from './annuaire-groups-view.js';

const US = '\u001f';

// Le chemin lisible d'un nœud : « Pôle Ressources › Direction des finances » (le nœud s'écrit « \x1f0:Pôle Ressources\x1f1:Direction des finances »).
export const nodePath = node => String(node).split(US).filter(Boolean).map(step => step.replace(/^\d+:/, '')).join(SEP);

// Pourquoi le choix est grisé : le texte, ou ''.
const whyOff = host => (host.groups ? host.groups.why : host.t('an.opt.reGroupNew'));

// La ligne du formulaire : le groupe choisi (ou « — Choisir … — »), son aide.
export function groupRow(host) {
  const { t, draft } = host;
  const why = whyOff(host);
  return formRow(t('an.opt.reGroup'), chooser(t, 'oe:group', draft.config.edit.group.name, { act: 'opt-edit-group' }, { disabled: Boolean(why), title: why }),
    why || t('an.opt.reGroupNote'));
}

// Les choix de la liste : « — Aucune — » quand un groupe est choisi (pour le retirer), les groupes de l'organigramme de cette table, et le groupe choisi quand
// il n'existe plus (la liste le dit, la personne le remplace ou le retire).
export function groupItems(choices, current, t) {
  // Le chemin du niveau sous le nom, quand le nom a changé depuis (le nom proposé est le chemin lui-même : le répéter n'apprend rien).
  const where = each => `${nodePath(each.node)}${each.scope === 'only' ? ` ${t('an.grp.onlyTag')}` : ''}`;
  const here = (choices || []).map(each => ({ value: `use:${each.name}`, label: each.name, glyph: 'users',
    hint: where(each) === each.name ? '' : where(each) }));
  const gone = current.name && !here.some(each => each.label === current.name) ? [{ value: `use:${current.name}`, label: current.name, glyph: 'users',
    hint: t('an.opt.reGroupGone') }] : [];
  return [...(current.name ? [{ value: 'none', label: t('an.set.none'), glyph: 'x', hint: '' }] : []), ...here, ...gone];
}

// Le choix : une liste avec recherche ; le nœud et la portée du groupe sont copiés dans le réglage (voir `readEditGroup`, js/annuaire/annuaire-config.js).
export async function chooseGroup(host) {
  const { t, draft } = host;
  if (!host.groups || host.groups.why) return;
  const choices = await host.groups.list();
  const current = draft.config.edit.group;
  const items = groupItems(choices, current, t);
  // Aucun groupe à choisir : jamais une impasse, la phrase porte son bouton (« Créer un groupe… », « Activer le partage… ») au lieu d'une liste vide.
  if (!items.length && host.groups.offer) { await host.groups.offer(choices === null); return; }
  const chosen = await host.list({ title: t('an.opt.reGroupPick'), text: t('an.opt.reGroupPickText'), items,
    current: current.name ? `use:${current.name}` : null, none: choices === null ? t('an.opt.reGroupOff') : t('an.opt.reGroupNone') });
  if (chosen === null) return;
  const found = chosen === 'none' ? null : (choices || []).find(each => `use:${each.name}` === chosen);
  if (chosen !== 'none' && !found) return; // le groupe choisi qui n'existe plus : rien ne change
  draft.config.edit.group = found ? { name: found.name, node: found.node, scope: found.scope } : { name: '', node: '', scope: 'below' };
  host.changed();
  host.focus('oe:group');
}
