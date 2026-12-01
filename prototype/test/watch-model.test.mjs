// Suivre un fichier et ce que la cloche annonce de lui (contrats 11.18 ; js/sharing/watch-model.js, js/sharing/tags.js, js/files/watching.js). Le calcul, sans
// Grist : ce que dit un vrai Grist (qui lit quoi, quelle ligne s'écrit) se mesure dans le banc `n13-suivre-gfs.mjs` des fichiers du projet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { observe, startState, addressOf, EVENT_TYPES, isEvent } from '../js/sharing/watch-model.js';
import { tagsIn, tagFor, plain } from '../js/sharing/tags.js';
import { readWatched, readState, watchActions, unwatchActions, markActions, WATCH_APP } from '../js/files/watching.js';

const ME = 'moi@exemple.org';
const file = (over = {}) => ({ key: 'publipostage:7', name: 'Contrat', ts: 1000, by: 'Chef <chef@exemple.org>', proposals: undefined, ...over });
const watch = (state, row = 4) => new Map([['publipostage:7', { row, state }]]);
const state = (over = {}) => ({ at: 1000, by: 'Chef <chef@exemple.org>', c: 0, p: 0, ...over });
const comment = (id, by, text = '', ts = 2000) => ({ id, by, ts, text });

test('les tags : `@[Nom](adresse)`, l\'adresse en minuscules, sans doublon, jamais un faux', () => {
  assert.deepEqual(tagsIn('Merci @[Anne Martin](Anne@Exemple.fr), @[A](anne@exemple.fr) et @[Bob](bob@exemple.fr)'), ['anne@exemple.fr', 'bob@exemple.fr']);
  assert.deepEqual(tagsIn('une adresse seule anne@exemple.fr ou @anne ou @[sans adresse](pas-une-adresse)'), []);
  assert.deepEqual(tagsIn('@[Nom](a@b.fr (suite)'), [], 'une parenthèse dans l\'adresse ne tague personne');
  assert.deepEqual(tagsIn('@[Nom\navec retour](a@b.fr)'), [], 'un nom sur deux lignes n\'est pas un tag');
  assert.deepEqual(tagsIn(null), []);
  assert.deepEqual(tagsIn(42), []);
  assert.equal(plain('Voir @[Anne Martin](anne@exemple.fr) svp'), 'Voir @Anne Martin svp');
});

test('le tag à écrire pour une personne de l\'annuaire : le nom nettoyé, l\'adresse sinon, rien sans adresse', () => {
  assert.equal(tagFor({ nom: 'Anne Martin', email: 'Anne@Exemple.fr' }), '@[Anne Martin](anne@exemple.fr)');
  assert.equal(tagFor({ nom: 'Anne ] Martin\nde Lyon', email: 'a@b.fr' }), '@[Anne Martin de Lyon](a@b.fr)');
  assert.equal(tagFor({ nom: '', email: 'a@b.fr' }), '@[a@b.fr](a@b.fr)');
  assert.equal(tagFor({ nom: 'Anne', email: '' }), '');
  assert.equal(tagFor({ nom: 'Anne', email: 'a b@c.fr' }), '');
  assert.deepEqual(tagsIn(tagFor({ nom: 'x'.repeat(200), email: 'a@b.fr' })), ['a@b.fr'], 'le nom se coupe, le tag reste lisible');
});

test('l\'adresse d\'un auteur : « Nom <adresse> », l\'adresse, ou le texte', () => {
  assert.equal(addressOf('Chef <Chef@Exemple.org>'), 'chef@exemple.org');
  assert.equal(addressOf('chef@exemple.org'), 'chef@exemple.org');
  assert.equal(addressOf('Un nom sans adresse'), 'un nom sans adresse');
  assert.equal(addressOf(null), '');
  assert.deepEqual(EVENT_TYPES, ['modifie', 'commentaire', 'proposition', 'mention']);
  assert.ok(isEvent('mention') && !isEvent('fichier'));
});

