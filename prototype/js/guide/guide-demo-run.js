// L'écriture du guide de démonstration (« Nouveau > Depuis un modèle », demande du porteur du 10/12) : les tables, l'annuaire inventé, le guide et ses
// démarches, dans cet ordre, d'après le plan de js/guide/guide-demo.js. Le geste vient d'une question qui a dit tout ce qui s'écrit
// (js/guide/guide-control.js : `createDemo`) ; ce module ne demande rien. Un échec en route laisse ce qui est écrit (rien ne s'efface) : l'erreur remonte, la
// personne en est prévenue. Les identifiants que Grist donne (tables, colonnes, lignes) sont relus de ses réponses : ils peuvent différer de ce qu'on demande.

import { AnnuaireStore } from '../annuaire/annuaire-store.js';
import { readConfig } from './guide-config.js';
import { withBuiltins } from './guide-types.js';
import { DEMO_COLUMNS, demoPlan, byDepth, procedureRecord, directoryConfig, guideBase } from './guide-demo.js';

// Ajoute des lignes d'un coup (`columns` : { colonne : valeurs }) et rend leurs numéros, dans l'ordre.
async function addRows(port, table, columns) {
  const first = Object.values(columns)[0] || [];
  const result = await port.doc.applyUserActions([['BulkAddRecord', table, first.map(() => null), columns]]);
  return result && Array.isArray(result.retValues) && Array.isArray(result.retValues[0]) ? result.retValues[0] : [];
}

const rowsOf = (items, ids) => new Map(items.map((item, at) => [item.id, ids[at]]));

// Les services : une table (`Name`, `Pole`) et ses lignes. Rend { table, name, pole, rows (id du plan -> ligne) }.
async function writeServices({ port, store, names }, plan) {
  const made = await store.addTable(names.services, [{ id: 'Name', type: 'Text' }, { id: 'Pole', type: 'Text' }]);
  const [name, pole] = made.columns.map(col => col.id);
  const ids = await addRows(port, made.id, { [name]: plan.services.map(item => item.name), [pole]: plan.services.map(item => item.pole) });
  return { table: made.id, name, pole, rows: rowsOf(plan.services, ids) };
}

// Les personnes : la table de l'annuaire (le nom et l'adresse, puis le poste, « responsable » et le service) et ses lignes, puis la ligne de l'annuaire qui les
// réunit (deux niveaux : le pôle, qu'on lit par le service, et le service). Rend { table, rows, directory }.
async function writePeople({ port, t, names }, plan, services) {
  const annuaires = new AnnuaireStore({ port, consent: () => Promise.resolve(true) });
  const made = await annuaires.addTable(names.people);
  const [name, email] = made.columns.map(col => col.id);
  const title = await annuaires.addColumn(made.id, 'Title', 'Text');
  const lead = await annuaires.addColumn(made.id, 'Lead', 'Bool');
  const service = await annuaires.addColumn(made.id, 'Service', `Ref:${services.table}`, services.name);
  const ids = await addRows(port, made.id, { [name]: plan.people.map(item => item.name), [email]: plan.people.map(item => item.email),
    [title.id]: plan.people.map(item => item.title), [lead.id]: plan.people.map(item => item.lead),
    [service.id]: plan.people.map(item => services.rows.get(item.service)) });
  const config = directoryConfig({ name, email, title: title.id, lead: lead.id, service: service.id, pole: services.pole }, t);
  const directory = await annuaires.create({ name: names.directory, table: made.id, config });
  return { table: made.id, name, rows: rowsOf(plan.people, ids), directory };
}

// La table des démarches, ses colonnes de contact (une par rôle : une personne, un service, un poste, un repli), son brouillon et sa relecture, puis la ligne
// du guide. Rend { guide, config } ou null quand la table n'a pas pu être créée (la raison est déjà dite).
async function writeGuide({ t, store, names, procedureTable, typeColumns }, services, people) {
  const cols = await procedureTable(names.procedures);
  if (!cols) return null;
  const add = (name, type, show) => store.addColumn(cols.table, name, type, show);
  const made = { ask: await add(DEMO_COLUMNS.ask, `Ref:${people.table}`, people.name),
    validate: await add(DEMO_COLUMNS.validate, `Ref:${services.table}`, services.name),
    problem: await add(DEMO_COLUMNS.problem, 'Text'), fallback: await add(DEMO_COLUMNS.fallback, `Ref:${people.table}`, people.name),
    draft: await add(DEMO_COLUMNS.draft, 'Bool'), verified: await add(DEMO_COLUMNS.verified, 'Date') };
  const base = readConfig(guideBase({ ...cols, ask: made.ask.id, validate: made.validate.id, problem: made.problem.id, fallback: made.fallback.id,
    draft: made.draft.id, verified: made.verified.id }, people.directory.row, t));
  const config = withBuiltins(base, await typeColumns(cols.table, base));
  return { guide: await store.create({ name: names.guide, table: cols.table, config }), config };
}

// Les démarches, une profondeur après l'autre (une mère est écrite avant ses filles) ; rend { procs (id du plan -> ligne) }.
async function writeProcedures({ t, store }, plan, made, rows) {
  const procs = new Map();
  for (const level of byDepth(plan.procedures)) {
    for (const proc of level) {
      procs.set(proc.id, await store.saveProcedure(made.guide, null, procedureRecord(proc, { config: made.config, rows: { ...rows, procs }, t })));
    }
  }
  return procs;
}

// Écrit la démonstration. `opts` : { t, port, store (GuideStore), names (js/guide/guide-demo.js `demoNames`), today (« aaaa-mm-jj »), procedureTable(nom) ->
// les colonnes de la table des démarches créée, ou null, typeColumns(table, config) -> { champ ou 'kind' : colonne créée } }. Rend { guide, directory,
// procedures } ou null quand la table des démarches n'a pas pu être créée.
export async function buildDemo(opts) {
  const plan = demoPlan(opts.t, opts.today);
  const services = await writeServices(opts, plan);
  const people = await writePeople(opts, plan, services);
  const made = await writeGuide(opts, services, people);
  if (!made) return null;
  const procs = await writeProcedures(opts, plan, made, { people: people.rows, services: services.rows });
  return { guide: made.guide, directory: people.directory, procedures: procs.size };
}
