// Les textes de GFS, en français et en anglais dans le même lot (charte : « modèle », jamais « template » en français ; pluriels par
// {n|singulier|pluriel}, comme le kit ; le vide d'une liste s'écrit « — Choisir … — »). À passer au kit (étape 3) avec la traduction des apps.

import { TRASH_STRINGS } from './i18n-trash.js';
import { FOLDER_STRINGS } from './i18n-folders.js';
import { WEIGHT_STRINGS } from './i18n-weight.js';
import { NATIVES_STRINGS } from './i18n-natives.js';
import { VITRINE_STRINGS } from './i18n-vitrine.js';
import { RIGHTS_STRINGS } from './i18n-rights.js';
import { SHARE_STRINGS } from './i18n-share.js';
import { SHARE_OTHER_STRINGS } from './i18n-share-other.js';
import { MANAGE_STRINGS } from './i18n-manage.js';
import { SPACE_LINK_STRINGS } from './i18n-space-links.js';
import { SHORTCUT_STRINGS } from './i18n-shortcuts.js';
import { WATCH_STRINGS } from './i18n-watch.js';
import { FAVORITE_STRINGS } from './i18n-favorites.js';
import { PLACES_STRINGS } from './i18n-places.js';
import { LOOK_STRINGS } from './i18n-looks.js';
import { RECEIVED_STRINGS } from './i18n-received.js';
import { NOTIFICATION_STRINGS } from './i18n-notifications.js';
import { EXPLORER_STRINGS } from './i18n-explorer.js';
import { SHARING_STRINGS } from './i18n-sharing.js';
import { TEMPLATE_STRINGS } from './i18n-templates.js';
import { DEPENDENCIES_STRINGS } from './i18n-dependencies.js';
import { SECURITY_STRINGS } from './i18n-security.js';
import { ADDRESS_STRINGS } from './i18n-addresses.js';
import { AUDIT_STRINGS } from './i18n-audit.js';
import { ANNUAIRE_STRINGS } from './i18n-annuaire.js';
import { GUIDE_STRINGS } from './i18n-guide.js';
import { CONSOLE_STRINGS } from './i18n-console.js';
import { CONSOLE_SHELL_STRINGS } from './i18n-console-shell.js';
import { CONSOLE_PYTHON_STRINGS } from './i18n-console-python.js';
import { CONSOLE_SCRIPT_STRINGS } from './i18n-console-script.js';
import { ATELIER_STRINGS } from './i18n-atelier.js';
import { ATELIER_DECOR_STRINGS } from './i18n-atelier-decor.js';
import { ATELIER_COMPRESS_STRINGS } from './i18n-atelier-compress.js';
import { ATELIER_EDIT_STRINGS } from './i18n-atelier-edit.js';
import { ATELIER_RETEXT_STRINGS } from './i18n-atelier-retext.js';
import { ATELIER_FORM_STRINGS } from './i18n-atelier-form.js';
import { ATELIER_DOCUMENT_STRINGS } from './i18n-atelier-document.js';
import { ATELIER_PICTURE_STRINGS } from './i18n-atelier-picture.js';
import { PJ_STRINGS } from './i18n-pj.js';
import { LAZY_STRINGS } from './i18n-lazy.js';
import { NEWTAB_STRINGS } from './i18n-newtab.js';
import { MULTI_STRINGS } from './i18n-multi.js';
import { ZIP_STRINGS } from './i18n-zip.js';
import { WHITE_LABEL_STRINGS } from './i18n-marque.js';
import { FABRICATION_STRINGS } from './i18n-fabrication.js';
import { IMPASSE_STRINGS } from './i18n-impasses.js';
import { AUTHORLESS_STRINGS } from './i18n-authorless.js';
import { PEOPLE_STRINGS } from './i18n-people.js';
import { PEOPLE_ACT_STRINGS } from './i18n-people-act.js';
import { PEOPLE_TRANSFER_STRINGS } from './i18n-people-transfer.js';
import { LEAVE_STRINGS } from './i18n-leave.js';
import { TABLES_STRINGS } from './i18n-tables.js';
import { WEBLINK_STRINGS } from './i18n-weblink.js';
import { namesFor, fillNames } from '../../kit/js/noms.js';

