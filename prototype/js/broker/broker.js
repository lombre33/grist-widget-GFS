// Le courtier : exécute les appels d'une app (contrats 4.3) comme ses propres appels à Grist, après le filtre. Il ne retransmet aucun
// message : il lit l'appel, le contrôle, appelle Grist par sa propre connexion et rend sa propre réponse (contrats 1.1, point 3).
//
// `port` donne les trois interfaces de Grist sous leur forme brute : { doc, view, widget }. Les appels de lecture de lignes passent par les
// interfaces brutes et non par `grist.docApi` : celle-ci décode côté widget, et l'app décode déjà de son côté (un second décodage abîmerait
// les valeurs).

import { ERR, Refus, levelOf, checkBatch, readRefusal, visibleTables, cleanApplyOptions, batchTouchesTables, batchCreatesSection,
  batchSetsDisplay, realNameRefusal, tokenOptions } from './filter.js';
import { sliceOf, optionOf, checkKey, planSetOptions, planClear } from './options-slice.js';
import { touchesPublication, publicationOpens, protectedRefusal } from './publication.js';
import { touchesSharing, judgeSharing } from './sharing.js';
import { shareStartupReads } from './startup-reads.js';
import { tableResults, unreadTables, badTables, undoActions } from './table-names.js';

// `closeStartup()` met fin au partage des lectures de la structure du démarrage (js/broker/startup-reads.js).
export function createPort(grist) {
  const doc = grist.rpc.getStub('GristDocAPI@grist');
  const shared = shareStartupReads(doc);
  return {
    doc: shared.doc,
    view: grist.rpc.getStub('GristView'),
    widget: grist.rpc.getStub('WidgetAPI'),
    closeStartup: shared.close,
  };
}

function requireLevel(level, minimum, message) {
  if (levelOf(level) < levelOf(minimum)) {
    throw new Refus(ERR.ACCES, message || `Access not granted. Current access level ${level}`);
  }
}

// Le niveau minimal de chaque méthode : celui que Grist exige de GFS (contrats 4.3).
function minimumLevel(iface, meth) {
  if (iface === 'GristDocAPI') return meth === 'getDocName' ? 'read table' : 'full';
  if (iface === 'GristView') return 'read table';
  return 'none';
}

const fail = (code, message) => { throw new Refus(code, message); };
const guardWrite = env => { if (env.readonly) fail(ERR.LECTURE_SEULE, 'Document ouvert en lecture seule.'); };

// La correspondance numéro de ligne -> identifiant réel des tables, lue dans _grist_Tables (aucune ligne retirée).
async function tableMap(port) {
  const metaTable = await port.doc.fetchTable('_grist_Tables');
  const map = new Map();
  (metaTable.id || []).forEach((rowId, i) => map.set(rowId, metaTable.tableId[i]));
  return map;
}

// Les colonnes du document, numéro de colonne -> { id, table, type }, lues dans _grist_Tables_column (aucune ligne retirée) : le juge de la colonne d'aide
// d'une Référence vers l'annuaire (3.4, point 9) a besoin de savoir de quelle table et de quel type est la colonne que la formule nomme.
async function columnMap(port) {
  const tables = await tableMap(port);
  const meta = await port.doc.fetchTable('_grist_Tables_column');
  const map = new Map();
  (meta.id || []).forEach((rowId, i) => map.set(rowId, { id: meta.colId[i], table: tables.get(meta.parentId[i]), type: meta.type[i] }));
  return map;
}

// Défaire les tables que le lot a posées sous un nom refusé (js/broker/table-names.js) : d'un seul lot, sinon une par une. Une table qui ne se défait pas (déjà
// renommée plus loin dans le lot, par exemple) reste dans le document : l'app en reçoit un refus qui le dit, jamais l'erreur de Grist.
async function undoNames(env, bad) {
  const names = bad.map(entry => entry.real).join(', ');
  const left = [];
  try {
    await env.port.doc.applyUserActions(undoActions(bad), {});
  } catch (first) {
    console.warn('GFS : le retour arrière d\'une table mal nommée a échoué, GFS les reprend une par une', first);
    for (const entry of [...bad].reverse()) {
      try { await env.port.doc.applyUserActions(undoActions([entry]), {}); } catch (error) { left.push(entry.real); }
    }
  }
  if (left.length) fail(ERR.REFUSE,
    `Grist a donné à une table le nom ${names}, qui n'est pas permis à cette app, et GFS n'a pas pu défaire ${left.join(', ')} : la table reste dans le document.`);
  fail(ERR.REFUSE, `Grist a donné à une table le nom ${names}, qui n'est pas permis à cette app : la table est retirée ou retrouve son nom.`);
}

