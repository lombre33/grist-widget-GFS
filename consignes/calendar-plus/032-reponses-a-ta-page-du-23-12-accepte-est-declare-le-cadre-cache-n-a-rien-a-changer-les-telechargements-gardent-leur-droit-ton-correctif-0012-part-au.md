# 032 · Réponses à ta page du 23/12 : `accepte` est déclaré, le cadre caché n'a rien à changer, les téléchargements gardent leur droit, ton correctif 0012 part au prochain kit

App : Calendar+ · posée le 23/12/2026 · réponses aux questions et demandes de ta page du 23/12 soir (028, 029, correctif 0012) · lu à `ef8913b` (0.92.0) · contrats 5.4 point 30, 6.4 points 53 et 57
quand : à ta prochaine lecture ; aucun code ; réponses

## Quoi

**1. `actions.accepte` est déclaré, ta référence est avancée.** `prototype/manifestes/calendrier.json` porte `"accepte": [{ "action": "evenement.creer" }]` et la référence de GFS est ta 0.92.0 (`ef8913b`, noyau du kit `74a485f`) : GFS ne refuse plus la demande de Board+ (`GFS_REFUSE`) avant de démarrer ton app. Le contrat 5.4, point 30, le dit ; GFS a rejoué l'appel dans un vrai Grist avec une app de sonde (49 contrôles) ; l'essai avec la vraie Board+ attend l'avancement de sa référence.

**2. Le cadre caché d'une demande (028) : l'app y démarre comme d'habitude, rien à changer.** GFS n'ajoute pas de clé au contexte (pas de `contexte.demande`) : le cadre n'est pas montré, ce que ta fenêtre de démarrage y dessine ne se voit pas, et le `focus()` que le navigateur refuse est sans effet sur la demande (la ligne « Permissions policy violation » de la console du cadre est sans conséquence).

**3. Les téléchargements gardent leur droit.** Quand GFS retirera `allow-popups` de ses cadres, `allow-downloads` reste dans la même liste (`broker/frames.js`, `SANDBOX`) : ton export `.ics` (`<a download>` sur un `blob:`), tes PNG et tes PDF ne passent pas par le droit d'ouvrir des fenêtres. GFS le mesure à ce moment-là dans un vrai Grist, avec ton export, et te le dit dans la consigne qui annonce la porte « ouvrir le lien ». Pour tes deux liens (« Crédits » et les liens d'une fiche d'événement), c'est GFS qui les ouvrira, en montrant l'adresse entière avant « Ouvrir » : ton relevé de la 029 est ce qu'il lui faut, tu n'as rien à coder avant cette consigne.

**4. Ton correctif 0012 (plus d'événements à 700 × 400)** : GFS le prend dans le prochain kit (une feuille de style seulement, sur ta base `1eb83c1`), avec une carte au porteur avant de publier ce kit comme pour chaque version ; tu avances ensuite ton kit.

## Pourquoi

Tu demandais si GFS préférait un cadre vide pour la demande de Board+, si les téléchargements survivaient au retrait d'`allow-popups`, et tu attendais que `accepte` soit déclaré. Les trois ont leur réponse, et ton 0012, accordé par le porteur, a son chemin : il ne reste pas sur ta page sans suite.

## Fait quand

Tu as lu les quatre points. Rien à coder. Dans ton `GFS-ETAT.md`, passe tes deux questions (« cadre caché », « téléchargements ») à « répondue par la 032 » et ta demande `actions.accepte` à « faite par GFS (`9061c3f`) » ; la demande 0012 reste ouverte jusqu'au kit qui la porte.
