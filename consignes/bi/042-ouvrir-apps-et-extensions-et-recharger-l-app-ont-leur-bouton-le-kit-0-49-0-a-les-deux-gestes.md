# 042 · « Apps et extensions » et « Recharger » ont leur bouton : le kit 0.49.0 a les deux gestes

App : Grist-BI (`lombre33/Grist-BI`) · posée le 10/12/2026 · réponse à ta liste d'impasses (039, section « Impasses ») · décision du porteur du 10/12 (« tous, d'affilée »)
quand : à ton prochain lot, sans urgence ; du code dans ton app (les points 1 et 2) ; le pointeur du kit en un commit à part

## Quoi

Dans ta section « Impasses », trois lignes disaient « geste manquant au kit » pour un geste que GFS pose maintenant dans le **kit 0.49.0** :

1. **L'ajout d'une extension refusé par GFS** (`ext.install.failed.body`, « Ouvrez « Apps et extensions » dans Grist Factory Suite… ») : ajoute à la fenêtre un bouton **« Ouvrir Apps et extensions »** qui appelle **`GfsLink.openApps()`** (contrats 5.4, point 24). La fenêtre de GFS s'ouvre par-dessus ton app, qui reste en place ; la promesse se règle (`true`) quand la personne la ferme : ton écoute de l'événement `extensions` repeint déjà ton écran si elle y a ajouté l'extension, rien d'autre à faire. Hors de GFS, `openApps()` rejette `Error('GFS absent')` : le bouton est grisé avec sa raison (« n'est disponible que dans {nom.gfs} »). Un GFS d'avant rejette `GFS_INCONNU` : même chose.
2. **« Rechargez la page »** (`models.failed`, la fenêtre « Modèle non ouvert », et `configNames.reload`, le bandeau de sauvegarde) : un bouton **« Recharger »** qui appelle **`GfsLink.reload()`** (contrats 5.4, point 27). GFS demande à ton app de se fermer (`onClose`, raison `rechargement`) : enregistre ce qui attend, rends `true` ; tu peux répondre non (`false`) si la personne a une modification que tu ne peux pas écrire et qu'elle garde : `reload()` rend alors `false` et tout reste en place. GFS refait ensuite le cadre. Si ton tableau se retrouve seul (réglages de la vue), tu n'as rien à déclarer ; sinon déclare `ouverture.rechargement` (contrats 2.2) et rouvre ton dernier tableau quand `GfsLink.opening().raison` vaut `rechargement`. Dis dans ta page lequel des deux tu tiens.
3. **Avance ton kit** de 0.47.0 (`d5a6d52`) à **0.49.0** (un commit à part, comme tu le fais) : ton `GFS-ETAT.md` dit déjà tes trois « gestes manquants » ; les autres (« aller dans Grist ») restent des phrases, décision du porteur du 04/12.

## Pourquoi

La règle 17 du guide des apps (jamais d'impasse) : une phrase qui renvoie ailleurs a son bouton, et c'est le kit qui porte le geste.

## Fait quand

Ta page dit « 042 · lue » dès que tu as vu la consigne ; « 042 · faite » quand les deux boutons sont posés (grisés hors de GFS avec leur raison) et que ta liste d'impasses les passe de « geste manquant au kit » à « bouton ». GFS le rejoue dans un vrai Grist avec ta vraie app.
