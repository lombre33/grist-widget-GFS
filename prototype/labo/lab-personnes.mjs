// Le décor commun des essais de « Accès d'une personne » (22/12) dans un VRAI Grist (`GRIST_MULTI=1 bash vrai-serveur.sh`) : sept comptes, un document avec le partage
// activé, un groupe « Equipe », deux espaces, des lignes de partage, un fichier donné, un dossier de « Moi » (labo/run-acces-personne-lecture.mjs,
// labo/run-acces-personne-ecriture.mjs). `controlFor` : le vrai `ManageControl` sous le compte de `who`, sur l'API REST.
import { say, check } from './lab-common.mjs';
import { login, newDocument, share, applyAs, rowsOf, columnar } from './lab-multi.mjs';
import { planSharing, targetsOf, SHARES_TABLE, SPACES_TABLE, PLACE_TABLE, GROUPS_TABLE, shareRecord, spaceTarget, groupRecord } from '../js/sharing/sharing-model.js';
import { filesColumns } from '../js/files/gfs-files.js';
import { createI18n } from '../js/i18n/i18n.js';
import { ManageControl } from '../js/sharing/manage-control.js';

export const FILES = 'Essai_Fichiers';
export const FILING = 'GFS_Filing';
export const mail = name => `${name}@example.com`;
export const names = ['owner', 'co', 'doc', 'esp', 'ed', 'cam', 'lea'];

// Le document : `title` dit l'essai. Rend { P (une session par compte), docId, ok, into, add, f1, f2, f3, target, lines }.
export async function buildDecor(title) {
  const P = Object.fromEntries(await Promise.all(names.map(async name => [name, await login(mail(name))])));
  const docId = await newDocument(P.owner, `${title} ${new Date().toISOString()}`);
  const ok = answer => answer.status === 200;
  const into = (who, actions) => applyAs(P[who], docId, actions);
  check('le document est créé', typeof docId === 'string' && docId.length > 10, docId);
  check('les accès Grist sont donnés', ok(await share(P.owner, docId, { [mail('co')]: 'owners', [mail('doc')]: 'editors', [mail('esp')]: 'editors', [mail('ed')]: 'editors',
    [mail('cam')]: 'editors', [mail('lea')]: 'viewers' })));

  await into('owner', [['AddTable', FILES, [{ id: 'Name', type: 'Text' }]]]);
  const existing = async () => {
    const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables', '_grist_Tables_column'].map(name => rowsOf(P.owner, docId, name)));
    return { resources, rules, tables, columns };
  };
  const [, , target] = targetsOf([{ id: 'essai', fichiers: [{ table: FILES, colonnes: { id: 'id', nom: 'Name' } }] }]);
  const plan = planSharing(await existing(), filesColumns(), [target]);
  check('le partage s\'active (une liasse)', plan.ok && ok(await into('owner', plan.actions)), plan.reason);

  // Le décor : le propriétaire écrit tout (c'est le geste de GFS), les autres écrivent ce que leur rôle permet.
  const add = (who, table, record) => into(who, [['AddRecord', table, null, record]]);
  await into('owner', [['BulkAddRecord', FILES, [null, null, null], { Name: ['Budget', 'Contrat', 'Note'] }]]);
  const [f1, f2, f3] = (await rowsOf(P.owner, docId, FILES)).map(row => row.id);
  check('le groupe « Equipe » (cam et esp) est écrit', ok(await add('owner', GROUPS_TABLE, groupRecord({ name: 'Equipe', people: `${mail('cam')}\n${mail('esp')}` }))));
  check('l\'espace « Direction » est écrit', ok(await add('owner', SPACES_TABLE, { Key: 'direction', Name: 'Direction' })));
  check('l\'espace « Achats » est écrit', ok(await add('owner', SPACES_TABLE, { Key: 'achats', Name: 'Achats' })));
  const lines = [
    [spaceTarget('direction'), '#Equipe', 'ecriture'], [spaceTarget('direction'), mail('esp'), 'admin'], [spaceTarget('achats'), mail('cam'), 'lecture'],
    ['dossier:direction/Budget', mail('cam'), 'lecture'], [`essai:${f2}`, mail('cam'), 'lecture'], ['*', mail('doc'), 'admin'], [spaceTarget('direction'), mail('lea'), 'lecture'],
  ];
  for (const [t, who, right] of lines) check(`ligne ${t} → ${who} (${right})`, ok(await add('owner', SHARES_TABLE, shareRecord({ target: t, who, right }))));
  check('« Budget » est rangé dans « Direction »', ok(await add('owner', PLACE_TABLE, { Target: `essai:${f1}`, Space: 'direction', Folder: '' })));
  check('un dossier de « Moi » de cam est partagé à lea', ok(await add('owner', SHARES_TABLE, shareRecord({ target: `dossier:moi:${mail('cam')}/Perso`, who: mail('lea'), right: 'lecture' }))));
  // Les lignes écrites par un administrateur d'espace puis un administrateur du document : pour voir ce que la validité en fait.
  check('esp (admin de « Direction ») écrit une ligne sur « Direction »', ok(await add('esp', SHARES_TABLE, shareRecord({ target: spaceTarget('direction'), who: mail('ed'), right: 'lecture' }))));
  check('doc (admin du document) écrit une ligne sur « Achats »', ok(await add('doc', SHARES_TABLE, shareRecord({ target: spaceTarget('achats'), who: mail('ed'), right: 'lecture' }))));
  return { P, docId, ok, into, add, f1, f2, f3, target, lines };
}

// `extra` : des réglages de plus pour le contrôleur (`ask`, `pick` : les réponses de la personne aux questions du widget).
export function controlFor(decor, who, owner, extra = {}) {
  const { P, docId, ok, into, f2, target } = decor;
  const { t } = createI18n('fr');
  const stubs = { close: { ok: true }, open: { ok: false, reason: 'none' }, shared: { ok: false }, 'remove-level': { ok: false }, sharing: { ok: false, reason: 'already' }, unsharing: { ok: true } };
  const asOwner = async () => { const [resources, rules] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules'].map(name => rowsOf(P.owner, docId, name))); return { tables: [], columns: [], resources, rules }; };
  return new ManageControl({ ...extra, t, fullAccess: () => true, writeBlock: () => null, container: null, inertTargets: () => [], identity: () => mail(who), targets: () => [target],
    files: () => [{ key: `essai:${f2}`, name: 'Contrat' }], reader: { owner: async () => owner, raw: async () => (owner ? asOwner() : null) },
    writer: { plansFrom: () => stubs, plans: async () => stubs },
    port: { doc: { fetchTable: async name => { const rows = await rowsOf(P[who], docId, name); if (!rows) throw new Error(`refus de ${name}`); return columnar(rows); },
      applyUserActions: async actions => { const answer = await into(who, actions); if (!ok(answer)) throw new Error(answer.text); } } } });
}
