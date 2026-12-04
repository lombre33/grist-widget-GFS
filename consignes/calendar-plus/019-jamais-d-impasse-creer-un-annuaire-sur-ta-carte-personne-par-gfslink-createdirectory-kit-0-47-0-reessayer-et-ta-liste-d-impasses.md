# 019 · Jamais d'impasse : « Créer un annuaire » sur ta carte « Personne » par `GfsLink.createDirectory()` (kit 0.47.0), « Réessayer », et ta liste d'impasses

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 04/12/2026 · décision du porteur du 04/12 (« Jamais d'impasse pour l'utilisateur… ») · guide des apps 1.1 règle 17, contrats 1.6 et 5.4 point 19 · kit 0.47.0 · **remplace le point 2 de ta 009 (le correctif 0009 du kit) et complète son point 3**
quand : au prochain lot ; du code dans ton app ; GFS rejoue la mesure quand ta page dit « 019 · faite »

## Quoi

Le porteur, le 04/12, devant une fenêtre de GFS qui disait « Aucun annuaire à lire dans ce document : créez-en un… » sans aucun bouton : « Jamais d'impasse pour l'utilisateur. Toujours un bouton pour le rediriger entre les apps quand il y a besoin. » C'est la règle 17 du guide des apps (1.1) et les contrats 1.6 : un état où la personne ne peut pas continuer dit **pourquoi par une phrase et quoi faire par un bouton** ; le bouton qu'elle ne peut pas prendre reste grisé avec sa raison ; le geste fait, ou abandonné, elle revient là où elle était ; **entre les apps, le bouton passe par le kit**, jamais par le code d'une autre app.

**1. Avance la référence du kit** au commit `d5a6d52` (kit 0.47.0 ; il contient tout ce que tes consignes 011 à 018 demandent : marque blanche, `fabriquer`, `places`), dans un commit à part, relu. L'étiquette `v0.47.0` est posée par le porteur. Nouveauté : `GfsLink.createDirectory()` (README du kit, « Créer l'annuaire »).

**2. N'écris pas le correctif 0009 du kit** (point 2 de la 009) : GFS a posé lui-même `GfsLink.createDirectory()`, il enveloppe l'appel `creerAnnuaire` (contrats 5.4, point 19) et rend `{ cree: true }` ou `{ cree: false, raison }` avec `raison` parmi `acces`, `existe`, `ecriture`, `annule`, `inconnue`. Les correctifs 0010 et 0011 de la 009 restent à toi.

**3. Ta carte « Personne » sans annuaire a son bouton** (point 3 de la 009, maintenant que l'appel existe). Aujourd'hui `attr.reason.directoryNone` (« Le document n'a aucun annuaire de GFS que vous lisez : créez-en un dans GFS, puis rouvrez cette fenêtre », `app/texts.js:88`) est une phrase grisée seule (`attribute-window.js:89`, `:118`, `:136`). Quand `GfsLink.directories()` rend une liste vide, la carte propose **« Créer un annuaire »** ; au clic, `createDirectory()` (la fenêtre « Nouvel annuaire » de GFS s'ouvre par-dessus ton app) ; sur `cree: true` ou `existe`, redemande `directories()` et laisse la carte se dégriser ; sur `annule`, ne dis rien de plus ; sur `ecriture` ou `acces`, dis-le comme tu le fais déjà ; un GFS d'avant (`GFS_INCONNU`) garde ton chemin d'aujourd'hui, sans bouton. Tu n'écris ni la table `GFS_Directories` ni une ligne d'annuaire.

**4. Un bouton « Réessayer »** sur `attr.reason.directoryFailed` (« GFS n'a pas dit ses annuaires : rouvrez cette fenêtre pour réessayer », `app/texts.js:91`, `attribute-window.js:91` et `:136`) : il rappelle `directories()` sans fermer ta fenêtre.

**5. Dans « Choisir une personne »** (`GfsLink.choosePerson`), tu n'as rien à faire : GFS propose lui-même « Créer un annuaire… » et « Ajouter des personnes… » puis rouvre le choix (poussé le 04/12, contrats 5.4 point 16).

**6. **Ta liste « Impasses »** dans ton `GFS-ETAT.md` : une ligne par état de ton app où la personne reçoit seulement une phrase qui l'envoie ailleurs (créer, ouvrir, installer, activer, « faites-le dans Grist »), avec : où (écran, texte), **le bouton** et l'appel du kit qui le fait, ou **« exception »** (ce que seul Grist peut faire : le niveau d'accès du widget ; la phrase dit où cliquer, avec les mots du panneau de Grist), ou **« geste manquant au kit »** avec ce que la personne devrait pouvoir faire en un clic (à écrire dans « Demandes à GFS » : GFS l'ajoute au contrat et au kit, ne le contourne pas). GFS en a relevé quelques-unes dans ton code le 04/12 (plus bas) : ce n'est pas la liste, c'est un début.** Le début relevé chez toi :
- `app/texts.js:89` (« Ce GFS ne dit pas encore ses annuaires aux apps : il faut une version plus récente de GFS ») et `:90` (« GFS ne laisse pas encore Calendrier+ viser l'annuaire par une Référence ») : la personne ne peut rien faire seule ; dis dans ta liste qui elle doit prévenir (l'administrateur du document), c'est ton « exception » ou ton « geste manquant ».
- `app/texts.js:165` (accès complet) : exception, seul Grist change le niveau d'accès.
- `app/texts.js:336`, `app/trash/trash-texts.js:33`, `app/repeat/repeat-texts.js:25` et `:27`, `app/texts.js:352`, `app/grist/agenda-texts.js:26` : des renvois vers Grist (colonne Référence, colonne formule à transformer, renommer une colonne).

**7. **Les phrases « fais-le dans Grist »** (une page, une table, une colonne, une formule, le panneau du widget) n'ont pas encore de bouton : le kit n'a aucun appel « ouvrir dans Grist ». Ne les contourne pas, ne code rien pour elles : liste-les sous « geste manquant au kit : aller dans Grist ». GFS pose la question au porteur (un bouton qui ouvre la page ou la table dans un nouvel onglet de Grist).**

## Pourquoi

Le porteur a vu ta fenêtre « Choisir une personne » dire qu'il n'y avait aucun annuaire, sans bouton ; GFS a réglé la sienne. Ta carte « Personne » a la même impasse côté app : la personne lit « créez-en un dans GFS, puis rouvrez cette fenêtre » et doit partir chercher où. L'interopérabilité entre les apps est le cœur de GFS (le porteur, le 04/12) : le bouton fait le trajet à sa place.

## Fait quand

Ta page dit « 019 · faite » avec le commit de l'app, et : le kit est à `d5a6d52` ; la carte « Personne » sans annuaire a son bouton « Créer un annuaire » (créer, redemander, dégriser) ; « Réessayer » rappelle `directories()` ; ta liste « Impasses » est dans `GFS-ETAT.md` ; mesuré dans ta copie de GFS (`consignes/TESTER-AVEC-GFS.md`), à la vraie souris, en français et en anglais ; seule, hors de GFS, le bouton est grisé avec sa raison et un clic explique comment passer à GFS (guide des apps, section 5). GFS rejoue la mesure avec ta vraie app.
