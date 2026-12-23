// Le clic droit dans le vide de la liste (js/explorer/explorer-context.js) et les articles du menu « Nouveau » qu'il ouvre (js/explorer/explorer-menus.js, `newItems`), en code
// pur : ce qui compte pour du vide, où le menu s'ouvre, et le contenu du menu, le même que celui du bouton. Le menu sous le vrai pointeur, à la vraie souris, se mesure dans
// le labo (labo/run-nouveau-clic-droit.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { blankPoint } from '../js/explorer/explorer-context.js';
import { newItems } from '../js/explorer/explorer-menus.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
// La zone de la liste : à (10, 20), 400 × 300 de contenu (la barre de défilement, plus large, est en dehors).
const scroll = { getBoundingClientRect: () => ({ left: 10, top: 20 }), clientWidth: 400, clientHeight: 300 };
// Une cible qui sait dire dans lequel des sélecteurs demandés elle se trouve (`inside` : les sélecteurs simples qu'elle ou un parent porte).
const target = (...inside) => ({ closest: selector => (selector.split(',').map(part => part.trim()).some(part => inside.includes(part)) ? {} : null) });
const click = (on, x = 100, y = 100) => ({ target: on, clientX: x, clientY: y });

test('le clic droit dans le vide (sous les lignes, entre les vignettes, une liste vide) rend le point du pointeur', () => {
  assert.deepEqual(blankPoint(click(target()), scroll), { x: 100, y: 100 });
  assert.deepEqual(blankPoint(click(target(), 10, 20), scroll), { x: 10, y: 20 }, 'le coin de la zone en fait partie');
  assert.deepEqual(blankPoint(click(target(), 409, 319), scroll), { x: 409, y: 319 }, 'et son dernier point');
});

test('sur une ligne, un titre de colonne, un bouton, un lien, un champ : rien (la ligne garde son menu, le reste celui du navigateur)', () => {
  for (const what of ['[data-key]', '[data-sort]', 'button', 'a', 'input', 'label', 'select', 'textarea']) {
    assert.equal(blankPoint(click(target(what)), scroll), null, what);
  }
});

test('hors de la zone (la barre de défilement, un point que le navigateur ne donne pas) : rien, le menu du navigateur reste', () => {
  assert.equal(blankPoint(click(target(), 410, 100), scroll), null, 'la barre de défilement est à droite du contenu');
  assert.equal(blankPoint(click(target(), 100, 320), scroll), null, 'en dessous du contenu');
  assert.equal(blankPoint(click(target(), 9, 100), scroll), null);
  assert.equal(blankPoint(click(target(), 100, 19), scroll), null);
  assert.equal(blankPoint({ target: target(), clientX: undefined, clientY: undefined }, scroll), null);
  assert.equal(blankPoint({ target: target(), clientX: NaN, clientY: 50 }, scroll), null);
  assert.equal(blankPoint({ target: null, clientX: 100, clientY: 100 }, scroll), null);
  assert.equal(blankPoint({ target: {}, clientX: 100, clientY: 100 }, scroll), null, 'une cible sans `closest` (un nœud de texte) n\'est pas du vide');
});

// Le contexte d'un menu « Nouveau » de poche : les gestes se notent dans `calls`.
function context(extra = {}) {
  const calls = [];
  const opts = {
    newTypes: () => [{ label: 'Document', icon: 'doc', family: 'doc', app: 'publipostage' }, { label: 'Formulaire', icon: 'form', family: 'form', greyed: true, hint: 'Ouvrez Form+' }],
    importTypes: () => [{ label: 'Word', icon: 'doc', greyed: false }, { label: 'Excel', icon: 'grid', greyed: true, hint: 'bientôt', reason: 'Excel n\'est pas encore lu.' }],
    onNew: entry => calls.push(['new', entry.label]), onImport: entry => calls.push(['import', entry.label]), onTemplates: () => calls.push(['templates']), ...extra,
  };
  return { calls, x: { t, opts, newFolder: () => calls.push(['folder']) } };
}

