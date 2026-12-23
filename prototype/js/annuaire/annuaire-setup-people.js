// L'onglet « Personnes » du réglage de l'annuaire (module Annuaire, demande du porteur du 25/11) : le nom de l'annuaire, la table des personnes et les colonnes
// que GFS y lit. Par défaut seulement le nom et l'adresse e-mail (le poste, la hiérarchie et le reste sont derrière l'option de l'onglet « Hiérarchie » et dans
// les champs) ; le nom complet est une seule colonne, et un volet qui se déplie propose de séparer le nom et le prénom, avec la raison : c'est la bonne gestion
// de la donnée (trier par nom, saluer par le prénom, éviter les doublons). `host` : voir js/annuaire/annuaire-setup.js.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { isPeopleTable } from './annuaire-schema.js';
import { CONFIG_VERSION, FIELD_SEPARATOR, NAME_ORDERS, keyPath, readConfig } from './annuaire-config.js';
import { chooser, formRow, switchButton } from './annuaire-setup-shared.js';
import { pickColumn, pickPath, personName } from './annuaire-setup-path.js';
import { createTableRow, createTableWindow } from './annuaire-setup-table.js';
import { nameOf } from './annuaire-model.js';
import { phoneRows, PHONE_ACTS } from './annuaire-setup-phone.js';
import { formatFor, isNameFormat } from './annuaire-name-format.js';

// Le nom du texte et l'aide de chaque colonne lue, et si elle est obligatoire.
const KEYS = Object.freeze({ name: ['an.set.name', true], first: ['an.set.first', true], email: ['an.set.email', false], phone: ['an.set.phone', false],
  title: ['an.set.title', false], lead: ['an.set.lead', false] }); // le poste et « responsable de sa structure » se choisissent depuis l'onglet « Hiérarchie »
// Le type d'une colonne que GFS propose de créer pour chacune (« Responsable de sa structure » : un oui/non).
const CREATES = Object.freeze({ lead: 'Bool' });

export function peopleTab(host) {
  const { t, draft, ui, editing } = host;
  const { name, table, config } = draft;
  const fixed = editing && Boolean(host.schema[table]); // une table qui a disparu du document se remplace
  const split = ui.split || Boolean(config.first);
  const need = { disabled: !table, title: table ? '' : t('an.set.needTable') };
  const nameInput = h('input', { type: 'text', class: 'an-set-input', value: name, disabled: editing, title: editing ? t('an.set.nameFixed') : null,
    autocomplete: 'off', 'aria-label': t('an.set.nameLabel'),
    placeholder: t('an.set.namePlaceholder'), dataset: { fk: 'set-name', input: 'name' } });
  const column = key => formRow(`${t(KEYS[key][0] === 'an.set.name' && split ? 'an.set.last' : KEYS[key][0])}${KEYS[key][1] ? ' *' : ''}`,
    chooser(t, `pc:${key}`, config[key], { act: 'pick-person', key }, need), t(key === 'name' && split ? 'an.set.lastHint' : `${KEYS[key][0]}Hint`));
  const phone = config.phone || ui.phone;
  return h('div', { class: 'an-tabpanel' },
    h('section', { class: 'an-sec' }, h('h3', null, t('an.set.annuaire')), formRow(`${t('an.set.nameLabel')} *`, nameInput),
      formRow(`${t('an.set.table')} *`, chooser(t, 'pt', table, { act: 'pick-table' }, { disabled: fixed, title: fixed ? t('an.set.tableFixed') : '' }),
        fixed ? '' : t('an.set.tableHint'))),
    h('section', { class: 'an-sec' }, h('h3', null, t('an.set.persons')), column('name'),
      split ? column('first') : null, ...(split ? orderRows(host) : []), splitDisclosure(host, split), column('email'),
      ...(phone ? [column('phone'), ...(config.phone ? phoneRows(host) : [])] : [h('div', { class: 'an-set-add' },
        h('button', { type: 'button', class: 'an-sug',
        'aria-disabled': table ? null : 'true', title: table ? null : t('an.set.needTable'), dataset: { act: 'add-phone', fk: 'add-phone' } },
        icon('plus'), t('an.set.phone')))])),
    h('section', { class: 'an-sec' }, h('h3', null, t('an.set.images')),
      formRow(t('an.set.avatar'), chooser(t, 'pc:avatar', config.avatar, { act: 'pick-image', key: 'avatar' }, need), t('an.set.avatarHint')),
      formRow(t('an.set.logo'), chooser(t, 'pc:logo', config.logo, { act: 'pick-image', key: 'logo' }, need), t('an.set.logoHint'))));
}

