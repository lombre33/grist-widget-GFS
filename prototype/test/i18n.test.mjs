// Les textes : même lot en français et en anglais, pluriels par {n|singulier|pluriel}.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createI18n, STRING_TABLES } from '../js/i18n/i18n.js';

test('chaque texte existe en français et en anglais, avec les mêmes variables', () => {
  const fr = Object.keys(STRING_TABLES.fr);
  const en = Object.keys(STRING_TABLES.en);
  assert.deepEqual(fr.filter(k => !en.includes(k)), [], 'absents en anglais');
  assert.deepEqual(en.filter(k => !fr.includes(k)), [], 'absents en français');
  const vars = text => [...new Set([...text.matchAll(/\{(\w+)[|}]/g)].map(m => m[1]))].sort().join(',');
  for (const key of fr) assert.equal(vars(STRING_TABLES.fr[key]), vars(STRING_TABLES.en[key]), key);
});

// Deux fichiers qui déclarent la même clé : le dernier fusionné écrase l'autre sans rien dire (04/12 : « nt.menu » d'un nouvel article s'affichait « Notifications », la clé
// de la cloche). Chaque clé s'écrit donc exactement deux fois dans le dossier : une en français, une en anglais. Seul `i18n-marque.js` en redit : ses textes sont ceux de GFS
// sans la marque (`?marque=0`), posés par-dessus les autres exprès.
test('aucune clé de texte n\'est déclarée par deux endroits : chacune s\'écrit une fois en français et une fois en anglais dans tout le dossier i18n', () => {
  const dir = new URL('../js/i18n/', import.meta.url);
  const seen = new Map();
  for (const file of readdirSync(dir).filter(name => name.endsWith('.js') && name !== 'i18n-marque.js')) {
    for (const [, key] of readFileSync(new URL(file, dir), 'utf8').matchAll(/^\s+'([A-Za-z0-9_.-]+)':/gm)) seen.set(key, [...(seen.get(key) || []), file]);
  }
  const twice = [...seen].filter(([, files]) => files.length !== 2 || files[0] !== files[1]);
  assert.deepEqual(twice.map(([key, files]) => `${key} : ${files.join(', ')}`), []);
});

test('pluriels : zéro et un sont au singulier en français, un seul l\'est en anglais', () => {
  const fr = createI18n('fr').t;
  const en = createI18n('en').t;
  assert.equal(fr('ex.fileCount', { n: 0 }), '0 fichier');
  assert.equal(fr('ex.fileCount', { n: 1 }), '1 fichier');
  assert.equal(fr('ex.fileCount', { n: 3 }), '3 fichiers');
  assert.equal(en('ex.fileCount', { n: 0 }), '0 files');
  assert.equal(en('ex.fileCount', { n: 1 }), '1 file');
});

test('variables, texte inconnu et langue inconnue', () => {
  const { t, lang } = createI18n('de');
  assert.equal(lang, 'fr');
  assert.equal(t('gfs.loading', { app: 'Publipostage+' }), 'Publipostage+ se charge…');
  const warnings = [];
  const original = console.warn;
  console.warn = message => warnings.push(message);
  try { assert.equal(t('absent.cle'), 'absent.cle'); t('absent.cle'); } finally { console.warn = original; }
  assert.equal(warnings.length, 1, 'un seul avertissement par texte inconnu');
});

test('le français parle de « modèle », jamais de « template »', () => {
  for (const [key, text] of Object.entries(STRING_TABLES.fr)) assert.doesNotMatch(text, /template/i, key);
});

