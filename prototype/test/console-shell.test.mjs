// Les commandes de fichiers de la console (lot 4 ; js/console/shell-*.js, contrats 6.4 point 48) : la lecture d'une ligne (guillemets, options, signes refusés),
// la lecture des chemins (`..`, `~`, accents et casse, jokers, un dossier et un fichier du même nom) et chaque commande sur une doublure de l'explorateur
// (`door`) qui range comme lui : ce qu'une commande demande à la porte, ce qu'elle dit, et ce qu'elle ne fait JAMAIS (écraser un nom, effacer pour de bon, écrire
// quand la porte est fermée). Les gestes eux-mêmes sont ceux de l'explorateur (essais du rangement) ; l'accord avec un vrai Grist est mesuré par
// labo/run-console-fichiers.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLine, splitFlags, quoteName } from '../js/console/shell-parse.js';
import { makeTree, lookup, walk, expand, hasWildcard, showPath } from '../js/console/shell-paths.js';
import { runLine } from '../js/console/shell-commands.js';
import { makeDoor, file } from './fake-door.mjs';

const { createI18n } = await import('../js/i18n/i18n.js');
const { t } = createI18n('fr');

const FILES = [file('pp:1', 'Contrat', ''), file('pp:2', 'Facture mars.pdf', 'Factures'), file('pp:3', 'Facture avril.pdf', 'Factures'),
  file('pp:4', 'Plan', 'Factures/2024'), file('cal:5', 'Contrat', '', 'cal'), file('pp:6', 'Été', ''), file('pp:7', 'Notes', 'Notes')];
const texts = result => result.out.map(line => `${line.kind}:${line.text}`);
async function run(door, line, extra = {}) {
  return runLine(line, { door, t, cwd: door.cwd(), previous: '', ...extra });
}

test('une ligne se coupe en mots : guillemets, barre oblique inverse, mots littéraux', () => {
  assert.deepEqual(parseLine('ls -l "Mes factures"').words, [{ text: 'ls', quoted: false }, { text: '-l', quoted: false }, { text: 'Mes factures', quoted: true }]);
  assert.deepEqual(parseLine("mv 'a b' c\\ d").words.map(word => word.text), ['mv', 'a b', 'c d']);
  assert.deepEqual(parseLine('echo "a \\"b\\" c"').words.map(word => word.text), ['echo', 'a "b" c']);
  assert.deepEqual(parseLine("rm 'l'\\''été'").words.map(word => word.text), ['rm', "l'été"]);
  assert.deepEqual(parseLine('').words, []);
  assert.deepEqual(parseLine('rm "" x').words.map(word => word.text), ['rm', '', 'x']);
  assert.equal(parseLine('rm *.pdf').words[1].quoted, false);
  assert.equal(parseLine('rm "*.pdf"').words[1].quoted, true);
});

test('une ligne mal fermée ou qui demande un signe de terminal est refusée, sans rien lire de travers', () => {
  assert.deepEqual(parseLine('ls "a'), { problem: 'quote', detail: '"' });
  assert.deepEqual(parseLine('ls a | wc'), { problem: 'operator', detail: '|' });
  assert.deepEqual(parseLine('ls a; ls b'), { problem: 'operator', detail: ';' });
  assert.deepEqual(parseLine('ls a && ls b'), { problem: 'operator', detail: '&&' });
  assert.deepEqual(parseLine('ls > fichier'), { problem: 'operator', detail: '>' });
  assert.deepEqual(parseLine('ls "a | b"').words.map(word => word.text), ['ls', 'a | b']);
  assert.deepEqual(parseLine('ls A&B').words.map(word => word.text), ['ls', 'A&B']);
});

test('les options se séparent des noms, « -- » les finit, un nom entre guillemets n\'en est jamais une', () => {
  const split = words => splitFlags(parseLine(words).words.slice(1), 'rl');
  assert.deepEqual([...split('rm -r -l a').flags].sort(), ['l', 'r']);
  assert.deepEqual([...split('rm -rl a').flags].sort(), ['l', 'r']);
  assert.deepEqual(split('rm -r a b').args.map(word => word.text), ['a', 'b']);
  assert.deepEqual(split('rm -- -r').args.map(word => word.text), ['-r']);
  assert.deepEqual(split('rm "-r" a').args.map(word => word.text), ['-r', 'a']);
  assert.equal(split('rm -x a').bad, '-x');
  assert.deepEqual(split('rm -').args.map(word => word.text), ['-']);
});

