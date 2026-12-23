// Les gestes « poser » et « retirer » du panneau « Permissions » (étape 7, lot a ; contrats 11.5) : la question posée à la personne dans une fenêtre du widget
// (charte : jamais `confirm()`), le prix dit avant d'écrire (la première règle coûte l'import et la copie aux éditeurs, 11.4 point 6 ; la page de tout le monde
// se recharge, 11.5 point 3), puis l'écriture par `RightsWriter`.

import { tableLines, roleOf } from '../ui/ask-tables.js';

const KIND = { shared: 'shared', 'remove-level': 'remove', close: 'close', open: 'open', sharing: 'sharing', unsharing: 'unsharing', index: 'index' };

// La question du partage : d'abord ce qui change pour les personnes (le partage qui ferme la structure le dit en tête, à la place de « rien ne change pour les
// tables de données » : la règle vaut pour tout le document), puis les tables que le geste crée, chacune avec son rôle (js/ui/ask-tables.js). Le reste est
// replié : les protections posées, où retrouver les règles, les colonnes d'aide des tables de fichiers des apps et de celles qui leur sont liées (les
// événements d'un agenda), nommées. Un partage à qui il ne manque que les protections (`onlyHardening`) n'a rien d'autre à dire : elles sont alors en clair.
const protections = (t, plan) => [...(plan.filing ? [t('rights.ask.sharing.filing')] : []),
  ...(plan.hardening || []).map(kind => t(`rights.ask.sharing.harden.${kind}`))];
const sharingItems = (t, plan) => (plan.onlyHardening ? protections(t, plan)
  : [...(plan.closes ? [t('rights.ask.sharing.structure'), t('rights.ask.close.item2')] : []), t('rights.ask.sharing.item1'),
    ...(plan.closes ? [] : [t('rights.ask.sharing.item2')])]);
const listed = (t, key, tables, lines) => (tables && tables.length ? [{ text: t(key), tables: lines(tables) }] : []);
const sharingDetails = (t, plan, lines) => [...(plan.onlyHardening ? [] : protections(t, plan)), ...(plan.extends ? [] : [t('rights.ask.sharing.helpers')]),
  ...listed(t, 'rights.ask.sharing.apps', plan.appTables, lines), ...listed(t, 'rights.ask.sharing.linked', plan.linkedTables, lines),
  t('rights.ask.sharing.rules'), ...(plan.closes ? [t('rights.ask.sharing.reopen')] : [])];

// La question de l'index des noms (js/rights/index-control.js) : les tables de fichiers qui en ont un, une par ligne ; ce que Grist y ajoute est replié. Une
// table laissée de côté se dit sans déplier.
const indexItems = (t, plan) => (plan.skipped && plan.skipped.length ? [t('rights.ask.index.skipped', { tables: plan.skipped.join(', ') })] : []);
const indexDetails = (t, plan) => [t('rights.ask.index.item2'), ...(plan.rules ? [t('rights.ask.index.item3')] : []), t('rights.ask.index.item4')];

// Les tables de la question et leur annonce : celles que le partage crée, celles à qui l'index donne une table de plus.
function askedTables(t, kind, plan, lines) {
  const tables = { sharing: plan.creates, index: plan.tables }[kind] || [];
  if (!tables.length) return { tables: [], tablesLead: '' };
  return { tables: lines(tables), tablesLead: t(kind === 'index' ? 'rights.ask.index.item1' : 'ask.tables.lead', { n: tables.length }) };
}

const DETAILS = { sharing: sharingDetails, index: indexDetails };

// Les textes de la question pour `kind`, d'après son plan (le plan dit si c'est la première règle du document) ; `role(table)` : le rôle d'une table d'app.
export function askOptions(t, kind, plan, role = () => '') {
  const key = KIND[kind];
  const lines = tables => tableLines(t, tables.map(name => ({ name, role: roleOf(t, name) || role(name) })));
  const items = [];
  if (kind === 'close') items.push(t('rights.ask.close.item1'), t('rights.ask.close.item2'));
  if (kind === 'sharing') items.push(...sharingItems(t, plan));
  if (kind === 'index') items.push(...indexItems(t, plan));
  if (plan.firstRule) items.push(t('rights.ask.firstRule'));
  // Un partage déjà là, à qui il ne manque que les protections de l'audit (js/sharing/hardening.js) : la question le dit, sans parler d'un fichier qui ne se
  // partage pas.
  const word = kind === 'sharing' && plan.extends ? `${key}.${plan.onlyHardening ? 'harden' : 'extend'}` : key;
  // L'index ne recharge la page que s'il recopie des règles ; les autres gestes écrivent toujours des règles.
  const note = kind === 'index' ? (plan.rules ? t('rights.ask.index.reload') : '') : t('rights.ask.reload');
  const details = DETAILS[kind] ? DETAILS[kind](t, plan, lines) : [];
  return { title: t(`rights.ask.${word}.title`), message: t(`rights.ask.${word}.message`), items, note, ...askedTables(t, kind, plan, lines),
    details: details.length ? { label: t('ask.details'), text: details } : null,
    confirmLabel: t(`rights.ask.${word}.confirm`), cancelLabel: t('rights.ask.cancel'), safeFirst: true };
}

// Pose le geste `kind` : question, écriture, et compte rendu si Grist ou le plan refuse. Rend true quand Grist a accepté (la page va se recharger).
// `ask(options)` ouvre la fenêtre (js/ui/ask-window.js).
export async function runAction({ kind, plans, t, ask, writer, resume }) {
  const plan = plans && plans[kind];
  if (!plan || !plan.ok) return false;
  if (!(await ask(askOptions(t, kind, plan, writer.tableRole)))) return false;
  const result = await writer.apply(kind, resume);
  if (result.ok) return true;
  const failed = kind === 'index' ? 'rights.ask.index.failed' : 'rights.ask.failed';
  const message = result.message ? t(`${failed}.message`, { message: result.message }) : t(`${failed}.stale`);
  await ask({ title: t(`${failed}.title`), message, confirmLabel: t('rights.ask.ok') });
  return false;
}

// Écrit des actions dans le document, sauf si l'écriture est bloquée (`options.writeBlock()` dit pourquoi) ; rend { ok } ou { ok: false, message } (la raison
// de Grist, coupée à 300 signes).
export async function writeActions(options, actions) {
  const blocked = options.writeBlock();
  if (blocked) return { ok: false, message: blocked };
  try { await options.port.doc.applyUserActions(actions); return { ok: true }; }
    catch (error) { return { ok: false, message: String((error && error.message) || error).slice(0, 300) }; }
}
