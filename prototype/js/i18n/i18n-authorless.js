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
    'authorless.ask.message': 'L’auteur devient {address} : {n|le fichier se range|les fichiers se rangent} dans vos dossiers de « Moi » et en {n|suit|suivent} les partages et les liens. Les droits déjà donnés ne changent pas.',
    'authorless.ask.confirm': 'Attribuer à mon nom',
    'authorless.offer.title': 'Fichiers sans auteur dans « {name} »',
    'authorless.offer.message': '{n} {n|fichier de ce dossier n’a|fichiers de ce dossier n’ont} pas d’auteur : les personnes à qui vous le partagez ne {n|le|les} verront pas. Attribuez-{n|le|les} à votre nom ({address}), ou plus tard dans « Gérer les partages… », onglet « Options ».',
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
    'authorless.ask.message': 'The author becomes {address}: the {n|file goes into|files go into} your “Me” folders and {n|follows|follow} their shares and links. Rights already given do not change.',
    'authorless.ask.confirm': 'Assign to my name',
    'authorless.offer.title': 'Files without an author in “{name}”',
    'authorless.offer.message': '{n} {n|file in this folder has|files in this folder have} no author: the people you share it with will not see {n|it|them}. Assign {n|it|them} to your name ({address}), or later in “Manage sharing…”, “Options” tab.',
    'authorless.later': 'Later',
    'authorless.done': '{n} {n|file assigned|files assigned} to {address}.',
  },
});
