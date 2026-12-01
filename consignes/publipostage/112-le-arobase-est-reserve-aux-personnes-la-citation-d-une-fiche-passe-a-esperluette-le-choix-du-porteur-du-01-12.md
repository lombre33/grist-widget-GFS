# 112 · Le « @ » est réservé aux personnes : la citation d'une fiche passe à « & » (le choix du porteur du 01/12)

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 01/12/2026 · décision du porteur du 01/12 (module de notifications : « réserver le @ pour les tags, comme partout, et trouver un autre caractère pour les valeurs dans PP+ ») · contrats 11.18, point 8
quand : au prochain lot, sans urgence, **avant** la 113 (qui pose les tags dans les commentaires) ; du code dans ton app ; rien à faire chez GFS

## Quoi

**1. Ce qui change pour la personne.** Aujourd'hui « @ » ouvre la liste des fiches du document (`js/mention.js` : citer une ligne de n'importe quelle table, « Rédigé par @Marie Martin »). Dans tous les outils où l'on écrit, « @ » désigne une **personne** à prévenir ; GFS le fait désormais pour les commentaires (contrats 11.18). Le porteur veut le même « @ » partout dans la suite : **ta citation de fiche prend un autre caractère, « & » par défaut.**

**2. Ce que tu fais** :
- **a.** `Mention.CHAR` passe de « @ » à **« & »** (`js/mention.js`, `TYPED`, le texte de l'aide et des Réglages), avec la même règle qu'aujourd'hui : la liste ne s'ouvre qu'**en début de mot**, jamais après une espace seule (« Dupont & fils » n'ouvre rien), et Échap la ferme en gardant le texte tapé. Une adresse e-mail (`marie@exemple.fr`) n'ouvre toujours rien.
- **b.** La touche reste **réglable** comme « # » et « § » dans Réglages : un champ « Touche des fiches » (« & » par défaut). « @ » n'y est plus proposé ; si une personne l'a déjà choisi pour « # » ou « § » (ta règle de partage de touches), c'est son choix, GFS n'y touche pas.
- **c.** **Les modèles existants ne changent pas** : une fiche citée est une pastille (table, numéro de ligne, colonne), pas un « @ » tapé ; relis-en un pour le vérifier. Seul le geste de saisie change. Le texte de ta page « Nouveautés » et l'aide de l'éditeur disent le nouveau caractère.
- **d.** Les champs texte (Objet, À, Cc, Cci, nom du PDF, « Sinon afficher ») qui ont la même liste prennent le même caractère.
- **e.** `GFS-ETAT.md`, « Changements qui touchent GFS » : le caractère choisi (si tu en prends un autre que « & », dis pourquoi : GFS le répète dans son contrat) et le commit.

**3. Ce que tu ne fais pas** : ne pose aucun « @ » pour les personnes avant la 113 ; ne change pas le format des pastilles déjà enregistrées.

## Pourquoi

Le porteur l'a demandé : un seul « @ », réservé aux personnes, dans toute la suite. « & » est une touche directe du clavier français, que le texte courant n'ouvre pas en début de mot (« R&D », « Dupont & fils »).

## Fait quand

`GFS-ETAT.md` donne « 112 · faite » avec le commit ; dans l'éditeur et dans un champ texte, « & » ouvre la liste des fiches en début de mot, « @ » ne l'ouvre plus, et un modèle enregistré avant le changement s'affiche à l'identique.
