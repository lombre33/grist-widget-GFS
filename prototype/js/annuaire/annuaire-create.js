// « Nouvel annuaire » (23/12, changement 11 de l'audit de l'interface : le parcours du guide pour les trois ; contrats 6.4, point 61) : une fenêtre courte. Le
// nom ; où sont les personnes (une table du document, dont GFS reconnaît les colonnes, ou une table neuve) ; ce qui s'ajoute au document ; « Créer
// l'annuaire ». Le poste, la hiérarchie, les champs, l'apparence se règlent ensuite, dans le réglage complet (js/annuaire/annuaire-setup.js), que « Réglage
// avancé… » ouvre aussi tout de suite avec ce qui est déjà choisi.

import { h } from '../ui/dom.js';
import { tablesPlan } from '../ui/ask-tables.js';
import { pickFrom } from '../ui/pick-window.js';
import { ANNUAIRES_TABLE } from '../files/annuaire-files.js';
import { PEOPLE_COLUMNS, readConfig } from './annuaire-config.js';
import { isPeopleTable } from './annuaire-schema.js';
import { AnnuaireSetup } from './annuaire-setup.js';
import { GLYPHS, chooser, formRow, typeLabel } from './annuaire-setup-shared.js';
import { suggestedName } from './annuaire-setup-table.js';
import { NameTaken, TableDeclined } from './annuaire-store.js';
import { createWindow, freeName } from './create-window.js';
import { guessColumns, guessTable } from './annuaire-guess.js';
import { maker } from './annuaire-make.js';

const NEW_TABLE = 'new:'; // aucune table de Grist ne porte ce nom

// La fenêtre courte. x : { container, inertTargets(), t, schema, writeBlock(), taken: [noms pris], table (proposée d'avance, facultatif), make(ce qu'il faut
// écrire) -> Promise de l'annuaire }. Rend { name, made }, { advanced: true, start: { name, table, config } }, ou null.
export async function annuaireWizard(x) {
  const { t, schema, container, inertTargets } = x;
  const fresh = suggestedName(schema);
  const state = { table: '', columns: {} };
  const take = table => {
    state.table = table;
    state.columns = table ? guessColumns(schema[table].columns) : {};
  };
  take(x.table && schema[x.table] ? x.table : guessTable(schema));
  const list = opts => pickFrom({ container, inertTargets, t, ...opts });

  const pickTable = async win => {
    const items = Object.keys(schema).filter(isPeopleTable).sort((a, b) => a.localeCompare(b)).map(name => ({ value: name, label: name, glyph: 'table',
      hint: t('an.set.columns', { n: schema[name].columns.length }) }));
    const chosen = await list({ title: t('an.wiz.people'), none: t('an.set.noTable'), current: state.table || NEW_TABLE,
      items: [{ value: NEW_TABLE, label: t('an.wiz.fresh'), glyph: 'plus', hint: t('an.wiz.freshHint', { table: fresh }), pinned: true }, ...items] });
    if (chosen === null) return;
    take(chosen === NEW_TABLE ? '' : chosen);
    win.repaint();
  };
  const pickName = async win => {
    const items = schema[state.table].columns.map(col => ({ value: col.id, label: col.id, glyph: GLYPHS[col.genre] || 'text',
      hint: typeLabel(col, state.table, t) }));
    const chosen = await list({ title: t('an.wiz.nameColumn'), none: t('an.wiz.noColumn'), items, current: state.columns.name });
    if (chosen !== null) { state.columns = { ...state.columns, name: chosen }; win.repaint(); }
  };

  // Ce qui sera lu dans une table du document : la colonne du nom se demande quand GFS ne la reconnaît pas ; les autres se montrent.
  const read = () => {
    const { name, first, email, phone } = state.columns;
    const shown = [first, name, email, phone].filter(Boolean).join(', ');
    const known = Boolean(guessColumns(schema[state.table].columns).name);
    return [known ? null : formRow(`${t('an.wiz.nameColumn')} *`, chooser(t, 'wz-column', name, { act: 'column' }), t('an.wiz.nameColumnHint')),
      known ? formRow(t('an.wiz.read'), h('span', { class: 'an-set-text' }, shown), t('an.wiz.readHint')) : null];
  };
  const plan = () => {
    const tables = [...(state.table ? [] : [{ name: fresh, role: t('an.wiz.role') }]), ...(schema[ANNUAIRES_TABLE] ? [] : [ANNUAIRES_TABLE])];
    if (!tables.length) return h('p', { class: 'an-set-hint' }, t('an.wiz.nothing', { table: state.table }));
    return tablesPlan(t, { tables, note: t(state.table ? 'an.wiz.keeps' : 'an.wiz.empty', { table: state.table }),
      details: state.table ? [] : [t('an.tbl.columns', { columns: PEOPLE_COLUMNS.map(col => col.id).join(', ') }), t('an.tbl.later')] });
  };

  const out = await createWindow({ container, inertTargets, t, cls: 'an-wiz', title: t('an.set.titleNew'), create: t('an.wiz.create'),
    advancedHint: t('an.wiz.advancedHint'), writeBlock: x.writeBlock,
    name: { label: t('an.set.nameLabel'), value: freeName(t('an.wiz.defaultName'), x.taken), names: x.taken, empty: t('an.set.errName'),
      taken: t('an.set.errTaken') },
    rows: () => [formRow(t('an.wiz.people'), chooser(t, 'wz-table', state.table || t('an.wiz.fresh'), { act: 'table' }),
      state.table ? '' : t('an.wiz.freshHint', { table: fresh })), ...(state.table ? read() : []), plan()],
    acts: { table: pickTable, column: pickName }, mark: () => JSON.stringify([state.table, state.columns.name || '']),
    problem: () => (state.table && !state.columns.name ? t('an.set.errColumn') : ''),
    submit: name => x.make({ name, table: state.table, fresh: state.table ? null : { name: fresh, columns: PEOPLE_COLUMNS },
      config: made => readConfig(state.table ? state.columns : { name: made[0].id, email: made[1].id }) }),
    failed: error => t('an.wiz.failed', { reason: String(error && error.message ? error.message : error) }) });
  if (!out || !out.advanced) return out;
  return { advanced: true, start: { name: out.name, table: state.table, config: readConfig(state.columns), typed: out.typed } };
}

// Crée un annuaire : la fenêtre courte, ou le réglage complet quand la personne le demande. Rend { annuaire } ou { reason } : annule (elle a renoncé),
// existe (le nom est pris), inconnue. x : ce que reçoit `annuaireWizard`, plus { store, setup (les outils du réglage complet), notice(texte) }.
export async function createDirectory(x) {
  const { t, store, taken, notice } = x;
  const make = maker({ store, words: { taken: t('an.set.errTaken'), kept: (table, reason) => t('an.wiz.kept', { table, reason }) } });
  const short = await annuaireWizard({ ...x, make });
  if (!short) return { reason: 'annule' };
  if (!short.advanced) return { annuaire: short.made };
  const made = await new AnnuaireSetup({ ...x.setup, annuaire: null, start: short.start, taken }).run();
  if (!made) return { reason: 'annule' };
  try {
    return { annuaire: await store.create(made) };
  } catch (error) {
    if (error instanceof TableDeclined) { notice(t('an.declined')); return { reason: 'annule' }; }
    if (error instanceof NameTaken) { notice(t('an.set.errTaken')); return { reason: 'existe' }; }
    console.error('GFS : création de l\'annuaire impossible', error);
    notice(t('an.saveFailed', { reason: String(error && error.message) }));
    return { reason: 'inconnue' };
  }
}