// Décision du porteur du 09/11 (« Vous partout ») : les textes français de GFS vouvoient, comme les apps et le guide des apps.
// L'anglais ne change pas. Un texte à la 3e personne qui décrit un geste (« Retire les règles… ») n'est pas un impératif :
// il est listé ici, avec sa raison, pour que tout autre tutoiement soit refusé.
const TROISIEME_PERSONNE = new Set([
  'weight.pjTip', 'rights.act.remove.hint', 'rights.act.sharing.hint', 'rights.act.unsharing.hint',
  'theme.acces.tip', 'gfs.needsFullAccessHint', 'mod.needsApp', 'ex.lockedApp', 'ex.lockedExtension',
  'copy.done', 'copy.doneIn', 'so.level.live', 'so.level.stop.hint', 'mod.mode.cdnRefused',
  'mod.native.copy', 'mod.native.missing', 'so.tab.none.folder', // le nom « copie » (« Copie figée », « Copie indisponible : … », le niveau « Copie à jour »), pas l'impératif de « copier »
  'dep.d.ok', 'dep.src.noCopy', // idem : « Copie intacte », « Copie indisponible »
  'gd.type.request', // le nom du type « Demande » (une démarche qu'on demande), pas l'impératif de « demander »
  'an.sub.refreshHint', 'an.sub.refreshNoDate', 'an.sub.stamp', 'an.sub.stampNoDate', // le nom « copie » (« copie du 20/11 »), pas l'impératif de « copier »
  'at.decor.wm.p3', // le mot du filigrane « COPIE » (un texte tout fait à poser sur la page), pas l'impératif de « copier »
  // l'aide de la console de fichiers : « cd : change de dossier » décrit ce que fait la commande (3e personne), comme une page de manuel
  'cs.sh.help.cd', 'cs.sh.help.mkdir', 'cs.sh.help.mv', 'cs.sh.help.cp', 'cs.sh.help.rmdir', 'cs.sh.help.outro',
]);
const PRONOM_TU = /(^|[^\p{L}])(?:(?:tu|toi|ton|ta|tes|te|tien|tiens|tienne|tiennes)(?![\p{L}])|t[’'](?=\p{L}))/iu;
const IMPERATIF_TU = /(^|[.:;!?«»(—–]\s*|\s-\s|,\sn[’'])(?:n[’'])?(?:double-)?(ajoute|attends|choisis|clique|colle|copie|demande|ouvre|recharge|réessaie|sélectionne|essaie|vérifie|garde|tape|écris|lis|retire|dépose|glisse|donne|réponds|fais|passe|enregistre|regarde|prends|mets|va|reviens|coche|décoche|saisis|entre|indique|nomme|renomme|déplace|supprime|crée|change|trouve|utilise|appuie|laisse|continue|annule|valide|confirme|accepte|refuse|relis|reprends|commence|termine|ferme|lance|teste|connecte|autorise|accorde|envoie|reçois|transmets|invite|partage|active|désactive|cherche|note|patiente|contacte|consulte|affine|relie|importe|télécharge|range|compare|recommence)\b/iu;
const FORME_TU = /\b(peux|veux|dois|sais|vas|verras|pourras|devras|auras|seras|as-tu|es-tu)\b|\b\p{L}+(?:e|s)-(?:le|la|les|en|y|moi|toi|lui|leur)\b/iu;

test('le français de GFS vouvoie : ni « tu », « ton », « t’ », ni impératif à la 2e personne du singulier', () => {
  const fautes = [];
  for (const [key, text] of Object.entries(STRING_TABLES.fr)) {
    if (PRONOM_TU.test(text) || FORME_TU.test(text)) fautes.push(`${key} : ${text}`);
    else if (IMPERATIF_TU.test(text) && !TROISIEME_PERSONNE.has(key)) fautes.push(`${key} : ${text}`);
  }
  assert.deepEqual(fautes, [], 'textes encore au tutoiement');
  assert.ok(Object.values(STRING_TABLES.fr).filter(text => /\b(vous|votre|vos)\b/iu.test(text)).length >= 30, 'le vouvoiement est bien présent');
});

test('la liste des textes à la 3e personne ne garde que des clés qui existent', () => {
  for (const key of TROISIEME_PERSONNE) assert.ok(key in STRING_TABLES.fr, key);
});

test('le bas de la fenêtre du lien parle de la même « instance » de Grist : « le même Grist » laissait croire au même document (retour du 25/11)', () => {
  for (const [language, word] of [['fr', /même instance de Grist/], ['en', /same Grist instance/]]) {
    const foot = createI18n(language).t('so.foot');
    assert.match(foot, word, language);
    assert.doesNotMatch(foot, /(même|same) Grist\.?$/, `${language} : pas « le même Grist » seul`);
  }
});

// Audit du 15/12 (défauts 10, 11, 14 et 19) : un texte lu par une personne qui découvre GFS ne raconte ni l'histoire du projet ni un état disparu, et ne dit pas
// faux. Les phrases corrigées ne reviennent pas.
test('aucun texte ne raconte l\'histoire du projet : ni « comme aujourd\'hui », ni « l\'audit du 25 novembre » ; « preuve de concept » reste là où il tient lieu de pastille', () => {
  const histoire = /comme aujourd.hui|\bd.aujourd.hui|(as|like) today|today.s (card|widget)|audit du \d+ \p{L}+|(the )?\p{L}+ \d+ audit/iu;
  for (const language of ['fr', 'en']) {
    for (const [key, text] of Object.entries(STRING_TABLES[language])) assert.doesNotMatch(text, histoire, `${language} ${key}`);
  }
  const dir = new URL('../manifestes/', import.meta.url);
  for (const file of readdirSync(dir).filter(name => name.endsWith('.json'))) {
    const manifest = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
    for (const language of ['fr', 'en']) assert.doesNotMatch(manifest.texte[language], histoire, `${file} ${language}`);
    // Form+ et Automation+ n'ont pas de pastille de niveau tant qu'elles ne sont pas dans l'alpha (décision du 18/11) : « (preuve de concept) » est alors le seul signe de leur état.
    if (!manifest.maturite) {
      assert.match(manifest.texte.fr, /preuve de concept/, `${file} : sans pastille, le texte dit où en est l'app`);
      assert.match(manifest.texte.en, /proof of concept/, `${file} : sans pastille, le texte dit où en est l'app`);
    }
  }
});

test('un texte ne promet pas que GFS ne modifie jamais la table des personnes ou des démarches : « Modifier », « Ajouter » et « Marquer comme vérifiée » y écrivent', () => {
  const faux = /ne la modifie pas|sans (jamais )?la modifier|never changes? it|reads (it|the table)[^.]*(never|not) chang|without changing it|and never changes/i;
  for (const key of ['an.none.text', 'an.table.note', 'an.table.details', 'gd.table.note', 'gd.table.details', 'gd.set.tableHint']) {
    for (const language of ['fr', 'en']) assert.doesNotMatch(STRING_TABLES[language][key], faux, `${language} ${key}`);
  }
});

// Un seul mot pour fermer une fenêtre où tout est déjà enregistré : « Fermer ». « Terminé » reste là où le bouton valide un brouillon (la fenêtre des types du guide, avec
// son « Annuler ») ou dans l'Atelier PDF, que son chantier traite à part.
test('« Compris » et « D\'accord » ne ferment plus rien ; « Terminé » n\'est gardé que là où il valide un brouillon', () => {
  const garde = new Set(['gd.types.done', 'at.decor.done', 'at.ed.done']);
  for (const [key, text] of Object.entries(STRING_TABLES.fr)) {
    if (/^(Terminé|Compris|D’accord)$/.test(text)) assert.ok(garde.has(key), `${key} : « ${text} » doit dire « Fermer »`);
  }
  assert.equal(STRING_TABLES.fr['share.done'], 'Fermer');
  assert.equal(STRING_TABLES.en['share.done'], 'Close');
  assert.equal(STRING_TABLES.fr['rights.ask.ok'], 'Fermer');
  assert.equal(STRING_TABLES.en['rights.ask.ok'], 'Close');
});

test('un interrupteur porte ce qu\'il règle, jamais son état : « Ma présence » dit « Chacun peut se masquer », pas « Activée »', () => {
  assert.match(STRING_TABLES.fr['an.opt.presenceOn'], /masquer/);
  assert.match(STRING_TABLES.en['an.opt.presenceOn'], /hide/);
});

// 700 × 400 : la ligne de « Accessibilité renforcée » (fenêtre « Thème ») ne montre que ~50 signes avant de se couper en « … » (mesuré dans un vrai Grist le 17/12).
test('la description de « Accessibilité renforcée » tient sur sa ligne à 700 px', () => {
  assert.ok(STRING_TABLES.fr['theme.acces.d'].length <= 48, STRING_TABLES.fr['theme.acces.d']);
  assert.ok(STRING_TABLES.en['theme.acces.d'].length <= 48, STRING_TABLES.en['theme.acces.d']);
});

// Audit du 15/12 (défaut 19) : « Email : adam@… » en anglais gardait l'espace de la ponctuation française. Le séparateur de la liste étroite de l'annuaire vit dans la feuille de
// style (`content: attr(data-label)`) : il a sa variante anglaise, et l'espace avant les deux-points est insécable en français.
test('la liste étroite de l\'annuaire écrit « libellé : valeur » en français (espace insécable) et « label: value » en anglais', () => {
  const css = readFileSync(new URL('../css/annuaire.css', import.meta.url), 'utf8');
  assert.match(css, /\.an-pe-col::before \{ content: attr\(data-label\) "\\00a0: "/);
  assert.match(css, /:lang\(en\) \.an-pe-col::before \{ content: attr\(data-label\) ": "/);
});

// Audit du 15/12 (défaut 7), choix d'Antoine le 23/12 (« Directory et Catalogue ») : en anglais l'annuaire et le répertoire s'appelaient tous deux « Directory » (le menu
// « New » avait deux lignes « Directory », la fenêtre de création et l'annuaire disaient « New directory »). Le répertoire (fiches libres) dit « catalogue » partout où le français
// dit « répertoire » ; l'annuaire (les personnes, les lieux) reste « Directory ». Les identifiants (`GFS_Directories`) ne sont pas des mots.
test('chaque texte qui dit « répertoire » en français dit « catalogue » en anglais, jamais « directory »', () => {
  const words = text => text.replace(/GFS_\w+/g, '');
  // « Annuaire, guide, répertoire » (« Nouveau ») nomme les deux : « Directory, guide, catalogue ».
  const both = new Set(['ex.once']);
  const keys = Object.keys(STRING_TABLES.fr).filter(key => !both.has(key) && /r[ée]pertoire/i.test(STRING_TABLES.fr[key]));
  assert.ok(keys.length >= 20, `les textes du répertoire ne se retrouvent plus (${keys.length})`);
  const wrong = keys.filter(key => /director/i.test(words(STRING_TABLES.en[key])) || !/catalogue/i.test(STRING_TABLES.en[key]));
  assert.deepEqual(wrong, [], 'un texte du répertoire doit dire « catalogue » en anglais');
});

test('le menu « New » a deux lignes qui se distinguent d\'un coup d\'œil : « Directory » (l\'annuaire) et « Catalogue… » (le répertoire)', () => {
  assert.equal(STRING_TABLES.en['rp.menu'], 'Catalogue…');
  assert.equal(STRING_TABLES.en['rp.title'], 'New catalogue');
  assert.match(STRING_TABLES.en['an.it.title'], /^Catalogue$/);
  assert.match(STRING_TABLES.en['rp.kind.peopleSub'], /directory/i, 'les personnes restent dans un « Directory »');
});