test('un fichier suivi qu\'un autre a modifié : une ligne, l\'état avance ; ce que la personne a modifiée elle-même n\'annonce rien', () => {
  const found = observe({ files: [file({ ts: 5000, by: 'Bob <bob@exemple.org>' })], watched: watch(state()), identity: ME });
  assert.deepEqual(found.lines, [{ Type: 'modifie', Target: 'publipostage:7', By: 'bob@exemple.org', Key: `modifie|publipostage:7|bob@exemple.org|${Math.floor(5000 / 900)}` }]);
  assert.deepEqual(found.marks, [{ row: 4, state: { at: 5000, by: 'Bob <bob@exemple.org>', c: 0, p: 0 } }]);
  const mine = observe({ files: [file({ ts: 5000, by: ME })], watched: watch(state()), identity: ME });
  assert.deepEqual(mine.lines, [], 'on ne s\'annonce pas ses propres enregistrements');
  assert.equal(mine.marks[0].state.at, 5000, 'mais ce qu\'on sait avance : la prochaine modification d\'un autre se verra');
  const same = observe({ files: [file()], watched: watch(state()), identity: ME });
  assert.deepEqual([same.lines, same.marks], [[], []], 'rien de neuf : rien d\'écrit');
});

test('une série d\'enregistrements du même auteur dans un quart d\'heure ne fait qu\'une clé', () => {
  const key = ts => observe({ files: [file({ ts, by: 'bob@exemple.org' })], watched: watch(state()), identity: ME }).lines[0].Key;
  assert.equal(key(2700), key(2701), 'le même quart d\'heure');
  assert.notEqual(key(2700), key(2700 + 900), 'le quart d\'heure suivant fait une autre ligne');
});

test('une date qui recule (document restauré) ne défait rien et n\'annonce rien', () => {
  const found = observe({ files: [file({ ts: 500 })], watched: watch(state()), identity: ME });
  assert.deepEqual([found.lines, found.marks], [[], []]);
  const none = observe({ files: [file({ ts: null })], watched: watch(state()), identity: ME });
  assert.deepEqual([none.lines, none.marks], [[], []]);
});

test('un fichier dont l\'état n\'est pas su : l\'état du jour est posé, rien du passé n\'est annoncé', () => {
  const found = observe({ files: [file({ ts: 9000 })], watched: watch(null), comments: new Map([['publipostage:7', [comment(1, 'bob@exemple.org')]]]), identity: ME });
  assert.deepEqual(found.lines, []);
  assert.deepEqual(found.marks, [{ row: 4, state: { at: 9000, by: 'Chef <chef@exemple.org>', c: 1, p: 0 } }]);
  assert.deepEqual(startState(file({ ts: 9000, proposals: 3 }), [comment(5, 'x@y.fr')]), { at: 9000, by: 'Chef <chef@exemple.org>', c: 5, p: 3 });
});

test('un commentaire d\'un autre sur un fichier suivi : une ligne ; le sien, ou un plus ancien que ce qu\'on sait, rien', () => {
  const rows = [comment(1, 'bob@exemple.org'), comment(2, 'Bob <bob@exemple.org>'), comment(3, 'MOI@exemple.org')];
  const found = observe({ files: [file()], watched: watch(state({ c: 1 })), comments: new Map([['publipostage:7', rows]]), identity: ME });
  assert.deepEqual(found.lines.map(line => line.Key), ['commentaire|publipostage:7|2']);
  assert.equal(found.lines[0].By, 'bob@exemple.org');
  assert.equal(found.marks[0].state.c, 3, 'le commentaire de la personne compte pour su : il ne s\'annoncera pas plus tard');
  const quiet = observe({ files: [file()], watched: watch(state({ c: 3 })), comments: new Map([['publipostage:7', rows]]), identity: ME });
  assert.deepEqual([quiet.lines, quiet.marks], [[], []]);
});

test('une app qui ne déclare pas de commentaires : jamais de commentaire annoncé', () => {
  const found = observe({ files: [file()], watched: watch(state()), comments: null, identity: ME });
  assert.deepEqual([found.lines, found.marks], [[], []]);
});