test('un nom s\'écrit de façon que la console le relise à l\'identique', () => {
  for (const name of ['simple', 'Facture mars.pdf', "l'été", 'a "b" c', 'a&b', 'x;y', 'Été']) {
    assert.equal(parseLine(`ls ${quoteName(name)}`).words[1].text, name, name);
  }
  assert.equal(quoteName('Été'), 'Été');
  assert.equal(quoteName('a b'), "'a b'");
});

const TREE = makeTree(FILES, ['', 'Factures', 'Factures/2024', 'Notes', 'Vide', 'Espaces', 'Espaces/Equipe'], 'fr');

test('les chemins se lisent comme dans un terminal : racine, ~, ., .., casse et accents', () => {
  assert.deepEqual(walk(TREE, 'Factures/2024', '..'), { dir: 'Factures', rest: [], named: null });
  assert.deepEqual(walk(TREE, '', '../..'), { dir: '', rest: [], named: null });
  assert.deepEqual(walk(TREE, 'Factures', '/Notes'), { dir: 'Notes', rest: [], named: 'Notes' });
  assert.deepEqual(walk(TREE, 'Factures', '~/Notes').dir, 'Notes');
  assert.deepEqual(walk(TREE, '', 'factures/2024').dir, 'Factures/2024');
  assert.deepEqual(walk(TREE, 'Factures', './2024/../2024').dir, 'Factures/2024');
  assert.deepEqual(walk(TREE, '', 'Factures/nouveau/sous'), { dir: 'Factures', rest: ['nouveau', 'sous'], named: null });
  assert.equal(showPath(''), '/');
  assert.equal(showPath('Factures/2024'), '/Factures/2024');
});

test('un nom désigne un dossier, un fichier, plusieurs fichiers ou rien ; un dossier et un fichier du même nom ne se confondent pas', () => {
  assert.deepEqual(lookup(TREE, '', 'Factures'), { kind: 'dir', path: 'Factures' });
  assert.equal(lookup(TREE, 'Factures', 'facture MARS.pdf').file.key, 'pp:2');
  assert.equal(lookup(TREE, '', 'ete').file.key, 'pp:6');
  assert.equal(lookup(TREE, '', 'ÉTÉ').file.key, 'pp:6');
  assert.equal(lookup(TREE, '', 'Contrat').kind, 'files');
  assert.deepEqual(lookup(TREE, '', 'Contrat').files.map(item => item.app), ['pp', 'cal']);
  assert.deepEqual(lookup(TREE, '', 'nouveau'), { kind: 'none', dir: '', name: 'nouveau', deep: false });
  assert.deepEqual(lookup(TREE, '', 'a/b'), { kind: 'none', dir: '', name: 'a', deep: true });
  const both = makeTree([...FILES, file('pp:8', 'Notes', '')], ['Notes'], 'fr');
  assert.equal(lookup(both, '', 'Notes').kind, 'both');
  assert.deepEqual(lookup(both, '', 'Notes/'), { kind: 'dir', path: 'Notes' });
});

test('un joker donne ce qui correspond dans le dossier, sans tenir compte de la casse ni des accents ; entre guillemets, ce n\'est plus un joker', () => {
  assert.deepEqual(expand(TREE, 'Factures', '*.pdf').matches.map(entry => entry.name), ['Facture avril.pdf', 'Facture mars.pdf']);
  assert.deepEqual(expand(TREE, '', 'F*').matches.map(entry => entry.kind + entry.name), ['dirFactures']);
  assert.deepEqual(expand(TREE, '', 'e?e').matches.map(entry => entry.name), ['Été']);
  assert.deepEqual(expand(TREE, '', 'Factures/*.PDF').matches.map(entry => entry.name).length, 2);
  assert.equal(expand(TREE, '', 'rien/*'), null);
  assert.equal(hasWildcard({ text: '*.pdf', quoted: false }), true);
  assert.equal(hasWildcard({ text: '*.pdf', quoted: true }), false);
});

