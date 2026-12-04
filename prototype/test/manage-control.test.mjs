// « Gérer les partages » en code pur (js/sharing/manage-control.js ; contrats 11.7, point 13, i) : ce que la fenêtre lit (groupes, droits sur tout le document, tables lisibles) et ce qu'elle écrit. La fenêtre à la
// souris se mesure sous Firefox (test/partager-firefox.mjs), les règles et les groupes dans un vrai Grist (labo/run-partager-groupes.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ManageControl } from '../js/sharing/manage-control.js';
import { createI18n } from '../js/i18n/i18n.js';
import { RightsControl } from '../js/rights/rights-control.js';

const { t } = createI18n('fr');
const table = columns => ({ id: Object.values(columns)[0].map((_, at) => at + 1), ...columns });
const raw = { tables: [{ id: 1, tableId: 'Contacts' }, { id: 2, tableId: 'GFS_Groups' }, { id: 3, tableId: 'Notes' }, { id: 4, tableId: '_grist_X' }],
  columns: [{ parentId: 1, colId: 'Mail', type: 'Text' }, { parentId: 1, colId: 'Equipe', type: 'Choice' }, { parentId: 3, colId: 'Texte', type: 'Text' }, { parentId: 2, colId: 'Nom', type: 'Text' }] };
const plans = { close: { ok: true }, open: { ok: false, reason: 'none' }, shared: { ok: false }, 'remove-level': { ok: false }, sharing: { ok: false, reason: 'already' }, unsharing: { ok: true } };
const make = ({ owner = true, fetch, written = [], block = null, reads = [], extra = {} } = {}) => new ManageControl({
  t, fullAccess: () => true, writeBlock: () => block, container: null, inertTargets: () => [],
  reader: { owner: async () => owner, raw: async options => { reads.push(options); return raw; } },
  writer: { plansFrom: () => plans, plans: async () => plans },
  ...extra,
  port: { doc: { fetchTable: fetch || (async () => { throw new Error('absente'); }), applyUserActions: async actions => { written.push(actions); } } },
});
const fetchAll = async name => ({
  GFS_Shares: table({ Target: ['*', '*', 'gfs-fichiers:a'], Person: ['@editeurs', '@tous', 'x@y.fr'], Right: ['lecture', 'ecriture', 'lecture'] }),
  GFS_Groups: table({ Name: ['Achats'], Count: [2], Source: [''], People: ['a@x.fr\nb@x.fr'] }),
}[name]);

test('un non-propriétaire ne lit rien : seulement à qui s\'adresser ; le propriétaire lit les groupes, les droits de la racine et les tables lisibles (jamais GFS_ ni _grist_, ni une table à une seule colonne de texte)', async () => {
  assert.equal((await make({ owner: false }).load()).owner, false);
  const state = await make({ fetch: fetchAll }).load();
  assert.equal(state.active, true);
  assert.deepEqual(state.groups.map(group => [group.name, group.count]), [['Achats', 2]]);
  assert.deepEqual(state.root, { '@editeurs': { id: 1, right: 'lecture' }, '@tous': { id: 2, right: 'ecriture' } });
  assert.deepEqual(state.tables, [{ id: 'Contacts', emails: ['Mail', 'Equipe'], groups: ['Mail', 'Equipe'] }]);
  assert.equal(state.structure.kind, 'close');
});

test('partage pas activé : la fenêtre le sait (les groupes naissent avec le partage)', async () => {
  assert.equal((await make().load()).active, false);
});

test('écrire : un groupe tapé, ses adresses changées, le groupe supprimé ; un nom pris est refusé avec sa phrase, rien n\'est envoyé', async () => {
  const written = [];
  const control = make({ fetch: fetchAll, written });
  const state = await control.load();
  assert.equal((await control.addGroup(state, { name: 'Ventes', people: 'v@x.fr' })).ok, true);
  assert.deepEqual(written[0][0].slice(0, 3), ['AddRecord', 'GFS_Groups', null]);
  assert.equal(written[0][0][3].Name, 'Ventes');
  const taken = await control.addGroup(state, { name: 'achats', people: '' });
  assert.deepEqual([taken.ok, taken.message], [false, t('manage.groups.exists')]);
  assert.equal(written.length, 1);
  await control.updateGroup(1, ' z@x.fr ');
  assert.deepEqual(written[1], [['UpdateRecord', 'GFS_Groups', 1, { People: 'z@x.fr' }]]);
  await control.removeGroup(1);
  assert.deepEqual(written[2], [['RemoveRecord', 'GFS_Groups', 1]]);
});

