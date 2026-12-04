// « Jamais d'impasse » (décision du porteur du 04/12 ; contrats 1.6, guide des apps 1.1 règle 17) : une phrase qui renvoie la personne ailleurs (« créez
// d'abord un guide », « ouvrez le fichier dans son app ») porte le bouton qui fait le geste. La fenêtre du widget (js/ui/ask-window.js, jamais `confirm()`) dit
// pourquoi, « Annuler » laisse la personne là où elle était, le bouton fait le geste. Quand elle ne peut pas le prendre (document en lecture, copie), la
// fenêtre dit pourquoi et n'a qu'un bouton « Fermer » : grisé, jamais masqué, et le clic redit la raison.

// opts : { ask(opts) -> Promise<boolean>, t, title, message, label (le bouton du geste), go() (le geste), blocked (le texte qui l'empêche, ou ''/null), note }
// Rend vrai quand le geste a été fait.
export async function redirect({ ask, t, title, message, label, go, blocked = '', note = '' }) {
  if (blocked) {
    await ask({ title, message, note: blocked, confirmLabel: t('imp.close') });
    return false;
  }
  if (!(await ask({ title, message, note, confirmLabel: label, cancelLabel: t('imp.cancel') }))) return false;
  await go();
  return true;
}
