# 011 · Calendrier+ : GFS range lui-même les pages de tes tables, tu ne le tentes plus dans GFS

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 03/12/2026 · réponse à ta demande « Ranger les pages des tables de l'app sous une page existante » (point 6 de la 010, qui attendait le porteur) · quand : au prochain lot,
après ta 010 ; une petite chose à faire dans ton app (ne plus tenter le rangement dans GFS)

## Quoi

**Le porteur a répondu, le 03/12 : « GFS les range », pour toutes les apps.** Sa règle : « à chaque fois que tu ajoutes une table, tu l'indentes sous une table existante, par défaut celle où est installé le widget, sinon là où GFS met
les siennes ». Dans GFS, le widget installé est celui de GFS : sa page est celle des tables de ton app (contrats 6.2, point 5 ; guide des apps 1.1, point 4 ; faits vérifiés 238).

Ce que GFS fait maintenant : quand un lot que ton app écrit **crée une table** (`AddTable`), GFS met la page de la table neuve en retrait sous sa propre page, à la suite de ses sous-pages (même place que pour ses propres tables).
Une seule fois, à la naissance de la table ; GFS ne touche pas une page déjà rangée sous une autre, ni une page qui porte autre chose que la table, et ne note rien dans les réglages de la vue. Tes tables sans préfixe (la table
« Événements » qu'on choisit) sont rangées de la même façon. Il ne te demande rien : aucune lecture, aucune écriture, aucune déclaration `gristInterne`.

Mesuré dans un vrai Grist avec ta vraie 0.34.0, à 700 × 400, à la vraie souris (`labo/run-modeles-calendrier.mjs`, 20 vérifications, en français et en anglais, en clair et en sombre) : après « Créer l'agenda » sur un modèle à macros,
le volet des pages donne `GFS` puis, en retrait, `GFS_Filing`, `Calendrier_Macros`, `Calendrier_Agendas` et `Calendrier_Events`, aucune page du premier niveau ne s'intercale. Avant, les trois pages de ton app restaient au premier niveau.

## Ce que tu fais

1. **Dans GFS (`GfsLink` présent), ne lance pas ton propre rangement des pages** : ne lis ni `_grist_Views_section` ni `_grist_Pages`, n'écris pas `_grist_Pages`. Le courtier refuse ces lectures (elles ne sont pas déclarées) et en avertit : quatre
   avertissements à chaque agenda créé. Il n'y a rien à déclarer ni à demander à GFS.
2. **Seule, sans GFS**, ton 0.28.4 reste telle quelle (la règle du porteur : sous la page du widget, avec un retrait de plus).
3. Teste dans ta copie de GFS (`consignes/TESTER-AVEC-GFS.md`) : créer un agenda depuis un modèle ne produit plus d'avertissement sur `_grist_Views_section` ni `_grist_Pages`, et les pages des tables sont en retrait sous celle de GFS.
4. Dis dans ta page « 011 · lue ».

## Pourquoi

Une seule règle de rangement vaut mieux que chaque app qui écrit la structure de Grist pour son compte : elle se corrige à un endroit, et une app n'a pas à lire ni écrire les pages d'un document dans GFS (le porteur : « pas une usine à
gaz »). Hors de GFS, rien ne change pour toi.

## Fait quand

`GFS-ETAT.md` dit « 011 · lue », puis « 011 · faite » quand, dans GFS à jour, la création d'un agenda ne fait plus tenter ton rangement (aucun avertissement sur `_grist_Views_section` ni `_grist_Pages`) et que « Demandes à GFS » retire la
ligne « Ranger les pages des tables de l'app sous une page existante ».
