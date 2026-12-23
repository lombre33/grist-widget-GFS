// Les groupes, vus par les écrans (lots 3 et suivants) : le nom d'un groupe, la liste pour la fenêtre, la ligne d'un groupe (tapé, lu d'une table, de
// l'organigramme, d'un poste, d'un service suivi) et les plans d'ajout, de modification et de lecture. Du code pur, sorti de js/sharing/sharing-model.js (qui
// l'exporte toujours, sous les mêmes noms) pour que celui-ci reste sous les 600 lignes de code de l'outil d'audit. `GROUPS_TABLE` et `planGroupSources` sont
// ceux du modèle : l'import circulaire n'est lu qu'à l'appel des fonctions, jamais pendant l'évaluation des modules.

import { GROUPS_TABLE, GROUP_ORG_COLUMNS, planGroupSources } from './sharing-model.js';
import { isIdent, sourcesOf, ORG_PREFIX, isOrgSource, orgSourcesOf, POSTE_PREFIX, isPosteSource, posteIdsOf, posteSourcesOf,
  FOLLOW_COLUMN, followIdsOf, followText, followSourcesOf } from './group-sources.js';

// Un nom de groupe se tape dans la fenêtre : sans `@` ni `#` au début, ni retour à la ligne, 60 signes au plus. Rend le nom propre ou null.
export function groupName(text) {
  const name = String(text ?? '').replace(/\s+/g, ' ').trim();
  return name && name.length <= 60 && !/^[@#]/.test(name) ? name : null;
}

// Les groupes pour la fenêtre : { id, name, count, source (la table lue, ou ''), here (les adresses tapées dans GFS), org (le niveau de l'organigramme, ou
// null), members (les adresses : un propriétaire seul les lit) }, triés par nom. Un éditeur ne lit que le nom, le nombre et la source.
export const groupsOf = rows => (rows || []).map(row => ({ id: row.id, name: String(row.Name || ''), count: Number(row.Count) || 0,
  source: isOrgSource(row.Source) || isPosteSource(row.Source) ? '' : String(row.Source || ''), here: String(row.People || ''), org: orgOf(row),
    poste: posteOf(row),
  members: membersOf(row.Members) }))
  .filter(group => group.name).sort((a, b) => a.name.localeCompare(b.name));

// Les adresses d'un groupe : Grist rend une liste avec sa lettre « L » en tête (`['L', 'a@x', 'b@y']`) ; seul un propriétaire les lit, un éditeur n'a rien.
const membersOf = cell => (Array.isArray(cell) ? cell.slice(cell[0] === 'L' ? 1 : 0).filter(item => typeof item === 'string') : []);

// Le nœud qu'un groupe de l'organigramme lit : { table, email, node, scope ('below' | 'only') }, ou null (un groupe tapé ou lu d'une table). Un éditeur ne lit
// pas `Node` : le groupe est dit de l'organigramme sans son nœud.
function orgOf(row) {
  if (!isOrgSource(row.Source)) return null;
  return { table: String(row.Source).slice(ORG_PREFIX.length), email: String(row.SourceEmail || ''), node: String(row.Node || ''),
    scope: row.Scope === 'only' ? 'only' : 'below' };
}

// Les postes qu'un groupe lit : { table, email, column, ids (les numéros de ligne des postes), follow (les services suivis : les nœuds de l'organigramme) }, ou
// null (un autre groupe). Un éditeur ne lit ni `Node` ni `Follow` : le groupe est dit d'un poste sans ses numéros.
function posteOf(row) {
  if (!isPosteSource(row.Source)) return null;
  return { table: String(row.Source).slice(POSTE_PREFIX.length), email: String(row.SourceEmail || ''), column: String(row.SourceGroup || ''),
    ids: posteIdsOf(row.Node), follow: followIdsOf(row.Follow) };
}

// La ligne d'un groupe : tapé dans GFS (`people` : les adresses ; un groupe de postes les garde aussi, en plus de ses postes) ou lu d'une table (`source` : {
// table, email, group }, identifiants Grist vérifiés). Null si le nom ou un identifiant ne vaut rien.
export function groupRecord({ name, people = '', source = null, org = null, poste = null }) {
  const clean = groupName(name);
  if (!clean) return null;
  if (poste) return posteRecord(clean, people, poste);
  if (org) {
    if (![org.table, org.email].every(isIdent) || !org.node) return null;
    return { Name: clean, People: '', Source: `${ORG_PREFIX}${org.table}`, SourceEmail: org.email, SourceGroup: '', Node: org.node,
      Scope: org.scope === 'only' ? 'only' : '' };
  }
  if (!source) return { Name: clean, People: String(people || '').trim(), Source: '', SourceEmail: '', SourceGroup: '' };
  if (![source.table, source.email, source.group].every(isIdent)) return null;
  return { Name: clean, People: '', Source: source.table, SourceEmail: source.email, SourceGroup: source.group };
}

// La ligne d'un groupe de postes et de services suivis : les numéros de ligne des postes (`Node`) et les nœuds suivis (`Follow`, absent quand rien n'est
// suivi).
function posteRecord(name, people, poste) {
  const ids = [...new Set((poste.ids || []).map(Number).filter(id => Number.isInteger(id) && id > 0))];
  const follow = followText(poste.follow);
  if (![poste.table, poste.email, poste.column].every(isIdent) || (!ids.length && !follow)) return null;
  return { Name: name, People: String(people || '').trim(), Source: `${POSTE_PREFIX}${poste.table}`, SourceEmail: poste.email, SourceGroup: poste.column,
    Node: ids.join(','), ...(follow ? { [FOLLOW_COLUMN]: follow } : {}) };
}

// L'ajout d'un groupe lu d'une table : la formule de `Members` relue avec toutes les sources (celles d'avant et la nouvelle), puis la ligne.
export function planGroupAdd(rows, record) {
  if (!record) return { ok: false, reason: 'invalid' };
  if ((rows || []).some(row => String(row.Name || '').trim().toLowerCase() === record.Name.toLowerCase())) return { ok: false, reason: 'exists' };
  const actions = [];
  const all = [...(rows || []), record];
  if (record.Source) actions.push(...planGroupSources(sourcesOf(all), orgSourcesOf(all), posteSourcesOf(all), followSourcesOf(all)).actions);
  actions.push(['AddRecord', GROUPS_TABLE, null, record]);
  return { ok: true, actions };
}

// L'ajout d'un groupe de l'organigramme : les colonnes `Node` et `Scope` d'abord quand la table des groupes les ignore (`have` : les colonnes qu'elle porte ;
// ne jamais écrire une colonne absente), la formule des membres relue avec cet annuaire, puis la ligne. { ok, actions, adds } ou { ok: false, reason }.
export function planGroupOrg(rows, record, have = new Set()) {
  if (!record || !record.Node) return { ok: false, reason: 'invalid' };
  const adds = GROUP_ORG_COLUMNS.filter(colId => !have.has(colId));
  const plan = planGroupAdd(rows, record);
  if (!plan.ok) return plan;
  return { ok: true, adds, actions: [...adds.map(colId => ['AddColumn', GROUPS_TABLE, colId, { type: 'Text' }]), ...plan.actions] };
}

// L'ajout d'un groupe d'un poste : la colonne `Node` d'abord quand la table des groupes l'ignore (`have` : les colonnes qu'elle porte ; ne jamais écrire une
// colonne absente), la formule des membres relue avec ce poste, puis la ligne. { ok, actions, adds } ou { ok: false, reason }.
export function planGroupPoste(rows, record, have = new Set()) {
  if (!record || !(posteIdsOf(record.Node).length || record[FOLLOW_COLUMN])) return { ok: false, reason: 'invalid' };
  const adds = ['Node', ...(record[FOLLOW_COLUMN] ? [FOLLOW_COLUMN] : [])].filter(colId => !have.has(colId));
  const plan = planGroupAdd(rows, record);
  if (!plan.ok) return plan;
  return { ok: true, adds, actions: [...adds.map(colId => ['AddColumn', GROUPS_TABLE, colId, { type: 'Text' }]), ...plan.actions] };
}

// La modification d'un groupe que le formulaire de « Gérer les partages » rend à postes ou à adresses (23/12) : ses adresses (`People`) et ses postes.
// `poste` : { table, email, column, ids, follow } pour un groupe qui suit des postes ou des services (les colonnes `Node` et `Follow` d'abord quand la table
//   des groupes l'ignore, la formule des membres relue avec ce poste, puis la ligne) ; null pour un groupe qui n'en suit plus (l'origine « poste » et ses
//   numéros s'effacent, les adresses restent). Le nom ne change jamais. { ok, actions } ou { ok: false, reason }.
export function planGroupPosteUpdate(rows, id, { people = '', poste = null }, have = new Set()) {
  const row = (rows || []).find(item => item.id === id);
  if (!row) return { ok: false, reason: 'invalid' };
  if (!poste) {
    const clear = { People: String(people || '').trim(), Source: '', SourceEmail: '', SourceGroup: '', ...(have.has('Node') ? { Node: '' } : {}),
      ...(have.has(FOLLOW_COLUMN) ? { [FOLLOW_COLUMN]: '' } : {}) };
    return { ok: true, actions: [['UpdateRecord', GROUPS_TABLE, id, clear]] };
  }
  const record = groupRecord({ name: row.Name, people, poste });
  if (!record) return { ok: false, reason: 'invalid' };
  const fields = { ...record };
  delete fields.Name;
  // un groupe qui ne suit plus de service : la colonne se vide (si la table l'a ; une colonne absente ne s'écrit jamais)
  if (!fields[FOLLOW_COLUMN] && have.has(FOLLOW_COLUMN)) fields[FOLLOW_COLUMN] = '';
  const all = (rows || []).map(item => (item.id === id ? { ...item, ...fields } : item));
  const adds = ['Node', ...(fields[FOLLOW_COLUMN] ? [FOLLOW_COLUMN] : [])].filter(colId => !have.has(colId));
  return { ok: true, adds, actions: [...adds.map(colId => ['AddColumn', GROUPS_TABLE, colId, { type: 'Text' }]),
    ...planGroupSources(sourcesOf(all), orgSourcesOf(all), posteSourcesOf(all), followSourcesOf(all)).actions, ['UpdateRecord', GROUPS_TABLE, id, fields]] };
}

// Lire les groupes d'une table du document : un groupe par valeur distincte de la colonne des groupes (`names`), les noms pris ou douteux laissés. Rend { ok,
// actions, added, skipped } ou { ok: false, reason }.
export function planGroupsRead(rows, source, names) {
  if (!source || ![source.table, source.email, source.group].every(isIdent)) return { ok: false, reason: 'invalid' };
  const taken = new Set((rows || []).map(row => String(row.Name || '').trim().toLowerCase()));
  const fresh = [];
  for (const name of [...new Set((names || []).map(groupName).filter(Boolean))]) {
    if (taken.has(name.toLowerCase())) continue;
    taken.add(name.toLowerCase());
    fresh.push(groupRecord({ name, source }));
  }
  const skipped = new Set((names || []).map(item => String(item ?? '').trim()).filter(Boolean)).size - fresh.length;
  if (!fresh.length) return { ok: false, reason: 'none', skipped };
  return { ok: true, added: fresh.length, skipped, actions: [...planGroupSources(sourcesOf([...(rows || []), ...fresh]), orgSourcesOf(rows),
    posteSourcesOf(rows), followSourcesOf(rows)).actions,
    ['BulkAddRecord', GROUPS_TABLE, fresh.map(() => null), Object.fromEntries(Object.keys(fresh[0]).map(key => [key, fresh.map(record => record[key])]))]] };
}
