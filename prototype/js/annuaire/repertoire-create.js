// « Nouveau > Répertoire… » (14/12, première version) : ce que GFS écrit quand la personne dit « Créer le répertoire ». Le pendant de `createPlacesDirectory`
// (js/annuaire/annuaire-places-create.js) pour des fiches de ce qu'on veut : une table créée avec les colonnes que la personne a décrites (une colonne par
// champ, du type de sa forme : un texte long garde le retour à la ligne de Grist, un lien devient un lien), puis une ligne de `GFS_Directories` qui porte la
// définition (`config.kind: 'items'`, le titre, les niveaux, les filtres). Rien ne s'écrit avant « Créer le répertoire » ; la fenêtre courte
// (js/annuaire/repertoire-wizard.js) ou celle des champs (js/annuaire/repertoire-window.js) a nommé les tables : ce clic est l'accord.
//
// x : { store (js/annuaire/annuaire-store.js), fullAccess(), writeBlock(), notice(texte), t, locale(), container, inertTargets() } Rend `null` (rien n'a été
//   écrit, ou la fenêtre est restée sans suite), `{ kind: 'people' | 'places' | 'guide' }` (un choix qui se règle dans sa propre fenêtre) ou `{ made }`
//   (le répertoire créé : son nom et la ligne de `GFS_Directories`).

import { normalize } from '../ui/search.js';
import { ANNUAIRES_TABLE } from '../files/annuaire-files.js';
import { maker } from './annuaire-make.js';
import { suggestedName } from './annuaire-setup-table.js';
import { columnIdOf, columnsOf, configOf } from './repertoire-spec.js';
import { repertoireWindow } from './repertoire-window.js';
import { repertoireWizard } from './repertoire-wizard.js';

// Le nom de la table qu'on crée : « Directory_ » et le nom du répertoire (sans accent ni signe), puis « _2 »… tant qu'une table du document le porte.
export const tableNameOf = (schema, draft) => suggestedName(schema, `Directory_${columnIdOf(draft.name || 'Items')}`);

// L'écriture : la table et ses colonnes, puis la définition (js/annuaire/annuaire-make.js).
export function makeDirectory({ store, t, schema }) {
  const make = maker({ store, words: { taken: t('rp.err.taken'), kept: (table, reason) => t('rp.kept', { table, reason }) } });
  return async draft => {
    const { name, row } = await make({ name: draft.name.trim(), fresh: { name: tableNameOf(schema, draft), columns: columnsOf(draft) },
      config: made => configOf(draft, made) });
    return { name, row };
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
  const host = { t, locale: x.locale, container: x.container, inertTargets: x.inertTargets, names: list.map(each => each.name),
    taken: name => names.has(normalize(name)), definitions: Boolean(schema[ANNUAIRES_TABLE]), tableName: draft => tableNameOf(schema, draft),
    make: makeDirectory({ store, t, schema }) };
  // La fenêtre courte ; « Réglage avancé… » ouvre les champs, et « Précédent » y revient avec ce qui a été réglé.
  for (let start = {}; ;) {
    const short = await repertoireWizard({ ...host, start });
    if (!short || !short.advanced) return short;
    const out = await repertoireWindow({ ...host, draft: short.draft, typed: short.typed });
    if (!out || !out.back) return out;
    start = { model: short.model, draft: out.back };
  }
}

// Le geste de « Nouveau > Répertoire… » de bout en bout : la fenêtre, puis le réglage qui convient au choix (`go` : le contrôle de l'annuaire, qui sait
// `createNew()`, `createPlaces()` et `open(row)`). Rend 'guide' quand la personne veut des démarches (le module du guide s'en charge,
// js/shell/annuaire-entry.js), sinon null.
export async function runRepertoire(x, go) {
  const out = await createRepertoire(x);
  if (!out) return null;
  if (out.kind === 'guide') return 'guide';
  if (out.made) { await go.open(out.made.row); return null; }
  if (out.kind === 'people') { await go.createNew(); return null; }
  const rows = async () => new Set((await x.store.list().catch(() => [])).map(each => each.row));
  const before = await rows();
  const made = await go.createPlaces();
  const added = made.cree ? [...await rows()].find(row => !before.has(row)) : null;
  if (Number.isFinite(added)) await go.open(added);
  return null;
}
