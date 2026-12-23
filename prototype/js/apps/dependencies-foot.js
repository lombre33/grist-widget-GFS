// Le pied de la fenêtre « Dépendances » (demande du porteur, 18/11 : « le plus d'options possible » et « audit de sécurité ») : la phrase du relevé, « Tout en
// copie figée » (le réglage des réseaux fermés : chaque fonction qui le peut passe en copie de GFS, après une question ; quand elles y sont toutes, le bouton
// propose le retour au CDN), « Exporter le rapport » (le rapport de GFS ou l'inventaire CycloneDX, js/apps/dependencies-export.js) et « Fermer ». Un bouton
// grisé garde son texte et dit pourquoi dans la phrase du pied, un instant ; rien ne s'écrit sans un geste de la personne.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { openPanel } from '../ui/menu.js';
import { planFor, planSize } from './dependencies-source.js';
import { ageText, formatDate } from './dependencies-model.js';
import { FORMATS, reportName, reportText } from './dependencies-export.js';

const FLASH_MS = 2600;
const UNDO_MS = 6000;
const ON_LIBS = new Set(['libs', 'lib', 'own']);

// Le choix du bouton « Tout… » : la copie figée, sauf quand chaque fonction qui peut l'avoir l'a déjà (le bouton propose alors le retour au CDN).
export function allTarget(units) {
  const open = [...units.values()].filter(unit => unit.why === null && unit.canCopy);
  return open.length && open.every(unit => unit.mode === 'vendorise') ? 'cdn' : 'vendorise';
}

// Le panneau de l'export : un bouton par format, avec ce qu'il contient.
function exportPanel(t, pick) {
  const buttons = FORMATS.map(format => h('button', { type: 'button', class: 'dp-export-btn', dataset: { fk: `dep-export-${format}` },
    on: { click: () => pick(format) } },
    h('strong', null, t(`dep.export.${format}`)), h('span', { class: 'dp-sub' }, t(`dep.export.${format}.hint`))));
  const content = h('div', { class: 'dp-export' }, ...buttons);
  content.addEventListener('keydown', event => {
    const at = buttons.indexOf(content.ownerDocument.activeElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      buttons[(at + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) % buttons.length].focus();
    }
  });
  return { content, first: buttons[0] };
}

// La phrase du pied : une seule date dans toute la fenêtre (planche SE-1, 23/12), la plus ancienne des deux lectures (le relevé des versions et des avis, le
// contrôle des règles) : tout a été relu ce jour-là ou depuis. Son âge suit ; l'info-bulle dit les deux dates. Une lecture qui manque se dit à la place.
function noteFor({ t, locale, now }, view, { surveyed, controle }) {
  if (view === 'access') return { text: t('secw.acc.note') };
  if (view === 'audit') return { text: t('secw.aud.foot') };
  if (ON_LIBS.has(view) && !surveyed) return { text: t('dep.foot.none') };
  if (!ON_LIBS.has(view) && !controle) return { text: t('secw.foot.nocheck') };
  const day = iso => (iso ? formatDate(iso, locale) : '—');
  const oldest = [surveyed, controle].filter(Boolean).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  return { text: t('secw.foot.check', { date: day(oldest), age: ageText(t, oldest, now()) }),
    title: t('secw.foot.check.tip', { survey: day(surveyed), check: day(controle) }) };
}

// La phrase du pied : la date du relevé ou du contrôle, avec une horloge ; un mot passager (un geste fait, une raison) la remplace un instant, sans horloge,
// avec au besoin un bouton (`extra` : { label, run }, « Annuler »). Rend { node, rest({ text, title } de la vue, nouvelle vue ?), flash(texte, extra) }.
function footNote() {
  let base = { text: '', title: '' };
  let dated = true; // l'horloge ne va qu'avec une date
  let timer = null;
  let action = null; // « Annuler », tant que le mot passager est là
  const clock = icon('clock');
  const noteText = h('span');
  const undo = h('button', { type: 'button', class: 'sc-undo', hidden: true, dataset: { fk: 'sc-undo' } });
  const node = h('p', { class: 'mod-note', role: 'status' }, clock, noteText, undo);
  const say = ({ text, title = '' }, clocked) => { noteText.textContent = text; noteText.title = title; clock.classList.toggle('is-off', !clocked); };
  const quiet = () => { clearTimeout(timer); timer = null; action = null; undo.hidden = true; say(base, dated); };
  const flash = (text, extra = null) => {
    say({ text }, false);
    clearTimeout(timer);
    action = extra;
    undo.hidden = !extra;
    if (extra) undo.textContent = extra.label;
    timer = setTimeout(quiet, extra ? UNDO_MS : FLASH_MS);
  };
  undo.addEventListener('click', () => { const next = action; quiet(); if (next) next.run(); });
  // Une autre vue efface le mot passager ; la même le garde (un choix redessine la fenêtre sans changer de vue).
  const rest = (words, moved, clocked = true) => { base = words; dated = clocked; if (moved) quiet(); else if (!timer) say(base, dated); };
  return { node, rest, flash };
}