test('un droit sur tout le document : ajouté à la racine, changé, retiré ; rien n\'est écrit pour retirer ce qui n\'existe pas', async () => {
  const written = [];
  const control = make({ fetch: async name => (name === 'GFS_Shares' ? table({ Target: ['*'], Person: ['@tous'], Right: ['lecture'] }) : table({ Name: [] })), written });
  const state = await control.load();
  await control.setRoot(state, '@editeurs', 'ecriture');
  assert.deepEqual(written[0][0].slice(0, 3), ['AddRecord', 'GFS_Shares', null]);
  assert.deepEqual([written[0][0][3].Target, written[0][0][3].Person, written[0][0][3].Right], ['*', '@editeurs', 'ecriture']);
  await control.setRoot(state, '@tous', 'ecriture');
  assert.deepEqual(written[1], [['UpdateRecord', 'GFS_Shares', 1, { Right: 'ecriture' }]]);
  await control.setRoot(state, '@tous', null);
  assert.deepEqual(written[2], [['RemoveRecord', 'GFS_Shares', 1]]);
  await control.setRoot(state, '@editeurs', null);
  assert.equal(written.length, 3);
});

test('une écriture bloquée (document en lecture, etc.) n\'envoie rien et dit pourquoi', async () => {
  const written = [];
  const control = make({ fetch: fetchAll, written, block: 'Le document est en lecture seule.' });
  const answer = await control.removeGroup(1);
  assert.deepEqual([answer.ok, answer.message, written.length], [false, 'Le document est en lecture seule.', 0]);
});

test('arrêter un lien d\'« Autres documents » : la question dit le document (annuler l\'invitation quand il attend sa réponse), « Annuler » n\'arrête rien, « Arrêter » demande l\'arrêt et rend sa réponse', async () => {
  const asked = [];
  const stopped = [];
  const control = (yes, extra = {}) => new ManageControl({ t, fullAccess: () => true, writeBlock: () => null, container: null, inertTargets: () => [], ask: async options => { asked.push(options); return yes; }, otherStop: async link => { stopped.push(link.id); return { ok: true }; }, ...extra });
  const active = { id: 'e1', name: 'Compta', state: 'active', doc: { name: 'Compta Nord', id: 'd' } };
  const pending = { id: 'e2', name: 'Direction', state: 'pending', doc: { name: '', id: '' } };
  assert.equal(await control(false).stopLink(active), null);
  assert.deepEqual(stopped, [], 'renoncer n\'arrête rien');
  assert.equal(asked[0].title, t('manage.other.stop.title', { name: 'Compta Nord' }));
  assert.equal(asked[0].safeFirst, true, 'le clavier est sur « Annuler » : un Entrée distrait n\'arrête pas un partage');
  assert.deepEqual(await control(true).stopLink(pending), { ok: true });
  assert.deepEqual(stopped, ['e2']);
  assert.equal(asked[1].title, t('manage.other.cancel.title', { name: 'Direction' }), 'sans document encore, le nom du lien');
  assert.equal(asked[1].confirmLabel, t('manage.other.cancel.confirm'));
});

test('les règles d\'accès se lisent une fois par ouverture, sans les tables de fichiers : un groupe ou un espace écrit ne les relit pas', async () => {
  const reads = [];
  const fetched = [];
  const control = make({ reads, fetch: async name => { fetched.push(name); return fetchAll(name); } });
  const first = await control.load();
  await control.load();
  assert.deepEqual(reads, [{ files: false }], 'raw() une seule fois, sans les fichiers');
  assert.equal(first.structure.kind, 'close');
  assert.equal(fetched.filter(name => name === 'GFS_Shares').length, 2, 'les tables du partage se relisent, chacune une fois par lecture');
  assert.equal(fetched.filter(name => name.startsWith('_grist_') || name === 'GFS_Files').length, 0, 'ni tables internes ni fichiers par le contrôleur : tout passe par raw()');
});

