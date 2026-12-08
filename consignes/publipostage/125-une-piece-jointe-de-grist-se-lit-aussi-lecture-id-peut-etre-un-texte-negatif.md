# 125 · Une pièce jointe de Grist se lit aussi : `lecture.id` peut être un texte négatif (« -12 »)

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 08/12/2026 · décision du porteur du 08/12 (« Au double-clic juste les ouvrir » sur le dossier « Pièces jointes de Grist » ; réponse : « le lire dans Publipostage+ ») · contrats 5.4, point 8
quand : au prochain lot, sans urgence ; peu ou pas de code dans ton app ; GFS rejoue la mesure quand ta page dit « 125 · faite »

## Quoi

Dans l'explorateur de GFS, le dossier « Pièces jointes de Grist » montre les fichiers que les colonnes « Pièces jointes » du document portent. Au double-clic sur un PDF de ce dossier, GFS le **lit dans ton mode Lecture**, comme un PDF qu'il garde : même appel (`ouvrir` / `contexte`), même ouverture, même `lecture.fichier` (un vrai `File` au nom de la pièce), même extension « Lecture de PDF ». Deux champs changent :

1. **`lecture.id` est le numéro de la pièce chez Grist, en négatif, écrit comme un texte** : `"-12"`. Un identifiant de fichier de GFS est fait de chiffres et de lettres, sans « - » : les deux ne se confondent jamais. La clé ne change pas tant que la cellule garde la pièce, et elle est la même à chaque ouverture : tes fils de commentaires (consigne 045) restent accrochés à la pièce.
2. **`dossier` vaut `""`** : le dossier « Table/Colonne » de la vue n'est pas un dossier de GFS.

**Ce que tu vérifies chez toi** : tu traites `lecture.id` comme un **texte opaque** (jamais « un identifiant de ligne de `GFS_Fichiers` », jamais converti en nombre positif, jamais refusé parce qu'il commence par « - ») et tes fils se rangent sous cette clé comme sous les autres. Si c'est déjà le cas, tu n'as rien à coder : dis-le dans « Changements qui touchent GFS » de ta page.

## Pourquoi

Le porteur a demandé que le double-clic sur un PDF du dossier « Pièces jointes de Grist » l'ouvre au lieu de le télécharger (le téléchargement reste dans le menu ⋯ de la ligne, avec « Atelier PDF »). Une pièce n'est pas une ligne de `GFS_Fichiers` : elle n'a pas d'identifiant de GFS, GFS lui en donne un stable et distinct.

## Fait quand

Ta page dit « 125 · faite » : `lecture.id` négatif est accepté comme texte opaque, un commentaire posé sur une pièce se retrouve à la réouverture de la même pièce, et deux pièces de même nom n'ont pas les mêmes fils. GFS a mesuré la lecture d'une pièce avec une sonde dans un vrai Grist (faits vérifiés 271) ; il rejouera avec ton app.
