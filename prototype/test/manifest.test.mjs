// Le manifeste (contrats 2.8) : ceux du prototype sont valides, et chaque règle a son cas qui échoue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { validateManifest, isSafePath, loadAll, label, listCapabilities } from '../js/apps/manifest.js';
import { CATALOGUE } from '../js/apps/catalogue.js';
import { makePolicy, checkBatch, tokenOptions } from '../js/broker/filter.js';
import { iconNames } from '../js/ui/icons.js';
import { familyOf } from '../js/explorer/explorer-model.js';
import { commentRows, commentSpecs } from '../js/sharing/comments-reader.js';
import { publipostage, automation, form, bi, calendrier, board, catalogue, readJson, ROOT } from './helpers.mjs';

const bad = (mutate, others) => { const m = publipostage(); mutate(m); const r = validateManifest(m, others); assert.equal(r.ok, false); return r.errors.join(' | '); };

test('les manifestes provisoires du prototype sont valides, ensemble', () => {
  assert.deepEqual(validateManifest(publipostage()), { ok: true, errors: [] });
  assert.deepEqual(validateManifest(automation(), [publipostage()]), { ok: true, errors: [] });
  assert.deepEqual(validateManifest(form(), [publipostage(), automation()]), { ok: true, errors: [] });
  assert.deepEqual(validateManifest(bi(), [publipostage(), automation(), form()]), { ok: true, errors: [] });
  assert.deepEqual(validateManifest(calendrier(), [publipostage(), automation(), form(), bi()]), { ok: true, errors: [] });
  assert.deepEqual(validateManifest(board(), [publipostage(), automation(), form(), bi(), calendrier()]), { ok: true, errors: [] });
});

test('contrats 2.2 : champs obligatoires et formats', () => {
  assert.match(bad(m => { m.id = 'Publi'; }), /id hors format/);
  assert.match(bad(m => { delete m.nom; }), /nom/);
  assert.match(bad(m => { m.contrat = 7; }), /contrat 7/);
  assert.match(bad(m => { m.tables.prefixe = 'publipostage_'; }), /prefixe/);
  assert.match(bad(m => { m.tables.prefixe = 'Pub_Lipostage_'; }), /prefixe/);
  assert.match(bad(m => { m.tables.prefixe = 'GFS_'; }), /GFS_/);
  assert.match(bad(m => { m.entree = '../index.html'; }), /entree/);
  assert.match(bad(m => { m.entree = '_hidden/index.html'; }), /entree/);
  assert.match(bad(m => { m.entree = 'https://exemple.org/x.html'; }), /entree/);
});

test('contrats 2.3 et 2.5 : préfixes qui ne se chevauchent pas, clés de réglages uniques', () => {
  const other = automation();
  assert.match(bad(m => { m.tables.prefixe = 'Automation_'; m.id = 'autre'; }, [other]), /chevauche/);
  assert.match(bad(m => { m.tables.prefixe = 'Auto_'; m.id = 'autre'; }, [{ ...other, tables: { prefixe: 'Auto_Mat_' } }]), /chevauche|prefixe/);
  assert.match(bad(m => { m.reglages.push('workflow'); }, [other]), /workflow/);
  assert.match(bad(m => { m.reglages.push('gfs.apps'); }), /gfs\./);
  assert.match(bad(m => { m.id = 'automation'; }, [other]), /déjà pris/);
});

test('contrats 2.5 point 4 : `arrivee` dit la table, la colonne et les lignes qui repèrent la vue ; facultative, bien formée quand elle est là', () => {
  const ok = (arrivee, mutate = () => {}) => { const m = automation(); m.arrivee = arrivee; mutate(m); return validateManifest(m, [publipostage()]); };
  assert.deepEqual(ok({ table: 'Automation', colonne: 'Table', lignes: { Type: 'Workflow' } }), { ok: true, errors: [] });
  assert.deepEqual(ok({ table: 'Automation', colonne: 'Table' }), { ok: true, errors: [] }, 'les lignes sont facultatives');
  assert.deepEqual(ok(undefined), { ok: true, errors: [] }, 'sans `arrivee`, rien ne change');
  assert.match(ok('Automation').errors.join(' | '), /arrivee : objet/);
  assert.match(ok({ colonne: 'Table' }).errors.join(' | '), /arrivee\.table/);
  assert.match(ok({ table: 'Automation' }).errors.join(' | '), /arrivee\.colonne/);
  assert.match(ok({ table: 'Automation', colonne: 'Table', lignes: ['Workflow'] }).errors.join(' | '), /arrivee\.lignes/);
  assert.match(ok({ table: 'Automation', colonne: 'Table', lignes: { Type: 3 } }).errors.join(' | '), /arrivee\.lignes/);
  assert.match(ok({ table: 'Automation', colonne: 'Table' }, m => { m.permissions.lit = ['Clients']; m.permissions.ecrit = []; }).errors.join(' | '), /ne lit pas/, 'une table que l\'app ne lit pas');
});