test('« Nouveau » : un dossier, un trait, un article par type, un trait, « Depuis un modèle… », « Importer » avec son sous-menu ; chaque clic appelle son geste', () => {
  const { x, calls } = context();
  const items = newItems(x);
  assert.deepEqual(items.map(item => (item === '-' ? '-' : item.label)), [t('ex.newFolder'), '-', 'Document', 'Formulaire', '-', t('ex.templates'), t('ex.import')]);
  for (const at of [0, 2, 3, 5]) items[at].run();
  items.at(-1).submenu[0].run();
  assert.deepEqual(calls, [['folder'], ['new', 'Document'], ['new', 'Formulaire'], ['templates'], ['import', 'Word']]);
  assert.deepEqual([items[3].greyed, items[3].hint], [true, 'Ouvrez Form+'], 'un type grisé reste là, grisé, avec sa mention');
  const [word, , excel] = items.at(-1).submenu;
  assert.equal(items.at(-1).submenu[1], '-', 'les formats prêts d\'abord, ceux dont l\'app manque ensuite, sous un trait');
  assert.deepEqual([word.title, excel.title, excel.greyed], [null, 'Excel n\'est pas encore lu.', true], 'un format grisé dit sa raison en infobulle');
});

test('« Nouveau » sans type de fichier ni format à importer : le dossier et « Depuis un modèle… » seuls, pas de sous-menu', () => {
  const { x } = context({ newTypes: () => [], importTypes: () => [] });
  assert.deepEqual(newItems(x).map(item => (item === '-' ? '-' : item.label)), [t('ex.newFolder'), '-', t('ex.templates')]);
});

// Quand rien ne peut s'enregistrer (js/explorer/explorer-write-lock.js) : « Nouveau dossier » est grisé comme ses voisins, avec la mention et la raison, et le clic dit la
// raison au lieu de commencer un geste qui s'arrêterait de lui-même (labo/run-acces-none.mjs, dans un vrai Grist).
const NO_ACCESS = { text: t('gfs.needsFullAccess'), hint: t('gfs.needsFullAccessHint'), access: true };
const READ_ONLY = { text: t('mod.readonly'), hint: t('files.readonlyHint'), access: false };

test('« Nouveau » sans l\'accès complet : le dossier, « Depuis un modèle… » et « Importer » sont grisés avec la même mention que les types ; le clic dit la raison, rien ne démarre', () => {
  const notices = [];
  const { x, calls } = context({ writeLock: () => NO_ACCESS, notice: text => notices.push(text) });
  const items = newItems(x);
  const [folder, , document, , , templates, imports] = items;
  for (const item of [folder, templates, imports]) assert.deepEqual([item.greyed, item.hint], [true, NO_ACCESS.hint], item.label);
  assert.equal(folder.title, NO_ACCESS.text, 'l\'infobulle dit la raison en entier');
  assert.ok(Array.isArray(imports.submenu) && imports.submenu.length === 3, '« Importer » garde son sous-menu : grisé, jamais masqué');
  folder.run(); templates.run();
  assert.deepEqual(notices, [NO_ACCESS.text, NO_ACCESS.text]);
  assert.deepEqual(calls, [], 'ni la fenêtre du dossier ni la galerie ne s\'ouvrent');
  assert.equal(document.greyed, undefined, 'les types gardent leur grisé à eux (js/broker/entries.js)');
});

test('« Nouveau » dans un document en lecture seule (ou aux tables d\'avant, ou préparé par une version plus récente) : seul le dossier est grisé, avec « Lecture seule » et la phrase du contrôleur', () => {
  const notices = [];
  const { x, calls } = context({ writeLock: () => READ_ONLY, notice: text => notices.push(text) });
  const items = newItems(x);
  const folder = items[0];
  assert.deepEqual([folder.greyed, folder.hint, folder.title], [true, t('files.readonlyHint'), READ_ONLY.text]);
  folder.run();
  assert.deepEqual(notices, [READ_ONLY.text]);
  assert.deepEqual(calls, []);
  const [, , , , , templates, imports] = items;
  assert.deepEqual([templates.greyed, templates.hint, imports.greyed, imports.hint], [undefined, undefined, undefined, undefined], 'l\'app que l\'on ouvre sait elle-même qu\'elle est en lecture seule');
  templates.run();
  assert.deepEqual(calls, [['templates']]);
});