const STRINGS = {
  fr: {
    ...TABLES_STRINGS.fr,
    ...WEBLINK_STRINGS.fr,
    ...TRASH_STRINGS.fr,
    ...FOLDER_STRINGS.fr,
    ...WEIGHT_STRINGS.fr,
    ...NATIVES_STRINGS.fr,
    ...VITRINE_STRINGS.fr,
    ...TEMPLATE_STRINGS.fr,
    ...DEPENDENCIES_STRINGS.fr,
    ...SECURITY_STRINGS.fr,
    ...ADDRESS_STRINGS.fr,
    ...AUDIT_STRINGS.fr,
    ...ANNUAIRE_STRINGS.fr,
    ...GUIDE_STRINGS.fr,
    ...CONSOLE_STRINGS.fr,
    ...CONSOLE_SHELL_STRINGS.fr,
    ...CONSOLE_PYTHON_STRINGS.fr,
    ...CONSOLE_SCRIPT_STRINGS.fr,
    ...ATELIER_STRINGS.fr,
    ...ATELIER_DECOR_STRINGS.fr,
    ...ATELIER_COMPRESS_STRINGS.fr,
    ...ATELIER_EDIT_STRINGS.fr,
    ...ATELIER_RETEXT_STRINGS.fr,
    ...ATELIER_FORM_STRINGS.fr,
    ...ATELIER_DOCUMENT_STRINGS.fr,
    ...ATELIER_PICTURE_STRINGS.fr,
    ...PJ_STRINGS.fr,
    ...LAZY_STRINGS.fr,
    ...NEWTAB_STRINGS.fr,
    ...MULTI_STRINGS.fr,
    ...ZIP_STRINGS.fr,
    ...RIGHTS_STRINGS.fr,
    ...SHARE_STRINGS.fr,
    ...SHARE_OTHER_STRINGS.fr,
    ...MANAGE_STRINGS.fr,
    ...SPACE_LINK_STRINGS.fr,
    ...FABRICATION_STRINGS.fr,
    ...IMPASSE_STRINGS.fr,
    ...AUTHORLESS_STRINGS.fr,
    ...PEOPLE_STRINGS.fr,
    ...PEOPLE_ACT_STRINGS.fr,
    ...PEOPLE_TRANSFER_STRINGS.fr,
    ...LEAVE_STRINGS.fr,
    ...SHORTCUT_STRINGS.fr,
    ...WATCH_STRINGS.fr,
    ...FAVORITE_STRINGS.fr,
    ...PLACES_STRINGS.fr,
    ...LOOK_STRINGS.fr,
    ...RECEIVED_STRINGS.fr,
    ...NOTIFICATION_STRINGS.fr,
    ...EXPLORER_STRINGS.fr,
    ...SHARING_STRINGS.fr,
    // Le démarrage de GFS, le repli sur la copie figée d'une app et la question posée quand une app doit se fermer.
    'gfs.title': '{nom.suite}',
    'gfs.noGrist': '{nom.gfs} doit être ajouté comme widget personnalisé dans Grist.',
    'gfs.loading': '{app} se charge…',
    'gfs.timeout': '{app} ne répond pas.',
    'gfs.leave.silentTitle': '{app} ne répond pas',
    'gfs.leave.silentText': '{nom.gfs} a demandé à {app} de se fermer, sans réponse. Si sa question d’enregistrement est à l’écran, attendez et répondez-y. Fermer quand même perd ce qui n’est pas enregistré.',
    'gfs.leave.faultTitle': '{app} n’a pas pu se fermer',
    'gfs.leave.faultText': '{app} a répondu : {reason}. Fermer quand même perd ce qui n’est pas enregistré.',
    'gfs.leave.unexpected': 'réponse inattendue',
    'gfs.leave.force': 'Fermer quand même',
    'gfs.leave.wait': 'Attendre',
    'gfs.leave.stay': 'Rester',
    'gfs.fallback': '{app} : la dernière version ne répond pas, {nom.gfs} ouvre sa copie figée.',
    'gfs.loadFailed': '{nom.gfs} ne démarre pas : {reason}',
    'gfs.filesTip': 'Ouvrir l’explorateur de fichiers',
    'gfs.apps': 'Apps',
    'gfs.appsTip': 'Apps et extensions de {nom.suite}',
    // La table de travail : la table (et la ligne) que l'app ouverte reçoit comme si c'était celle de sa page.
    'work.title': 'Table de travail',
    'work.tipPage': 'Table de travail : celle de la page ({table})',
    'work.tipTable': 'Table de travail : {table}',
    'work.tipChosen': 'Table de travail : {table}, ligne {row}',
    'work.tipPageRow': 'Table de travail : celle de la page ({table}), ligne {row}',
    'work.textTables': 'L’app ouverte travaille sur la table choisie ici, sans rien régler dans Grist. La ligne est facultative : sans elle, la première.',
    'work.row': 'Ligne',
    'work.rowOf': 'Choisir aussi la ligne de {table}',
    'work.textRows': 'La ligne de {table} sur laquelle l’app travaille :',
    'work.page': 'La table de la page : {table}',
    'work.search': 'Rechercher…',
    'work.back': 'Tables',
    'work.close': 'Fermer',
    'work.loading': 'Lecture de {table}…',
    'work.failed': 'La table {table} est illisible : {reason}',
    'work.none': 'Rien ne correspond à la recherche.',
    'work.more': 'Les {n} premières sur {total} : affinez la recherche.',
    'work.rows': '{n} {n|ligne|lignes}',
    'work.locked': '{app} ne lit pas cette table.',
    'work.refused': '{app} ne lit pas la table {table} : elle suit la page.',
    // Le lien d'une app avec la grille de la page.
    'link.done': '{nom.gfs} a relié ce widget à la grille de « {table} » : la ligne suit votre clic.',
    'link.several': 'Plusieurs grilles de « {table} » sont sur la page : {nom.gfs} ne sait pas laquelle suivre. Reliez le widget vous-même (« Sélectionner par », dans le panneau de droite de Grist).',
    // La barre de GFS : sa position et ses boutons.
    'dock.opened': 'Fichiers ouverts',
    'dock.openedCount': 'Fichiers ouverts : {n}',
    'dock.openedNone': 'Aucun fichier ouvert',
    'dock.openedWhy': 'Les fichiers que vous ouvrez depuis l’explorateur restent ici : vous y revenez d’un clic, sans repartir de l’arborescence.',
    'dock.openedMore': 'Ouvrir un autre fichier…',
    'dock.openedDropName': 'Retirer des ouverts : {name}',
    'dock.openedShownWhy': 'Ce fichier est celui que l’app affiche : il reste dans la liste tant que vous ne passez pas à un autre fichier.',
    'dock.openedFind': 'Rechercher un fichier…',
    'dock.findTitle': 'Ouvrir un fichier',
    'dock.findText': 'Un clic ouvre le fichier à la place de celui qui est affiché ; le « + » l’ouvre dans un nouvel onglet : le fichier affiché reste alors dans les fichiers ouverts.',
    'dock.findNone': 'Aucun fichier ne porte ce nom.',
    'dock.findNewTab': 'Ouvrir dans un nouvel onglet : {name}',
    'dock.place': 'Position de la barre',
    'dock.ltOn': 'LanguageTool travaille dans les apps (un clic le coupe)',
    'dock.ltOff': 'LanguageTool est coupé dans les apps (un clic le rallume)',
    'dock.gauche': 'À gauche',
    'dock.haut': 'En haut',
    'dock.droite': 'À droite',
    'dock.bas': 'En bas',
    // L'état sans app ouverte, et les bulles des deux boutons flottants (l'explorateur, les apps).
    'gfs.idle': 'Aucune app ouverte. Choisissez un fichier dans l’explorateur.',
    'gfs.settingsFailed': 'Ce choix n’a pas pu être enregistré : {reason}',
    'gfs.needsFullAccess': '{nom.gfs} a besoin de l’accès complet au document pour lister vos fichiers et ouvrir vos apps. Dans le panneau de droite de Grist, acceptez la demande d’accès ou réglez le niveau d’accès sur « accès complet ».',
    'gfs.needsFullAccessHint': 'Demande l’accès complet au document.',

    // Le menu « Réglages ».
    'set.tip': 'Réglages de {nom.suite}',
    'set.tipRisk': 'Réglages de {nom.suite} (sécurité : {n} {n|point à régler|points à régler})',
    'set.menu': 'Réglages',
    'set.group.me': 'Pour moi',
    'set.group.document': 'Pour ce document',
    'set.theme': 'Thème…',
    'set.advanced': 'Autres préférences',
    'set.advanced.tip': 'Des préférences dont on se sert rarement',
    'set.langtool': 'Bouton LanguageTool',
    'langtool.tip': 'Un bouton de la barre coupe ou rallume LanguageTool dans l’app ouverte',
    'set.reopen': 'Rouvrir au rechargement',
    'set.reopen.tip': 'Après un rechargement de la page, {nom.gfs} rouvre le fichier ou l’endroit de l’explorateur où vous étiez',
    // La reprise après un rechargement : le fichier qu’on avait ouvert ne s’ouvre plus, l’explorateur s’ouvre à sa place.
    'resume.gone': 'Le fichier « {name} » que vous aviez ouvert n’existe plus, ou n’est plus à votre disposition.',
    'resume.locked': 'Le fichier « {name} » ne s’ouvre plus : son app ou son extension n’est plus disponible.',
    'set.about': 'À propos…',
    // La fenêtre « À propos ».
    'about.title': 'À propos de {nom.suite}',
    'about.text': 'Le widget Grist qui héberge les apps {nom.marque} et ouvre leurs fichiers.',
    'about.version': 'Version : {value}',
    'about.author': 'Auteur : {value}',
    'about.site': 'Site : {value}',
    'about.license': 'Licence : {value}',
    'about.close': 'Fermer',

    // Le choix de la langue, commun à GFS et à ses apps.
    'lang.tip': 'Langue de {nom.suite} et de ses apps',
    'lang.menu': 'Langue',
    'lang.auto': 'Comme Grist ({name})',
    'lang.notKept': 'Ce choix ne sera pas gardé : votre navigateur refuse l’enregistrement.',

    // Les ambiances (thèmes) et les couleurs de GFS et de ses apps.
    'theme.tip': 'Thème de {nom.suite} et de ses apps',
    'theme.title': 'Thème',
    'theme.text': 'L’ambiance et la couleur de {nom.gfs} et de ses apps.',
    'theme.ambiances': 'Ambiance',
    'theme.mini': 'Fichiers',
    'theme.amb.defaut': '{nom.marque}',
    'theme.amb.defaut.sub': 'D’origine, sobre',
    'theme.amb.pop': 'Pop',
    'theme.amb.pop.sub': 'Joyeux, arrondi',
    'theme.amb.papier': 'Papier',
    'theme.amb.papier.sub': 'Éditorial, fin',
    'theme.amb.brut': 'Brut',
    'theme.amb.brut.sub': 'Franc, tranché',
    'theme.amb.grist': 'Comme Grist',
    'theme.amb.grist.sub': 'Aspect natif',
    'theme.color': 'Couleur d’accent',
    'theme.color.amb': 'Celle de l’ambiance',
    'theme.color.own': 'La mienne',
    'theme.color.pick': 'Choisir ma couleur',
    'theme.color.missing': 'Le sélecteur de couleur ne s’est pas chargé : {nom.gfs} garde la couleur de l’ambiance. Rechargez la page pour réessayer.',
    'theme.color.grist': 'Couleur d’accent : celle de votre Grist',
    'theme.color.grist.tip': '« Comme Grist » prend les couleurs de votre Grist. Choisissez une autre ambiance pour une couleur à vous.',
    'theme.acces': 'Accessibilité renforcée',
    'theme.acces.d': 'Texte à 7:1, cibles de 36 px, sans animation.',
    'theme.acces.tip': 'Garde les couleurs de l’ambiance choisie, ou la vôtre. Texte à 7:1 et de 14 px au moins, traits à 3:1, cadres épais, cibles de 36 px, anneau de focus épais, sans décor, sans capitales et sans animation.',
    'theme.check': 'Couleurs calculées : contraste de {ratio}:1 au moins en clair et en sombre (la norme demande 4,5:1).',
    'theme.check.origin': 'Ambiance d’origine : contraste de {ratio}:1 au moins en clair et en sombre (la norme demande 4,5:1).',
    'theme.check.strict': 'Texte à {ratio}:1 et traits à {edge}:1 au moins, en clair et en sombre (la norme demande 7:1 et 3:1).',
    'theme.adjusted': 'Votre couleur a été un peu éclaircie ou assombrie ({hex}) pour que le texte des boutons reste lisible.',
    'theme.saved': 'S’applique tout de suite, gardé pour vous.',
    'theme.notKept': 'Ce choix vaut pour cette page seulement : le document ne peut pas le garder pour vous.',
    'theme.reset': 'Revenir à {nom.marque}',
    'theme.resetNone': 'Rien à rétablir : vous n’avez pas changé le thème.',
    'theme.close': 'Fermer',
    'theme.doc.title': 'Thème du document',
    'theme.doc.open': 'Thème du document…',
    'theme.doc.text': 'Un administrateur peut poser un thème pour tout le document : chacun le suit, sauf s’il a choisi le sien.',
    'theme.doc.none': 'L’administrateur n’a pas posé de thème pour ce document : chacun a le sien.',
    'theme.doc.following': 'L’administrateur a posé le thème « {name} » pour ce document. Vous le suivez.',
    'theme.doc.own': 'L’administrateur a posé le thème « {name} » pour ce document. Vous avez choisi le vôtre.',
    'theme.doc.use': 'Prendre celui du document',
    'theme.doc.use.none': 'Aucun thème n’est posé pour ce document.',
    'theme.doc.use.done': 'Vous suivez déjà celui du document.',
    'theme.doc.set': 'En faire le thème du document',
    'theme.doc.set.done': 'C’est déjà le thème du document.',
    'theme.doc.clear': 'Retirer le thème du document',
    'theme.doc.clear.none': 'Aucun thème n’est posé pour ce document.',
    'theme.doc.ownerOnly': 'Seuls les administrateurs du document posent son thème.',
    'theme.doc.set.ok': 'C’est maintenant le thème du document : chacun le reçoit, sauf qui a choisi le sien.',
    'theme.doc.clear.ok': 'Le thème du document est retiré : chacun a le sien.',
    'theme.doc.fail': 'Le thème du document n’a pas pu être écrit.',

    // La fenêtre « Apps et extensions » : installer, activer, choisir le mode CDN ou la copie vendorisée.
    'mod.title': 'Apps et extensions',
    'mod.count': '{n} {n|actif|actifs} sur {total}',
    'mod.countNote': 'seul ce qui est actif est chargé',
    'mod.badge.on': 'Actif',
    'mod.badge.off': 'Désactivé',
    'mod.badge.locked': 'Indisponible',
    'mod.always': 'Toujours actif.',
    'mod.needsApp': 'Demande {app}.',
    'mod.open': 'Ouvrir',
    'mod.openTip': 'Ouvrir {app}',
    'mod.close': 'Fermer',
    'mod.saved': 'Ces choix s’enregistrent tout de suite, pour tout le document.',
    'mod.readonly': 'Lecture seule : ces choix ne s’enregistrent pas.',
    'mod.needsAccess': 'Accès complet au document requis : ces choix ne s’enregistrent pas.',
    'doc.legacy': 'Les tables de {nom.gfs} de ce document portent encore leurs anciens noms : une personne propriétaire du document doit l’ouvrir avec {nom.gfs} pour les mettre à jour. En attendant, rien ne s’y enregistre.',
    'doc.newer': 'Ce document a été préparé par une version plus récente de {nom.gfs} : il se lit, mais rien ne s’y enregistre. Pour y écrire, mettez l’adresse de la dernière version de {nom.gfs} dans le champ du panneau de droite de Grist.',
    // Les questions « Créer la table … ? » : aucune table n'est créée sans l'accord de la personne.
    'table.title': 'Créer la table de rangement ?',
    'table.note': 'Votre adresse y sert à reconnaître vos choix. Sans elle, rien ne s’installe ni ne se range.',
    'table.details': '{nom.gfs} y lit votre adresse dans une ligne que Grist ajoute puis retire aussitôt : le rangement (dossiers, favoris) et les réglages des apps (thème, affichage…) restent ainsi à chacun. La table a sa page dans Grist ; les apps ne l’écrivent jamais.',
    'table.create': 'Créer la table',
    'table.cancel': 'Annuler',
    // La question « Ouvrir au public ? » : ce qu'une app demande d'ouvrir à toute personne qui aura le lien d'un formulaire.
    'pub.title': 'Ouvrir au public ?',
    'pub.text': '{app} veut ouvrir des données de ce document à toute personne qui aura le lien d’un de ses formulaires publiés, sans compte. Cette personne pourra :',
    'pub.write': 'ajouter des lignes à la table « {table} », dans toutes ses colonnes, celles qu’on y ajoutera plus tard comprises',
    'pub.writeHidden': 'ajouter des lignes à la table « {table} », dans toutes ses colonnes, y compris {n|cette colonne|ces colonnes} que le formulaire ne montre pas : {columns}',
    'pub.read': 'lire toutes les valeurs de la colonne « {column} » de la table « {table} »',
    'pub.more': ' et {n} {n|autre|autres}',
    'pub.note': 'Rien ne limite le nombre de lignes ajoutées ni ne contrôle ce qu’elles contiennent. Cette personne ne pourra ni modifier ni supprimer de ligne, ni lire d’autre donnée. Pour fermer le lien : « Dépublier » le formulaire, dans Grist.',
    'pub.allow': 'Autoriser',
    'pub.refuse': 'Refuser',
    'table.declined': 'Rien n’a été installé : la table GFS_Filing n’a pas été créée.',
    'mod.sizeKb': '≈ {n} Ko',
    'mod.sizeMb': '≈ {n} Mo',
    'mod.mode.cdnHint': 'Par défaut. Chargée depuis jsDelivr, vérifiée par son empreinte.',
    'mod.mode.cdnPlain': 'Chargée depuis jsDelivr, vérifiée par son empreinte.',
    'mod.mode.cdnNone': 'Indisponible : {nom.gfs} n’a pas encore d’adresse publique pour servir cette bibliothèque.',
    'mod.mode.cdnRefused': 'Avec cette app, le navigateur refuse ce choix : elle ne nomme pas encore l’adresse du CDN. Choisissez « Copie figée ».',
    'mod.mode.vendoriseHint': 'Par défaut. Servie par {nom.gfs}, sans adresse externe : pour les réseaux fermés.',
    'mod.mode.vendorisePlain': 'Servie par {nom.gfs}, sans adresse externe : pour les réseaux fermés.',
    'mod.missingLib': '{lib} {version} manque au catalogue de {nom.gfs} : l’extension ne peut pas être activée.',
    'mod.invalid': 'Cette app n’est pas utilisable : {reasons}',

    // Le lien d'un fichier vers une app qui ne l'a plus.
    'link.gone': '{app} n’a plus ce fichier : le lien ne peut pas s’ouvrir.',
  },
  en: {
    ...TABLES_STRINGS.en,
    ...WEBLINK_STRINGS.en,
    ...TRASH_STRINGS.en,
    ...FOLDER_STRINGS.en,
    ...WEIGHT_STRINGS.en,
    ...NATIVES_STRINGS.en,
    ...VITRINE_STRINGS.en,
    ...TEMPLATE_STRINGS.en,
    ...DEPENDENCIES_STRINGS.en,
    ...SECURITY_STRINGS.en,
    ...ADDRESS_STRINGS.en,
    ...AUDIT_STRINGS.en,
    ...ANNUAIRE_STRINGS.en,
    ...GUIDE_STRINGS.en,
    ...CONSOLE_STRINGS.en,
    ...CONSOLE_SHELL_STRINGS.en,
    ...CONSOLE_PYTHON_STRINGS.en,
    ...CONSOLE_SCRIPT_STRINGS.en,
    ...ATELIER_STRINGS.en,
    ...ATELIER_DECOR_STRINGS.en,
    ...ATELIER_COMPRESS_STRINGS.en,
    ...ATELIER_EDIT_STRINGS.en,
    ...ATELIER_RETEXT_STRINGS.en,
    ...ATELIER_FORM_STRINGS.en,
    ...ATELIER_DOCUMENT_STRINGS.en,
    ...ATELIER_PICTURE_STRINGS.en,
    ...PJ_STRINGS.en,
    ...LAZY_STRINGS.en,
    ...NEWTAB_STRINGS.en,
    ...MULTI_STRINGS.en,
    ...ZIP_STRINGS.en,
    ...RIGHTS_STRINGS.en,
    ...SHARE_STRINGS.en,
    ...SHARE_OTHER_STRINGS.en,
    ...MANAGE_STRINGS.en,
    ...SPACE_LINK_STRINGS.en,
    ...FABRICATION_STRINGS.en,
    ...IMPASSE_STRINGS.en,
    ...AUTHORLESS_STRINGS.en,
    ...PEOPLE_STRINGS.en,
    ...PEOPLE_ACT_STRINGS.en,
    ...PEOPLE_TRANSFER_STRINGS.en,
    ...LEAVE_STRINGS.en,
    ...SHORTCUT_STRINGS.en,
    ...WATCH_STRINGS.en,
    ...FAVORITE_STRINGS.en,
    ...PLACES_STRINGS.en,
    ...LOOK_STRINGS.en,
    ...RECEIVED_STRINGS.en,
    ...NOTIFICATION_STRINGS.en,
    ...EXPLORER_STRINGS.en,
    ...SHARING_STRINGS.en,
    // Le démarrage de GFS, le repli sur la copie figée d'une app et la question posée quand une app doit se fermer.
    'gfs.title': '{nom.suite}',
    'gfs.noGrist': '{nom.gfs} must be added to Grist as a custom widget.',
    'gfs.loading': '{app} is loading…',
    'gfs.timeout': '{app} is not responding.',
    'gfs.leave.silentTitle': '{app} is not responding',
    'gfs.leave.silentText': '{nom.gfs} asked {app} to close and got no answer. If its save question is on screen, wait and answer it. Closing anyway loses whatever is not saved.',
    'gfs.leave.faultTitle': '{app} could not close',
    'gfs.leave.faultText': '{app} answered: {reason}. Closing anyway loses whatever is not saved.',
    'gfs.leave.unexpected': 'unexpected answer',
    'gfs.leave.force': 'Close anyway',
    'gfs.leave.wait': 'Wait',
    'gfs.leave.stay': 'Stay',
    'gfs.fallback': '{app}: the latest version is not responding, {nom.gfs} opens its pinned copy.',
    'gfs.loadFailed': '{nom.gfs} cannot start: {reason}',
    'gfs.filesTip': 'Open the file explorer',
    'gfs.apps': 'Apps',
    'gfs.appsTip': 'Apps and extensions of {nom.suite}',
    // La table de travail : la table (et la ligne) que l'app ouverte reçoit comme si c'était celle de sa page.
    'work.title': 'Working table',
    'work.tipPage': 'Working table: the page’s ({table})',
    'work.tipTable': 'Working table: {table}',
    'work.tipChosen': 'Working table: {table}, row {row}',
    'work.tipPageRow': 'Working table: the page’s ({table}), row {row}',
    'work.textTables': 'The open app works on the table chosen here, without changing anything in Grist. The row is optional: without it, the first one.',
    'work.row': 'Row',
    'work.rowOf': 'Also choose the row of {table}',
    'work.textRows': 'The row of {table} the app works on:',
    'work.page': 'The page’s table: {table}',
    'work.search': 'Search…',
    'work.back': 'Tables',
    'work.close': 'Close',
    'work.loading': 'Reading {table}…',
    'work.failed': 'The {table} table cannot be read: {reason}',
    'work.none': 'Nothing matches the search.',
    'work.more': 'The first {n} of {total}: refine the search.',
    'work.rows': '{n} {n|row|rows}',
    'work.locked': '{app} does not read this table.',
    'work.refused': '{app} does not read the {table} table: it follows the page.',
    // Le lien d'une app avec la grille de la page.
    'link.done': '{nom.gfs} linked this widget to the “{table}” grid: the row follows your click.',
    'link.several': 'There are several “{table}” grids on the page: {nom.gfs} cannot tell which one to follow. Link the widget yourself (“Select by” in Grist’s right panel).',
    // La barre de GFS : sa position et ses boutons.
    'dock.opened': 'Open files',
    'dock.openedCount': 'Open files: {n}',
    'dock.openedNone': 'No open files',
    'dock.openedWhy': 'Files you open from the explorer stay here: go back to any of them in one click, without starting over from the tree.',
    'dock.openedMore': 'Open another file…',
    'dock.openedDropName': 'Remove from open files: {name}',
    'dock.openedShownWhy': 'This is the file the app is showing: it stays in the list until you switch to another file.',
    'dock.openedFind': 'Find a file…',
    'dock.findTitle': 'Open a file',
    'dock.findText': 'A click opens the file in place of the one being shown; the “+” opens it in a new tab: the file being shown then stays in the open files.',
    'dock.findNone': 'No file has this name.',
    'dock.findNewTab': 'Open in a new tab: {name}',
    'dock.place': 'Bar position',
    'dock.ltOn': 'LanguageTool is working in the apps (click to turn it off)',
    'dock.ltOff': 'LanguageTool is turned off in the apps (click to turn it back on)',
    'dock.gauche': 'Left',
    'dock.haut': 'Top',
    'dock.droite': 'Right',
    'dock.bas': 'Bottom',
    // L'état sans app ouverte, et les bulles des deux boutons flottants (l'explorateur, les apps).
    'gfs.idle': 'No app is open. Pick a file in the explorer.',
    'gfs.settingsFailed': 'This choice could not be saved: {reason}',
    'gfs.needsFullAccess': '{nom.gfs} needs full access to the document to list your files and open your apps. In Grist’s right panel, accept the access request or set the access level to “full document access”.',
    'gfs.needsFullAccessHint': 'Needs full access to the document.',

    // Le menu « Réglages ».
    'set.tip': '{nom.suite} settings',
    'set.tipRisk': '{nom.suite} settings (security: {n} {n|item to deal with|items to deal with})',
    'set.menu': 'Settings',
    'set.group.me': 'For me',
    'set.group.document': 'For this document',
    'set.theme': 'Theme…',
    'set.advanced': 'Other preferences',
    'set.advanced.tip': 'Preferences that are rarely needed',
    'set.langtool': 'LanguageTool button',
    'langtool.tip': 'A button in the bar turns LanguageTool off or back on in the open app',
    'set.reopen': 'Reopen after a reload',
    'set.reopen.tip': 'After the page reloads, {nom.gfs} reopens the file or the explorer place where you were',
    // Reopening after a reload: the file that was open can no longer be opened, the explorer opens instead.
    'resume.gone': 'The file “{name}” you had open no longer exists, or is no longer available to you.',
    'resume.locked': 'The file “{name}” can no longer be opened: its app or extension is no longer available.',
    'set.about': 'About…',
    // La fenêtre « À propos ».
    'about.title': 'About {nom.suite}',
    'about.text': 'The Grist widget that hosts the {nom.marque} apps and opens their files.',
    'about.version': 'Version: {value}',
    'about.author': 'Author: {value}',
    'about.site': 'Site: {value}',
    'about.license': 'License: {value}',
    'about.close': 'Close',

    // Le choix de la langue, commun à GFS et à ses apps.
    'lang.tip': 'Language of {nom.suite} and its apps',
    'lang.menu': 'Language',
    'lang.auto': 'Same as Grist ({name})',
    'lang.notKept': 'This choice will not be kept: your browser refuses to store it.',

    // Les ambiances (thèmes) et les couleurs de GFS et de ses apps.
    'theme.tip': 'Theme of {nom.suite} and its apps',
    'theme.title': 'Theme',
    'theme.text': 'The look and the color of {nom.gfs} and its apps.',
    'theme.ambiances': 'Look',
    'theme.mini': 'Files',
    'theme.amb.defaut': '{nom.marque}',
    'theme.amb.defaut.sub': 'Original, sober',
    'theme.amb.pop': 'Pop',
    'theme.amb.pop.sub': 'Cheerful, rounded',
    'theme.amb.papier': 'Paper',
    'theme.amb.papier.sub': 'Editorial, fine',
    'theme.amb.brut': 'Raw',
    'theme.amb.brut.sub': 'Blunt, bold',
    'theme.amb.grist': 'Like Grist',
    'theme.amb.grist.sub': 'Native look',
    'theme.color': 'Accent color',
    'theme.color.amb': 'The look’s color',
    'theme.color.own': 'My own',
    'theme.color.pick': 'Choose my color',
    'theme.color.missing': 'The color picker did not load: {nom.gfs} keeps the look’s color. Reload the page to try again.',
    'theme.color.grist': 'Accent color: your Grist’s own',
    'theme.color.grist.tip': '“Like Grist” takes the colors of your Grist. Pick another look to choose a color of your own.',
    'theme.acces': 'Enhanced accessibility',
    'theme.acces.d': 'Text at 7:1, 36 px targets, no animation.',
    'theme.acces.tip': 'Keeps the colors of the look you chose, or yours. Text at 7:1 and at least 14 px, lines at 3:1, thick frames, 36 px targets, thick focus ring, no decoration, no capitals and no animation.',
    'theme.check': 'Computed colors: contrast of at least {ratio}:1 in light and dark (the standard asks for 4.5:1).',
    'theme.check.origin': 'Original look: contrast of at least {ratio}:1 in light and dark (the standard asks for 4.5:1).',
    'theme.check.strict': 'Text at {ratio}:1 and lines at {edge}:1 or more, in light and dark (the standard asks for 7:1 and 3:1).',
    'theme.adjusted': 'Your color was slightly lightened or darkened ({hex}) so that button text stays readable.',
    'theme.saved': 'Applies right away, kept for you.',
    'theme.notKept': 'This choice only holds for this page: the document cannot keep it for you.',
    'theme.reset': 'Back to {nom.marque}',
    'theme.resetNone': 'Nothing to reset: you have not changed the theme.',
    'theme.close': 'Close',
    'theme.doc.title': 'Document theme',
    'theme.doc.open': 'Document theme…',
    'theme.doc.text': 'An administrator can set a theme for the whole document: everyone follows it, unless they chose their own.',
    'theme.doc.none': 'The administrator has not set a theme for this document: everyone has their own.',
    'theme.doc.following': 'The administrator set the “{name}” theme for this document. You follow it.',
    'theme.doc.own': 'The administrator set the “{name}” theme for this document. You chose your own.',
    'theme.doc.use': 'Use the document’s theme',
    'theme.doc.use.none': 'No theme is set for this document.',
    'theme.doc.use.done': 'You already follow the document’s theme.',
    'theme.doc.set': 'Make it the document’s theme',
    'theme.doc.set.done': 'It is already the document’s theme.',
    'theme.doc.clear': 'Remove the document’s theme',
    'theme.doc.clear.none': 'No theme is set for this document.',
    'theme.doc.ownerOnly': 'Only the document’s administrators set its theme.',
    'theme.doc.set.ok': 'This is now the document’s theme: everyone gets it, except those who chose their own.',
    'theme.doc.clear.ok': 'The document’s theme is removed: everyone has their own.',
    'theme.doc.fail': 'The document’s theme could not be written.',

    // La fenêtre « Apps et extensions » : installer, activer, choisir le mode CDN ou la copie vendorisée.
    'mod.title': 'Apps and extensions',
    'mod.count': '{n} of {total} active',
    'mod.countNote': 'only what is active is loaded',
    'mod.badge.on': 'Active',
    'mod.badge.off': 'Off',
    'mod.badge.locked': 'Unavailable',
    'mod.always': 'Always active.',
    'mod.needsApp': 'Needs {app}.',
    'mod.open': 'Open',
    'mod.openTip': 'Open {app}',
    'mod.close': 'Close',
    'mod.saved': 'These choices are saved right away, for the whole document.',
    'mod.readonly': 'Read-only: these choices are not saved.',
    'mod.needsAccess': 'Full document access required: these choices are not saved.',
    'doc.legacy': 'This document’s {nom.gfs} tables still use their old names: an owner of the document needs to open it with {nom.gfs} to update them. Until then, nothing is saved in it.',
    'doc.newer': 'This document was prepared by a newer version of {nom.gfs}: you can read it, but nothing is saved in it. To write to it, put the address of the latest version of {nom.gfs} in the field of Grist’s right panel.',
    // Les questions « Créer la table … ? » : aucune table n'est créée sans l'accord de la personne.
    'table.title': 'Create the filing table?',
    'table.note': 'Your address is used there to recognise your choices. Without it, nothing can be installed or filed.',
    'table.details': '{nom.gfs} reads your address from a row that Grist adds and removes straight away: filing (folders, favorites) and app settings (theme, display…) then belong to each person. The table has its own page in Grist; apps never write to it.',
    'table.create': 'Create the table',
    'table.cancel': 'Cancel',
    // La question « Ouvrir au public ? » : ce qu'une app demande d'ouvrir à toute personne qui aura le lien d'un formulaire.
    'pub.title': 'Open to the public?',
    'pub.text': '{app} wants to open some of this document’s data to anyone who has the link of one of its published forms, no account needed. That person will be able to:',
    'pub.write': 'add rows to the table “{table}”, in all its columns, including those added later',
    'pub.writeHidden': 'add rows to the table “{table}”, in all its columns, including {n|this column|these columns} the form does not show: {columns}',
    'pub.read': 'read every value of the column “{column}” of the table “{table}”',
    'pub.more': ' and {n} more',
    'pub.note': 'Nothing limits how many rows get added or checks what they contain. That person will not be able to edit or delete any row, or to read any other data. To close the link, “Unpublish” the form in Grist.',
    'pub.allow': 'Allow',
    'pub.refuse': 'Refuse',
    'table.declined': 'Nothing was installed: the GFS_Filing table was not created.',
    'mod.sizeKb': '≈ {n} KB',
    'mod.sizeMb': '≈ {n} MB',
    'mod.mode.cdnHint': 'Default. Loaded from jsDelivr, checked against its fingerprint.',
    'mod.mode.cdnPlain': 'Loaded from jsDelivr, checked against its fingerprint.',
    'mod.mode.cdnNone': 'Unavailable: {nom.gfs} has no public address yet to serve this library.',
    'mod.mode.cdnRefused': 'With this app, the browser refuses this choice: it does not name the CDN address yet. Choose “Frozen copy”.',
    'mod.mode.vendoriseHint': 'Default. Served by {nom.gfs}, no external address: for closed networks.',
    'mod.mode.vendorisePlain': 'Served by {nom.gfs}, no external address: for closed networks.',
    'mod.missingLib': '{lib} {version} is missing from the {nom.gfs} catalogue: the extension cannot be turned on.',
    'mod.invalid': 'This app cannot be used: {reasons}',

    // Le lien d'un fichier vers une app qui ne l'a plus.
    'link.gone': '{app} no longer has this file: the link cannot be opened.',
  },
};