test('pwd, ls, ls -l et cd lisent l\'arbre de l\'explorateur, et cd emmène l\'explorateur', async () => {
  const door = makeDoor({ files: FILES, folders: ['Vide'] });
  assert.deepEqual(texts(await run(door, 'pwd')), ['out:/']);
  const listing = await run(door, 'ls');
  assert.deepEqual(texts(listing), ['out:Factures/  Notes/  Vide/  Contrat  Contrat  Été']);
  assert.match((await run(door, 'ls -l Factures')).out[0].text, /^d {2}2024\/ {2}· {2}dossier, 1 fichier$/);
  assert.match((await run(door, 'ls -l Factures')).out[1].text, /^- {2}'Facture avril\.pdf' {2}· {2}type-pp {2}· {2}App pp$/);
  assert.deepEqual(texts(await run(door, 'ls Vide')), ['out:(vide)']);
  assert.deepEqual(texts(await run(door, 'ls nulle')), ['err:ls : « nulle » est introuvable.']);
  const moved = await run(door, 'cd Factures/2024');
  assert.equal(moved.cwd, 'Factures/2024');
  assert.deepEqual(door.state.calls.at(-1), ['goTo', 'Factures/2024']);
  assert.equal((await run(door, 'cd ..', { cwd: 'Factures/2024' })).cwd, 'Factures');
  assert.equal((await run(door, 'cd', { cwd: 'Factures' })).cwd, '');
  const back = await run(door, 'cd -', { cwd: 'Factures', previous: 'Notes' });
  assert.deepEqual([back.cwd, back.previous, texts(back)[0]], ['Notes', 'Factures', 'out:/Notes']);
  door.goTo('');
  assert.match(texts(await run(door, 'cd Contrat'))[0], /^err:cd : « Contrat » n’est pas un dossier\.$/);
  assert.match(texts(await run(door, 'cd Été'))[0], /^err:cd : « Été » n’est pas un dossier\.$/);
  assert.match(texts(await run(door, 'cd inconnu'))[0], /introuvable/);
});

test('mkdir crée un dossier, -p les dossiers parents, et refuse ce qui existe ou n\'a pas de parent ; un seul geste pour undo', async () => {
  const door = makeDoor({ files: FILES, folders: [] });
  assert.deepEqual(texts(await run(door, 'mkdir Archives')), ['ok:Dossier créé : /Archives']);
  assert.deepEqual(door.state.calls.filter(call => call[0] === 'makeFolder'), [['makeFolder', 'Archives']]);
  assert.match(texts(await run(door, 'mkdir Archives'))[0], /existe déjà/);
  assert.match(texts(await run(door, 'mkdir a/b/c'))[0], /n’existe pas/);
  assert.deepEqual(texts(await run(door, 'mkdir -p a/b/c')), ['ok:Dossier créé : /a/b/c']);
  assert.deepEqual([...door.state.folders].sort(), ['Archives', 'a', 'a/b', 'a/b/c']);
  assert.deepEqual(texts(await run(door, 'mkdir -p Archives')), []);
  assert.deepEqual(texts(await run(door, 'mkdir "Mes dossiers" Autre')), ['ok:Dossier créé : /Mes dossiers', 'ok:Dossier créé : /Autre']);
  assert.equal(door.state.calls.filter(call => call[0] === 'group').length, 6);
  const taken = await run(door, 'mkdir ARCHIVES/x');
  assert.equal(taken.out.length, 1);
  const refused = await run(door, 'mkdir factures', {});
  assert.match(refused.out.at(-1).text, /existe déjà/);
});

test('mkdir dit la phrase de l\'explorateur quand le geste est refusé, et ne crée rien', async () => {
  const door = makeDoor({ files: FILES });
  door.makeFolder = async () => { door.state.tap('Un autre dossier porte déjà ce nom à cet endroit.'); return undefined; };
  const result = await run(door, 'mkdir Neuf');
  assert.deepEqual(texts(result), ['note:Un autre dossier porte déjà ce nom à cet endroit.']);
});