// Après un lot qui crée ou renomme une table : l'identifiant que Grist a vraiment donné à CHACUNE de ces tables, tel qu'il le rend (js/broker/table-names.js),
// est contrôlé (contrats 3.3, point 4). Une table créée qui n'est pas permise est retirée ; une table renommée vers un nom interdit retrouve son nom. Seules
// les tables que ce lot a posées sont jugées : une table que quelqu'un d'autre crée au même instant n'est pas la leur (audit du 15/12, défaut 3 ; faits
// vérifiés 321). Le contrôle ne s'éteint jamais : si Grist ne dit pas le nom ni le numéro de ligne d'une table du lot, le lot est jugé sur le document
// (`before`, lu avant le lot, et `after`), par numéro de ligne, avec un avertissement.
async function verifyNames(env, before, actions, result) {
  const results = tableResults(actions, result);
  const unread = unreadTables(results);
  const byRow = results.some(entry => !entry.real && entry.ref);
  const after = unread.length || byRow ? await tableMap(env.port) : null;
  if (unread.length) console.warn(`GFS : Grist n'a pas rendu l'identifiant de ${unread.length} table(s) du lot : GFS juge le lot sur le document.`);
  const bad = badTables(results, before, after, name => realNameRefusal(env.policy, name));
  if (bad.length) await undoNames(env, bad);
}

async function applyChecked(env, actions, options) {
  const watch = batchTouchesTables(actions);
  const before = watch ? await tableMap(env.port) : null;
  const result = await env.port.doc.applyUserActions(actions, cleanApplyOptions(options));
  if (watch) await verifyNames(env, before, actions, result);
  return result;
}

// Un lot qui ouvre une table ou une colonne à qui aura le lien d'un formulaire publié ne passe qu'avec l'accord de la personne (contrats 3.3, point 9), et
// jamais pour une table protégée. Sans moyen de le demander, il est refusé : le courtier ne laisse jamais publier en silence.
async function agreePublication(env, actions) {
  const opens = await publicationOpens(env.port, actions);
  if (!opens) return;
  const refusal = protectedRefusal(env.policy, opens);
  if (refusal) throw refusal;
  if (typeof env.authorize !== 'function') fail(ERR.REFUSE,
    'Ce lot publie un formulaire, ce qui demande l\'accord de la personne : cette session ne sait pas le demander.');
  if (!(await env.authorize(opens))) fail(ERR.ANNULE, 'La personne a refusé d\'ouvrir ce formulaire au public.');
}

// Une page qui prendrait le lien public d'une autre (contrats 11.9, point 4a ; choix du porteur du 11/11, « Au choix, non coché ») : la personne le dit dans
// une fenêtre de GFS, une par page, et « Refuser » est le défaut. Sans moyen de le demander, le lot est refusé.
async function agreeSharedLink(env, asks) {
  for (const shared of asks) {
    if (typeof env.authorize !== 'function') fail(ERR.REFUSE,
      'Ce lot donne à un formulaire le lien d\'un autre, ce qui demande l\'accord de la personne : cette session ne sait pas le demander.');
    if (!(await env.authorize({ tables: [], reads: [], sharedLink: shared }))) fail(ERR.ANNULE,
      'La personne a refusé que ce formulaire ait le même lien qu\'un autre.');
  }
}

// Les lots qui publient passent l'un après l'autre : le second est jugé sur un document où le premier est déjà posé, et deux demandes ne se superposent pas.
const lanes = new WeakMap();
function inLane(env, task) {
  const run = (lanes.get(env) || Promise.resolve()).then(task);
  lanes.set(env, run.catch(() => {}));
  return run;
}

// Un lot que Grist vient d'appliquer pour l'app : GFS l'apprend (`env.onApplied`, js/broker/created-files.js) sans que cela puisse faire échouer l'appel de
// l'app.
function applied(env, actions, result) {
  if (typeof env.onApplied !== 'function') return result;
  try {
    env.onApplied(actions, result);
  } catch (error) {
    console.warn('GFS : ce que GFS fait d\'un lot que l\'app vient d\'écrire a échoué', error);
  }
  return result;
}

// Une app que la personne ne voit pas (l'import en coulisse, js/broker/quiet-import.js) ne crée pas de table à son insu : GFS le lui demande dans une fenêtre.
// Les autres sessions n'ont pas `agreeTables` : rien ne change pour elles.
async function agreeTables(env, actions) {
  if (typeof env.agreeTables !== 'function') return;
  const names = actions.filter(action => Array.isArray(action) && action[0] === 'AddTable').map(action => action[1]);
  if (names.length && !(await env.agreeTables(names))) fail(ERR.ANNULE, 'La personne a refusé que cette app crée ces tables.');
}

async function applyActions(env, [actions, options]) {
  guardWrite(env);
  const ctx = {};
  if (Array.isArray(actions) && batchCreatesSection(actions)) ctx.tableRefs = await tableMap(env.port);
  if (Array.isArray(actions) && (env.policy.personneReference || env.policy.lieuReference) && !env.policy.formules &&
    batchSetsDisplay(actions)) ctx.columnRefs = await columnMap(env.port);
  const verdict = checkBatch(env.policy, actions, ctx);
  if (!verdict.ok) fail(ERR.REFUSE, `Action ${verdict.rank + 1} refusée : ${verdict.reason}`);
  await agreeTables(env, actions);
  const sharing = touchesSharing(actions);
  if (!sharing && !touchesPublication(actions)) return applied(env, actions, await applyChecked(env, actions, options));
  return inLane(env, async () => {
    if (sharing) await agreeSharedLink(env, await judgeSharing(env.port, actions));
    await agreePublication(env, actions);
    return applied(env, actions, await applyChecked(env, actions, options));
  });
}