test('contrats 2.5 point 4 : `arrivee.aussi` dit le nom d\'avant de la table, que l\'app lit ; une liste non vide de noms, jamais le nom de `table`', () => {
  const ok = (aussi, mutate = () => {}) => { const m = automation(); m.arrivee = { table: 'Automation_Store', aussi, colonne: 'Table', lignes: { Type: 'Workflow' } }; mutate(m); return validateManifest(m, [publipostage()]); };
  assert.deepEqual(ok(['Automation']), { ok: true, errors: [] }, 'le nom d\'avant est hors du préfixe : permis, `lit` le couvre');
  assert.match(ok('Automation').errors.join(' | '), /arrivee\.aussi : liste/);
  assert.match(ok([]).errors.join(' | '), /arrivee\.aussi : liste/);
  assert.match(ok(['Automation', 3]).errors.join(' | '), /arrivee\.aussi : liste/);
  assert.match(ok(['automation_store']).errors.join(' | '), /déjà la table de l'arrivée/, 'un nom qui n\'en est pas un autre, à la casse près');
  assert.match(ok(['Automation'], m => { m.permissions.lit = ['Automation_*']; m.permissions.ecrit = []; }).errors.join(' | '), /arrivee\.aussi Automation : une table que l'app ne lit pas/);
});

test('contrats 2.5 point 5 : `reglagesArrivee` est une liste de clés de `reglages` ; facultative', () => {
  const ok = reglagesArrivee => { const m = publipostage(); m.reglagesArrivee = reglagesArrivee; return validateManifest(m); };
  assert.deepEqual(ok(['modeleDeLaVue']), { ok: true, errors: [] });
  assert.deepEqual(ok([]), { ok: true, errors: [] }, 'une liste vide : aucune clé ne fait ouvrir l\'app');
  assert.deepEqual(ok(undefined), { ok: true, errors: [] }, 'sans `reglagesArrivee`, toutes les clés de `reglages` comptent');
  assert.match(ok('modeleDeLaVue').errors.join(' | '), /reglagesArrivee : liste/);
  assert.match(ok(['modeleDeLaVue', 3]).errors.join(' | '), /reglagesArrivee : liste/);
  assert.match(ok(['modeleDeLaVue', 'inconnue']).errors.join(' | '), /reglagesArrivee : inconnue n'est pas une clé de reglages/);
  assert.match(bad(m => { m.reglagesArrivee = ['workflow']; }), /reglagesArrivee : workflow/, 'une clé d\'une autre app n\'est pas une clé de celle-ci');
  assert.deepEqual(publipostage().reglagesArrivee, ['modeleDeLaVue', 'modeleSelonLigne'], 'Publipostage+ : le modèle de la vue et le modèle selon la ligne');
});

test('contrats 2.4 : les tables de fichiers sont dans le préfixe, avec id et nom', () => {
  assert.match(bad(m => { m.fichiers[0].table = 'Clients'; }), /hors du préfixe/);
  assert.match(bad(m => { delete m.fichiers[0].colonnes.id; }), /id et nom/);
  assert.match(bad(m => { m.fichiers[0].colonnes.date = 3; }), /chaîne/);
});

test('contrats 2.4 : le rangement propre à une app est une table du préfixe, aux colonnes nommées', () => {
  assert.match(bad(m => { m.fichiers[0].rangement.table = 'Clients'; }), /rangement\.table hors du préfixe/);
  assert.match(bad(m => { m.fichiers[0].rangement = 'x'; }), /rangement\.table/);
  assert.match(bad(m => { m.fichiers[0].rangement.dossier = 3; }), /rangement\.dossier/);
});

test('contrats 2.4 : `rangement.ecriture` laisse GFS écrire le rangement de l\'app (objet, `dossiers` entier ou texte, les quatre colonnes nommées, une seule table par app) ; Publipostage+ la déclare', () => {
  assert.deepEqual(publipostage().fichiers[0].rangement.ecriture, { dossiers: 0 });
  assert.deepEqual(validateManifest(publipostage()), { ok: true, errors: [] });
  const ok = mutate => { const m = publipostage(); mutate(m); return validateManifest(m); };
  assert.equal(ok(m => { m.fichiers[0].rangement.ecriture = {}; }).ok, true, 'sans `dossiers`, l\'app n\'a pas de ligne d\'état de dossier');
  assert.equal(ok(m => { m.fichiers[0].rangement.ecriture = { dossiers: '@dossier' }; }).ok, true);
  assert.match(bad(m => { m.fichiers[0].rangement.ecriture = true; }), /rangement\.ecriture : objet attendu/);
  assert.match(bad(m => { m.fichiers[0].rangement.ecriture = { dossiers: 1.5 }; }), /ecriture\.dossiers : entier ou chaîne attendu/);
  assert.match(bad(m => { m.fichiers[0].rangement.ecriture = { dossiers: 0, ailleurs: 1 }; }), /ecriture\.ailleurs : inconnu/);
  assert.match(bad(m => { delete m.fichiers[0].rangement.epingle; }), /rangement\.ecriture demande la colonne epingle/);
  assert.match(bad(m => { m.fichiers.push({ ...structuredClone(m.fichiers[0]), table: 'Publipostage_Autres' }); }), /une seule table de fichiers par app/);
});

// La recette de suppression (contrats 2.4) : ce que le manifeste dit pour que GFS retire et remette un fichier de l'app depuis l'explorateur (la corbeille).
test('contrats 2.4 : la recette de suppression est `ligne: true`, avec des listes de colonnes et un objet `remettre` au besoin ; une app sans recette reste valide (ses fichiers sont grisés)', () => {
  assert.match(bad(m => { m.fichiers[0].suppression = {}; }), /suppression\.ligne : true attendu/);
  assert.match(bad(m => { m.fichiers[0].suppression = { ligne: 'oui' }; }), /suppression\.ligne : true attendu/);
  assert.match(bad(m => { m.fichiers[0].suppression = 'x'; }), /suppression\.ligne : true attendu/);
  assert.match(bad(m => { m.fichiers[0].suppression = { ligne: true, uniques: 'Jeton' }; }), /suppression\.uniques : liste de noms de colonnes attendue/);
  assert.match(bad(m => { m.fichiers[0].suppression = { ligne: true, exclusives: [1] }; }), /suppression\.exclusives : liste de noms de colonnes attendue/);
  assert.match(bad(m => { m.fichiers[0].suppression = { ligne: true, remettre: [] }; }), /suppression\.remettre : objet attendu/);
  const full = publipostage();
  full.fichiers[0].suppression = { ligne: true, uniques: ['Jeton'], exclusives: ['EstParDefaut'], remettre: { ModifiePar: '' } };
  assert.deepEqual(validateManifest(full), { ok: true, errors: [] });
  const none = publipostage();
  delete none.fichiers[0].suppression;
  assert.deepEqual(validateManifest(none), { ok: true, errors: [] });
  assert.deepEqual(publipostage().fichiers[0].suppression, { ligne: true, uniques: ['Jeton'], exclusives: ['EstParDefaut'], liees: [{ table: 'Publipostage_Versions', colonne: 'Jeton', fichier: 'Jeton' }] }, 'Publipostage+ : un modèle est une ligne, son jeton le désigne, un seul est par défaut, ses versions partent avec lui à la suppression définitive');
});

// L'appel à l'app (contrats 2.4, `appel` ; 5.4, points 10 et 11) : un fichier qui tient à plus qu'une ligne (un formulaire et son lien public) est supprimé et copié avec l'aide de l'app ouverte.
test('contrats 2.4 : `appel` est un booléen ; la suppression garde `ligne` (GFS retire la ligne), la copie par l\'app peut s\'en passer', () => {
  assert.match(bad(m => { m.fichiers[0].suppression = { ligne: true, appel: 'oui' }; }), /suppression\.appel : true ou false attendu/);
  assert.match(bad(m => { m.fichiers[0].copie = { ligne: true, appel: 1 }; }), /copie\.appel : true ou false attendu/);
  assert.match(bad(m => { m.fichiers[0].suppression = { appel: true }; }), /suppression\.ligne : true attendu/, 'GFS retire la ligne : `ligne` reste obligatoire');
  assert.match(bad(m => { m.fichiers[0].copie = { appel: false }; }), /copie\.ligne : true attendu/, 'ni `ligne`, ni `appel` : pas de recette');
  const composite = form();
  composite.fichiers[0].suppression = { ligne: true, appel: true };
  composite.fichiers[0].copie = { appel: true };
  assert.deepEqual(validateManifest(composite, [publipostage(), automation()]), { ok: true, errors: [] });
});

// La recette de copie (contrats 2.4) : ce que le manifeste dit pour que GFS copie un fichier de l'app depuis l'explorateur (« Dupliquer », Ctrl+C puis Ctrl+V).
test('contrats 2.4 : la recette de copie est `ligne: true`, avec des listes de colonnes et un objet `valeurs` au besoin ; une app sans recette reste valide (« Dupliquer » est grisé)', () => {
  assert.match(bad(m => { m.fichiers[0].copie = {}; }), /copie\.ligne : true attendu/);
  assert.match(bad(m => { m.fichiers[0].copie = { ligne: 'oui' }; }), /copie\.ligne : true attendu/);
  assert.match(bad(m => { m.fichiers[0].copie = { ligne: true, uniques: 'Jeton' }; }), /copie\.uniques : liste de noms de colonnes attendue/);
  assert.match(bad(m => { m.fichiers[0].copie = { ligne: true, exclusives: [1] }; }), /copie\.exclusives : liste de noms de colonnes attendue/);
  assert.match(bad(m => { m.fichiers[0].copie = { ligne: true, valeurs: [] }; }), /copie\.valeurs : objet attendu/);
  const full = publipostage();
  full.fichiers[0].copie = { ligne: true, uniques: ['Jeton'], exclusives: ['EstParDefaut'], valeurs: { ModifiePar: '' } };
  assert.deepEqual(validateManifest(full), { ok: true, errors: [] });
  const none = publipostage();
  delete none.fichiers[0].copie;
  assert.deepEqual(validateManifest(none), { ok: true, errors: [] });
  assert.deepEqual(publipostage().fichiers[0].copie, { ligne: true, uniques: ['Jeton'], exclusives: ['EstParDefaut'] }, 'Publipostage+ : un modèle copié n\'a ni le jeton de l\'original ni l\'étoile du modèle par défaut');
  assert.deepEqual(form().fichiers[0].copie, { appel: true }, 'Form+ est composite (ligne, section, colonne, table, lien public) : c\'est l\'app ouverte qui copie (`dupliquer`, sa consigne 021 faite à 7057309)');
  assert.deepEqual(form().fichiers[0].suppression, { ligne: true, appel: true }, 'Form+ ferme son lien public avant la corbeille (`supprimer`, sa consigne 020 faite à 7057309) ; GFS retire la ligne');
});

test('contrats 2.6 et 2.8 : la bibliothèque d\'une extension est un id et une version exacte', () => {
  assert.deepEqual(publipostage().extensions[0].bibliotheques, [{ id: 'echarts', version: '6.1.0' }], 'Plotly est sorti de la liste (22/12) : le graphique n\'a plus que son moteur ECharts');
  assert.match(bad(m => { m.extensions[0].bibliotheques[0].version = 'latest'; }), /version de echarts doit être exacte/);
  assert.match(bad(m => { m.extensions[0].bibliotheques[0].version = '^6.1.0'; }), /exacte/);
  assert.match(bad(m => { m.extensions[0].bibliotheques[0].version = '>=2'; }), /exacte/);
  assert.match(bad(m => { m.extensions[0].bibliotheques[0].version = '6.1'; }), /exacte/);
  assert.match(bad(m => { delete m.extensions[0].bibliotheques[0].version; }), /exacte/);
  assert.match(bad(m => { delete m.extensions[0].bibliotheques[0].id; }), /sans id/);
  assert.match(bad(m => { m.extensions[0].bibliotheques = 'echarts'; }), /liste attendue/);
  const ok = publipostage();
  ok.extensions[0].bibliotheques.push({ id: 'autre-lib', version: '1.0.0-rc.1' });
  assert.equal(validateManifest(ok).ok, true);
});

test('contrats 2.6 point 15 : cdnAccepte dit que la politique de l\'app ne nomme pas encore l\'adresse du CDN (vrai ou faux, facultatif)', () => {
  const edition = m => m.extensions.find(extension => extension.id === 'edition');
  assert.equal(edition(publipostage()).cdnAccepte, false, 'Publipostage+ ne nomme pas l\'adresse de jsDelivr tant que la consigne 016 attend la bascule');
  assert.match(bad(m => { edition(m).cdnAccepte = 'non'; }), /extension edition : cdnAccepte : vrai ou faux attendu/);
  assert.match(bad(m => { edition(m).cdnAccepte = 0; }), /cdnAccepte/);
  const named = publipostage();
  edition(named).cdnAccepte = true;
  assert.equal(validateManifest(named).ok, true);
  delete edition(named).cdnAccepte;
  assert.equal(validateManifest(named).ok, true);
});

test('contrats 2.8 : règles des permissions', () => {
  assert.match(bad(m => { m.permissions.acces = 'tout'; }), /acces/);
  assert.match(bad(m => { m.permissions.acces = 'read table'; }), /accès full/);
  assert.match(bad(m => { m.permissions.lit = ['Clients']; m.permissions.ecrit = ['Autre']; }), /couvert par lit/);
  assert.match(bad(m => { m.permissions.gristInterne[0].pourquoi = { fr: 'a' }; }), /pourquoi/);
  assert.match(bad(m => { m.permissions.gristInterne.push({ tables: ['_grist_Shares'], lit: true, pourquoi: { fr: 'a', en: 'a' } }); }), /ne se lit jamais/);
  assert.match(bad(m => { m.permissions.gristInterne.push({ tables: ['_grist_Triggers'], lit: true, pourquoi: { fr: 'a', en: 'a' } }); }), /ne se lit jamais/);
  assert.match(bad(m => { m.permissions.gristInterne.push({ tables: ['_grist_ACLRules'], lit: true, ecrit: ['x'], pourquoi: { fr: 'a', en: 'a' } }); }), /jamais écrite/);
  assert.match(bad(m => { m.permissions.gristInterne.push({ tables: ['_grist_Views_section'], lit: true, ecrit: ['options'], pourquoi: { fr: 'a', en: 'a' } }); }), /options/);
  assert.match(bad(m => { m.permissions.gristInterne.push({ tables: ['_grist_Pages'], ecrit: ['pagePos'], pourquoi: { fr: 'a', en: 'a' } }); }), /lit: true/);
  assert.match(bad(m => { m.permissions.gristInterne.push({ tables: ['_grist_Pages'], lit: true, ecrit: ['shareRef'], pourquoi: { fr: 'a', en: 'a' } }); }), /shareRef/);
  assert.match(bad(m => { m.permissions.gristInterne.push({ tables: ['_grist_Pages', '_grist_Views'], lit: true, ecrit: ['pagePos'], pourquoi: { fr: 'a', en: 'a' } }); }), /une seule table/);
  assert.match(bad(m => { m.permissions.gristInterne.push({ tables: ['Clients'], lit: true, pourquoi: { fr: 'a', en: 'a' } }); }), /pas une table interne/);
  assert.match(bad(m => { m.permissions.jeton = { lectureSeule: true }; }), /jeton/);
  assert.match(bad(m => { m.permissions.formules = true; }), /formules/);
});

// Contrats 3.3 point 9 et 11.9 point 4c (décision du porteur, 03/11) : un lien public ne lit, parmi les tables de l'app qui publie, que les petites tables que son manifeste nomme.
test('contrats 3.3 point 9 : `lienPublic` nomme des petites tables du préfixe de l\'app, jamais toutes, jamais celle de ses fichiers', () => {
  const withLink = (patterns, mutate = () => {}) => { const m = form(); m.permissions.lienPublic = { lit: patterns, pourquoi: { fr: 'a', en: 'a' } }; mutate(m); return validateManifest(m, [publipostage(), automation()]); };
  assert.deepEqual(form().permissions.lienPublic.lit, ['FormPlus_Pub_*'], 'Form+ déclare ses petites tables, et elles seules');
  assert.equal(withLink(['FormPlus_Pub_*']).ok, true);
  assert.equal(withLink(['FormPlus_Pub_12']).ok, true, 'un nom de table suffit');
  assert.equal(withLink(['formplus_pub_*']).ok, true, 'la casse ne compte pas (contrats 2.3)');
  const errorsOf = (patterns, mutate) => { const r = withLink(patterns, mutate); assert.equal(r.ok, false, JSON.stringify(patterns)); return r.errors.join(' | '); };
  assert.match(errorsOf(['*']), /doit être un nom de table, ou un préfixe suivi de « \* »/, '« * » seul désigne les tables de la personne : jamais celles de l\'app');
  assert.match(errorsOf(['Clients']), /hors du préfixe de l'app/);
  assert.match(errorsOf(['Publipostage_*']), /hors du préfixe de l'app/);
  assert.match(errorsOf(['FormPlus_*']), /couvre toutes les tables de l'app/);
  assert.match(errorsOf(['FormPlus_']), /couvre toutes les tables de l'app/);
  assert.match(errorsOf(['FormPlus_F*']), /couvre FormPlus_Formulaires, la table des fichiers de l'app/);
  assert.match(errorsOf(['FormPlus_Formulaires']), /couvre FormPlus_Formulaires, la table des fichiers de l'app/);
  assert.match(errorsOf(['FormPlus_Pub_*'], m => { m.fichiers[0].rangement = { table: 'FormPlus_Pub_Rangement', utilisateur: 'U', fichier: 'F', dossier: 'D', epingle: 'E' }; }), /couvre FormPlus_Pub_Rangement/, 'ni celle de son rangement');
  assert.match(errorsOf(['Form*Plus_Pub_*']), /doit être un nom de table/);
  assert.match(errorsOf(['Formplus_Pub_é*']), /doit être un nom de table/);
  assert.match(errorsOf([]), /liste de motifs attendue/);
  assert.match(errorsOf('FormPlus_Pub_*'), /liste de motifs attendue/);
  assert.match(errorsOf([3]), /liste de motifs attendue/);
  const noReason = form(); noReason.permissions.lienPublic = { lit: ['FormPlus_Pub_*'] };
  assert.match(validateManifest(noReason).errors.join(' | '), /lienPublic : pourquoi doit porter fr et en/);
  const notObject = form(); notObject.permissions.lienPublic = ['FormPlus_Pub_*'];
  assert.match(validateManifest(notObject).errors.join(' | '), /lienPublic/);
  const readOnly = publipostage();
  readOnly.permissions = { acces: 'read table', lienPublic: { lit: ['Publipostage_Pub_*'], pourquoi: { fr: 'a', en: 'a' } } };
  assert.match(validateManifest(readOnly).errors.join(' | '), /accès full/, 'déclarer une lecture publique demande l\'accès full comme tout le reste');
});

test('contrats 3.4, point 6 : `identite` se déclare avec sa raison en français et en anglais, sans demander l\'accès full', () => {
  const why = { fr: 'Pour « Mes tâches » : afficher les tâches de la personne', en: 'For “My tasks”: show the person\'s own tasks' };
  const declaring = (access = 'full') => { const m = publipostage(); m.permissions.acces = access; m.permissions.identite = { pourquoi: why }; return m; };
  assert.equal(validateManifest(declaring()).ok, true);
  const noReason = publipostage(); noReason.permissions.identite = {};
  assert.match(validateManifest(noReason).errors.join(' | '), /permissions\.identite : pourquoi doit porter fr et en/);
  const noEnglish = publipostage(); noEnglish.permissions.identite = { pourquoi: { fr: 'a' } };
  assert.match(validateManifest(noEnglish).errors.join(' | '), /permissions\.identite : pourquoi doit porter fr et en/);
  const notObject = publipostage(); notObject.permissions.identite = true;
  assert.match(validateManifest(notObject).errors.join(' | '), /permissions\.identite/);
  // Elle ne contourne aucun filtre de tables : une app qui ne lit rien du document peut vouloir savoir qui est là.
  const bare = { ...publipostage(), permissions: { acces: 'none', identite: { pourquoi: why } } };
  assert.equal(validateManifest(bare).ok, true, 'ni lit, ni ecrit, ni accès full : valable');
  const readOnly = { ...publipostage(), permissions: { acces: 'read table', identite: { pourquoi: why } } };
  assert.equal(validateManifest(readOnly).ok, true);
  // Une app ne la reçoit que si elle l\'a demandée à GFS (« Demandes à GFS » de sa page) : Publipostage+ l\'a demandée le 24/11 (consigne 095), pas les autres.
  for (const m of [automation(), form(), bi()]) assert.equal(m.permissions.identite, undefined, m.id);
  const asked = publipostage().permissions.identite;
  assert.ok(asked && asked.pourquoi.fr && asked.pourquoi.en, 'Publipostage+ déclare `identite` avec sa raison en français et en anglais');
  assert.match(asked.pourquoi.fr, /droits d'accès/);
  assert.equal(validateManifest(publipostage()).ok, true);
});

test('contrats 3.4, point 2 : Automation+ déclare « formules » pour la colonne « Auteur » de son journal, avec sa raison (décision du porteur du 09/11)', () => {
  const m = automation();
  assert.ok(m.permissions.formules.pourquoi.fr && m.permissions.formules.pourquoi.en);
  assert.match(m.permissions.formules.pourquoi.fr, /user\.Email/);
  assert.equal(validateManifest(m, [publipostage()]).ok, true);
  assert.equal(m.permissions.identite, undefined, 'l\'app n\'écrit aucun auteur : Grist remplit la colonne, GFS ne lui donne pas l\'adresse');
  const row = listCapabilities([m]).find(each => each.capacite === 'formules');
  assert.ok(row && row.app === 'automation' && row.pourquoi.fr === m.permissions.formules.pourquoi.fr, 'un client la relit dans la liste des capacités');
});

test('contrats 3.3, point 10 : `renommage` se déclare avec sa raison dans les deux langues, et un client le relit dans la liste des capacités', () => {
  const m = publipostage();
  assert.deepEqual(validateManifest(m), { ok: true, errors: [] });
  assert.match(bad(x => { delete x.permissions.renommage.pourquoi; }), /permissions\.renommage : pourquoi doit porter fr et en/);
  assert.match(bad(x => { x.permissions.renommage.pourquoi = { fr: 'a' }; }), /permissions\.renommage : pourquoi doit porter fr et en/);
  assert.match(bad(x => { x.permissions.renommage = true; }), /permissions\.renommage : pourquoi doit porter fr et en/);
  assert.match(bad(x => { x.permissions.acces = 'read table'; }), /capacités demandent l'accès full/);
  const apps = listCapabilities([publipostage(), form(), bi(), automation()]).filter(row => row.capacite === 'renommage');
  assert.deepEqual(apps.map(row => row.app), ['publipostage', 'form', 'bi'], 'les trois apps dont GFS déclare les noms anglais ; Automation+ n\'a rien à renommer');
  assert.ok(apps.every(row => row.pourquoi.fr && row.pourquoi.en));
});

test('contrats 3.4 : listCapabilities dit, pour chaque app, les capacités déclarées et leur raison (ce que lit un client)', () => {
  const why = { fr: 'Pour « Mes tâches »', en: 'For “My tasks”' };
  const withIdentity = publipostage(); withIdentity.permissions.identite = { pourquoi: why };
  const rows = listCapabilities([withIdentity, automation(), form()]);
  const identity = rows.filter(row => row.capacite === 'identite');
  assert.deepEqual(identity, [{ app: 'publipostage', nom: withIdentity.nom, capacite: 'identite', detail: '', pourquoi: why }], 'une seule app, avec sa raison');
  const formKinds = new Set(rows.filter(row => row.app === 'form').map(row => row.capacite));
  for (const kind of ['formules', 'jeton', 'lienPublic', 'structure', 'gristInterne']) assert.ok(formKinds.has(kind), `Form+ déclare ${kind}`);
  const link = rows.find(row => row.capacite === 'lienPublic');
  assert.equal(link.detail, form().permissions.lienPublic.lit.join(', '), 'les motifs que le lien public lit');
  assert.ok(rows.every(row => row.pourquoi && row.pourquoi.fr && row.pourquoi.en), 'chaque ligne porte sa raison dans les deux langues');
  assert.deepEqual(listCapabilities([{ id: 'vide', nom: { fr: 'a', en: 'a' } }]), [], 'une app sans permissions ne déclare rien');
  assert.deepEqual(listCapabilities([]), []);
});

test('contrats 2.8 : le dossier d\'une extension reste dans l\'app', () => {
  assert.match(bad(m => { m.extensions[0].dossier = '../autre/'; }), /dossier/);
  assert.equal(isSafePath('extensions/graphique'), true);
  assert.equal(isSafePath('extensions/.cache'), false);
  assert.equal(isSafePath(''), false);
});

// Les renvois du manifeste réel que le validateur ne juge pas (il juge la forme) : un type d'extension nomme une extension qui existe et qui le déclare
// en point d'entrée `type` ; un point d'entrée `type` renvoie à un type de l'app qui lui appartient ; ce que l'app ouvre est un type déclaré.
test('contrats 2.4 et 2.6 : les renvois du manifeste de Publipostage+ se recoupent (type d\'extension, point d\'entrée, ouverture)', () => {
  const m = publipostage();
  const types = m.fichiers[0].types;
  const owners = new Map(m.extensions.map(extension => [extension.id, extension]));
  for (const type of types.filter(item => item.extension)) {
    const owner = owners.get(type.extension);
    assert.ok(owner, `${type.valeur} : l'extension ${type.extension} existe`);
    assert.ok((owner.pointsEntree || []).some(point => point.genre === 'type' && point.id === type.valeur), `${type.extension} déclare le type ${type.valeur}`);
  }
  for (const extension of m.extensions) {
    for (const point of (extension.pointsEntree || []).filter(item => item.genre === 'type')) {
      const type = types.find(item => item.valeur === point.id);
      assert.ok(type && type.extension === extension.id, `${extension.id} : le type ${point.id} est déclaré et lui appartient`);
    }
  }
  for (const valeur of m.actions.ouvrir) assert.ok(types.some(item => item.valeur === valeur), `ouvrir : ${valeur} est un type déclaré`);
  const slides = types.find(item => item.valeur === 'presentation');
  assert.deepEqual([slides.couleur, slides.icone, slides.extension], ['presentation', 'slides', 'diapositives']);
  assert.ok(m.actions.ouvrir.includes('presentation'), 'le double-clic d\'une présentation ouvre l\'app (contrats 5.4)');
});

// Décision du porteur, 24/11 (« Oui, les deux ») : l'e-mail a sa couleur (le violet, cinquième famille) et le macro-modèle ses trois feuilles ; chaque type de Publipostage+ dit donc la sienne.
test('charte 6.5 : chaque type de Publipostage+ dit sa famille de couleur, l\'e-mail le violet et le macro-modèle ses trois feuilles', () => {
  const types = publipostage().fichiers[0].types;
  assert.deepEqual(types.map(item => [item.valeur, item.couleur]),
    [['document', 'document'], ['grille', 'grille'], ['presentation', 'presentation'], ['email', 'email'], ['macro', 'macro']]);
  assert.deepEqual(types.map(item => familyOf(item.couleur)), ['doc', 'grid', 'slides', 'email', 'macro']);
  assert.deepEqual(types.filter(item => item.valeur === 'email' || item.valeur === 'macro').map(item => item.icone), ['mail', 'macro']);
});

// Demande du porteur, 03/12 (« une couleur pour tous les types de document ») : Formulaire, Rapport BI et Agenda étaient gris dans « Nouveau » et dans l'explorateur ; chacun a sa famille,
// que le manifeste de son app déclare (un type sans mot de couleur reste neutre).
test('charte 6.5 : le formulaire de Form+, le rapport de Grist-BI et l\'agenda de Calendar+ ont chacun leur famille de couleur', () => {
  const colours = manifest => manifest.fichiers.flatMap(files => files.types).map(item => [item.valeur, item.couleur, familyOf(item.couleur)]);
  assert.deepEqual(colours(form()), [['formulaire', 'formulaire', 'form']]);
  assert.deepEqual(colours(bi()), [['rapport', 'rapport', 'bi']]);
  assert.deepEqual(colours(calendrier()), [['agenda', 'agenda', 'agenda']]);
  for (const manifest of [form(), bi(), calendrier()]) assert.ok(manifest.fichiers.every(files => files.types.every(item => familyOf(item.couleur))), `${manifest.id} : aucun type gris`);
});

// Board+ (demande du 23/12, `GFS-ETAT.md` de l'app, 0.16.0) : le tableau blanc. Le manifeste est celui de l'app, copié tel quel (`apps/board/gfs.json`), plus ce que GFS écrit pour elle (`portees`, et
// la pastille « Alpha » : carte du 23/12 « étiqueter Board+ »). Pas de couleur de type (pas encore décidée), et pas d'exception de sécurité : refusée par le porteur le 23/12,
// `frame-src https:` reste « non tenue ». Depuis la 0.15.0 l'app déclare elle-même `suppression.liees` (consigne 001) et `exporter` : GFS n'écrit plus rien à sa place.
test('Board+ (demande du 23/12) : un tableau blanc par ligne de `Board_Boards`, ses six tables liées suivent son partage et son poids, le lecteur de vidéos de GFS, l\'identité avec le nom, douze formats d\'import et vingt modèles, quatre extensions, un appel à Publipostage+ et une demande à Calendar+', () => {
  const m = board();
  assert.ok(CATALOGUE.some(entry => entry.id === 'board' && entry.dossier === 'apps/board/' && entry.site === 'grist-widget-boardPlus/' && entry.manifeste === 'manifestes/board.json'));
  assert.equal(m.tables.prefixe, 'Board_');
  assert.equal(m.fichiers.length, 1);
  assert.deepEqual(m.fichiers[0].colonnes, { id: 'id', nom: 'Name', type: 'BoardType', dossier: 'Folder', date: 'ModifiedAt', par: 'ModifiedBy' });
  assert.deepEqual([m.fichiers[0].typeParDefaut, m.fichiers[0].types.map(item => [item.valeur, item.icone, item.couleur])], ['tableau', [['tableau', 'shape-poly', undefined]]], 'un type neutre : pas de mot de couleur, la palette des types est pleine (carte à poser)');
  assert.deepEqual(m.fichiers[0].partage.liees.map(item => item.table), ['Board_Elements', 'Board_Images', 'Board_Comments', 'Board_Votes', 'Board_Answers', 'Board_Live', 'Board_Versions'], 'les six tables qui suivent le partage d\'un tableau, plus ses versions (23/12 : lues et écrites de ceux qui écrivent le tableau seulement, contrats 11.19 point 9)');
  assert.deepEqual(m.fichiers[0].partage.liees.find(item => item.table === 'Board_Versions'), { table: 'Board_Versions', colonne: 'Board', acces: 'ecriture' });
  assert.deepEqual(m.fichiers[0].poids.liees.map(item => item.table), ['Board_Elements', 'Board_Images', 'Board_Versions'], 'le poids d\'un tableau compte ses éléments, ses images et ses versions');
  assert.deepEqual(m.permissions.lecteurs.fournisseurs, ['youtube', 'vimeo'], 'la vidéo d\'un tableau est jouée par le lecteur de GFS (contrats 3.4, point 7)');
  assert.ok(m.permissions.identite.pourquoi.fr && m.permissions.identite.pourquoi.en);
  assert.deepEqual(m.permissions.gristInterne.map(entry => entry.tables), [['_grist_Tables', '_grist_Tables_column'], ['_grist_Views_section', '_grist_Pages']]);
  assert.deepEqual(m.ouverture, { fichier: true, nouveau: true, modele: true, importer: true, rechargement: true });
  assert.deepEqual(m.actions.ouvrir, ['tableau']);
  assert.deepEqual(m.actions.importer.map(item => item.valeur), ['board', 'opml', 'xmind', 'freemind', 'mermaid', 'markdown', 'drawio', 'visio', 'svg', 'tableur', 'bpmn', 'canevas'], 'douze formats depuis la 0.29.2 (draw.io, Visio, SVG, tableur, BPMN, canevas Obsidian)');
  assert.ok(m.actions.importer.every(item => item.type === 'tableau' && !item.enCoulisse && item.extensions.every(extension => /^\.[a-z0-9]{1,12}$/.test(extension))));
  assert.deepEqual(m.extensions.map(item => item.id), ['design', 'polices', 'graphique', 'pdf'], 'depuis la 0.12.0 : « Design et maquettes » et « Polices libres » (aucune bibliothèque, les polices sont lues chez jsDelivr et vérifiées par l\'app) et « Graphique » (ECharts) ; « Lecture de PDF » (pdf.js) depuis la 0.29.0');
  assert.deepEqual(m.extensions.map(item => item.bibliotheques || []), [[], [], [{ id: 'echarts', version: '6.1.0' }], [{ id: 'pdfjs', version: '1.0.0' }]], 'ECharts 6.1.0 et pdf.js 1.0.0 sont dans la liste de GFS (Publipostage+ les sert déjà) : rien à ajouter');
  assert.deepEqual(m.actions.demander, [{ app: 'calendrier', actions: ['evenement.creer'] }], 'Board+ déclare elle-même ce qu\'elle demande à Calendar+ depuis la 0.21.0 (contrats 2.7 point 9)');
  assert.deepEqual(m.actions.joindre, ['pdf'], 'depuis la 0.14.0 : le PDF d\'un tableau se joint à une cellule « Pièces jointes » par `GfsLink.attach`');
  assert.equal(m.permissions.jeton.lectureSeule, true, 'le jeton de Grist en lecture seule : la photo des personnes (pièces jointes)');
  assert.deepEqual(m.permissions.lit, ['*', 'Publipostage_*', 'Tuesday_*', 'Calendrier_*', 'FormPlus_*', 'BI_*'], 'les tables des autres apps ne se lisent que si elles sont nommées (contrats 3.3)');
  assert.deepEqual(m.actions.fabriquer, [{ app: 'publipostage', formats: ['png'] }], 'l\'image d\'un document vient de Publipostage+ (contrats 5.4, point 29)');
  assert.equal(m.maturite, 'alpha', 'ouverte sur Internet, Board+ s\'affiche en préversion : choix du porteur du 23/12 (« Fermer BI, étiqueter Board+ »)');
  assert.equal(m.securite, undefined, 'le porteur a refusé l\'exception de `frame-src https:` le 23/12 (« la laisser en rouge ») : rien n\'est écrit');
  assert.deepEqual(m.fichiers[0].suppression.liees, m.fichiers[0].partage.liees.map(item => ({ table: item.table, colonne: 'BoardKey', fichier: 'Key' })),
    'ce qui part avec un tableau : les tables du partage (versions comprises), par la clé (la Référence `Board` est vidée par Grist quand la ligne part)');
  assert.deepEqual(m.actions.exporter, { tableau: ['json', 'pdf'] }, 'depuis la 0.15.0 l\'app répond à `onFabriquer` : « Télécharger » donne le `.json` et le PDF (choix du porteur du 23/12)');
  assert.deepEqual(m.modeles, { catalogue: 'board/modeles.json' });
  const names = iconNames();
  for (const name of [m.icone, ...m.fichiers[0].types.map(item => item.icone)]) assert.ok(names.includes(name), `l'icône ${name} est dans la feuille de symboles`);
});

// Board+ n'a de plus que son `gfs.json` ce que GFS écrit pour elle (`portees`, la pastille « Alpha », `tables.roles`) : quand la copie du sous-module est là, les deux se ressemblent hors ces clés
// (sinon, avancer la référence demande de recopier le manifeste).
test('Board+ : le manifeste de GFS est celui du dépôt de l\'app, plus `portees`, la pastille et les rôles des tables (ce que GFS écrit pour elle)', { skip: !existsSync(join(ROOT, 'apps/board/gfs.json')) && 'sous-module absent : `git submodule update --init prototype/apps/board`' }, () => {
  const own = readJson('apps/board/gfs.json');
  const ours = board();
  const theirs = structuredClone(ours);
  if (!own.portees) delete theirs.portees; // GFS écrit `portees` d'après la section de la page d'état de l'app (contrats 2.6, point 17)
  if (!own.maturite) delete theirs.maturite; // la pastille est écrite par GFS tant que l'app ne la déclare pas
  if (!own.tables.roles) delete theirs.tables.roles; // le rôle de chaque table, que GFS dit avant de la créer (contrats 2.3, point 4), tant que l'app ne le déclare pas
  // Les versions d'un tableau : GFS les déclare (partage « écriture seulement » et poids, contrats 11.19 point 9) tant que l'app ne le fait pas (consigne 007).
  for (const key of ['partage', 'poids']) {
    if (!(own.fichiers[0][key] || { liees: [] }).liees.some(link => link.table === 'Board_Versions')) {
      theirs.fichiers[0][key].liees = theirs.fichiers[0][key].liees.filter(link => link.table !== 'Board_Versions');
    }
  }
  assert.deepEqual(own, theirs);
  assert.equal(ours.fichiers[0].suppression.liees.length, 7);
  assert.deepEqual(ours.portees.map(item => item.id), ['grist-api', 'polices-libres'], 'ECharts vient de l\'extension « graphique », que GFS porte : ce n\'est pas une portée de l\'app ; les polices de l\'extension « polices » sont lues chez jsDelivr par l\'app (0.12.0) : une portée, comme Publipostage+');
});

// Form+ (consigne 007) : l'app est dans le catalogue, son type de fichier est « Formulaire », et sa déclaration ne nomme rien de ce que le
// courtier refuse (contrats 3.3 point 6 : `options` d'une section, `_grist_Shares`).
test('contrats 2.4, 3.3 et 8 : le manifeste de Form+ range ses formulaires dans une table du préfixe, sans options ni partage', () => {
  const m = form();
  const [files] = m.fichiers;
  assert.ok(CATALOGUE.some(entry => entry.id === 'form' && entry.dossier === 'apps/form/'));
  assert.equal(files.table, 'FormPlus_Formulaires');
  assert.equal(files.typeParDefaut, 'formulaire');
  assert.deepEqual(files.types.map(item => item.valeur), ['formulaire']);
  assert.deepEqual(files.types.map(item => item.couleur), ['formulaire'], 'le rose framboise (03/12, une couleur pour tous les types)');
  assert.deepEqual(m.actions.ouvrir, ['formulaire'], 'la porte « ouvrir » est ouverte depuis la consigne 010 de Form+ (c249c4a) : « Nouveau » et le double-clic démarrent l\'app');
  assert.ok(m.permissions.formules.pourquoi.fr && m.permissions.formules.pourquoi.en, 'la colonne d\'essai du mode interne lit user.Email par une formule : elle se déclare, avec son pourquoi');
  assert.deepEqual(m.extensions || [], [], 'Leaflet vient avec sa consigne, pas avec l\'entrée de l\'app');
  const internal = m.permissions.gristInterne;
  assert.ok(internal.every(entry => !(entry.ecrit || []).includes('options')), 'la définition ne passe plus par les options de la section');
  assert.ok(internal.every(entry => !entry.tables.includes('_grist_Shares')), '_grist_Shares ne se lit jamais');
  assert.ok(m.permissions.structure.pourquoi.fr && m.permissions.structure.pourquoi.en, 'la structure se déclare, avec son pourquoi');
  assert.equal(m.permissions.jeton.lectureSeule, true, 'cc21a27 : le jeton de Form+ ne sert qu\'à télécharger une pièce jointe, en lecture seule (accord du porteur, 22/10)');
  assert.ok(m.permissions.jeton.pourquoi.fr && m.permissions.jeton.pourquoi.en, 'le jeton se déclare, avec son pourquoi');
  const views = internal.find(entry => entry.tables.includes('_grist_Views'));
  assert.ok(views && views.lit === true && JSON.stringify(views.ecrit) === '["name"]' && views.retire === undefined && views.tables.length === 1, 'La page du formulaire se renomme (« Formulaire <table> » au lieu de « New page »), le nom seulement, sans rien retirer (demande du 09/11, c32ae54)');
  assert.ok(views.pourquoi.fr && views.pourquoi.en, 'l\'écriture d\'une table interne se déclare, avec son pourquoi');
  const attachments = internal.find(entry => entry.tables.includes('_grist_Attachments'));
  assert.ok(attachments && attachments.lit === true && attachments.ecrit === undefined && attachments.retire === undefined, '_grist_Attachments se lit, ne s\'écrit jamais');
  assert.deepEqual(attachments.tables, ['_grist_Attachments']);
  const names = iconNames();
  for (const name of [m.icone, ...files.types.map(item => item.icone)]) assert.ok(names.includes(name), `l'icône ${name} est dans la feuille de symboles`);
});

// Grist-BI (consigne 006, choix du porteur du 04/11 : « Rapport BI ») : l'app est dans le catalogue, un rapport est une ligne de `BI_Dashboard_Config`, et « Nouveau » le propose.
// Les colonnes du nom, du type, de la date et de l'auteur sont celles que la consigne demande à l'app d'ajouter ; GFS n'écrit jamais une colonne absente.
test('contrats 2.4, 3.2 et 3.4 : le manifeste de Grist-BI range ses rapports dans la table de configuration du préfixe', () => {
  const m = bi();
  const [files] = m.fichiers;
  assert.ok(CATALOGUE.some(entry => entry.id === 'bi' && entry.dossier === 'apps/bi/' && entry.site === 'Grist-BI/'));
  assert.equal(files.table, 'BI_Dashboard_Config');
  assert.deepEqual(files.colonnes, { id: 'id', nom: 'Nom', type: 'TypeRapport', date: 'DateModif', par: 'ModifiePar' });
  assert.equal(files.typeParDefaut, 'rapport', 'une ligne d\'avant les colonnes ajoutées est un rapport');
  assert.deepEqual(files.types.map(item => [item.valeur, item.nom.fr, item.nom.en, item.icone]), [['rapport', 'Rapport BI', 'BI report', 'chart']]);
  assert.deepEqual(files.types.map(item => item.couleur), ['rapport'], 'l\'or (03/12, une couleur pour tous les types)');
  assert.deepEqual(m.actions.ouvrir, ['rapport'], '« Nouveau > Rapport BI » existe dès l\'inscription ; l\'app le sait depuis la 007 (ACCEPTS_OPEN.bi, mesuré dans un vrai Grist : faits vérifiés 51)');
  assert.ok(m.permissions.formules.pourquoi.fr && m.permissions.formules.pourquoi.en, 'la table-sonde de l\'adresse e-mail lit user.Email par une formule : elle se déclare, avec son pourquoi');
  const internal = m.permissions.gristInterne;
  assert.ok(internal.every(entry => entry.lit === true && entry.ecrit === undefined && entry.retire === undefined), 'les tables internes ne se lisent que');
  // `_grist_DocInfo` : la langue et la devise du document (« Format des nombres : comme dans la colonne »), lecture seule, comme Publipostage+ depuis le 21/10 (carte du 18/11, « Oui, lecture seule »).
  assert.deepEqual(internal.flatMap(entry => entry.tables), ['_grist_Tables', '_grist_Tables_column', '_grist_DocInfo']);
  const docInfo = internal.find(entry => entry.tables.includes('_grist_DocInfo'));
  assert.ok(docInfo.pourquoi.fr && docInfo.pourquoi.en, 'la lecture dit pourquoi, en français et en anglais');
  assert.ok(!internal.some(entry => entry.tables.includes('_grist_Attachments')), 'Grist-BI ne lit pas les pièces jointes : seule la lecture demandée est déclarée');
  assert.equal(m.permissions.lienPublic, undefined, 'aucun lien public : rien de Grist-BI n\'est ouvert à qui n\'a pas le document');
  // ECharts, DuckDB et le reste sont dans le dépôt de l'app ; GFS ne porte que d3-cloud (nuage de mots) et pdf.js (mots-clés des PDF), deux fonctions nouvelles que le porteur a
  // acceptées le 18/11 (cartes « Ajouter à GFS » et « Oui, même copie »).
  assert.deepEqual(m.extensions.map(item => [item.id, item.bibliotheques.map(lib => `${lib.id}@${lib.version}`)]), [['nuage-de-mots', ['d3-cloud@1.0.1']], ['mots-cles-pdf', ['pdfjs@1.0.0']]]);
  for (const extension of m.extensions) {
    assert.ok(extension.nom.fr && extension.nom.en && extension.texte.fr && extension.texte.en, `${extension.id} : nom et texte en français et en anglais`);
    assert.ok(iconNames().includes(extension.icone), `${extension.id} : l'icône ${extension.icone} est dans la feuille de symboles`);
  }
  const names = iconNames();
  for (const name of [m.icone, ...files.types.map(item => item.icone)]) assert.ok(names.includes(name), `l'icône ${name} est dans la feuille de symboles`);
});

test('Calendar+ (demande du 01/12, une app à part de Tuesday ; agendas du 03/12) : lit les tables de la personne, en écrit les colonnes qu\'on lui relie, demande une personne à l\'annuaire, et ses agendas sont des fichiers de l\'explorateur', () => {
  const m = calendrier();
  assert.ok(CATALOGUE.some(entry => entry.id === 'calendrier' && entry.dossier === 'apps/calendrier/' && entry.site === 'grist-widget-calendar-plus/'));
  assert.equal(m.tables.prefixe, 'Calendrier_', 'le préfixe est réservé : les tables des agendas, des événements et des réponses le portent');
  // les agendas (consigne 007, contrats 2.4 et 11.19) : un agenda est une ligne de `Calendrier_Agendas`, ses événements suivent son partage par la Référence `Agenda`
  assert.equal(m.fichiers.length, 1);
  assert.deepEqual(m.fichiers[0].colonnes, { id: 'id', nom: 'Name', type: 'Kind', date: 'ModifiedAt', par: 'ModifiedBy' });
  assert.deepEqual(m.fichiers[0].partage, { liees: [{ table: 'Calendrier_Events', colonne: 'Agenda' }] });
  assert.deepEqual(m.ouverture, { fichier: true, nouveau: true, modele: true, reservation: true }, 'la personne double-clique un agenda, fait « Nouveau › Agenda » ou « Nouveau › Depuis un modèle » : l\'app répond aux trois (0.34.0) ; et « Réserver » sur une salle l\'ouvre avec la salle et le créneau (consigne 020, 22/12)');
  assert.deepEqual(m.modeles, { catalogue: 'calendrier/modeles.json' }, 'le catalogue de ses neuf modèles est copié dans `modeles/calendrier/` par `outils/modeles.mjs`');
  assert.deepEqual([m.fichiers[0].typeParDefaut, m.fichiers[0].types.map(item => item.valeur)], ['agenda', ['agenda']], 'une seule valeur de type : GFS la lit telle quelle');
  assert.ok(m.permissions.identite.pourquoi.fr && m.permissions.identite.pourquoi.en, '« Action » écrit l\'adresse de qui répond : l\'identité se déclare et dit pourquoi (0.23.0)');
  assert.deepEqual(m.actions, { ouvrir: ['agenda'], choisir: [], personnes: { choisir: true, reference: true }, lieux: { reference: true, reserver: { fr: 'agenda de la salle', en: 'room calendar' } }, fabriquer: [{ app: 'publipostage', formats: ['png', 'pdf'] }], accepte: [{ action: 'evenement.creer' }] }, 'avenant « Personne » (réponse du porteur du 02/12) : `reference` vaut les annuaires, la ligne de la personne et la colonne d\'aide ; `ouvrir` dit que l\'app ouvre un agenda : c\'est ce qui met « Agenda » dans « Nouveau » (contrats 5.4, point 1) ; `fabriquer` : l\'image et le PDF de l\'agenda sont faits par Publipostage+ (décision du 04/12, point 20) ; `accepte` : elle sait recevoir `evenement.creer` d\'une autre app (0.92.0, consigne 028, contrats 5.4 point 30)');
  assert.equal(m.maturite, 'alpha', 'le niveau de la pastille est une décision du porteur : « Alpha » (carte du 01/12, réponse du 02/12)');
  assert.equal(m.permissions.formules, undefined, 'aucune formule libre : la colonne d\'aide d\'une Référence passe par `actions.personnes.reference`, pas par `formules`');
  assert.deepEqual(m.permissions.gristInterne.map(entry => [entry.tables, entry.lit, entry.ecrit]), [[['_grist_Tables', '_grist_Tables_column'], true, undefined]]);
  assert.ok(m.permissions.gristInterne[0].pourquoi.fr && m.permissions.gristInterne[0].pourquoi.en, 'la lecture dit pourquoi, en français et en anglais');
  assert.deepEqual(m.reglages, ['cal_table', 'cal_mapping', 'cal_attributes', 'cal_overlays', 'cal_feeds', 'cal_colors', 'cal_ui', 'cal_presentation'], 'les réglages de la vue que l\'app écrit au geste (0.13.0 : tables superposées ; 0.14.0 : agendas en lien ; 0.16.0 : couleur de chaque agenda ; 0.24.0 : le profil d\'interface) : une clé non déclarée est refusée par le courtier');
  assert.ok(iconNames().includes(m.icone), `l'icône ${m.icone} est dans la feuille de symboles`);
  const policy = makePolicy(m, catalogue());
  const batch = actions => checkBatch(policy, actions);
  assert.equal(batch([['AddTable', 'Evenements', [{ id: 'Titre', type: 'Text' }, { id: 'Debut', type: 'DateTime:Europe/Paris' }]]]).ok, true, '« Créer la table Événements » : une table de la personne, sans préfixe (contrats 2.3, 3.2 point 2), sans formule');
  assert.equal(batch([['AddColumn', 'Evenements', 'Lieu', { type: 'Text', isFormula: false }]]).ok, true, 'une colonne d\'attribut dans la table que lit la vue');
  assert.equal(batch([['UpdateRecord', 'Evenements', 4, { Debut: 1790000000 }]]).ok, true, 'déplacer un événement écrit sa date');
  assert.equal(batch([['AddTable', 'GFS_Evenements', [{ id: 'Titre', type: 'Text' }]]]).ok, false, 'jamais le nom d\'une table de GFS');
  assert.equal(batch([['AddTable', 'Calendrier_Agendas', [{ id: 'Name', type: 'Text' }, { id: 'Kind', type: 'Text' }, { id: 'ModifiedAt', type: 'DateTime:Europe/Paris' }, { id: 'ModifiedBy', type: 'Text' }]],
    ['AddTable', 'Calendrier_Events', [{ id: 'Agenda', type: 'Ref:Calendrier_Agendas' }, { id: 'Title', type: 'Text' }, { id: 'Start', type: 'DateTime:Europe/Paris' }]],
    ['AddRecord', 'Calendrier_Agendas', null, { Name: 'Équipe', Kind: 'agenda', ModifiedAt: 1790000000, ModifiedBy: 'a@b.fr' }]]).ok, true,
    '« Créer l\'agenda » : les deux tables du préfixe de l\'app et la ligne de l\'agenda, en un seul lot');
  assert.equal(batch([['AddRecord', 'Calendrier_Events', null, { Agenda: 1, Title: 'Réunion' }]]).ok, true, 'un événement porte la Référence de son agenda');
  assert.equal(batch([['AddTable', 'Publipostage_Evenements', [{ id: 'Titre', type: 'Text' }]]]).ok, false, 'jamais le préfixe d\'une autre app');
  assert.equal(batch([['SetDisplayFormula', 'Evenements', null, 12, '$Personne.Name']]).ok, false, 'sans la table des colonnes du document, rien ne dit que 12 est une Référence : refusée');
  const columns = new Map([[12, { id: 'Personne', table: 'Evenements', type: 'RefList:Personnes' }]]);
  assert.equal(checkBatch(policy, [['SetDisplayFormula', 'Evenements', null, 12, '$Personne.Name']], { columnRefs: columns }).ok, true, 'avenant « Personne » : la colonne d\'aide d\'une Référence passe sans `formules`');
  assert.equal(checkBatch(policy, [['SetDisplayFormula', 'Evenements', null, 12, '$Personne.Name + "x"']], { columnRefs: columns }).ok, false, 'mais seule la forme `$colonne.colonne`');
  assert.equal(batch([['UpdateRecord', '_grist_Tables', 1, { tableId: 'X' }]]).ok, false, 'les tables internes ne se lisent que');
});

test('contrats 2.7 point 10 : `actions.lieux.reference` se valide, et sans `formules` il laisse passer la colonne d\'aide d\'une Référence vers les lieux', () => {
  const withLieux = value => { const m = calendrier(); m.actions.lieux = value; return validateManifest(m, [publipostage()]); };
  assert.equal(withLieux({ reference: true }).ok, true);
  assert.equal(withLieux({}).ok, true, 'facultatif');
  assert.equal(withLieux({ reference: 'oui' }).ok, false);
  assert.match(withLieux({ reference: 'oui' }).errors.join(' | '), /actions\.lieux\.reference : true ou false attendu/);
  assert.match(withLieux('oui').errors.join(' | '), /actions\.lieux : objet attendu/);
  assert.match(withLieux([]).errors.join(' | '), /actions\.lieux : objet attendu/);
  const columns = new Map([[12, { id: 'Lieu', table: 'Evenements', type: 'Ref:Directory_Places' }]]);
  const formula = policy => checkBatch(policy, [['SetDisplayFormula', 'Evenements', null, 12, '$Lieu.Name']], { columnRefs: columns });
  const only = calendrier();
  only.actions.personnes = { choisir: true };
  assert.equal(formula(makePolicy(only, catalogue())).ok, true, 'avec lieux.reference seul, la colonne d\'aide d\'une Référence passe sans `formules`');
  delete only.actions.lieux;
  assert.equal(formula(makePolicy(only, catalogue())).ok, false, 'sans aucune des deux déclarations, la formule demande la capacité « formules »');
});

test('contrats 2.7 point 10 et 2.2 : `actions.lieux.reserver` est un texte en français et en anglais, `ouverture.reservation` un booléen', () => {
  const check = (lieux, ouverture) => { const m = calendrier(); m.actions.lieux = lieux; m.ouverture = { ...m.ouverture, ...ouverture }; return validateManifest(m, [publipostage()]); };
  const reserver = { fr: 'agenda de la salle', en: 'room calendar' };
  assert.equal(check({ reference: true, reserver }, { reservation: true }).ok, true);
  assert.equal(check({ reserver }, {}).ok, true, 'déclarer `reserver` sans `ouverture.reservation` est permis : GFS grise « pas encore »');
  assert.match(check({ reserver: 'agenda' }, {}).errors.join(' | '), /actions\.lieux\.reserver : un texte en français et en anglais attendu/);
  assert.match(check({ reserver: { fr: 'agenda' } }, {}).errors.join(' | '), /actions\.lieux\.reserver/);
  assert.match(check({ reference: true }, { reservation: 'oui' }).errors.join(' | '), /ouverture\.reservation : true ou false attendu/);
});

test('contrats 2.1 point 3 : un manifeste illisible ou invalide reste dans la liste, grisé, avec le motif', async () => {
  const fetchJson = async path => {
    if (path.includes('automation')) throw new Error('404');
    return readJson(path);
  };
  const loaded = await loadAll(CATALOGUE, fetchJson);
  assert.equal(loaded.length, CATALOGUE.length);
  assert.equal(loaded[0].ok, true);
  assert.equal(loaded[1].ok, false);
  assert.match(loaded[1].errors[0], /illisible/);
  assert.deepEqual(loaded.filter(item => item.ok).map(item => item.manifest.id), CATALOGUE.map(entry => entry.id).filter(id => id !== 'automation'));
  const wrongId = await loadAll(CATALOGUE, async path => ({ ...readJson(path), id: 'zzz' }));
  assert.match(wrongId[0].errors.join(), /catalogue/);
});

test('loadAll : toutes les lectures partent ensemble (un aller-retour de réseau pour le catalogue), la réponse garde l\'ordre du catalogue même si les manifestes arrivent à l\'envers', async () => {
  let inFlight = 0;
  let peak = 0;
  const pending = [];
  const fetchJson = path => new Promise(resolve => {
    inFlight += 1;
    peak = Math.max(peak, inFlight);
    pending.push(() => { inFlight -= 1; resolve(readJson(path)); });
  });
  const loading = loadAll(CATALOGUE, fetchJson);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pending.length, CATALOGUE.length, 'les lectures sont toutes parties avant que la première ait répondu');
  pending.reverse().forEach(answer => answer());
  const loaded = await loading;
  assert.equal(peak, CATALOGUE.length);
  assert.deepEqual(loaded.map(item => item.app.id), CATALOGUE.map(entry => entry.id));
  assert.ok(loaded.every(item => item.ok), loaded.flatMap(item => item.errors).join());
});

test('loadAll : l\'unicité se juge dans l\'ordre du catalogue, quel que soit l\'ordre d\'arrivée (le premier gardé, le doublon refusé)', async () => {
  const first = CATALOGUE[0];
  const twin = { id: first.id, manifeste: CATALOGUE[1].manifeste };
  const pending = {};
  const fetchJson = path => new Promise(resolve => { pending[path] = () => resolve(readJson(first.manifeste)); });
  const loading = loadAll([first, twin], fetchJson);
  await new Promise(resolve => setImmediate(resolve));
  pending[twin.manifeste]();
  pending[first.manifeste]();
  const [one, two] = await loading;
  assert.equal(one.ok, true, 'le premier du catalogue est accepté, même arrivé après le second');
  assert.equal(two.ok, false);
  assert.match(two.errors.join('|'), /id|préfixe|déjà/);
});

test('les noms bilingues se lisent dans la langue de la personne', () => {
  assert.equal(label({ fr: 'Graphique', en: 'Chart' }, 'en'), 'Chart');
  assert.equal(label({ fr: 'Graphique' }, 'en'), 'Graphique');
  assert.equal(label(null, 'fr'), '');
});

test('texte, icone et poids (fenêtre des apps et extensions) : facultatifs, mais bien formés quand ils sont là', () => {
  assert.ok(validateManifest(publipostage(), [automation()]).ok);
  const withText = extra => ({ ...publipostage(), ...extra });
  assert.match(validateManifest(withText({ texte: { fr: 'seulement le français' } }), [automation()]).errors.join('|'), /texte doit porter fr et en/);
  assert.match(validateManifest(withText({ icone: 3 }), [automation()]).errors.join('|'), /icone : chaîne attendue/);
  const heavy = publipostage();
  heavy.extensions[0].poids = -4;
  heavy.extensions[0].texte = 'une chaîne';
  const errors = validateManifest(heavy, [automation()]).errors.join('|');
  assert.match(errors, /extension graphique : poids/);
  assert.match(errors, /extension graphique : texte doit porter fr et en/);
});

test('`poids` d\'une table de fichiers : les tables liées déclarées par Publipostage+ sont bien formées, et une règle mal formée ou hors du préfixe est refusée', () => {
  const manifest = publipostage();
  assert.deepEqual(manifest.fichiers[0].poids, { liees: [{ table: 'Publipostage_Versions', colonne: 'Jeton', fichier: 'Jeton' }] }, 'les versions d\'un modèle suivent leur modèle par le jeton');
  assert.ok(validateManifest(manifest, [automation()]).ok);
  const errorsOf = poids => { const m = publipostage(); m.fichiers[0].poids = poids; return validateManifest(m, [automation()]).errors.join(' | '); };
  assert.match(errorsOf('lourd'), /poids : objet attendu/);
  assert.match(errorsOf({ liees: 'Publipostage_Versions' }), /poids\.liees : liste attendue/);
  assert.match(errorsOf({ liees: [{ table: 'Publipostage_Versions', colonne: 'Jeton' }] }), /poids\.liees : \{ table, colonne, fichier \} attendu/);
  assert.match(errorsOf({ liees: [{ table: 'Clients', colonne: 'Jeton', fichier: 'Jeton' }] }), /poids\.liees\[\]\.table hors du préfixe/);
  assert.match(errorsOf({ pieces: { colonne: 'Contenu' } }), /poids\.pieces : \{ colonne, taille \} attendu/);
  assert.equal(errorsOf({ pieces: { colonne: 'Contenu', taille: 'Taille' }, liees: [] }), '', 'une règle sans table liée ou avec ses pièces seules est valide');
});

const folderBytes = dir => readdirSync(dir, { withFileTypes: true })
  .reduce((total, item) => total + (item.isDirectory() ? folderBytes(join(dir, item.name)) : statSync(join(dir, item.name)).size), 0);

// Dette datée : une ligne `<app> / <extension>` dont le poids annoncé diffère encore de son dossier. Vide depuis le 23/12 (Board+ 0.15.0 a corrigé `design` et `graphique`, consigne 001, point 6).
// Une ligne ne peut que disparaître : quand l'app corrige son poids, l'essai échoue tant que la ligne reste.
const WEIGHT_TO_FIX = new Set([]);

test('le poids annoncé de chaque extension est la taille de son dossier dans l\'app référencée, en Ko arrondis', () => {
  let compared = 0;
  for (const entry of CATALOGUE) {
    const dir = join(ROOT, entry.dossier);
    for (const ext of existsSync(dir) ? readJson(entry.manifeste).extensions || [] : []) {
      if (ext.poids === undefined || !existsSync(join(dir, ext.dossier))) continue;
      const name = `${entry.id} / ${ext.id}`;
      const real = Math.round(folderBytes(join(dir, ext.dossier)) / 1000);
      if (WEIGHT_TO_FIX.has(name)) {
        assert.notEqual(ext.poids, real, `${name} : le poids est juste, retirer la ligne de WEIGHT_TO_FIX`);
        continue;
      }
      assert.equal(ext.poids, real, name);
      compared++;
    }
  }
  // Sous-module non récupéré : rien à comparer. Récupéré, les trois extensions de Board+ le sont (les quatre de Publipostage+ aussi, quand son sous-module est là).
  assert.ok(compared === 0 || compared >= 3, `${compared} extension(s) comparée(s)`);
});

test('Publipostage+ déclare `ouverture.rechargement` (sa consigne 128) : rouvert par GFS, il retrouve son document au lieu de recevoir un « Nouveau » de plus', () => {
  const manifest = publipostage();
  assert.equal(manifest.ouverture.rechargement, true);
  assert.deepEqual(validateManifest(manifest, [automation()]).errors, []);
});

test('Grist-BI déclare `ouverture.rechargement` (sa consigne 042, faite le 22/12) : « Recharger » la rouvre sans fichier, elle rouvre elle-même son dernier tableau de bord', () => {
  const manifest = bi();
  assert.equal(manifest.ouverture.rechargement, true);
  assert.deepEqual(validateManifest(manifest, [automation()]).errors, []);
});

test('Form+ déclare `ouverture.rechargement` (sa consigne 046, sa demande du 22/12) : « Recharger la page » la rouvre sans fichier, elle rouvre elle-même son dernier formulaire', () => {
  const manifest = form();
  assert.equal(manifest.ouverture.rechargement, true);
  assert.deepEqual(validateManifest(manifest, [publipostage(), automation()]).errors, []);
});

// « Nouveau > Importer » (contrats 2.7, point 4) : les formats qu'une app reçoit d'un autre logiciel, chacun avec le type qu'il crée.
test('contrats 2.7, point 4 : `enCoulisse` est facultatif, et doit être un booléen (« Importer » en coulisse, décision du 01/12)', () => {
  const base = publipostage();
  const withFlag = value => ({ ...base, actions: { ...base.actions, importer: base.actions.importer.map((item, at) => (at === 0 ? { ...item, enCoulisse: value } : item)) } });
  assert.deepEqual(validateManifest(withFlag(true)).errors, [], 'vrai : valide');
  assert.deepEqual(validateManifest(withFlag(false)).errors, [], 'faux : valide');
  assert.deepEqual(validateManifest(base).errors, [], 'absent : valide (le cas de toute app d\'aujourd\'hui)');
  const wrong = validateManifest(withFlag('oui')).errors;
  assert.ok(wrong.some(error => /actions\.importer excel : enCoulisse : un booléen attendu/.test(error)), JSON.stringify(wrong));
});

test('contrats 2.7, point 4 : une extension de douze signes au plus passe (« .excalidraw », demande de Board+, 23/12), une de treize est refusée', () => {
  const base = publipostage();
  const withExtensions = extensions => ({ ...base, actions: { ...base.actions, importer: base.actions.importer.map((item, at) => (at === 0 ? { ...item, extensions } : item)) } });
  assert.deepEqual(validateManifest(withExtensions(['.excalidraw'])).errors, [], 'dix signes : valide');
  assert.deepEqual(validateManifest(withExtensions(['.abcdefghijkl'])).errors, [], 'douze signes : valide');
  const tooLong = validateManifest(withExtensions(['.abcdefghijklm'])).errors;
  assert.ok(tooLong.some(error => /actions\.importer excel : extensions : une liste de « \.ext » attendue/.test(error)), JSON.stringify(tooLong));
});

test('contrats 2.7, point 4 : Publipostage+ déclare Excel, Markdown, PowerPoint, Word, HTML et OpenDocument, chacun vers un type qu\'il ouvre', () => {
  const { importer, ouvrir } = publipostage().actions;
  assert.deepEqual(importer.map(item => [item.valeur, item.type]), [['excel', 'grille'], ['markdown', 'document'], ['powerpoint', 'presentation'], ['word', 'document'], ['html', 'document'],
    ['opendocument', 'document']]);
  for (const item of importer) {
    assert.ok(ouvrir.includes(item.type), `${item.valeur} : ${item.type} est un type que l'app ouvre`);
    assert.ok(item.extensions.every(extension => /^\.[a-z0-9]{1,8}$/i.test(extension)), `${item.valeur} : des extensions « .ext »`);
  }
  assert.deepEqual(importer[0].extensions, ['.xlsx', '.xlsm', '.xltx', '.xltm'], 'le sélecteur de l\'app (`.xlsx .xlsm`) et les modèles que son dépôt sur la page reçoit aussi (drop-import.js : `.xltx .xltm`), lus par l\'app (08/12)');
  assert.deepEqual(importer[2].extensions, ['.pptx', '.pptm', '.ppsx', '.potx', '.potm'], 'le sélecteur de l\'app (`.pptx .ppsx .potx`) et les macros que son dépôt sur la page reçoit aussi (`.pptm .potm`), lus par l\'app (08/12)');
  assert.deepEqual(importer[3].extensions, ['.docx', '.docm', '.dotx', '.dotm'], 'les quatre extensions que la ligne « Importer un Word… » du menu « + » de l\'app propose déjà');
  assert.deepEqual(importer[4].extensions, ['.html', '.htm', '.xhtml', '.zip'], 'la page web, et son archive qui garde les images et les feuilles de style (b0dec60, 4a335f7)');
  assert.deepEqual(importer[5].extensions, ['.odt', '.ott', '.fodt', '.ods', '.ots', '.fods', '.odp', '.otp', '.fodp'], 'une seule valeur : l\'app choisit son moteur d\'après le contenu (54176f8, 155c4e2)');
  const taken = importer.flatMap(item => item.extensions);
  assert.equal(new Set(taken).size, taken.length, 'aucune terminaison n\'est portée par deux formats : le fichier choisi n\'a qu\'un format');
});

test('contrats 2.7 et 2.8 : un format importé mal formé invalide le manifeste', () => {
  assert.match(bad(m => { m.actions.importer = 'excel'; }), /actions\.importer : liste attendue/);
  assert.match(bad(m => { delete m.actions.importer[0].valeur; }), /valeur et nom/);
  assert.match(bad(m => { m.actions.importer[0].nom = { fr: 'Excel' }; }), /valeur et nom/);
  assert.match(bad(m => { m.actions.importer[1].valeur = 'excel'; }), /excel : valeur déjà prise/);
  assert.match(bad(m => { m.actions.importer[0].type = 'tableau'; }), /le type tableau n'est pas dans actions\.ouvrir/);
  assert.match(bad(m => { m.actions.ouvrir = ['document']; }), /le type grille n'est pas dans actions\.ouvrir/);
  assert.match(bad(m => { m.actions.importer[0].extensions = []; }), /extensions/);
  assert.match(bad(m => { m.actions.importer[0].extensions = ['xlsx']; }), /extensions/);
  assert.match(bad(m => { m.actions.importer[0].extensions = ['.xlsx', 3]; }), /extensions/);
  assert.match(bad(m => { delete m.actions.importer[0].extensions; }), /extensions/);
  const without = publipostage();
  delete without.actions.importer;
  assert.deepEqual(validateManifest(without), { ok: true, errors: [] }, 'une app qui n\'importe rien n\'a pas à le dire');
});

// Lire ce que GFS garde (contrats 2.7, point 5) : les types de fichiers (le PDF) qu'une app sait lire, et l'extension de l'app qui les lit.
test('contrats 2.7, point 5 : une app déclare le type de fichier que GFS garde et qu\'elle lit, avec l\'extension qui le lit', () => {
  const m = publipostage();
  assert.deepEqual(m.actions.lire, [{ type: 'pdf', extension: 'lecture-pdf' }], 'Publipostage+ lit le PDF par son extension « Lecture de PDF » (sa demande de la consigne 040)');
  assert.ok(m.extensions.some(extension => extension.id === 'lecture-pdf' && extension.bibliotheques.some(lib => lib.id === 'pdfjs')));
  assert.deepEqual(validateManifest(m), { ok: true, errors: [] });
  delete m.actions.lire[0].extension;
  assert.deepEqual(validateManifest(m), { ok: true, errors: [] }, 'sans extension, c\'est le socle de l\'app qui lit');
  const none = publipostage();
  delete none.actions.lire;
  assert.deepEqual(validateManifest(none), { ok: true, errors: [] }, 'une app qui ne lit rien n\'a pas à le dire');
});

test('contrats 2.7 et 2.8 : un type lu mal formé invalide le manifeste', () => {
  assert.match(bad(m => { m.actions.lire = 'pdf'; }), /actions\.lire : liste attendue/);
  assert.match(bad(m => { m.actions.lire = [{}]; }), /actions\.lire\[\] : un type de fichier attendu/);
  assert.match(bad(m => { m.actions.lire = ['pdf']; }), /un type de fichier attendu/);
  assert.match(bad(m => { m.actions.lire = [{ type: 'PDF' }]; }), /un type de fichier attendu/);
  assert.match(bad(m => { m.actions.lire = [{ type: 'pdf' }, { type: 'pdf' }]; }), /actions\.lire pdf : type déjà déclaré/);
  assert.match(bad(m => { m.extensions = m.extensions.filter(extension => extension.id !== 'lecture-pdf'); }), /actions\.lire pdf : l'extension lecture-pdf n'est pas déclarée dans extensions/);
  assert.match(bad(m => { m.actions.lire = [{ type: 'pdf', extension: 'diapositives' }]; delete m.extensions[2]; m.extensions.length = 2; }), /l'extension diapositives n'est pas déclarée/);
});

// Ranger chez GFS (contrats 2.7, point 6) : les types de fichiers (le PDF) qu'une app demande à GFS de garder pour elle.
test('contrats 2.7, point 6 : une app déclare les types de fichiers qu\'elle demande à GFS de ranger', () => {
  const m = publipostage();
  assert.deepEqual(m.actions.ranger, ['pdf'], 'Publipostage+ range ses PDF chez GFS : sa consigne 043 est faite (sans cette ligne, GFS répond GFS_REFUSE et l\'app télécharge le PDF en le disant)');
  assert.deepEqual(validateManifest(m), { ok: true, errors: [] });
  m.actions.ranger = [];
  assert.deepEqual(validateManifest(m), { ok: true, errors: [] }, 'une liste vide ne déclare rien');
  delete m.actions.ranger;
  assert.deepEqual(validateManifest(m), { ok: true, errors: [] }, 'une app qui ne range rien n\'a pas à le dire');
});

// Joindre à une cellule (contrats 2.7, point 7) : les types de fichiers qu'une app donne à GFS pour qu'il les joigne à une cellule « Pièces jointes ».
test('contrats 2.7, point 7 : une app déclare les types de fichiers qu\'elle donne à GFS à joindre ; mêmes règles que « ranger »', () => {
  const m = publipostage();
  assert.deepEqual(m.actions.joindre, ['pdf'], 'Publipostage+ joint ses PDF à leur ligne par GFS : sa page dit la consigne 053 faite (`00d2078`, lue à `987a338`) ; sans cette ligne, `joindre` reçoit GFS_REFUSE');
  assert.deepEqual(validateManifest(m), { ok: true, errors: [] });
  m.actions.joindre = [];
  assert.deepEqual(validateManifest(m), { ok: true, errors: [] }, 'une liste vide ne déclare rien');
  assert.match(bad(m => { m.actions.joindre = 'pdf'; }), /actions\.joindre : liste attendue/);
  assert.match(bad(m => { m.actions.joindre = [{ type: 'pdf' }]; }), /actions\.joindre\[\] : un type de fichier attendu/);
  assert.match(bad(m => { m.actions.joindre = ['PDF']; }), /actions\.joindre\[\] : un type de fichier attendu/);
  assert.match(bad(m => { m.actions.joindre = ['pdf', 'pdf']; }), /actions\.joindre pdf : type déjà déclaré/);
});

// Le choix de la colonne « Pièces jointes » et du mode (remplacer ou ajouter) que Publipostage+ garde dans la vue (contrats 5.4, point 12 ; carte du porteur du 07/11, « Dans la vue »).
test('contrats 5.4, point 12 : Publipostage+ garde la colonne et le mode de « Joindre à la ligne » dans les réglages de la vue', () => {
  const m = publipostage();
  assert.ok(m.reglages.includes('pp_attach_column') && m.reglages.includes('pp_attach_mode'), 'les deux clés sont déclarées (sans elles, `setOption` du choix est refusé et la personne le refait à chaque ouverture)');
  assert.deepEqual(validateManifest(m), { ok: true, errors: [] });
  assert.equal(makePolicy(m).reglages.has('pp_attach_column') && makePolicy(m).reglages.has('pp_attach_mode'), true, 'le courtier laisse passer les deux clés');
  assert.equal(makePolicy({ ...m, reglages: m.reglages.filter(key => !key.startsWith('pp_attach_')) }).reglages.has('pp_attach_column'), false, 'sans la déclaration, le courtier les refuse');
});

// Le mode d'ouverture de la vue (demande de la page de Publipostage+ du 24/11, `pp_view_open_mode` : `read` ou `edit`) : une clé de `reglages`, pas de `reglagesArrivee`
// (un mode ne dit pas quoi ouvrir : une vue qui n'a que cette clé arrive sur l'explorateur).
test('contrats 2.5, points 3 et 5 : `pp_view_open_mode` est un réglage de la vue de Publipostage+, qui ne la fait pas s\'ouvrir', () => {
  const m = publipostage();
  assert.ok(m.reglages.includes('pp_view_open_mode'), 'sans la déclaration, `setOption` est refusé (GFS_CLE_NON_DECLAREE) et le choix ne se garde pas');
  assert.equal(m.reglagesArrivee.includes('pp_view_open_mode'), false);
  assert.deepEqual(validateManifest(m), { ok: true, errors: [] });
  assert.equal(makePolicy(m).reglages.has('pp_view_open_mode'), true, 'le courtier laisse passer la clé');
  assert.equal(makePolicy({ ...m, reglages: m.reglages.filter(key => key !== 'pp_view_open_mode') }).reglages.has('pp_view_open_mode'), false, 'sans la déclaration, le courtier la refuse');
});

// Le lecteur de vidéos (contrats 3.4, point 7 ; carte du porteur du 07/11, « Politique élargie »).
test('contrats 3.4, point 7 : `lecteurs` se déclare avec ses sites et sa raison en français et en anglais, sans demander l\'accès full', () => {
  const m = publipostage();
  assert.deepEqual(m.permissions.lecteurs.fournisseurs, ['youtube', 'vimeo'], 'Publipostage+ demande le lecteur de Slides+ pour les deux sites');
  assert.deepEqual(validateManifest(m), { ok: true, errors: [] });
  const none = publipostage(); none.permissions.acces = 'none'; delete none.permissions.lit; delete none.permissions.ecrit; delete none.permissions.gristInterne; delete none.permissions.jeton; delete none.permissions.formules; delete none.permissions.renommage; delete none.permissions.structure; delete none.permissions.lienPublic;
  assert.deepEqual(validateManifest(none), { ok: true, errors: [] }, 'elle ne demande pas l\'accès full : aucune table ne passe par le lecteur');
  assert.match(bad(m => { delete m.permissions.lecteurs.pourquoi; }), /permissions\.lecteurs : pourquoi doit porter fr et en/);
  assert.match(bad(m => { m.permissions.lecteurs.pourquoi = { fr: 'a' }; }), /permissions\.lecteurs : pourquoi doit porter fr et en/);
  assert.match(bad(m => { m.permissions.lecteurs.fournisseurs = []; }), /fournisseurs : liste de sites attendue/);
  assert.match(bad(m => { delete m.permissions.lecteurs.fournisseurs; }), /fournisseurs : liste de sites attendue/);
  assert.match(bad(m => { m.permissions.lecteurs.fournisseurs = ['youtube', 'dailymotion']; }), /"dailymotion" n'est pas un site que GFS sait jouer/);
  assert.match(bad(m => { m.permissions.lecteurs.fournisseurs = ['vimeo', 'vimeo']; }), /vimeo : site déjà déclaré/);
  const row = listCapabilities([m]).find(item => item.capacite === 'lecteurs');
  assert.deepEqual([row.app, row.detail], ['publipostage', 'youtube, vimeo'], 'un client peut lister les apps qui font jouer des vidéos, avec leurs sites');
});

test('contrats 2.7 et 2.8 : un type rangé mal formé invalide le manifeste', () => {
  assert.match(bad(m => { m.actions.ranger = 'pdf'; }), /actions\.ranger : liste attendue/);
  assert.match(bad(m => { m.actions.ranger = [{ type: 'pdf' }]; }), /actions\.ranger\[\] : un type de fichier attendu/);
  assert.match(bad(m => { m.actions.ranger = [3]; }), /un type de fichier attendu/);
  assert.match(bad(m => { m.actions.ranger = ['PDF']; }), /un type de fichier attendu/);
  assert.match(bad(m => { m.actions.ranger = ['']; }), /un type de fichier attendu/);
  assert.match(bad(m => { m.actions.ranger = ['pdf', 'pdf']; }), /actions\.ranger pdf : type déjà déclaré/);
});

test('contrats 2.2 et 2.8 : `ouverture` et `permanente` — des booléens, facultatifs', () => {
  const ok = patch => validateManifest({ ...publipostage(), ...patch });
  assert.equal(ok({}).ok, true);
  assert.equal(ok({ ouverture: { fichier: true, nouveau: false } }).ok, true);
  assert.equal(ok({ ouverture: {} }).ok, true, 'un genre absent vaut faux');
  assert.equal(ok({ ouverture: { lire: 'oui' } }).errors.join(), 'ouverture.lire : true ou false attendu');
  assert.equal(ok({ ouverture: ['fichier'] }).errors.join(), 'ouverture : objet attendu');
  assert.equal(ok({ permanente: 1 }).errors.join(), 'permanente : true ou false attendu');
  assert.equal(ok({ ouverture: { sonde: 'x' } }).ok, true, 'un genre inconnu est ignoré (le contrat s\'étend par ajout)');
});

test('contrats 2.7 point 8 et 2.2 : `actions.personnes` (choisir en booléen, inserer en français et anglais) et `ouverture.personne`, facultatifs', () => {
  const ok = patch => validateManifest({ ...publipostage(), ...patch });
  const actions = personnes => ({ ...publipostage().actions, personnes });
  assert.equal(ok({}).ok, true, 'sans déclaration, rien ne change');
  assert.equal(ok({ actions: actions({ choisir: true, inserer: { fr: 'destinataire d\'un envoi', en: 'recipient of a mailing' } }), ouverture: { personne: true } }).ok, true);
  assert.equal(ok({ actions: actions({}) }).ok, true, 'un objet vide : rien n\'est déclaré');
  assert.equal(ok({ actions: actions('oui') }).errors.join(), 'actions.personnes : objet attendu');
  assert.equal(ok({ actions: actions({ choisir: 'oui' }) }).errors.join(), 'actions.personnes.choisir : true ou false attendu');
  assert.equal(ok({ actions: actions({ reference: 'oui' }) }).errors.join(), 'actions.personnes.reference : true ou false attendu');
  assert.equal(ok({ actions: actions({ choisir: true, reference: true }) }).errors.length, 0, 'contrats 2.7 point 8, 5.4 point 17 : `reference` est un booléen facultatif');
  assert.match(ok({ actions: actions({ inserer: 'destinataire' }) }).errors.join(), /actions\.personnes\.inserer : un texte en français et en anglais attendu/);
  assert.match(ok({ actions: actions({ inserer: { fr: 'x' } }) }).errors.join(), /actions\.personnes\.inserer/);
  assert.equal(ok({ ouverture: { personne: 'oui' } }).errors.join(), 'ouverture.personne : true ou false attendu');
});

// Grist-BI, « Mots-clés des publications » (consigne 022, demande du 18/11 de l'app) : lire le PDF joint à une ligne (`jeton`, en lecture seule : le même geste que Publipostage+ pour ses
// pièces jointes) et écrire UNE colonne de texte dans la table que la personne choisit (`AddColumn` sans formule, puis `UpdateRecord`) ; la déclaration `ecrit: ["*"]` couvre déjà ce geste.
test('contrats 3.3 et 3.4 : Grist-BI lit ses pièces jointes par `jeton` en lecture seule et écrit une colonne de texte dans une table de la personne, jamais ailleurs', () => {
  const m = bi();
  assert.deepEqual(m.permissions.jeton.lectureSeule, true, 'le jeton ne sert qu\'à lire');
  assert.ok(m.permissions.jeton.pourquoi.fr && m.permissions.jeton.pourquoi.en, 'la capacité dit pourquoi, en français et en anglais');
  const policy = makePolicy(m, catalogue());
  assert.deepEqual(tokenOptions(policy, { readOnly: false }), { readOnly: true, route: undefined }, 'même quand l\'app demande l\'écriture, GFS ne rend qu\'un jeton de lecture');
  const batch = actions => checkBatch(policy, actions);
  assert.equal(batch([['AddColumn', 'Publications', 'MotsCles', { type: 'Text', isFormula: false }]]).ok, true, 'une colonne de texte, sans formule, dans une table de la personne');
  assert.equal(batch([['UpdateRecord', 'Publications', 3, { MotsCles: 'budget, rapport' }]]).ok, true);
  assert.equal(batch([['AddColumn', 'GFS_Files', 'MotsCles', { type: 'Text' }]]).ok, false, 'jamais une table de GFS');
  assert.equal(batch([['AddColumn', 'PubliPostage_Modeles', 'MotsCles', { type: 'Text' }]]).ok, false, 'jamais la table d\'une autre app');
  assert.equal(batch([['ModifyColumn', 'Publications', 'MotsCles', { type: 'Int' }]]).ok, false, '`ModifyColumn` n\'est pas dans la liste des verbes');
});

test('`commentaires` d\'une table de fichiers (contrats 11.18, point 5) : Publipostage+ déclare sa table de commentaires, une déclaration mal formée ou hors du préfixe est refusée', () => {
  const manifest = publipostage();
  assert.deepEqual(manifest.fichiers[0].commentaires, { table: 'Publipostage_Commentaires', fichier: 'ModeleId', auteur: 'Auteur', date: 'CreeLe', texte: 'Texte' });
  assert.equal(manifest.fichiers[0].colonnes.propositions, 'Proposals', 'le nombre de propositions de modification que l\'app tient (point 6)');
  assert.ok(validateManifest(manifest, [automation()]).ok);
  const errorsOf = commentaires => { const m = publipostage(); m.fichiers[0].commentaires = commentaires; return validateManifest(m, [automation()]).errors.join(' | '); };
  assert.match(errorsOf('oui'), /commentaires : \{ table, fichier, auteur, date, texte \} en texte attendu/);
  assert.match(errorsOf({ table: 'Publipostage_Commentaires', fichier: 'ModeleId', auteur: 'Auteur', date: 'CreeLe' }), /commentaires : \{ table, fichier, auteur, date, texte \} en texte attendu/);
  assert.match(errorsOf({ table: 'Clients', fichier: 'a', auteur: 'b', date: 'c', texte: 'd' }), /commentaires\.table hors du préfixe/);
  const none = publipostage();
  delete none.fichiers[0].commentaires;
  assert.ok(validateManifest(none, [automation()]).ok, 'les commentaires sont facultatifs');
});

test('`partage.liees` d\'une table de fichiers (contrats 2.4, 11.19) : les tables de l\'app qui suivent le partage du fichier ; mal formée, ou hors du préfixe, la déclaration est refusée', () => {
  const withShare = partage => { const m = publipostage(); m.fichiers[0].partage = partage; return validateManifest(m, [automation()]); };
  assert.ok(withShare({ liees: [{ table: 'Publipostage_Versions', colonne: 'ModeleId' }] }).ok);
  assert.ok(withShare({}).ok, '`liees` est facultatif');
  const errorsOf = partage => withShare(partage).errors.join(' | ');
  assert.match(errorsOf('oui'), /partage : \{ liees: \[\{ table, colonne \}\] \} attendu/);
  assert.match(errorsOf({ liees: 'Publipostage_Versions' }), /partage : \{ liees/);
  assert.match(errorsOf({ liees: [{ table: 'Publipostage_Versions' }] }), /partage\.liees : \{ table, colonne \} attendu/);
  assert.match(errorsOf({ liees: [{ table: 'Clients', colonne: 'Agenda' }] }), /partage\.liees\[\]\.table hors du préfixe/);
  const none = publipostage();
  assert.ok(none.fichiers[0].partage, 'Publipostage+ déclare ses versions (contrats 11.19 point 9)');
});

test('`partage.liees` par une clé et en écriture seulement (contrats 2.4, 11.19 point 9) : `fichier` dit la colonne du fichier qui porte la même clé, `acces` ne vaut que « ecriture »', () => {
  const withLink = link => { const m = publipostage(); m.fichiers[0].partage = { liees: [link] }; return validateManifest(m, [automation()]); };
  assert.ok(withLink({ table: 'Publipostage_Versions', colonne: 'Jeton', fichier: 'Jeton', acces: 'ecriture' }).ok);
  assert.match(withLink({ table: 'Publipostage_Versions', colonne: 'Jeton', fichier: 7 }).errors.join(' | '), /partage\.liees\[\]\.fichier/);
  assert.match(withLink({ table: 'Publipostage_Versions', colonne: 'Jeton', acces: 'lecture' }).errors.join(' | '), /partage\.liees\[\]\.acces/);
  const [spec] = publipostage().fichiers;
  assert.deepEqual(spec.partage.liees, [{ table: 'Publipostage_Versions', colonne: 'Jeton', fichier: 'Jeton', acces: 'ecriture' }],
    'les versions d\'un modèle (rangées par son jeton) ne se lisent ni ne s\'écrivent que de ceux qui écrivent le modèle');
  assert.deepEqual(spec.suppression.liees, [{ table: 'Publipostage_Versions', colonne: 'Jeton', fichier: 'Jeton' }], 'supprimé pour de bon, un modèle emporte ses versions');
  assert.deepEqual(spec.poids.liees, spec.suppression.liees, 'et les versions pèsent avec lui');
});

test('`commentaires` de Grist-BI (consigne 031) : la table de commentaires, avec `ReportId` pour le rapport ; les anciens commentaires (rapport 0) ne disent rien d\'un fichier', () => {
  const manifest = bi();
  assert.deepEqual(manifest.fichiers[0].commentaires, { table: 'BI_Dashboard_Comments', fichier: 'ReportId', auteur: 'Author', date: 'CreatedAt', texte: 'Text' });
  assert.ok(validateManifest(manifest, [automation()]).ok);
  const found = commentRows(commentSpecs([{ manifest }])[0], { id: [1, 2, 3], ReportId: [4, 0, 4], Author: ['a@x.fr', 'b@x.fr', 'c@x.fr'], Text: ['un', 'ancien', 'deux'],
    CreatedAt: [1764590000, 1764590001, 1764590002] });
  assert.deepEqual([...found.keys()], ['bi:4']);
  assert.deepEqual(found.get('bi:4').map(row => row.text), ['un', 'deux']);
});

test('`actions.personnes.choisir` (contrats 2.7, point 8) : Publipostage+ et Grist-BI peuvent demander une personne de l\'annuaire pour taguer (kit 0.32.0) ; aucune n\'est dans « Insérer dans… » tant qu\'elle ne déclare pas `inserer`', () => {
  for (const manifest of [publipostage(), bi()]) {
    assert.equal(manifest.actions.personnes.choisir, true, manifest.id);
    assert.equal('inserer' in manifest.actions.personnes, false, manifest.id);
    assert.ok(validateManifest(manifest, [automation()]).ok, manifest.id);
  }
});


test('`securite.exceptions` (contrats 2.6, point 19) : une adresse large voulue par le porteur, une par directive et par adresse ; Calendrier+ porte celle d\'iCloud (décision du 03/12)', () => {
  const entry = { directive: 'connect-src', source: 'https://*.icloud.com', decision: '2026-12-03', pourquoi: { fr: 'Un agenda en lien.', en: 'A linked calendar.' } };
  const manifest = calendrier();
  assert.deepEqual(manifest.securite.exceptions.map(({ pourquoi, ...rest }) => rest), [{ directive: 'connect-src', source: 'https://*.icloud.com', decision: '2026-12-03' }]);
  assert.ok(manifest.securite.exceptions[0].pourquoi.fr && manifest.securite.exceptions[0].pourquoi.en, 'la raison se dit en français et en anglais');
  assert.ok(validateManifest(manifest, [publipostage()]).ok);
  const refused = mutate => { const m = calendrier(); m.securite = mutate(); const r = validateManifest(m, [publipostage()]); assert.equal(r.ok, false); return r.errors.join(' | '); };
  assert.match(refused(() => ({ exceptions: [{ ...entry, directive: 'script-src' }] })), /directive/);
  assert.match(refused(() => ({ exceptions: [{ ...entry, decision: '3 décembre' }] })), /decision/);
  assert.match(refused(() => ({ exceptions: [{ ...entry, pourquoi: { fr: 'seulement' } }] })), /pourquoi/);
  assert.match(refused(() => ({ exceptions: [{ ...entry, source: 'https://*.icloud.com/x' }] })), /source/);
  assert.match(refused(() => ({ exceptions: [entry, entry] })), /déjà déclarée/);
  assert.match(refused(() => ({ exceptions: [{ ...entry, note: 'x' }] })), /champ inconnu/);
  assert.match(refused(() => ({ autre: [] })), /champ inconnu/);
});

// « Télécharger en ZIP » (contrats 2.7 point 9, 5.4 point 29) : Publipostage+ a fait la consigne 130 (11/12, `e6ebc5f`), GFS déclare donc ses quatre formats naturels, et pas
// le macro-modèle (que l'app refuse : sa phrase le dit).
test('Publipostage+ déclare actions.exporter pour ses quatre types, et pas pour le macro-modèle', async () => {
  const { exportFormat } = await import('../js/apps/manifest-fabrication.js');
  const manifest = publipostage();
  assert.deepEqual(manifest.actions.exporter, { document: 'docx', grille: 'xlsx', presentation: 'pptx', email: 'eml' });
  for (const [type, format] of [['document', 'docx'], ['grille', 'xlsx'], ['presentation', 'pptx'], ['email', 'eml']]) assert.equal(exportFormat(manifest, type), format);
  assert.equal(exportFormat(manifest, 'macro'), null);
  assert.deepEqual(validateManifest(manifest), { ok: true, errors: [] });
});

test('`partage.liees[].estampille` : { auteur, date? } en texte (contrats 2.4, 11.19 point 10) ; une forme fausse est refusée avec le manifeste', () => {
  const withLink = link => { const m = publipostage(); m.fichiers[0].partage = { liees: [{ table: 'Publipostage_Versions', colonne: 'Jeton', fichier: 'Jeton', ...link }] }; return validateManifest(m, [automation()]); };
  assert.ok(withLink({ estampille: { auteur: 'Author', date: 'Date' } }).ok);
  assert.ok(withLink({ estampille: { auteur: 'Author' } }).ok);
  assert.match(withLink({ estampille: { date: 'Date' } }).errors.join(' | '), /partage\.liees\[\]\.estampille/);
  assert.match(withLink({ estampille: { auteur: 'Author', date: 3 } }).errors.join(' | '), /partage\.liees\[\]\.estampille/);
  assert.match(withLink({ estampille: 'Author' }).errors.join(' | '), /partage\.liees\[\]\.estampille/);
});
