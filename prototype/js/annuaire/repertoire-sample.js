// L'aperçu de « Nouveau > Répertoire… » (14/12) : ce que l'annuaire lirait d'un répertoire décrit par le brouillon, avec quatre fiches inventées. Rien d'une
// table du document : une lecture faite en mémoire, avec les mêmes fonctions que la vraie (`AnnuaireStore.read`), pour que l'aperçu soit l'écran lui-même et
// pas un dessin de l'écran. Du code sans effet de bord, essayé sous Node (test/repertoire-sample.test.mjs).

import { readConfig, effectiveConfig } from './annuaire-config.js';
import { schemaOf } from './annuaire-schema.js';
import { buildPeople, buildTree } from './annuaire-model.js';
import { columnsOf, configOf, hasValues } from './repertoire-spec.js';

export const SAMPLE_TABLE = 'Sample';
export const SAMPLE_COUNT = 4;
const DAY = 86400;

// La valeur inventée d'un champ pour la fiche numéro `at` (0 à 3) : un choix prend l'une des valeurs de la personne (ou des valeurs d'exemple), un choix
// multiple en prend deux, un nombre grandit, une date avance, un oui/non alterne, un lien est une adresse d'exemple.
function valueOf(field, at, words) {
  const pool = hasValues(field) && field.values.length ? field.values : [1, 2, 3].map(n => `${words.value} ${n}`);
  switch (field.shape) {
    case 'choice': return pool[at % pool.length];
    case 'tags': return ['L', pool[at % pool.length], pool[(at + 1) % pool.length]].filter((each, i, all) => all.indexOf(each) === i);
    case 'number': return 1200 * (at + 1);
    case 'date': return Math.floor(Date.UTC(2026, 0, 12 + 20 * at) / 1000 / DAY) * DAY;
    case 'bool': return at % 2 === 0;
    case 'link': return `https://exemple.fr/${at + 1}`;
    case 'long': return `${words.long} ${at + 1}.`;
    default: return `${field.label.trim()} ${at + 1}`;
  }
}

// Les tables internes de Grist telles que `schemaOf` les lit, pour la table d'essai.
const metaOf = columns => [{ id: [1], tableId: [SAMPLE_TABLE], summarySourceTable: [0] }, { id: columns.map((_, at) => at + 10), parentId: columns.map(() => 1),
  colId: columns.map(column => column.id), type: columns.map(column => column.type), visibleCol: columns.map(() => 0),
  widgetOptions: columns.map(column => column.widgetOptions || ''), isFormula: columns.map(() => false) }];

// La lecture d'un répertoire inventé : { annuaire, config, schema, people, tree, data, plan }, comme `AnnuaireStore.read`. `words` : { value, long, title }
// (les mots d'exemple dans la langue de la personne) ; `title` est le titre de l'annuaire que la fenêtre montre.
export function sampleRead(draft, words) {
  const columns = columnsOf(draft);
  const [tables, meta] = metaOf(columns);
  const schema = schemaOf(tables, meta);
  const rows = Array.from({ length: SAMPLE_COUNT }, (_, at) => at);
  const table = { id: rows.map(at => at + 1) };
  draft.fields.forEach((field, i) => {
    table[columns[i].id] = rows.map(at => (i === 0 ? `${words.title} ${at + 1}` : valueOf(field, at, words)));
  });
  const config = effectiveConfig(readConfig(configOf(draft, columns)));
  const people = buildPeople(config, SAMPLE_TABLE, { [SAMPLE_TABLE]: table }, schema);
  const name = draft.name.trim() || words.title;
  const annuaire = { row: 0, name, table: SAMPLE_TABLE, config, parent: '', fiches: '', access: { writers: [], admins: [] } };
  // la lecture, puis ce que le contrôle de l'annuaire y ajoute avant de la montrer (`#viewOf`) : un lecteur qui n'est pas administrateur, aucun contrôle allumé
  return { annuaire, config, schema, people, tree: buildTree(people, config.levels, name), data: { [SAMPLE_TABLE]: table }, plan: null, masked: new Set(),
    admin: false,
    identity: '', found: { issues: [], counts: {}, total: 0 }, checks: { admin: false, on: false, total: 0 }, editors: new Set(), groups: false, places: null };
}