test('une proposition de plus : annoncée ; une de moins (acceptée) : rien, l\'état suit', () => {
  const up = observe({ files: [file({ proposals: 2 })], watched: watch(state({ p: 1 })), identity: ME });
  assert.deepEqual(up.lines.map(line => line.Key), ['proposition|publipostage:7|2']);
  assert.equal(up.marks[0].state.p, 2);
  const down = observe({ files: [file({ proposals: 0 })], watched: watch(state({ p: 2 })), identity: ME });
  assert.deepEqual(down.lines, []);
  assert.equal(down.marks[0].state.p, 0);
  const absent = observe({ files: [file()], watched: watch(state({ p: 2 })), identity: ME });
  assert.deepEqual([absent.lines, absent.marks], [[], []], 'une colonne que l\'app n\'a pas ne dit rien');
});

test('un tag de la personne : annoncé, suivi ou non ; le sien, l\'ancien et le tag d\'un autre non', () => {
  const day = 86400;
  const recent = 19 * day;
  const rows = [comment(1, 'bob@exemple.org', 'Voir @[Moi](Moi@Exemple.org) svp', recent), comment(2, 'bob@exemple.org', 'Voir @[Anne](anne@exemple.org)', recent),
    comment(3, ME, '@[Moi](moi@exemple.org) note', recent), comment(4, 'bob@exemple.org', '@[Moi](moi@exemple.org)', 10)];
  const found = observe({ files: [file()], watched: new Map(), comments: new Map([['publipostage:7', rows]]), identity: ME, now: 20 * day });
  assert.deepEqual(found.lines, [{ Type: 'mention', Target: 'publipostage:7', By: 'bob@exemple.org', Key: 'mention|publipostage:7|1' }],
    'le sien, celui d\'un autre et le plus ancien que quatorze jours ne sont pas annoncés');
  const later = observe({ files: [file()], watched: new Map(), comments: new Map([['publipostage:7', rows]]), identity: ME, now: 40 * day });
  assert.deepEqual(later.lines, [], 'une citation de plus de quatorze jours n\'est pas annoncée à la première lecture');
});

test('rien sans l\'adresse de la personne', () => {
  assert.deepEqual(observe({ files: [file({ ts: 5000 })], watched: watch(state()), identity: '' }), { lines: [], marks: [] });
});

test('le rangement : les fichiers suivis de la personne seule, leur état, les actions à écrire', () => {
  const data = { id: [1, 2, 3, 4], User: [ME, 'autre@exemple.org', ME, ME], App: [WATCH_APP, WATCH_APP, 'gfs-shortcut', WATCH_APP],
    File: ['publipostage:7', 'publipostage:7', 'x', 'bi:2'], Value: [JSON.stringify({ at: 10, by: 'a', c: 3, p: 1 }), '{}', '{}', 'pas du json'] };
  const found = readWatched(data, ME);
  assert.deepEqual([...found.keys()], ['publipostage:7', 'bi:2']);
  assert.deepEqual(found.get('publipostage:7'), { row: 1, state: { at: 10, by: 'a', c: 3, p: 1 } });
  assert.equal(found.get('bi:2').state, null, 'une valeur illisible ne sait rien');
  assert.equal(readWatched(data, '').size, 0);
  assert.equal(readWatched(null, ME).size, 0);
  assert.deepEqual(readState('{"at":"x"}'), { at: null, by: '', c: 0, p: 0 });
  const ctx = { data, tableId: 'GFS_Filing', identity: ME };
  assert.deepEqual(watchActions(ctx, { key: 'bi:9' }, { at: 1, by: 'b', c: 0, p: 0 }),
    [['AddRecord', 'GFS_Filing', null, { User: ME, App: WATCH_APP, File: 'bi:9', Favorite: false, Folder: '', Value: '{"at":1,"by":"b","c":0,"p":0}' }]]);
  assert.equal(watchActions(ctx, { key: 'bi:2' }, { at: 1, by: 'b', c: 0, p: 0 })[0][0], 'UpdateRecord', 'jamais doublé');
  assert.deepEqual(unwatchActions(ctx, 'publipostage:7'), [['RemoveRecord', 'GFS_Filing', 1]], 'seule sa ligne, pas celle d\'un autre');
  assert.deepEqual(markActions(ctx, [{ row: 1, state: { at: 2, by: 'c', c: 1, p: 0 } }]), [['UpdateRecord', 'GFS_Filing', 1, { Value: '{"at":2,"by":"c","c":1,"p":0}' }]]);
});
