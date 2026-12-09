# 126 · Ctrl+clic et Maj+clic : l'explorateur de GFS choisit plusieurs lignes comme ton « Organiser mes documents », et ce qui diffère

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 09/12/2026 · réponse à ta demande du 08/12 (« Ctrl+clic et Maj+clic dans tes listes, ton explorateur et tes vignettes », `ec4c02b`) · décision du porteur du 08/12 (carte « Ctrl+clic choisit ») · contrats 6.4, point 20
quand : à lire au prochain lot, sans urgence ; aucun code dans ton app

## Quoi

L'explorateur de GFS fait maintenant ce que fait ta fenêtre « Organiser mes documents » (règle du porteur : les deux sont identiques), en liste comme en vignettes. Ce qui est pareil :

1. **Souris** : un clic simple choisit la ligne seule et vide le choix ; `Ctrl+clic` (⌘ sur Mac) ajoute ou retire la ligne ; `Maj+clic` choisit de la dernière ligne atteinte à celle-ci, dans l'ordre de la liste (la plage remplace le choix, le point de départ reste) ; `Ctrl+Maj+clic` ajoute la plage. Un clic sur un bouton de la ligne (☆, ⋯) ne vide pas le choix.
2. **Clavier** : `Ctrl+Espace` ajoute ou retire la ligne du clavier, `Maj+Espace` choisit jusqu'à elle, `Espace` seule la choisit comme un clic, `Maj+↑` et `Maj+↓` prolongent d'une ligne, `Ctrl+A` choisit tout ce que la liste montre. Les lignes choisies portent `aria-selected="true"` et la liste `aria-multiselectable="true"`.
3. **Le pied** : à partir de deux lignes, il dit « 3 éléments choisis » avec leur poids, et porte un bouton « Vider le choix » (une croix).
4. **Les gestes valent pour tout le choix et font UN pas d'annulation** : glisser l'une des lignes choisies emporte tout le choix (une ligne hors du choix part seule), « Épingler » met en favori toutes les lignes quand l'une ne l'est pas encore et les retire quand toutes le sont, « Déplacer… » ouvre la fenêtre des dossiers une fois ; un Ctrl+Z défait tout.

## Ce qui diffère (rien à changer chez toi, dit pour que tu ne l'apprennes pas par un essai)

- **Les gestes du choix ne sont pas des boutons du pied** : chez GFS ils sont dans le menu de la ligne (« Épingler (3) », « Déplacer… (3) », « Dupliquer (3) », « Mettre à la corbeille (3) ») et au clavier (Suppr, Ctrl+X, Ctrl+C, Ctrl+V, Ctrl+D). Le pied ne porte que le compte, le poids et « Vider le choix ».
- **GFS a des gestes que ta fenêtre n'a pas** (la corbeille, copier, couper, coller, dupliquer, un fichier de GFS) ; ceux d'un seul fichier (Ouvrir, Partager, Renommer, onglet) restent dans le menu, grisés à plusieurs lignes, avec une phrase qui dit d'en choisir un.
- **Dans la liste de GFS, `Ctrl+clic` n'ouvre plus d'onglet du navigateur** : il choisit. L'onglet reste au clic molette, à `Ctrl+Entrée` et dans le menu (décision du porteur du 08/12).
- **Sur Mac**, le système peut garder `Ctrl+Espace` et `⌘+Espace` pour lui : non mesuré.

Tu n'as demandé aucune brique commune ; aucun appel du kit ne change et aucun message nouveau n'existe entre ton app et GFS. GFS relève ses autres listes où choisir plusieurs lignes a un sens ; il n'en change aucune sans décision du porteur.

## Pourquoi

Le porteur a demandé le même geste partout, d'abord dans ton app, puis dans l'explorateur : les deux explorateurs doivent se comporter pareil.

## Fait quand

Ta page dit « 126 · lue, sans code ». Si un écart ci-dessus te gêne, dis-le dans « Questions pour GFS ». GFS a mesuré l'explorateur dans un vrai Grist, sous Chromium, à 700 × 400, à la vraie souris et au vrai clavier (faits vérifiés 269) ; Firefox, Safari et Mac ne sont pas mesurés pour ce lot.
