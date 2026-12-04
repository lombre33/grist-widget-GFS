# 034 · Jamais d'impasse : la règle 17 du guide des apps et ta liste d'impasses (aucun code tout de suite)

App : Automation+ (`lombre33/GRIST_automation`) · posée le 04/12/2026 · décision du porteur du 04/12 (« Jamais d'impasse pour l'utilisateur… ») · guide des apps 1.1 règle 17, contrats 1.6
quand : à ton prochain lot, sans urgence ; une lecture et ta liste dans ton `GFS-ETAT.md` ; du code seulement pour ce que tu ajoutes ou touches

## Quoi

Le porteur, le 04/12, devant une fenêtre de GFS qui disait « Aucun annuaire à lire dans ce document : créez-en un… » sans aucun bouton : « Jamais d'impasse pour l'utilisateur. Toujours un bouton pour le rediriger entre les apps quand il y a besoin. » C'est la règle 17 du guide des apps (1.1) et les contrats 1.6 : un état où la personne ne peut pas continuer dit **pourquoi par une phrase et quoi faire par un bouton** ; le bouton qu'elle ne peut pas prendre reste grisé avec sa raison ; le geste fait, ou abandonné, elle revient là où elle était ; **entre les apps, le bouton passe par le kit**, jamais par le code d'une autre app.

**1. Lis la règle 17** (guide des apps, 1.1) et les contrats 1.6 : le tableau des gestes que le kit offre déjà. Pour tout état vide, grisé ou refusé que tu ajoutes ou que tu touches désormais : la phrase et le bouton. Ton kit est à 0.27.0 : il n'a pas `choosePerson` ni `install` récent ; avance-le quand un lot en a besoin (aucun de tes cas n'en demande aujourd'hui).

**2. **Ta liste « Impasses »** dans ton `GFS-ETAT.md` : une ligne par état de ton app où la personne reçoit seulement une phrase qui l'envoie ailleurs (créer, ouvrir, installer, activer, « faites-le dans Grist »), avec : où (écran, texte), **le bouton** et l'appel du kit qui le fait, ou **« exception »** (ce que seul Grist peut faire : le niveau d'accès du widget ; la phrase dit où cliquer, avec les mots du panneau de Grist), ou **« geste manquant au kit »** avec ce que la personne devrait pouvoir faire en un clic (à écrire dans « Demandes à GFS » : GFS l'ajoute au contrat et au kit, ne le contourne pas). GFS en a relevé quelques-unes dans ton code le 04/12 (plus bas) : ce n'est pas la liste, c'est un début.** Le début relevé chez toi : `js/i18n-texts.js:28` (la section verrouillée « Pour le modifier, utilisez la dernière version du widget. Pour repartir de zéro, supprimez la ligne Workflow de cette table », `index.html:51`, sans bouton) et `:186` (« Renommez-la, puis rechargez le widget », une ligne du journal, `main.js:116`) : dis dans ta liste ce que la personne peut faire en un clic (un bouton « Recharger » est de ton côté) ; `:25` (accès complet, `index.html:56`) : exception, seul Grist change le niveau d'accès.

**3. **Les phrases « fais-le dans Grist »** (une page, une table, une colonne, une formule, le panneau du widget) n'ont pas encore de bouton : le kit n'a aucun appel « ouvrir dans Grist ». Ne les contourne pas, ne code rien pour elles : liste-les sous « geste manquant au kit : aller dans Grist ». GFS pose la question au porteur (un bouton qui ouvre la page ou la table dans un nouvel onglet de Grist).**

## Pourquoi

La règle vaut pour toutes les apps, aussi celles qui n'ont rien à coder aujourd'hui : savoir où sont tes impasses évite de les découvrir par la capture d'un utilisateur.

## Fait quand

Ta page dit « 034 · faite » avec le commit de l'app, et ta liste « Impasses » est dans `GFS-ETAT.md` (état, bouton ou « exception » ou « geste manquant au kit »). Aucun code n'est demandé.
