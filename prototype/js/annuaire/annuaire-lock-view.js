// Ce que la fenêtre du verrou montre (js/annuaire/annuaire-lock-window.js) : l'état, les règles que Grist appliquera dites en phrases, ce qui change, les
// règles exactes telles que Grist les range (l'aperçu du choix du porteur, 26/11 : « Oui, sur demande, avec aperçu »), et les gestes possibles. Du code pur :
// il reçoit les lignes des tables internes de Grist (lues par un propriétaire prouvé) et ne parle pas à Grist ; les plans sont à js/annuaire/annuaire-lock.js.

import { lockSpec, lockResources, planLock, planUnlock, lockState, lockKey, fullLockPosed } from './annuaire-lock.js';
import { planCloseStructure } from '../rights/rights-plan.js';
import { whoList } from './annuaire-edit-rights.js';

const FAILED = new Set(['no-table', 'no-email', 'no-column', 'level']);

// Les phrases des règles voulues : la table d'abord (ce que tout le monde lit en premier), puis les colonnes qui donnent des droits, puis la présence.
function sentences(spec, groups, { t, locale, config }) {
  const table = groups.find(group => group.colIds === '*');
  const keys = new Set(table.rules.map(rule => rule.key));
  const out = [t('an.lock.r.owners'), ...(keys.has('editors') ? [t('an.lock.r.editors', { who: whoList(config, t, locale) })] : []), t('an.lock.r.others')];
  if (spec.protect.length) out.push(t('an.lock.r.cols', { cols: spec.protect.join(', ') }));
  if (keys.has('create.guard')) out.push(t('an.lock.r.guard', { cols: spec.guard.join(', ') }));
  if (spec.presence) out.push(t('an.lock.r.presence', { col: spec.presence }));
  return out;
}

// Ce que le verrou change, en phrases : les colonnes d'aide, les outils qui écrivent dans la table, le rechargement, l'adresse e-mail qui reconnaît la
// personne, et la première règle du document (elle coûte l'import et la copie aux éditeurs).
function costs(plan, spec, { t }) {
  const columns = plan.columns || [];
  const named = kind => columns.filter(action => action[0] === kind).map(action => action[2]);
  const add = named('AddColumn');
  const fix = named('ModifyColumn');
  return [...(add.length ? [t('an.lock.c.columns', { n: add.length, table: spec.table, names: add.join(', ') })] : []),
    ...(fix.length ? [t('an.lock.c.update', { n: fix.length, names: fix.join(', ') })] : []), t('an.lock.c.tools'),
    ...(spec.self || spec.level || spec.presence || spec.group ? [t('an.lock.c.who')] : []),
      ...(spec.group ? [t('an.lock.c.group', { name: spec.group })] : []), ...(plan.firstRule ? [t('rights.ask.firstRule')] : []), t('an.lock.c.reload')];
}

// Les règles exactes : une entrée par ressource (la table, ou ses colonnes), chacune avec ses lignes « condition → droits », puis les formules des colonnes
// d'aide.
export function codes(spec, groups, { t }) {
  const where = group => (group.colIds === '*' ? t('an.lock.code.all') : t('an.lock.code.cols', { cols: group.colIds.split(',').join(', ') }));
  return { groups: groups.map(group => ({ where: where(group), lines: group.rules.map(rule =>
    ({ formula: rule.formula || t('an.lock.code.rest'), rights: rule.rights })) })),
    helpers: spec.helpers.map(each => ({ id: each.id, formula: each.formula })) };
}

// L'état du verrou, avec les groupes de l'organigramme : tant que seule leur protection est posée, le verrou complet n'est pas posé, et ce n'est pas un réglage
// qui a changé (`groups`).
function stateOf(raw, spec, say, org) {
  const found = lockState(raw, spec, say);
  return found === 'stale' && org && !fullLockPosed(raw, spec.table) ? 'groups' : found;
}

// Le verrou qu'on pose (`spec`) et la protection que son retrait laisse (`keep`, ou null) : des groupes de l'organigramme (`org`) ou d'un poste (`posts`)
// lisent la table, `grouped` le dit.
function specsOf({ table, config, schema, org, posts }) {
  const grouped = org || posts.length > 0;
  return { spec: lockSpec({ table, config, schema, groups: org, posts }), grouped,
    keep: grouped ? lockSpec({ table, config, schema, groups: org, partial: true, posts }) : null };
}

// Ce que la fenêtre dessine, d'après les lignes des tables internes de Grist (`raw` : { resources, rules, tables, columns }), le schéma et l'annuaire (`{
// table, config }`, celui qui est enregistré). Rend { state, text, ready (le verrou se pose ou se met à jour), put ('put' | 'update' : le mot du bouton, ou
// ''), remove, keep (la protection que le retrait laisse, ou null), closed (la structure est fermée), offer (fermer aussi la structure : proposé), close
// (fermer la structure seule : le verrou est posé, la
// structure ouverte), rules, costs, codes, spec, say }.
// `org` (03/12) : des groupes de l'organigramme lisent cette table : le verrou garde leur protection (`GFS_Node`, l'adresse et les niveaux aux propriétaires),
// et `keep` dit ce que le retrait du verrou laisse en place ; tant que seule cette protection est posée, l'état est `groups` (pas de verrou complet).
// `posts` (22/12) : les colonnes de poste que des groupes d'un poste lisent : leur protection et la garde de création restent, comme pour `org`.
export function lockModel({ raw, table, config, schema, t, locale, org = false, posts = [] }) {
  const say = key => t(`an.lock.note.${key}`);
  const { spec, keep, grouped } = specsOf({ table, config, schema, org, posts });
  const state = stateOf(raw, spec, say, grouped);
  const plan = planLock(raw, spec, say, { structure: true });
  const closed = !planCloseStructure(raw).ok;
  const ready = spec.ok && state !== 'foreign' && (plan.ok || plan.reason === 'no-helper');
  const base = { state, text: t(`an.lock.state.${state}`, { table }), ready, put: ready ? (state === 'stale' ? 'update' : 'put') : '', closed, spec, say,
    key: lockKey(config, table),
    remove: planUnlock(raw, table, keep ? { keep, say } : {}).ok, keep, offer: ready && !closed, close: spec.ok && state === 'current' && !closed, rules: [],
      costs: [], codes: null };
  if (!spec.ok || FAILED.has(state) || state === 'foreign') return base;
  const groups = lockResources(spec, say);
  return { ...base, rules: sentences(spec, groups, { t, locale, config }), costs: state === 'current' ? [] : costs(plan, spec, { t }),
    codes: codes(spec, groups, { t }) };
}