test('« Nouveau » quand tout s\'écrit : rien n\'est grisé, le dossier s\'ouvre', () => {
  const { x, calls } = context({ writeLock: () => null });
  const [folder] = newItems(x);
  assert.deepEqual([folder.greyed, folder.hint, folder.title], [undefined, undefined, undefined]);
  folder.run();
  assert.deepEqual(calls, [['folder']]);
});

// « Nouveau » tient sur neuf lignes (23/12, changement 8 de l'audit de l'interface ; contrats 6.4 point 58) : ce qui est prêt à créer d'abord ; les types dont l'app est à
// installer sous « Autres types », les trois modules qu'on crée une fois sous une ligne. Tout reste là, grisé ou non : rien n'est retiré.
const TYPES = [
  { label: 'Document', icon: 'doc', family: 'doc', app: 'publipostage' },
  { label: 'Formulaire', icon: 'form', greyed: true, hint: 'à installer', focus: 'app:form', needs: 'Form+', reason: 'Installez Form+ pour créer ce fichier.' },
  { label: 'Rapport BI', icon: 'chart', greyed: true, hint: 'à installer', focus: 'app:bi', needs: 'Grist-BI', reason: 'Installez Grist-BI pour créer ce fichier.' },
  { label: 'Annuaire', icon: 'annuaire', kind: 'annuaire', hint: 'personnes et structures' }, { label: 'Guide', icon: 'guide', kind: 'guide' },
  { label: 'Répertoire…', icon: 'cards', kind: 'repertoire' }, { label: 'Script Python', icon: 'code', kind: 'script', hint: 'lit et propose' },
];

test('« Nouveau » : les types prêts, « Autres types » avec leur nombre, les trois modules sous une ligne ; un clic dans un sous-menu crée ce qu\'il dit', () => {
  const { x, calls } = context({ newTypes: () => TYPES });
  const items = newItems(x);
  assert.deepEqual(items.map(item => (item === '-' ? '-' : item.label)), [t('ex.newFolder'), '-', 'Document', 'Script Python', t('ex.otherTypes'), '-', t('ex.once'), '-',
    t('ex.templates'), t('ex.import')]);
  const script = items[3];
  assert.deepEqual([script.hint, script.title], ['', 'lit et propose'], 'le rappel d\'un module passe dans l\'infobulle');
  const [others, once] = [items[4], items[6]];
  assert.equal(others.hint, t('ex.otherTypes.hint', { n: 2 }));
  assert.deepEqual(others.submenu.map(item => [item.label, item.greyed, item.hint, item.title]),
    [['Formulaire', true, 'Form+', 'Installez Form+ pour créer ce fichier.'], ['Rapport BI', true, 'Grist-BI', 'Installez Grist-BI pour créer ce fichier.']]);
  assert.deepEqual(once.submenu.map(item => [item.label, item.hint]), [['Annuaire', 'personnes et structures'], ['Guide', undefined], ['Répertoire…', undefined]]);
  others.submenu[0].run(); once.submenu[2].run(); script.run();
  assert.deepEqual(calls, [['new', 'Formulaire'], ['new', 'Répertoire…'], ['new', 'Script Python']], 'un type à installer garde son clic : il mène à son app');
});

test('« Nouveau » : un seul type à installer, ou un seul module, reste dans le menu ; sans accès complet la ligne des modules est grisée et garde son sous-menu', () => {
  const one = newItems(context({ newTypes: () => TYPES.filter(entry => ['Document', 'Formulaire', 'Guide'].includes(entry.label)) }).x);
  assert.deepEqual(one.filter(item => item !== '-').map(item => item.label), [t('ex.newFolder'), 'Document', 'Formulaire', 'Guide', t('ex.templates'), t('ex.import')]);
  const shut = newItems(context({ newTypes: () => TYPES, writeLock: () => NO_ACCESS, notice() {} }).x).find(item => item.label === t('ex.once'));
  assert.deepEqual([shut.greyed, shut.hint, shut.submenu.length], [true, NO_ACCESS.hint, 3]);
});
