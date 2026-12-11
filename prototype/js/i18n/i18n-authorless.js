// Les textes des fichiers sans auteur (11/12, choix du porteur : « Auteur dès l'import, anciens attribués » ; contrats 11.7, point 13.p) : le bouton de
// l'onglet Options de « Gérer les partages », la question, et la proposition qui suit un lien ou un partage de dossier de « Moi ». Ils rejoignent
// js/i18n/i18n.js, en français et en anglais dans le même lot. Français : vouvoiement. Le nom de la suite n'y est jamais écrit en dur.

export const AUTHORLESS_STRINGS = Object.freeze({
  fr: {
    'manage.options.authorless': 'Fichiers sans auteur',
    'manage.options.authorless.text': 'Un fichier ajouté avant que {nom.gfs} connaisse votre adresse n’a pas d’auteur : il ne suit ni le partage ni le lien d’un dossier de « Moi ». Attribuez-le à votre nom : il se range dans vos dossiers et en suit les partages et les liens.',
    'manage.options.authorless.button': 'Attribuer les fichiers sans auteur…',
    'authorless.none': 'Tous les fichiers ont un auteur : rien à attribuer.',
    'authorless.noAddress': '{nom.gfs} ne connaît pas encore votre adresse : rangez un fichier dans un dossier de « Moi », puis recommencez.',
    'authorless.ask.title': 'Attribuer {n} {n|fichier|fichiers} à votre nom ?',
    'authorless.ask.message': 'Un fichier sans auteur ne suit ni le partage ni le lien d’un dossier de « Moi ». L’auteur devient {address} : le fichier se range dans vos dossiers de « Moi » et en suit les partages et les liens. Les droits déjà donnés ne changent pas.',
    'authorless.ask.confirm': 'Attribuer à mon nom',
    'authorless.offer.title': 'Fichiers sans auteur dans « {name} »',
    'authorless.offer.message': '{n} {n|fichier de ce dossier n’a|fichiers de ce dossier n’ont} pas d’auteur : {n|il ne suivra|ils ne suivront} ni le partage ni le lien du dossier, et les personnes {n|ne le verront|ne les verront} pas dedans. Attribuez-{n|le|les} à votre nom ({address}) pour qu’{n|il apparaisse|ils apparaissent}. Vous pouvez aussi le faire plus tard : « Gérer les partages… », onglet Options.',
    'authorless.start.title': 'Fichiers sans auteur',
    'authorless.start.message': '{n} {n|fichier n’a|fichiers n’ont} pas d’auteur : {n|il ne suit|ils ne suivent} ni le partage ni le lien d’un dossier de « Moi », et les personnes ne {n|le|les} verront pas dedans. Attribuez-{n|le|les} à votre nom ({address}) pour qu’{n|il apparaisse|ils apparaissent}. Vous pouvez aussi le faire plus tard : « Gérer les partages… », onglet Options.',
    'upkeep.appfolder.done': 'Le partage est remis à jour : les fichiers rangés par leur app suivent maintenant les dossiers partagés.',
    'authorless.later': 'Plus tard',
    'authorless.done': '{n} {n|fichier attribué|fichiers attribués} à {address}.',
  },
  en: {
    'manage.options.authorless': 'Files without an author',
    'manage.options.authorless.text': 'A file added before {nom.gfs} knew your address has no author: it follows neither the share nor the link of a “Me” folder. Assign it to your name: it files into your folders and follows their shares and links.',
    'manage.options.authorless.button': 'Assign files without an author…',
    'authorless.none': 'Every file has an author: nothing to assign.',
    'authorless.noAddress': '{nom.gfs} does not know your address yet: file something in a “Me” folder, then try again.',
    'authorless.ask.title': 'Assign {n} {n|file|files} to your name?',
    'authorless.ask.message': 'A file without an author follows neither the share nor the link of a “Me” folder. The author becomes {address}: the file files into your “Me” folders and follows their shares and links. Rights already given do not change.',
    'authorless.ask.confirm': 'Assign to my name',
    'authorless.offer.title': 'Files without an author in “{name}”',
    'authorless.offer.message': '{n} {n|file in this folder has|files in this folder have} no author: {n|it will|they will} follow neither the folder’s share nor its link, and people will not see {n|it|them} inside. Assign {n|it|them} to your name ({address}) so {n|it shows|they show} up. You can also do it later: “Manage sharing…”, Options tab.',
    'authorless.start.title': 'Files without an author',
    'authorless.start.message': '{n} {n|file has|files have} no author: {n|it follows|they follow} neither the share nor the link of a “Me” folder, and people will not see {n|it|them} inside. Assign {n|it|them} to your name ({address}) so {n|it shows|they show} up. You can also do it later: “Manage sharing…”, Options tab.',
    'upkeep.appfolder.done': 'Sharing is up to date: files filed by their app now follow shared folders.',
    'authorless.later': 'Later',
    'authorless.done': '{n} {n|file assigned|files assigned} to {address}.',
  },
});