const warned = new Set();

// Rend { lang, t } : t(clé, variables) remplace {nom} et choisit le singulier ou le pluriel de {n|singulier|pluriel}. `whiteLabel` (`marque=0`,
// js/i18n/i18n-marque.js) : les onze textes qui disent « Grist Factory » sont remplacés, sans rien mettre à la place.
// Les noms de la suite ne sont écrits qu'une fois, dans le kit (kit/js/noms.js) : un texte dit `{nom.gfs}`, `{nom.suite}`, `{nom.marque}` ou `{nom.site}` et
// `t` met le mot,
// d'abord sur le modèle puis les variables (le nom d'un fichier qui s'écrirait `{nom.gfs}` n'est jamais relu). Avec `marque=0` : « Explorateur+ »
// (js/i18n/i18n-marque.js garde
// en plus les textes qui disent mieux sans nom). `names` (essai) : d'autres noms, pour montrer qu'un renommage ne touche qu'un fichier.
export function createI18n(language, { whiteLabel = false, names } = {}) {
  const lang = language === 'en' ? 'en' : 'fr';
  const rules = new Intl.PluralRules(lang);
  const dict = whiteLabel ? { ...STRINGS[lang], ...WHITE_LABEL_STRINGS[lang] } : STRINGS[lang];
  const shown = names || namesFor({ whiteLabel, lang });
  const t = (key, vars) => {
    let text = Object.hasOwn(dict, key) ? dict[key] : STRINGS.fr[key];
    if (text === undefined) {
      if (!warned.has(key)) { warned.add(key); console.warn(`{nom.gfs} : texte inconnu « ${key} »`); }
      return key;
    }
    text = fillNames(text, shown, lang);
    if (vars) {
      text = text.replace(/\{(\w+)\|([^|{}]*)\|([^|{}]*)\}/g,
        (all, name, one, other) => (name in vars ? (rules.select(Number(vars[name])) === 'one' ? one : other) : all));
      text = text.replace(/\{(\w+)\}/g, (all, name) => (name in vars ? String(vars[name]) : all));
    }
    return text;
  };
  return { lang, t };
}

export const STRING_TABLES = STRINGS;
