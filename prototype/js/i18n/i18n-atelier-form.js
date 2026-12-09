// Les textes de la fenêtre « Remplir le formulaire » de l'atelier PDF (lot 4c, js/atelier/atelier-form.js), en français (vouvoiement) et en anglais dans le
// même lot. Ils rejoignent ceux de GFS par js/i18n/i18n.js. Ceux de la barre de la fenêtre « Modifier la page » (page précédente, zoom, terminé…) sont repris
// tels quels (at.ed.*).

export const ATELIER_FORM_STRINGS = Object.freeze({
  fr: {
    'at.form': 'Remplir le formulaire',
    'at.step.form': 'Remplissage d’un formulaire',
    'at.fm.sheet': 'Page {n} du formulaire',
    'at.fm.hint': 'Cliquez dans un champ et tapez ; Tab passe au champ suivant. À l’enregistrement, le formulaire rempli est aplati : ses champs ne se remplissent plus.',
    'at.fm.count': '{n} {n|champ rempli|champs remplis} sur cette page.',
    'at.fm.flat': 'À l’enregistrement, le formulaire est aplati : ses champs ne se remplissent plus.',
    'at.fm.choose': '— Choisir … —',
    'at.fm.chars': 'Certaines lettres ne s’écrivent pas dans ce champ : elles deviendront « ? » dans le PDF.',
    'at.fm.none': 'Cette page n’a aucun champ de formulaire à remplir.',
    'at.fm.failed': 'La page n’a pas pu être lue ; ce que vous avez rempli est gardé.',
    'at.fm.why.readonly': 'Ce champ est en lecture seule dans le PDF : il ne se remplit pas.',
    'at.fm.why.signature': 'Un champ de signature ne se remplit pas ici : « Poser ma signature », dans « Modifier la page », dessine la vôtre sur la page.',
    'at.fm.why.multiselect': 'Cette liste accepte plusieurs choix à la fois : elle ne se remplit pas ici.',
    'at.save.filled': '{n} {n|champ rempli|champs remplis} : le formulaire est aplati dans la copie, ses champs ne se remplissent plus. Le PDF d’origine, lui, n’est pas modifié : il reste à remplir.',
  },
  en: {
    'at.form': 'Fill in the form',
    'at.step.form': 'Form filling',
    'at.fm.sheet': 'Form page {n}',
    'at.fm.hint': 'Click in a field and type; Tab moves to the next field. When saved, the filled form is flattened: its fields can no longer be filled in.',
    'at.fm.count': '{n} {n|field|fields} filled on this page.',
    'at.fm.flat': 'When saved, the form is flattened: its fields can no longer be filled in.',
    'at.fm.choose': '— Choose … —',
    'at.fm.chars': 'Some letters cannot be written in this field: they will become “?” in the PDF.',
    'at.fm.none': 'This page has no form field to fill in.',
    'at.fm.failed': 'The page could not be read; what you have filled in is kept.',
    'at.fm.why.readonly': 'This field is read-only in the PDF: it cannot be filled in.',
    'at.fm.why.signature': 'A signature field cannot be filled in here: “Place my signature”, in “Edit page”, draws yours on the page.',
    'at.fm.why.multiselect': 'This list takes several choices at once: it cannot be filled in here.',
    'at.save.filled': '{n} {n|field|fields} filled in: the form is flattened in the copy, its fields can no longer be filled in. The original PDF is not changed: it is still there to fill in.',
  },
});