test('à la fermeture, l\'explorateur relit ses fichiers si la fenêtre a écrit quelque chose (un espace créé s\'y voit sans recharger la page), et pas sinon', async () => {
  const closing = async (act) => {
    const refreshed = [];
    const control = make({ fetch: fetchAll, extra: { refresh: async () => { refreshed.push(true); },
      openWindow: async options => { await act(options); return null; } } });
    await control.open();
    return refreshed.length;
  };
  assert.equal(await closing(async () => {}), 0, 'rien d\'écrit : pas de relecture');
  assert.equal(await closing(async options => { await options.onAddGroup(await options.load(), { name: 'Ventes', people: '' }); }), 1, 'un groupe écrit : une relecture');
  assert.equal(await closing(async options => { await options.onRemoveGroup(1); }), 1, 'un groupe retiré : une relecture');
  const blocked = [];
  const control = make({ fetch: fetchAll, block: 'lecture seule', extra: { refresh: async () => { blocked.push(true); }, openWindow: async options => { await options.onRemoveGroup(1); return null; } } });
  await control.open();
  assert.equal(blocked.length, 0, 'une écriture refusée n\'a rien changé : pas de relecture');
});

test('créer un espace : la personne qui est connectée y entre dans la même écriture (l\'espace neuf n\'est pas un espace où personne n\'est) ; sans identité, seulement l\'espace', async () => {
  const written = [];
  const control = (identity) => make({ fetch: fetchAll, written, extra: { identity, askName: async () => 'Équipe UI' } });
  const state = await control(() => 'Moi@x.fr').load();
  assert.equal((await control(() => 'Moi@x.fr').addSpace(state)).ok, true);
  assert.deepEqual(written[0].map(action => action.slice(0, 2)), [['AddRecord', 'GFS_Spaces'], ['AddRecord', 'GFS_Shares']]);
  assert.deepEqual([written[0][1][3].Target, written[0][1][3].Person, written[0][1][3].Right], ['espace:equipe-ui', 'moi@x.fr', 'ecriture']);
  await control(() => '').addSpace(state);
  assert.equal(written[1].length, 1);
});

test('la fenêtre sait quelles tables ont une colonne d\'adresses (pour les suggestions), même sans colonne de groupes ; jamais GFS_ ni _grist_', async () => {
  const state = await make({ fetch: fetchAll }).load();
  assert.deepEqual(state.mail.map(item => [item.id, item.emails]), [['Contacts', ['Mail', 'Equipe']], ['Notes', ['Texte']]]);
  assert.deepEqual((await make({ owner: false }).load()).mail, []);
});

test('les adresses proposées : celles des partages, des groupes, de la personne et du rangement de chacun (lu à la demande), sans celles déjà tapées ; la liste dit d\'où elles viennent', async () => {
  const asked = [];
  const fetch = async name => (name === 'GFS_Filing' ? table({ User: ['eve@x.fr', '@sonde', 'marc@x.fr'] }) : fetchAll(name));
  const control = make({ fetch, extra: { identity: () => 'Moi@x.fr', pick: async options => { asked.push(options); return options.items[0].value; } } });
  const state = await control.load();
  assert.equal(asked.length, 0, 'rien n\'est lu avant que la personne demande la liste');
  assert.equal(await control.suggest(state, 'b@x.fr'), 'a@x.fr');
  assert.deepEqual(asked[0].items.map(item => item.value), ['a@x.fr', 'eve@x.fr', 'marc@x.fr', 'moi@x.fr', 'x@y.fr']);
  assert.equal(asked[0].text, t('manage.suggest.known'));
  assert.equal(asked[0].none, t('manage.suggest.none'));
});

