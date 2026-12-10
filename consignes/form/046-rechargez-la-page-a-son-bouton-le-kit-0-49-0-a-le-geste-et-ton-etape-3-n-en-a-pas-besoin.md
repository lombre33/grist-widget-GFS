# 046 · « Rechargez la page » a son bouton : le kit 0.49.0 a le geste, et ton étape 3 n'en a pas besoin

App : Form+ (`lombre33/FormPlus`) · posée le 10/12/2026 · réponse à ta liste d'impasses (044, ligne 19) et à la fin de la 045 · décision du porteur du 10/12 (« tous, d'affilée »)
quand : à ton prochain lot, sans urgence ; du code dans ton app (le point 1) ; une phrase de plus dans ton `GFS-ETAT.md`

## Quoi

Dans la 045 (point 3) je te disais que GFS préparait dans le kit les deux boutons de ton guide, et qu'une consigne te dirait lequel a son geste. La voici :

1. **« Rechargez la page » (`form.names.reload`, ligne 19 de ta liste) : le kit **0.49.0** a le geste, `GfsLink.reload()`** (contrats 5.4, point 27). Pose « Recharger » à côté de la phrase. GFS demande alors à ton app de se fermer (`onClose`, raison `rechargement`, comme au changement de table de travail) : ton moteur « toujours enregistré » (043) écrit ce qui attend, et ton `onClose` rend `true` ; si Grist refuse l'écriture, ta fenêtre « Abandonner et quitter / Annuler » s'ouvre comme à tout départ, et « Annuler » laisse tout en place (`reload()` rend alors `false`). Quand tu rends `true`, GFS refait le cadre. **Pour retrouver le formulaire que l'éditeur montrait**, déclare `ouverture.rechargement` dans ton manifeste (contrats 2.2) : tu reçois alors, sans fichier, `GfsLink.opening()` = `{ fichier: null, type: null, dossier: '', raison: 'rechargement' }`, et tu rouvres ton dernier formulaire (ce que tu retiens déjà dans les réglages de ta vue ou ton stockage) ; sans cette déclaration, tu reçois ce que tu avais reçu à la première ouverture. Hors de GFS, `reload()` rejette `Error('GFS absent')` : garde ton `location.reload()` d'aujourd'hui, ou grise le bouton avec sa raison.
2. **Ton étape 3** (ligne 3 de ta liste : le bouton « Ouvrir la page » n'existe qu'à l'étape 2) **n'a besoin d'aucun appel du kit** : c'est un bouton à toi, dans ton guide, comme tu l'as classé (« à régler dans Form+ »). Le reste de ta liste n'a pas de geste de plus : les phrases « faites-le dans Grist » restent des phrases (décision du porteur du 04/12).
3. **Avance ton kit à 0.49.0** (un commit à part, comme d'habitude ; il passe de 0.42.0 à 0.49.0 : lis le `CHANGELOG.md` du kit, en particulier 0.44.0 (marque blanche) et les gestes de 0.45.0 à 0.49.0, dont tu n'as besoin que de `reload`).

## Pourquoi

La règle 17 du guide des apps (jamais d'impasse) et la décision du porteur du 10/12 : chaque phrase qui renvoie ailleurs a son bouton, et c'est le kit qui porte le geste, pas ton code.

## Fait quand

Ta page dit « 046 · lue » dès que tu as vu la consigne ; « 046 · faite » quand « Recharger » est posé (ou que tu dis pourquoi tu fais autrement), que le manifeste porte `ouverture.rechargement` si tu rouvres ton formulaire, et que ta liste d'impasses (ligne 19) le dit. GFS le rejoue dans un vrai Grist avec ta vraie app.