test('mv déplace dans un dossier, un seul geste pour toute la ligne ; les jokers, les dossiers, les fichiers déjà là', async () => {
  const door = makeDoor({ files: FILES });
  const result = await run(door, 'mv Notes Factures/*.pdf Facture');
  assert.match(texts(result)[0], /^err:mv : « Facture » n’est pas un dossier qui existe/);
  assert.deepEqual(door.state.calls.filter(call => call[0] !== 'group'), []);
  const into = await run(door, 'mv Factures/*.pdf Notes');
  assert.deepEqual(texts(into), ['ok:2 éléments sont déplacés dans « /Notes ».']);
  assert.deepEqual(door.state.files.filter(item => item.folder === 'Notes').map(item => item.key).sort(), ['pp:2', 'pp:3', 'pp:7']);
  assert.equal(door.state.calls.filter(call => call[0] === 'group').length, 1);
  const one = await run(door, 'mv "Notes/Facture mars.pdf" /');
  assert.deepEqual(texts(one), ['ok:« Facture mars.pdf » est déplacé dans /.']);
  assert.match(texts(await run(door, 'mv Notes/Facture\\ mars.pdf /'))[0], /introuvable/);
  const same = await run(door, 'mv Notes/Facture\\ avril.pdf Notes');
  assert.deepEqual(texts(same), ['err:« Facture avril.pdf » est déjà dans ce dossier.']);
  const inside = await run(door, 'mv Factures Factures/2024');
  assert.deepEqual(texts(inside), ['err:« Factures » ne peut pas aller dans lui-même ni dans un de ses sous-dossiers.']);
  const folder = await run(door, 'mv Factures Notes');
  assert.deepEqual(texts(folder), ['ok:« Factures » est déplacé dans /Notes.']);
  assert.equal(door.state.files.find(item => item.key === 'pp:4').folder, 'Notes/Factures/2024');
});

test('mv ne fait pas deux fois le geste d\'un fichier que son dossier emporte', async () => {
  const door = makeDoor({ files: FILES, folders: ['Cible'] });
  await run(door, 'mv Factures Factures/* Cible');
  assert.deepEqual(door.state.calls.filter(call => call[0] === 'moveFile'), []);
  assert.deepEqual(door.state.calls.filter(call => call[0] === 'moveFolder').map(call => call[1]), ['Factures', 'Factures/2024']);
});

test('mv ancien nouveau renomme sur place, sans rien écraser, et refuse de renommer en déplaçant', async () => {
  const door = makeDoor({ files: FILES });
  assert.deepEqual(texts(await run(door, 'mv Notes Carnet')), ['ok:« Notes » s’appelle maintenant « Carnet ».']);
  assert.deepEqual(door.state.calls.at(-1), ['renameFolder', 'Notes', 'Carnet']);
  assert.deepEqual(texts(await run(door, 'mv Été Hiver')), ['ok:« Été » s’appelle maintenant « Hiver ».']);
  assert.equal(door.state.files.find(item => item.key === 'pp:6').name, 'Hiver');
  assert.deepEqual(texts(await run(door, 'mv Hiver Plan')), ['err:Le nom « Plan » est déjà pris à cet endroit : rien n’est écrasé.']);
  assert.match(texts(await run(door, 'mv Hiver Rapport'))[0], /^ok:/);
  assert.deepEqual(texts(await run(door, 'mv Factures Notes/Neuf')), ['err:mv : « Factures » ne change pas de dossier en même temps que de nom. Déplacez-le, puis renommez-le.']);
  assert.match(texts(await run(door, 'mv Rapport Factures/*.pdf'))[0], /n’est pas un dossier qui existe|déjà pris/);
  assert.match(texts(await run(door, 'mv Notes'))[0], /^err:mv :/);
  assert.match(texts(await run(door, 'mv Contrat Autre'))[0], /plusieurs fichiers s’appellent « Contrat » \(App pp, App cal\)/);
  assert.match(texts(await run(door, 'mv Facture* x'))[0], /^err:mv : « x » n’est pas un dossier qui existe/);
});

