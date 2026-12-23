// « Nouveau répertoire » (23/12, changement 11 de l'audit de l'interface : le parcours du guide pour les trois ; contrats 6.4, point 61) : une fenêtre courte à
// la place des deux étapes d'avant. Le nom ; d'où l'on part (fiches vides, actions, outils) ; ce qui s'ajoute au document ; « Créer le répertoire ». Les
// champs de la fiche et l'aperçu en direct sont derrière « Réglage avancé… » (js/annuaire/repertoire-window.js), qui revient ici avec ce qui a été changé.
// Des personnes, des lieux ou des démarches ont déjà leur fenêtre : ces trois choix l'ouvrent.
//
// x : ce que reçoit js/annuaire/repertoire-window.js, plus { names: [les noms pris], definitions (vrai : `GFS_Directories` est déjà là),
//   start: { model, draft } (ce que le réglage avancé a rendu ; facultatif) }
// Rend { name, made } (créé), { advanced: true, model, draft, typed }, { kind } (un choix qui se règle ailleurs) ou null.

import { tablesPlan } from '../ui/ask-tables.js';
import { pickFrom } from '../ui/pick-window.js';
import { ANNUAIRES_TABLE } from '../files/annuaire-files.js';
import { chooser, formRow } from './annuaire-setup-shared.js';
import { createWindow, freeName } from './create-window.js';
import { MODEL_IDS, columnsOf, draftOf, modelName, problemOf } from './repertoire-spec.js';

// Ce qui se crée dans une autre fenêtre : la valeur du choix, son icône.
const ELSEWHERE = Object.freeze([['people', 'users'], ['places', 'building'], ['guide', 'guide']]);

export async function repertoireWizard(x) {
  const { t, container, inertTargets, start = {} } = x;
  const lang = t('rp.lang') === 'en' ? 'en' : 'fr';
  const state = { model: start.model || 'blank', fields: start.draft ? start.draft.fields : null };
  const draftNamed = name => (state.fields ? { name, fields: state.fields } : draftOf(state.model, name, lang));
  const proposed = () => freeName(modelName(state.model, lang), x.names);

  const pickModel = async win => {
    const items = [...MODEL_IDS.map(id => ({ value: id, label: t(`rp.model.${id}`), glyph: 'cards', hint: t(`rp.model.${id}Sub`) })),
      ...ELSEWHERE.map(([id, glyph]) => ({ value: `kind:${id}`, label: t(`rp.kind.${id}`), glyph, hint: t(`rp.kind.${id}Sub`) }))];
    const chosen = await pickFrom({ container, inertTargets, t, title: t('rp.model.q'), none: t('rp.model.none'), items, current: state.model });
    if (chosen === null) return;
    if (chosen.startsWith('kind:')) { win.leave({ kind: chosen.slice('kind:'.length) }); return; }
    if (chosen !== state.model) Object.assign(state, { model: chosen, fields: null });
    win.suggest(proposed());
    win.repaint();
  };

  // Les tables, une par puce ; les colonnes de la fiche sous « Détails ».
  const plan = name => {
    const draft = draftNamed(name);
    return tablesPlan(t, { tables: [{ name: x.tableName(draft), role: t('rp.new.role') }, ...(x.definitions ? [] : [ANNUAIRES_TABLE])],
      note: t('rp.new.note'), details: [t('rp.new.columns', { columns: columnsOf(draft).map(col => col.label).join(', ') })] });
  };

  const out = await createWindow({ container, inertTargets, t, cls: 'rp-wiz', title: t('rp.title'), create: t('rp.create'),
    advancedHint: t('rp.new.advancedHint'),
    name: { label: t('rp.name'), value: start.draft ? start.draft.name : proposed(), names: x.names, empty: t('rp.err.name'), taken: t('rp.err.taken') },
    rows: win => [formRow(t('rp.model.q'), chooser(t, 'wz-model', t(`rp.model.${state.model}`), { act: 'model' }),
      t(state.fields ? 'rp.new.changed' : `rp.model.${state.model}Sub`)), plan(win.name)],
    acts: { model: pickModel }, mark: () => JSON.stringify([state.model, state.fields]), touched: Boolean(start.draft),
    problem: () => { const problem = state.fields ? problemOf(draftNamed('x')) : ''; return problem ? t(problem) : ''; },
    submit: name => x.make(draftNamed(name)),
    failed: error => t('rp.failed', { reason: String(error && error.message ? error.message : error) }) });
  if (!out || !out.advanced) return out;
  return { advanced: true, model: state.model, typed: out.typed, draft: draftNamed(out.name || proposed()) };
}