// « Séparer le nom et le prénom » : un bouton qui déplie la raison, et rend les deux colonnes. Fermé, le prénom est oublié.
function splitDisclosure(host, split) {
  const { t } = host;
  return h('div', { class: 'an-disclose' },
    h('button', { type: 'button', class: 'an-disclose-b', 'aria-expanded': String(split), dataset: { act: 'toggle-split', fk: 'toggle-split' } },
      icon(split ? 'chev-down' : 'chev-right'), t('an.set.split'), h('span', { class: 'an-disclose-tag' }, t('an.set.splitTag'))),
    split ? h('p', { class: 'an-set-why' }, icon('info'), t('an.set.splitWhy')) : null);
}

// Comment le nom s'écrit : l'ordre (« Prénom Nom », « Nom Prénom », « Nom, Prénom », ou « Sur mesure » : le format que la personne tape, 22/12), le nom de
// famille en capitales ou non, et l'aperçu que donne la personne d'exemple de la table (js/annuaire/annuaire-sample.js : la mieux remplie), sinon un nom
// fictif.
function orderRows(host) {
  const { t, draft } = host;
  const { config } = draft;
  const custom = config.order === 'custom';
  const seg = h('div', { class: 'an-seg', role: 'group', 'aria-label': t('an.set.order') },
    ...NAME_ORDERS.map(order => h('button', { type: 'button', class: 'an-seg-b',
      'aria-pressed': String(config.order === order), dataset: { act: 'order', order, fk: `order:${order}` } }, t(`an.set.order.${order}`))));
  const example = h('p', { class: 'an-set-example', 'aria-live': 'polite', dataset: { fk: 'name-example' } },
    t('an.set.orderExample', { name: previewOf(host) }));
  return [formRow(t('an.set.order'), seg, t('an.set.orderHint')), ...(custom ? [formatRow(host, example)] : []),
    formRow(t('an.set.upper'), switchButton({ on: config.upper && !custom, label: t('an.set.upper'), fk: 'upper-toggle', data: { act: 'upper-toggle' },
      disabled: custom, title: custom ? t('an.set.upperCustom') : '' }), t(custom ? 'an.set.upperCustom' : 'an.set.upperHint')),
    ...(custom ? [] : [example])]; // « Sur mesure » : l'aperçu est sous la case, là où l'on tape (la fenêtre défile, il resterait hors de vue)
}

// Le nom d'exemple, écrit comme l'annuaire l'écrira (celui de la personne d'exemple, sinon un nom fictif).
function previewOf(host) {
  const { config } = host.draft;
  return (config.first ? personName(host) : '') || nameOf('Camille', 'Durand', config.order, config.upper, config.nameFormat).name;
}

// La ligne où l'on tape le format : « Prénom » et « Nom » avec ses séparateurs ; la casse tapée est reprise (PRÉNOM-nom). Un format sans « Nom » ne se lit
// pas : la phrase du dessous le dit, l'annuaire garde l'ordre de départ et « Enregistrer » ramène ici (jamais un format qui ne fait rien en silence).
function formatRow(host, example) {
  const { t, draft } = host;
  const input = h('input', { type: 'text', class: 'an-set-input', value: draft.config.nameFormat || '', autocomplete: 'off', spellcheck: 'false', maxLength: 60,
    'aria-label': t('an.set.nameFormat'), placeholder: t('an.set.nameFormatPh'), dataset: { fk: 'name-format', input: 'name-format' } });
  const warn = h('span', { class: 'an-set-note is-warn', role: 'status', dataset: { fk: 'name-format-warn' } },
    isNameFormat(draft.config.nameFormat) ? '' : t('an.set.nameFormatBad'));
  return formRow(t('an.set.nameFormat'), h('div', { class: 'an-nf' }, input, example, warn), t('an.set.nameFormatHint'));
}

// Une frappe dans le format : le brouillon, l'aperçu et la phrase se mettent à jour sur place (le clavier reste dans la case).
export function nameFormatInput(host, input) {
  const { t, draft, body } = host;
  draft.config.nameFormat = input.value;
  const example = body.querySelector('[data-fk="name-example"]');
  const warn = body.querySelector('[data-fk="name-format-warn"]');
  if (example) example.textContent = t('an.set.orderExample', { name: previewOf(host) });
  if (warn) warn.textContent = isNameFormat(input.value) ? '' : t('an.set.nameFormatBad');
}

// Ce qui manque à l'onglet pour enregistrer : [le texte, le repère du clavier], ou null (la colonne du nom, celle du prénom quand il est séparé, le format du
// nom tapé qui ne se lit pas).
export function peopleProblem(config, ui) {
  if (!config.name) return ['an.set.errColumn', 'pc:name'];
  if ((ui.split || config.first) && !config.first) return ['an.set.errFirst', 'pc:first'];
  return config.first && config.order === 'custom' && !isNameFormat(config.nameFormat) ? ['an.set.errNameFormat', 'name-format'] : null;
}

