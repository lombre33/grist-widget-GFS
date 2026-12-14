// « Nouveau > Répertoire… » (14/12, première version) : ce que GFS écrit quand la personne dit « Créer le répertoire ». Le pendant de `createPlacesDirectory`
// (js/annuaire/annuaire-places-create.js) pour des fiches de ce qu'on veut : une table créée avec les colonnes que la personne a décrites (une colonne par
// champ, du type de sa forme : un texte long garde le retour à la ligne de Grist, un lien devient un lien), puis une ligne de `GFS_Directories` qui porte la
// définition (`config.kind: 'items'`, le titre, les niveaux, les filtres). Rien ne s'écrit avant « Créer le répertoire » ; la fenêtre
// (js/annuaire/repertoire-window.js) a dit le nom de la table et le nombre de colonnes. La table de la définition (`GFS_Directories`) naît avec l'accord de la
// personne, comme pour tout annuaire.
//
// x : { store (js/annuaire/annuaire-store.js), fullAccess(), writeBlock(), notice(texte), t, locale(), container, inertTargets() } Rend `null` (rien n'a été
//   écrit, ou la fenêtre est restée sans suite), `{ kind: 'people' | 'places' | 'guide' }` (un choix qui se règle dans sa propre fenêtre) ou `{ kind: 'other',
//   created: { name, row } }` (le répertoire créé : son nom et la ligne de `GFS_Directories`).

import { normalize } from '../ui/search.js';
import { NameTaken, TableDeclined } from './annuaire-store.js';
import { suggestedName } from './annuaire-setup-table.js';
import { columnIdOf, columnsOf, configOf } from './repertoire-spec.js';
import { repertoireWindow } from './repertoire-window.js';

// Le nom de la table qu'on crée : « Directory_ » et le nom du répertoire (sans accent ni signe), puis « _2 »… tant qu'une table du document le porte.
export const tableNameOf = (schema, draft) => suggestedName(schema, `Directory_${columnIdOf(draft.name || 'Items')}`);

// L'écriture : la table et ses colonnes, puis la définition. Une table déjà créée pour les mêmes colonnes (la définition a échoué, la personne réessaie) se
//   reprend au lieu d'en créer une deuxième. Une erreur de la définition le dit : la table, elle, reste.
export function makeDirectory({ store, t, schema }) {
  let pending = null;
  return async draft => {
    const columns = columnsOf(draft);
    const key = JSON.stringify(columns);
    if (!pending || pending.key !== key) pending = { key, made: await store.addTable(tableNameOf(schema, draft), columns) };
    const { made } = pending;
    try {
      const annuaire = await store.create({ name: draft.name.trim(), table: made.id, config: configOf(draft, made.columns) });
      return { name: annuaire.name, row: annuaire.row };
    } catch (error) {
      if (error instanceof TableDeclined) throw new Error(t('rp.kept', { table: made.id, reason: t('an.declined') }));
      if (error instanceof NameTaken) throw new Error(t('rp.err.taken'));
      console.error('GFS : la définition du répertoire ne s\'écrit pas', error);
      throw new Error(t('rp.kept', { table: made.id, reason: String(error && error.message) }));
    }
  };
}

export async function createRepertoire(x) {
  const { store, t } = x;
  if (!x.fullAccess()) { x.notice(t('an.needsAccess')); return null; }
  const blocked = x.writeBlock();
  if (blocked) { x.notice(blocked); return null; }
  let list;
  let schema;
  try {
    list = await store.list();
    schema = await store.schema();
  } catch (error) {
    console.error('GFS : lecture des annuaires impossible', error);
    x.notice(t('an.readFailed', { reason: String(error && error.message) }));
    return null;
  }
  const names = new Set(list.map(each => normalize(each.name)));
  return repertoireWindow({ t, locale: x.locale, container: x.container, inertTargets: x.inertTargets, taken: name => names.has(normalize(name)),
    tableName: draft => tableNameOf(schema, draft), make: makeDirectory({ store, t, schema }) });
}

// Le geste de « Nouveau > Répertoire… » de bout en bout : la fenêtre, puis le réglage qui convient au choix (`go` : le contrôle de l'annuaire, qui sait
// `createNew()`, `createPlaces()` et `open(row)`). Rend 'guide' quand la personne veut des démarches (le module du guide s'en charge,
// js/shell/annuaire-entry.js), sinon null.
export async function runRepertoire(x, go) {
  const out = await createRepertoire(x);
  if (!out) return null;
  if (out.kind === 'guide') return 'guide';
  if (out.kind === 'other') { await go.open(out.created.row); return null; }
  if (out.kind === 'people') { await go.createNew(); return null; }
  const rows = async () => new Set((await x.store.list().catch(() => [])).map(each => each.row));
  const before = await rows();
  const made = await go.createPlaces();
  const added = made.cree ? [...await rows()].find(row => !before.has(row)) : null;
  if (Number.isFinite(added)) await go.open(added);
  return null;
}