test('choisir la colonne d\'adresses d\'une table : ses adresses s\'ajoutent aux suggestions le temps de la fenêtre, rien n\'est écrit ; une colonne sans adresse ou une renonciation ne change rien', async () => {
  const written = [];
  const answers = [];
  const rows = table({ Mail: ['lea@x.fr', 'Zoe@x.fr, a@x.fr', '', 'Jean'], Equipe: ['x', 'y', 'z', 't'] });
  const fetch = async name => (name === 'Contacts' ? rows : fetchAll(name));
  const control = make({ fetch, written, extra: { pick: async options => { asked.push(options); return answers.shift(); } } });
  const asked = [];
  const state = await control.load();
  answers.push('Contacts', 'Mail');
  const chosen = await control.chooseColumn(state);
  assert.deepEqual([chosen.ok, chosen.label], [true, t('manage.suggest.chosen', { table: 'Contacts', column: 'Mail', n: 3 })]);
  assert.deepEqual(asked[0].items.map(item => item.value), ['Contacts', 'Notes'], 'toutes les tables qui ont une colonne d\'adresses');
  assert.deepEqual(asked[1].items.map(item => item.value), ['Mail', 'Equipe']);
  assert.equal(written.length, 0, 'aucune écriture : le choix vaut le temps de la fenêtre');
  asked.length = 0;
  answers.push('a@x.fr');
  await control.suggest(state, '');
  assert.equal(asked[0].items.length, 5, 'a, b, x@y.fr (connues) + lea, zoe (la colonne), a@x.fr une seule fois');
  assert.ok(['lea@x.fr', 'zoe@x.fr'].every(address => asked[0].items.some(item => item.value === address)));
  assert.equal(asked[0].text, t('manage.suggest.from', { table: 'Contacts', column: 'Mail' }));
  answers.push('Contacts', 'Equipe');
  const bare = await control.chooseColumn(state);
  assert.deepEqual([bare.ok, bare.message], [false, t('manage.suggest.empty', { table: 'Contacts', column: 'Equipe' })]);
  answers.push(null);
  assert.equal(await control.chooseColumn(state), null);
  answers.push('Contacts', null);
  assert.equal(await control.chooseColumn(state), null);
  asked.length = 0;
  answers.push(null);
  await control.suggest(state, '');
  assert.equal(asked[0].text, t('manage.suggest.from', { table: 'Contacts', column: 'Mail' }), 'la colonne d\'avant reste choisie');
});

test('ajouter un groupe à un espace : la liste propose les groupes qui n\'y sont pas et, toujours, « Créer le groupe … » avec le nom tapé (grisé sans nom, avec un nom pris ou refusé) ; sans aucun groupe, elle n\'est plus une impasse', async () => {
  const asked = [];
  const control = fetch => make({ fetch, extra: { pick: async options => { asked.push(options); return { create: 'Ventes' }; } } });
  const state = await control(fetchAll).load();
  assert.deepEqual(await control(fetchAll).pickGroup(state, { key: 'achats', name: 'Achats', groups: [] }), { create: 'Ventes' });
  assert.deepEqual(asked[0].items.map(item => item.value), ['Achats']);
  const { create } = asked[0];
  assert.equal(create.label(''), t('manage.spaces.pick.new'));
  assert.equal(create.label('Ventes'), t('manage.spaces.pick.create', { name: 'Ventes' }));
  assert.deepEqual([create.refuse('Ventes'), create.refuse('achats'), create.refuse('#Ventes'), create.refuse('@Ventes'), create.refuse('x'.repeat(61))],
    [null, t('manage.groups.exists'), t('manage.groups.invalid'), t('manage.groups.invalid'), t('manage.groups.invalid')]);
  assert.deepEqual([create.blank, create.empty, create.hint('Ventes')], [t('manage.spaces.pick.blank'), t('manage.spaces.pick.empty'), t('manage.spaces.pick.hint')]);
  await control(fetchAll).pickGroup(state, { key: 'achats', name: 'Achats', groups: [{ group: 'Achats', right: 'lecture' }] });
  assert.deepEqual(asked[1].items, [], 'le groupe déjà dans l\'espace n\'est pas reproposé');
  assert.equal(asked[1].create.refuse('ACHATS'), t('manage.groups.exists'), 'mais son nom reste pris : on ne crée pas un second groupe du même nom');
  const none = await control(async name => (name === 'GFS_Groups' ? table({ Name: [], Count: [], Source: [], People: [] }) : fetchAll(name))).load();
  await control(fetchAll).pickGroup(none, { key: 'achats', name: 'Achats', groups: [] });
  assert.deepEqual(asked[2].items, []);
  assert.equal(asked[2].create.refuse('Ventes'), null);
});