// Les gestes de l'onglet : chacun reçoit l'hôte et les attributs `data-*` du bouton.
const ACTS = Object.freeze({
  'pick-table': host => void pickTable(host),
  'pick-person': (host, data) => void pickPerson(host, data.key),
  'pick-image': (host, data) => void pickImage(host, data.key),
  'add-phone': host => { host.ui.phone = true; host.repaint(); void pickPerson(host, 'phone'); },
  'toggle-split': host => {
    const { draft, ui } = host;
    const was = ui.split || Boolean(draft.config.first);
    if (was) draft.config.first = '';
    ui.split = !was;
    host.repaint();
  },
  order: (host, data) => {
    const { config } = host.draft;
    if (data.order === 'custom' && !config.nameFormat) config.nameFormat = formatFor(config.order, config.upper); // on part du nom d'avant, qu'on corrige
    config.order = data.order;
    host.repaint();
    if (data.order === 'custom') host.focus('name-format');
  },
  'upper-toggle': host => { host.draft.config.upper = !host.draft.config.upper; host.repaint(); },
  ...PHONE_ACTS,
});

// Rend true quand le geste est de cet onglet.
export function peopleAct(host, act, data) {
  const run = ACTS[act];
  if (run) run(host, data);
  return Boolean(run);
}

async function pickTable(host) {
  const { t, schema, draft } = host;
  for (;;) {
    const items = Object.keys(schema).filter(isPeopleTable).sort((a, b) => a.localeCompare(b)).map(name => ({ value: name, label: name, glyph: 'table',
      hint: t('an.set.columns', { n: schema[name].columns.length }) }));
    const chosen = await host.list({ title: t('an.set.pickTable'), text: t('an.set.pickTableText'), items: [createTableRow(host), ...items],
      current: draft.table,
      none: t('an.set.noTable') });
    if (chosen === null) return;
    if (chosen === 'new:') {
      const made = await createTableWindow(host);
      if (!made) continue;
      adoptTable(host, made.table, { name: made.name, email: made.email });
      host.focus('pc:name');
      return;
    }
    if (chosen !== draft.table) adoptTable(host, chosen, {});
    return;
  }
}

// La table des personnes d'un annuaire change : les colonnes se règlent de nouveau (celles que GFS vient de créer sont déjà prises : le nom et l'adresse).
function adoptTable(host, table, config) {
  const { draft } = host;
  draft.table = table;
  draft.config = { ...readConfig({}), v: CONFIG_VERSION, ...config };
  host.ui.split = false;
  host.ui.phone = false;
  host.ui.fresh = null;
  host.changed();
}

// Une colonne que GFS lit par un nom : le nom (obligatoire), le prénom, l'adresse, le téléphone, le poste. Les facultatives se vident par « Aucune » ; une
// colonne peut aussi se créer, avec l'accord de la personne (js/annuaire/annuaire-setup-path.js). Le nom, le prénom, l'adresse, le téléphone et le poste
// peuvent venir d'une table liée (retour du porteur, 25/11 : « le poste est une référence : je veux choisir une autre colonne de la table des postes ») : la
// liste suit les références comme celle d'un champ de la fiche ; « Responsable de sa structure » (un oui/non) reste une colonne de la personne.
async function pickPerson(host, key) {
  const { t, draft } = host;
  const [label, required] = KEYS[key];
  const options = { title: t(key === 'name' && (host.ui.split || draft.config.first) ? 'an.set.last' : label), text: t(`${label}Hint`),
    types: [{ type: CREATES[key] || 'Text', label: t(CREATES[key] === 'Bool' ? 'an.type.bool' : 'an.type.text') }], clear: !required };
  let chosen;
  if (key === 'lead') chosen = await pickColumn(host, { ...options, current: draft.config[key] });
  else {
    const path = await pickPath(host, { ...options, current: keyPath(draft.config[key]) });
    chosen = path === null ? null : path.join(FIELD_SEPARATOR);
  }
  if (chosen === null) return;
  draft.config[key] = chosen;
  if (key === 'phone' && !chosen) host.ui.phone = false;
  host.changed();
}

// La colonne de la photo (une colonne « Pièces jointes » de la personne) ou le chemin du logo (une colonne « Pièces jointes » de la personne, ou d'une table
// que ses références visent : « Structure › Direction › Logo »). Une colonne se crée au besoin ; « Aucune » les vide.
async function pickImage(host, key) {
  const { t, draft } = host;
  const options = { title: t(`an.set.${key}`), text: t(`an.set.${key}Hint`), types: [{ type: 'Attachments', label: t('an.type.file') }], clear: true,
    files: true };
  let chosen;
  if (key === 'avatar') chosen = await pickColumn(host, { ...options, current: draft.config.avatar });
  else {
    const path = await pickPath(host, { ...options, current: keyPath(draft.config.logo) });
    chosen = path === null ? null : path.join(FIELD_SEPARATOR);
  }
  if (chosen === null) return;
  draft.config[key] = chosen;
  host.changed();
}
