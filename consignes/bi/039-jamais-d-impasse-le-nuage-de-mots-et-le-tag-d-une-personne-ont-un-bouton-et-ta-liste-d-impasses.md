# 039 · Jamais d'impasse : le nuage de mots et le tag d'une personne ont un bouton, et ta liste d'impasses

App : Grist-BI (`lombre33/Grist-BI`) · posée le 04/12/2026 · décision du porteur du 04/12 (« Jamais d'impasse pour l'utilisateur… ») · guide des apps 1.1 règle 17, contrats 1.6 · kit 0.47.0
quand : au prochain lot, sans urgence ; du code dans ton app ; GFS rejoue la mesure quand ta page dit « 039 · faite »

## Quoi

Le porteur, le 04/12, devant une fenêtre de GFS qui disait « Aucun annuaire à lire dans ce document : créez-en un… » sans aucun bouton : « Jamais d'impasse pour l'utilisateur. Toujours un bouton pour le rediriger entre les apps quand il y a besoin. » C'est la règle 17 du guide des apps (1.1) et les contrats 1.6 : un état où la personne ne peut pas continuer dit **pourquoi par une phrase et quoi faire par un bouton** ; le bouton qu'elle ne peut pas prendre reste grisé avec sa raison ; le geste fait, ou abandonné, elle revient là où elle était ; **entre les apps, le bouton passe par le kit**, jamais par le code d'une autre app.

**1. Avance la référence du kit** au commit `d5a6d52` (kit 0.47.0), dans un commit à part, relu (si tu n'as pas fait ta 038, passe directement à ce commit : il contient le 0.44.0). L'étiquette `v0.47.0` est posée par le porteur.

**2. Le nuage de mots a son bouton sur la tuile.** `chart.wordCloudNeedsExtension` (« Nuage de mots : l'extension « Nuage de mots » n'est pas encore ajoutée (Apps et extensions, dans Grist Factory Suite) », `js/i18n.js:1103`) s'écrit par `showUnavailable` dans un simple `<p>` (`js/charts-cloud.js:245`, `:204-213`). Ta carte de type grisée fait déjà le geste (`main-panel.js:796`, `GristBI.extensions.requestInstall('nuage-de-mots')`) : mets le même bouton **« Ajouter l'extension »** sur la tuile quand l'extension est inactive dans GFS. Hors de GFS (`chart.wordCloudNeedsGfs`) : la phrase et le clic d'explication comme ailleurs.

**3. Le tag d'une personne sans adresse a son bouton.** `comments.tagNoAddress` (« Cette personne n'a pas d'adresse connue : elle ne peut pas être taguée, rien n'a été écrit », `js/i18n.js:569`, `main-dialogs.js:141`, un seul bouton de fermeture) : ajoute **« Choisir une autre personne »** (un second `GfsLink.choosePerson`). Quand `choosePerson` échoue (GFS ne répond pas, refuse), `main-dialogs.js` (~`:148`) ne dit rien, seule la console le sait : dis-le.

**4. « Ce modèle n'a pas été ouvert : ce document n'a encore aucune table à analyser »** (`js/i18n.js:1034` et `:1035`, `main-session.js:559` et `:577`), déclenché par « Nouveau > Depuis un modèle » de GFS : la phrase ne dit pas quoi faire. Dis-le (créer ou importer une table, puis rouvrir le modèle) ; si ton app peut proposer la création d'une table d'exemple **avec l'accord de la personne** (jamais de table sans son accord), c'est ton choix, à dire dans ta page.

**5. **Ta liste « Impasses »** dans ton `GFS-ETAT.md` : une ligne par état de ton app où la personne reçoit seulement une phrase qui l'envoie ailleurs (créer, ouvrir, installer, activer, « faites-le dans Grist »), avec : où (écran, texte), **le bouton** et l'appel du kit qui le fait, ou **« exception »** (ce que seul Grist peut faire : le niveau d'accès du widget ; la phrase dit où cliquer, avec les mots du panneau de Grist), ou **« geste manquant au kit »** avec ce que la personne devrait pouvoir faire en un clic (à écrire dans « Demandes à GFS » : GFS l'ajoute au contrat et au kit, ne le contourne pas). GFS en a relevé quelques-unes dans ton code le 04/12 (plus bas) : ce n'est pas la liste, c'est un début.** Le début relevé chez toi : `js/i18n.js:737` (aucune table : « créez-en une dans Grist »), `:1065` (table sans ligne : « ajoutez-en dans Grist »), `:812` et `:1104` (hors de GFS : le clic explique comment passer à GFS).

**6. **Les phrases « fais-le dans Grist »** (une page, une table, une colonne, une formule, le panneau du widget) n'ont pas encore de bouton : le kit n'a aucun appel « ouvrir dans Grist ». Ne les contourne pas, ne code rien pour elles : liste-les sous « geste manquant au kit : aller dans Grist ». GFS pose la question au porteur (un bouton qui ouvre la page ou la table dans un nouvel onglet de Grist).**

## Pourquoi

Une tuile qui dit « l'extension n'est pas encore ajoutée (Apps et extensions, dans Grist Factory Suite) » oblige la personne à chercher la fenêtre : ta carte de type fait déjà le geste en un clic, la tuile doit le faire aussi. L'interopérabilité entre les apps est le cœur de GFS (le porteur, le 04/12).

## Fait quand

Ta page dit « 039 · faite » avec le commit de l'app, et : le kit est à `d5a6d52` ; la tuile du nuage de mots a son bouton « Ajouter l'extension » ; le tag sans adresse propose « Choisir une autre personne » et un échec de `choosePerson` se dit ; le modèle refusé dit quoi faire ; ta liste « Impasses » est dans `GFS-ETAT.md` ; mesuré dans ta copie de GFS (`consignes/TESTER-AVEC-GFS.md`), à la vraie souris, en français et en anglais ; seule, hors de GFS, le bouton est grisé avec sa raison et un clic explique comment passer à GFS (guide des apps, section 5).