// « Accès d'une personne » : l'écran des partages qui dit ce qu'une personne peut ouvrir. Grisé, avec sa raison, quand il ne peut pas s'ouvrir. Null sans lui.
function personButton(opts, flash, onPerson) {
  if (!opts.person) return null;
  const why = opts.person().why;
  return h('button', { type: 'button', class: 'btn', hidden: true, dataset: { fk: 'sc-person' }, 'aria-disabled': why === null ? null : 'true',
    title: why === null ? opts.t('secw.acc.person.tip') : why, on: { click: () => (why === null ? onPerson() : flash(why)) } },
  icon('users'), opts.t('secw.acc.person'));
}

// opts : ceux de `openDependencies` ; `state.rows` : les lignes en cours ; `refresh()` : relit les lignes ; `close()`.
// Rend { node, update(), setView(vue), flash(texte, action) } : `update` remet le bouton « Tout… » d'après les apps, `setView` la phrase et les boutons de la
// vue.
export function buildFoot({ opts, state, refresh, close, onPerson }) {
  const { t } = opts;
  const note = footNote();
  const { flash } = note;
  const all = h('button', { type: 'button', class: 'btn', dataset: { fk: 'dep-all' } });
  const exporter = h('button', { type: 'button', class: 'btn', 'aria-haspopup': 'dialog', 'aria-expanded': 'false', title: t('dep.export.tip'),
    dataset: { fk: 'dep-export' } }, icon('download'), t('dep.export'));
  const person = personButton(opts, flash, onPerson);
  let panel = null;
  let shown = null; // la vue dont la phrase est à l'écran

  // « Tout en copie figée » : ce qui change est dit dans la question (les apps et leurs fonctions), puis une écriture par app.
  all.addEventListener('click', async () => {
    const why = opts.blocked();
    if (why !== null) { flash(why); return; }
    const units = opts.units();
    const mode = allTarget(units);
    const key = mode === 'cdn' ? 'cdn' : 'copy';
    const plan = planFor(units.values(), mode);
    if (!plan.length) { flash(t([...units.values()].some(unit => unit.why === null) ? `dep.all.none.${key}` : 'dep.all.nofn')); return; }
    const yes = await opts.ask({ title: t(`dep.all.title.${key}`), message: t(`dep.all.text.${key}`, { n: planSize(plan) }),
      items: plan.map(entry => `${entry.appName} : ${entry.names.join(', ')}`), confirmLabel: t(`dep.all.confirm.${key}`), cancelLabel: t('dep.all.cancel'),
        safeFirst: true });
    if (!yes) return;
    const pending = opts.apply(plan, mode);
    refresh();
    await pending;
    refresh();
    flash(t(`dep.all.done.${key}`, { n: planSize(plan) }));
  });

  // « Exporter le rapport » : un panneau à deux formats ; le fichier se fabrique ici et s'offre au téléchargement.
  const save = format => {
    const generated = opts.now().toISOString();
    const name = reportName(format, generated);
    try {
      opts.save(name, reportText(format, { rows: state.rows, carried: state.carried, surveyed: opts.surveyed, generated, serial: opts.uuid() }));
      flash(t('dep.export.done', { name }));
    } catch (error) {
      console.warn('GFS : le rapport des dépendances ne s’enregistre pas', error);
      flash(t('dep.export.failed'));
    }
  };
  exporter.addEventListener('click', () => {
    if (panel) { panel.close(); return; }
    const { content, first } = exportPanel(t, format => { panel.close(); exporter.focus({ preventScroll: true }); save(format); });
    panel = openPanel(exporter, content, { host: opts.container, side: 'above', align: 'right', label: t('dep.export.label'),
      onClose: () => { panel = null; } });
    first.focus({ preventScroll: true });
  });

  const update = () => {
    const key = allTarget(opts.units()) === 'cdn' ? 'cdn' : 'copy';
    all.replaceChildren(icon(key === 'cdn' ? 'globe' : 'shield'), t(`dep.all.${key}`));
    all.title = t(`dep.all.tip.${key}`);
    if (opts.blocked() !== null) all.setAttribute('aria-disabled', 'true'); else all.removeAttribute('aria-disabled');
  };
  const node = h('footer', { class: 'mod-foot' }, note.node, all, person, exporter, h('button',
    { type: 'button', class: 'btn', dataset: { fk: 'dep-close' }, on: { click: close } },
    t('dep.close')));
  // « Tout en copie figée » n'a de sens que sur la liste des bibliothèques ; « Accès d'une personne » que sur « Accès », où rien ne s'exporte.
  const setView = view => {
    const controle = state.security && state.security.controle;
    note.rest(noteFor(opts, view, { surveyed: opts.surveyed, controle }), view !== shown,
      view !== 'access' && view !== 'audit');
    shown = view;
    all.hidden = view !== 'libs';
    exporter.hidden = view === 'access' || view === 'audit';
    if (person) person.hidden = view !== 'access';
  };
  return { node, update, setView, flash };
}
