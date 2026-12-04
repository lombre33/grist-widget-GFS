// Les gestes « poser » et « retirer » du panneau « Permissions » (étape 7, lot a ; contrats 11.5) : la question posée à la personne dans une fenêtre du widget
// (charte : jamais `confirm()`), le prix dit avant d'écrire (la première règle coûte l'import et la copie aux éditeurs, 11.4 point 6 ; la page de tout le monde
// se recharge, 11.5 point 3), puis l'écriture par `RightsWriter`.

const KIND = { shared: 'shared', 'remove-level': 'remove', close: 'close', open: 'open', sharing: 'sharing', unsharing: 'unsharing', index: 'index' };

// Ce que dit la question de l'index des noms (js/rights/index-control.js) : les tables qui en ont un, ce que Grist y ajoute et ce qui ne bouge pas.
const indexItems = (t, plan) => [t('rights.ask.index.item1', { tables: plan.tables.join(', ') }), t('rights.ask.index.item2'),
  ...(plan.rules ? [t('rights.ask.index.item3')] : []), t('rights.ask.index.item4'),
  ...(plan.skipped && plan.skipped.length ? [t('rights.ask.index.skipped', { tables: plan.skipped.join(', ') })] : [])];

// Ce que dit la question du partage, dans l'ordre. Le partage qui ferme la structure dit son prix en tête de liste, à la place de « rien ne change pour les
// tables de données » : la règle vaut pour tout le document, et dans la fenêtre de 700 × 400 la liste défile (le titre et les boutons restent) : ce qui coûte
// quelque chose se lit sans défiler. Les tables de fichiers des apps, puis celles qui leur sont liées (les événements d'un agenda), sont nommées.
const listed = (t, key, tables) => (tables && tables.length ? [t(key, { tables: tables.join(', ') })] : []);
const sharingItems = (t, plan) => [...(plan.closes ? [t('rights.ask.sharing.structure'), t('rights.ask.close.item2')] : []), t('rights.ask.sharing.item1'),
  ...listed(t, 'rights.ask.sharing.apps', plan.appTables), ...listed(t, 'rights.ask.sharing.linked', plan.linkedTables),
  ...(plan.closes ? [] : [t('rights.ask.sharing.item2')]), ...(plan.filing ? [t('rights.ask.sharing.filing')] : []),
  ...(plan.hardening || []).map(kind => t(`rights.ask.sharing.harden.${kind}`))];

// Les textes de la question pour `kind`, d'après son plan (le plan dit si c'est la première règle du document).
export function askOptions(t, kind, plan) {
  const key = KIND[kind];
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
  return { title: t(`rights.ask.${word}.title`), message: t(`rights.ask.${word}.message`), items, note,
    confirmLabel: t(`rights.ask.${word}.confirm`), cancelLabel: t('rights.ask.cancel'), safeFirst: true };
}

// Pose le geste `kind` : question, écriture, et compte rendu si Grist ou le plan refuse. Rend true quand Grist a accepté (la page va se recharger).
// `ask(options)` ouvre la fenêtre (js/ui/ask-window.js).
export async function runAction({ kind, plans, t, ask, writer, resume }) {
  const plan = plans && plans[kind];
  if (!plan || !plan.ok) return false;
  if (!(await ask(askOptions(t, kind, plan)))) return false;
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