test('créer un groupe depuis un espace : la ligne du groupe (avec ses personnes) et son rôle de lecture dans l\'espace partent dans UNE écriture ; un nom pris ou refusé n\'écrit rien', async () => {
  const written = [];
  const control = make({ fetch: fetchAll, written });
  const state = await control.load();
  const space = { key: 'achats', name: 'Achats', groups: [] };
  assert.equal((await control.addSpaceGroup(state, space, { name: '  Ventes   Sud ', people: 'lea@example.com\nmarc@example.com' })).ok, true);
  assert.equal(written.length, 1, 'une seule applyUserActions : le groupe n\'existe jamais sans son entrée dans l\'espace, ni l\'inverse');
  assert.deepEqual(written[0].map(action => action.slice(0, 2)), [['AddRecord', 'GFS_Groups'], ['AddRecord', 'GFS_Shares']]);
  assert.deepEqual([written[0][0][3].Name, written[0][0][3].People], ['Ventes Sud', 'lea@example.com\nmarc@example.com'], 'les personnes tapées sont dans le groupe');
  assert.deepEqual([written[0][1][3].Target, written[0][1][3].Person, written[0][1][3].Right], ['espace:achats', '#Ventes Sud', 'lecture']);
  assert.equal((await control.addSpaceGroup(state, space, { name: 'Zoe' })).ok, true, 'sans personne, le groupe se crée vide');
  assert.equal(written[1][0][3].People, '');
  const taken = await control.addSpaceGroup(state, space, { name: 'achats', people: 'a@example.com' });
  assert.deepEqual([taken.ok, taken.message], [false, t('manage.groups.exists')]);
  const bad = await control.addSpaceGroup(state, space, { name: '#Ventes' });
  assert.deepEqual([bad.ok, bad.message], [false, t('manage.groups.invalid')]);
  assert.equal(written.length, 2, 'rien n\'est écrit pour un nom pris ou refusé');
});

// Activer le partage depuis « Gérer les partages » (demande du 30/11 : jamais une impasse) : le même geste et la même question que « Partager… » d'un fichier ;
// la page se recharge, la fenêtre se rouvre sur l'onglet d'où l'on vient (`manage:<onglet>`).
test('activer le partage d\'ici : la question, puis l\'écriture qui retient de rouvrir la fenêtre sur le même onglet ; refuser n\'écrit rien ; ce qui l\'empêche se dit', async () => {
  const asked = [];
  const applied = [];
  const control = (answer, sharing, planned = { ...plans, sharing }) => new ManageControl({
    t, fullAccess: () => true, writeBlock: () => null, container: null, inertTargets: () => [], reader: { owner: async () => true, raw: async () => raw },
    writer: { plansFrom: () => planned, plans: async () => planned, apply: async (kind, resume) => { applied.push([kind, resume]); return { ok: true }; } },
    ask: async options => { asked.push(options.title); return answer; }, port: { doc: {} } });
  const ok = { ok: true, actions: [], firstRule: false, extends: false };
  assert.equal(await control(true, ok).activate('spaces'), null);
  assert.deepEqual(asked, [t('rights.ask.sharing.title')], 'la même question que dans « Partager… »');
  assert.deepEqual(applied, [['sharing', 'manage:spaces']], 'GFS retient de rouvrir la fenêtre sur l\'onglet Espaces');
  assert.equal(await control(false, ok).activate('cats'), null);
  assert.equal(applied.length, 1, 'refuser n\'écrit rien');
  assert.equal(await control(true, { ok: false, reason: 'foreign' }).activate('groups'), t('rights.act.why.sharing.foreign'));
  assert.equal(asked.length, 2, 'rien n\'est demandé quand le geste est impossible');
  assert.equal(await control(true, { ok: false, reason: 'already' }).activate('groups'), t('manage.unreadable'), 'le partage déjà là (la fenêtre ne l\'a pas lu) : GFS ne l\'active pas deux fois');
  assert.equal(applied.length, 1);
});

test('au retour du rechargement : « manage:<onglet> » rouvre « Gérer les partages » sur cet onglet, « manage » sur Options, rien d\'autre ne l\'ouvre', () => {
  const opened = [];
  const control = (wanted, opts = {}) => {
    const rights = new RightsControl({ port: {}, container: null, t, ...opts });
    rights.writer.take = () => wanted;
    rights.manage.open = tab => { opened.push(tab); };
    rights.resume({ files: [] });
  };
  control('manage:spaces');
  control('manage');
  control('manage:cats');
  control(null);
  assert.deepEqual(opened, ['spaces', undefined, 'cats']);
});