function docHandlers(env) {
  const { policy, port } = env;
  return {
    getDocName: () => port.doc.getDocName(),
    listTables: async () => visibleTables(policy, await port.doc.listTables()),
    fetchTable: async ([tableId]) => {
      const why = typeof tableId === 'string' ? readRefusal(policy, tableId) : 'Un nom de table est attendu.';
      if (why) fail(ERR.REFUSE, why);
      return port.doc.fetchTable(tableId);
    },
    applyUserActions: args => applyActions(env, args),
    getAccessToken: async ([options]) => {
      if (!policy.jeton) fail(ERR.REFUSE, 'Le jeton d\'accès n\'est pas déclaré dans le manifeste (permissions.jeton).');
      return port.doc.getAccessToken(tokenOptions(policy, options));
    },
  };
}

function viewHandlers(env) {
  const { port, level } = env;
  const columns = options => {
    const wanted = options && options.includeColumns;
    if (wanted && wanted !== 'shown') {
      requireLevel(level, 'full', `Setting includeColumns to ${wanted} requires full access. Current access level is ${level}`);
    }
  };
  return {
    fetchSelectedTable: async ([options]) => { columns(options); return port.view.fetchSelectedTable(options || {}); },
    fetchSelectedRecord: async ([rowId, options]) => { columns(options); return port.view.fetchSelectedRecord(rowId, options || {}); },
    allowSelectBy: () => port.view.allowSelectBy(),
    setSelectedRows: ([rowIds]) => port.view.setSelectedRows(rowIds),
    setCursorPos: ([pos]) => port.view.setCursorPos(pos),
  };
}

// Écrire une clé, ou la retirer : Grist garde l'objet en JSON, une valeur indéfinie y disparaît.
const writeKey = (env, key, value) => env.port.widget.setOption(key, value);

// Écrire des clés `[[clé, valeur]]` : dans la vue quand GFS sait y écrire (view-options.js ; aucun « Enregistrer », contrats 7.3, point 4), sinon en brouillon,
// clé par clé (7.3, point 1). L'app est prévenue de ce qui s'est passé (`onSaved`) : une app qui rappelle « Enregistrer » le tait quand c'est fait.
async function writeKeys(env, changes) {
  if (!changes.length) return;
  const saved = Boolean(env.viewOptions) && await env.viewOptions.write(changes);
  if (!saved) for (const [key, value] of changes) await writeKey(env, key, value);
  if (env.onSaved) env.onSaved(saved);
}

function widgetHandlers(env) {
  const { port, declared } = env;
  return {
    getOptions: async () => sliceOf(await port.widget.getOptions(), declared),
    getOption: async ([key]) => optionOf(await port.widget.getOptions(), declared, key),
    setOption: async ([key, value]) => { guardWrite(env); checkKey(declared, key); await writeKeys(env, [[key, value]]); },
    setOptions: async ([incoming]) => {
      guardWrite(env);
      const plan = planSetOptions(declared, await port.widget.getOptions(), incoming);
      await writeKeys(env, [...plan.writes, ...plan.removes.map(key => [key, undefined])]);
      if (plan.ignored.length) console.warn(`GFS : setOptions ignore les clés non déclarées : ${plan.ignored.join(', ')}`);
    },
    clearOptions: async () => {
      guardWrite(env);
      await writeKeys(env, planClear(declared, await port.widget.getOptions()).map(key => [key, undefined]));
    },
  };
}

// `configure` n'est jamais relayé : GFS a déjà demandé son accès pour lui-même (contrats 4.3).
function sectionHandlers(env) {
  return {
    configure: async ([settings]) => { env.onConfigure(settings && typeof settings === 'object' ? settings : {}); },
    mappings: async () => null,
  };
}

export function makeCallHandler(env) {
  const handlers = {
    GristDocAPI: docHandlers(env),
    GristView: viewHandlers(env),
    WidgetAPI: widgetHandlers(env),
    CustomSectionAPI: sectionHandlers(env),
    CommandAPI: { run: () => fail(ERR.REFUSE, 'CommandAPI.run n\'est pas permis en v0.') },
  };
  return async ({ iface, meth, args }) => {
    const methods = Object.hasOwn(handlers, iface) ? handlers[iface] : null;
    if (!methods || !Object.hasOwn(methods, meth)) fail(ERR.INCONNU, `${iface}.${meth} est inconnu de GFS.`);
    requireLevel(env.level, minimumLevel(iface, meth));
    return methods[meth](args);
  };
}