test('un nom de fichier déjà pris n\'est jamais écrasé', async () => {
  const door = makeDoor({ files: [file('pp:1', 'A', ''), file('pp:2', 'B', '')] });
  assert.deepEqual(texts(await run(door, 'mv A B')), ['err:Le nom « B » est déjà pris à cet endroit : rien n’est écrasé.']);
  assert.deepEqual(door.state.calls.filter(call => call[0] !== 'group'), []);
});

test('cp copie dans un dossier, ou à côté du fichier sans dossier ; un dossier ne se copie pas ; une app qui ne sait pas copier le dit', async () => {
  const door = makeDoor({ files: [...FILES, file('cl:9', 'Verrouillé', '', 'closed')], folders: ['Cible'] });
  assert.deepEqual(texts(await run(door, 'cp Été Cible')), ['ok:« Été » est copié : « Copie de Été ».']);
  assert.deepEqual(door.state.calls.filter(call => call[0] === 'copyFile'), [['copyFile', 'pp:6', 'Cible']]);
  assert.deepEqual(texts(await run(door, 'cp Factures/Facture\\ mars.pdf')), ['ok:« Facture mars.pdf » est copié : « Copie de Facture mars.pdf ».']);
  assert.deepEqual(texts(await run(door, 'cp "Factures/Facture avril.pdf"')), ['ok:« Facture avril.pdf » est copié : « Copie de Facture avril.pdf ».']);
  assert.deepEqual(door.state.calls.filter(call => call[0] === 'copyFile').at(-1), ['copyFile', 'pp:3', 'Factures']);
  assert.match(texts(await run(door, 'cp Factures Cible'))[0], /un dossier ne se copie pas/);
  assert.match(texts(await run(door, 'cp Verrouillé Cible'))[0], /App closed ne dit pas encore à .* comment copier « Verrouillé »/);
  assert.match(texts(await run(door, 'cp Été Notes/'))[0], /^ok:/);
  assert.match(texts(await run(door, 'cp Été Neuf'))[0], /^err:cp : « Neuf » n’est pas un dossier qui existe/);
  const fresh = makeDoor({ files: FILES, folders: ['Cible'] });
  const many = await run(fresh, 'cp Factures/*.pdf Cible');
  assert.deepEqual(texts(many).slice(-1), ['ok:2 copies sont faites.']);
  assert.equal(fresh.state.calls.filter(call => call[0] === 'group').length, 1);
});

test('rm met à la corbeille, n\'efface rien pour de bon, demande -r pour un dossier et refuse un dossier plein', async () => {
  const door = makeDoor({ files: [...FILES, file('cl:9', 'Verrouillé', '', 'closed')], folders: ['Vide'] });
  assert.deepEqual(texts(await run(door, 'rm Factures/*.pdf')), ['ok:2 fichiers sont à la corbeille.']);
  assert.deepEqual(door.state.trashed, ['pp:3', 'pp:2']);
  assert.match(texts(await run(door, 'rm Vide'))[0], /est un dossier\. Avec -r/);
  assert.deepEqual(texts(await run(door, 'rm -r Vide')), ['ok:Le dossier « Vide » est supprimé.']);
  assert.deepEqual(texts(await run(door, 'rm -r Notes')), ['note:Ce dossier contient encore des fichiers.', 'err:Rien n’a été écrit : la raison est dite dans la ligne grise.']);
  assert.deepEqual(texts(await run(door, 'rm Verrouillé')), ['err:rm : « Verrouillé » reste là. L’app doit être ouverte.']);
  assert.match(texts(await run(door, 'rm *.zip'))[0], /rien ne correspond à « \*\.zip »/);
  assert.match(texts(await run(door, 'rm'))[0], /il manque un nom/);
  assert.deepEqual(texts(await run(door, 'rm "*"')).length, 1);
  assert.match(texts(await run(door, 'rm /'))[0], /la racine « \/ » ne se change pas/);
  assert.equal(door.state.files.find(item => item.key === 'pp:4') !== undefined, true);
});