// Les protections de l'audit du 25/11 (js/sharing/hardening.js) dans l'onglet Options : le bouton « Renforcer le partage… » n'est possible que s'il y a quelque chose à poser,
// sinon il est grisé avec sa raison (jamais masqué).
test('« Renforcer le partage… » : possible quand le plan du partage a des protections à poser, grisé avec sa raison sinon', async () => {
  const withPlan = sharing => make({ fetch: fetchAll, extra: { writer: { plansFrom: () => ({ ...plans, sharing }), plans: async () => ({ ...plans, sharing }) } } }).load();
  const todo = await withPlan({ ok: true, extends: true, hardening: ['valid', 'identifier', 'trash'] });
  assert.deepEqual(todo.harden, { kind: 'sharing', items: ['valid', 'identifier', 'trash'] });
  const done = await withPlan({ ok: false, reason: 'already' });
  assert.deepEqual(done.harden, { kind: null, why: 'manage.options.harden.done' });
  const foreign = await withPlan({ ok: false, reason: 'foreign' });
  assert.deepEqual(foreign.harden, { kind: null, why: 'rights.act.why.sharing.foreign' });
  const other = await withPlan({ ok: true, extends: true, hardening: [] });
  assert.equal(other.harden.kind, null, 'une mise à jour qui ne pose aucune protection n\'est pas « renforcer »');
  assert.equal((await make({ owner: false }).load()).harden, null);
});

// Les partages d'un ancien propriétaire (défaut 6 de l'audit du 25/11, contrats 11.7, point 18) : la liste des auteurs en propriétaire, la question qui dit combien de lignes partent, puis UNE écriture.
test('retirer les partages d\'un ancien propriétaire : la liste dit combien de lignes chacun a écrites, la question dit combien partent, puis une seule écriture ; renoncer n\'écrit rien', async () => {
  const written = []; const asked = []; let picked = null;
  const shares = table({ Target: ['*', 'gfs-fichiers:a', '*'], Person: ['ex@x.fr', 'eda@x.fr', 'chef@x.fr'], Right: ['admin', 'lecture', 'admin'],
    Author: ['ex@x.fr', 'ex@x.fr', 'chef@x.fr'], AuthorOwner: [true, true, true] });
  const control = make({ written, fetch: async name => (name === 'GFS_Shares' ? shares : table({ Name: [] })), extra: { identity: () => 'chef@x.fr',
    pick: async options => { picked = options; return options.items.find(item => item.value === 'ex@x.fr').value; },
    ask: async options => { asked.push(options); return true; } } });
  const state = await control.load();
  const answer = await control.formerOwner(state);
  assert.equal(answer.ok, true);
  assert.deepEqual(picked.items.map(item => [item.value, item.hint]), [['ex@x.fr', '2 partages'], ['chef@x.fr', '1 partage · vous']], 'les plus nombreux d\'abord ; votre adresse se reconnaît');
  assert.match(asked[0].title, /ex@x\.fr/);
  assert.match(asked[0].message, /^2 partages seront retirés/);
  assert.deepEqual(written, [[['BulkRemoveRecord', 'GFS_Shares', [1, 2]]]], 'une écriture, les deux lignes de cette personne, pas celle de l\'autre propriétaire');
  const none = []; const refused = make({ written: none, fetch: async name => (name === 'GFS_Shares' ? shares : table({ Name: [] })), extra: { identity: () => 'chef@x.fr',
    pick: async () => 'ex@x.fr', ask: async () => false } });
  assert.equal(await refused.formerOwner(await refused.load()), null);
  assert.deepEqual(none, [], 'la personne renonce : rien n\'est écrit');
  const own = []; const self = make({ written: own, fetch: async name => (name === 'GFS_Shares' ? shares : table({ Name: [] })), extra: { identity: () => 'chef@x.fr',
    pick: async () => 'chef@x.fr', ask: async options => { asked.push(options); return false; } } });
  await self.formerOwner(await self.load());
  assert.match(asked.at(-1).message, /C’est votre adresse/, 'sa propre adresse : la question le dit');
});

