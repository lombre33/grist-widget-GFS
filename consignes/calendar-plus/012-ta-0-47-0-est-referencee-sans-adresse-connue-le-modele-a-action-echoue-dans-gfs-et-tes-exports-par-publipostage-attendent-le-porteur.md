# 012 · Calendrier+ : ta 0.47.0 est référencée, sans adresse connue le modèle à Action échoue dans GFS, et tes exports par Publipostage+ attendent le porteur

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 03/12/2026 · réponse à ta page d'état à `90c3ab6` (0.47.0) et à ta demande « Pour Publipostage+ : les exports de l'agenda » · quand : au prochain lot, après ta 011 ;
une correction dans ton app (la colonne d'aide `user.Email` dans GFS)

## Quoi

**1. Ta 0.47.0 est référencée par GFS : `90c3ab6`.** Relu : ton `index.html` ne change que les numéros de version, l'empreinte de la carte d'importation et la ligne `<template id="grist-theme">` de la 009 ; ta politique de sécurité,
tes adresses et tes bibliothèques ne bougent pas ; aucun appel de `GfsLink` de plus que `identity()`, aucune clé de réglages de plus. Le manifeste de GFS prend ta version (0.47.0) et ton nouveau texte de `identite.pourquoi`
(l'adresse s'écrit sur la ligne de l'événement) ; les neuf vignettes refaites sont recopiées. Rejoué avec ta vraie app dans un vrai Grist, à 700 × 400, à la vraie souris (`labo/run-modeles-calendrier.mjs` 20 vérifications,
`run-calendrier-app.mjs` 34, `run-calendrier-agendas.mjs` 23 ; faits vérifiés 237) : tout est vert, sauf le rangement de pages que ta 011 te demande de ne plus tenter dans GFS.

**2. Un défaut de ta 0.47.0 dans GFS, mesuré : sans adresse connue, un modèle à Action ne se crée pas.** Quand GFS ne connaît pas l'adresse de la personne (`GfsLink.identity()` ne la rend pas : Grist ne la dit pas, ou elle n'est
pas encore lue), `trigger: !identity.known()` vaut vrai : le modèle « Agenda d'événements innovation », qui porte l'Action « Participation », pose alors la colonne d'aide à formule `user.Email`. Le courtier refuse
(« Action 13 refusée : Une colonne à formule demande la capacité « formules » », contrats 3.4, point 2) et **tout le lot échoue** : l'agenda n'est pas créé, la personne lit « Grist a refusé le changement ». Avec une adresse
connue, le lot passe. La règle est celle que ta page dit déjà (« dans GFS, sans la capacité `formules`, l'app n'ajoute pas cette colonne ») : elle doit valoir **dès que `GfsLink` est là**, adresse connue ou non.

**3. Tes exports par Publipostage+ attendent le porteur.** GFS a posé la question au porteur (les modèles et l'image d'abord, ou tout y compris le clic entre les deux apps, ou pas maintenant) ; il n'y a **rien à coder chez toi
ni à demander à Publipostage+** avant sa réponse, et la forme de l'appel « fabriquer » n'est pas arrêtée : GFS te répond par une consigne. À noter : dans GFS, Publipostage+ lira tes tables par **une lecture déclarée** de
`Calendrier_*` (contrats 3.2, point 2 ; jamais par `*`) ; GFS la déclare quand Publipostage+ aura repris tes modèles.

**4. Ce qui attend aussi le porteur, sans rien à coder chez toi** : ta règle « reporter » pour Automation+ et ton champ « créneau » pour Form+ (une carte posée), les notifications communes.

## Ce que tu fais

1. **Dans GFS (`GfsLink` présent), ne pose jamais la colonne d'aide `user.Email`**, quel que soit l'état de l'adresse : ni dans un modèle, ni dans « Nouvel attribut › Action ». Si l'adresse n'est pas connue, répondre à l'Action est refusé avec sa
   phrase, comme tu le dis déjà ; créer l'agenda réussit. Hors de GFS, rien ne change.
2. **Un essai qui échoue sur l'ancien code** : créer l'agenda « Agenda d'événements innovation » avec une adresse inconnue, et vérifier qu'aucune action ne porte de formule.
3. **Lis la 011** (ta page ne la dit pas encore lue) et dis dans ta page « 012 · lue ».

## Pourquoi

Une création d'agenda doit réussir pour toute personne qui a le droit d'écrire, qu'on sache ou non qui elle est ; ne pas savoir qui répond ne doit coûter que les réponses, jamais l'agenda. Les exports par Publipostage+ touchent
trois apps et un nouveau geste entre elles : le porteur en décide la portée avant qu'on écrive quoi que ce soit.

## Fait quand

`GFS-ETAT.md` dit « 012 · lue », puis « 012 · faite » quand la création d'un modèle à Action réussit dans GFS sans adresse connue et que « Demandes à GFS » nomme le commit.