test('rmdir ne supprime qu\'un dossier vide ; undo et redo passent par la pile de l\'explorateur', async () => {
  const door = makeDoor({ files: FILES, folders: ['Vide'] });
  assert.deepEqual(texts(await run(door, 'rmdir Vide')), ['ok:Le dossier « Vide » est supprimé.']);
  assert.match(texts(await run(door, 'rmdir Contrat'))[0], /^err:rmdir : plusieurs fichiers s’appellent/);
  assert.match(texts(await run(door, 'rmdir Été'))[0], /^err:rmdir : « Été » n’est pas un dossier\.$/);
  assert.deepEqual(texts(await run(door, 'rmdir Factures'))[0], 'note:Ce dossier contient encore des fichiers.');
  assert.deepEqual(texts(await run(door, 'undo')), ['note:Annulé : dernier geste.']);
  assert.equal(door.state.undone, 1);
  assert.deepEqual(texts(await run(door, 'redo')), ['ok:C’est refait.']);
});

test('une porte fermée refuse toute commande qui écrit, avant de rien lire ; celles qui lisent marchent', async () => {
  const door = makeDoor({ files: FILES, lock: { text: 'Ce document est en lecture seule.' } });
  for (const line of ['mkdir A', 'mv Notes Factures', 'cp Été Notes', 'rm Été', 'rmdir Notes', 'undo']) {
    assert.deepEqual(texts(await run(door, line)), ['err:Ce document est en lecture seule.'], line);
  }
  assert.deepEqual(door.state.calls, []);
  assert.deepEqual(door.state.reads, []);
  assert.equal((await run(door, 'ls')).out.length, 1);
});

test('la liste se relit avant une commande qui écrit, et seulement si elle est vieille pour une qui lit', async () => {
  const door = makeDoor({ files: FILES });
  await run(door, 'ls');
  await run(door, 'mkdir X');
  assert.deepEqual(door.state.reads, [false, true]);
});

test('une commande inconnue, une option inconnue, un guillemet ouvert et un signe de terminal se disent ; une ligne vide et clear ne font rien d\'autre', async () => {
  const door = makeDoor({ files: FILES });
  assert.deepEqual(texts(await run(door, 'cat x')), ['err:Commande inconnue : cat. Tapez « help » pour la liste.']);
  assert.deepEqual(texts(await run(door, 'toString')), ['err:Commande inconnue : toString. Tapez « help » pour la liste.']);
  assert.deepEqual(texts(await run(door, 'ls -z')), ['err:ls : l’option « -z » n’existe pas.']);
  assert.deepEqual(texts(await run(door, 'ls "x')), ['err:Un guillemet (") n’est pas refermé.']);
  assert.match(texts(await run(door, 'ls | grep x'))[0], /^err:« \| » n’existe pas dans cette console/);
  assert.deepEqual((await run(door, '   ')).out, []);
  assert.equal((await run(door, 'clear')).clear, true);
  assert.deepEqual(door.state.calls, []);
});

test('help liste les commandes, et dit chacune ; une commande qui n\'existe pas est dite', async () => {
  const door = makeDoor({ files: FILES });
  const all = texts(await run(door, 'help'));
  for (const name of ['pwd', 'ls', 'cd', 'mkdir', 'mv', 'cp', 'rm', 'rmdir', 'undo', 'redo', 'clear', 'help']) assert.ok(all.some(line => line.includes(`out:${name} `)), name);
  assert.match(texts(await run(door, 'help rm'))[0], /met des fichiers à la corbeille/);
  assert.match(texts(await run(door, 'help zz'))[0], /Commande inconnue/);
});

test('les phrases que l\'explorateur dit pendant une commande se gardent dans le journal, sous la réponse', async () => {
  const door = makeDoor({ files: FILES });
  door.moveFile = async () => { door.state.tap('Ce fichier ne peut pas être déplacé.'); return undefined; };
  assert.deepEqual(texts(await run(door, 'mv Été Notes')), ['note:Ce fichier ne peut pas être déplacé.', 'err:Rien n’a été écrit : la raison est dite dans la ligne grise.']);
});
