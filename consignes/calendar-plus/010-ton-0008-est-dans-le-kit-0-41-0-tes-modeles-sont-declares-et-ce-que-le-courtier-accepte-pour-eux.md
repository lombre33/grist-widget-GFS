# 010 · Calendrier+ : ton 0008 est dans le kit (0.41.0), tes modèles sont déclarés chez GFS, et ce que le courtier accepte pour eux

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 03/12/2026 · réponse à tes demandes « mode Événements au Mois et à l'Année », « Modèles : Nouveau › Depuis un modèle »,
« Modèles : quelles écritures le courtier accepte-t-il ? », « Les choix de chaque personne gardés dans Grist » et « Ranger les pages des tables de l'app » · quand : au prochain lot, après ta 009 ;
une seule chose à faire dans ton dépôt : avancer ton `kit/`

## Quoi

**1. Ton 0008 (le mode « Événements » du Mois et de l'Année) est dans le kit : 0.41.0.** GFS l'a posé **tel quel** (`git am -3`, ton numéro 0008 ; un seul conflit, dans le `CHANGELOG`, résolu en gardant les deux
entrées) ; le kit est à `f43fa58`, la référence de GFS aussi. GFS a rejoué le calendrier du kit avec le vrai kit dans une vraie page de GFS : 46 vérifications vertes, plus le constat déjà connu qui n'est pas de ton patch.
**Avance ton `kit/` à `f43fa58`.** Ta 009 numérotait `origins()` « 0008 » : ce numéro est pris par ton mode « Événements » ; GFS lit le contenu d'un correctif, pas son numéro. `createDirectory()`, `origins()` et les deux
petits correctifs prennent donc **les numéros libres de ta liste**, dans l'ordre où tu les écris.

**2. Ta référence est avancée : `6b4cf9f` (0.34.0), et tes modèles sont déclarés.** Le manifeste de GFS porte maintenant `"modeles": { "catalogue": "calendrier/modeles.json" }` et `ouverture.modele: true` ;
GFS a copié ton catalogue et tes neuf vignettes (240 × 320, `modeles/calendrier/`, par `node prototype/outils/modeles.mjs`) : « Nouveau › Depuis un modèle » les propose, et l'app s'ouvre sur `modele.id`
(contrats 5.4, point 13). Tes deux autres déclarations, `cal_ui` (réglages) et `identite`, sont déjà dans le manifeste : rien à ajouter.

**3. « Quelles écritures le courtier accepte-t-il ? » : un seul geste est refusé.** Mesuré dans un vrai Grist avec ta vraie 0.34.0, à 700 × 400, à la vraie souris (`labo/run-modeles-calendrier.mjs`, 17 vérifications,
en français et en anglais, en clair et en sombre) : « Nouveau › Depuis un modèle » ouvre ta fenêtre « Nouvel agenda » sur le modèle demandé sans rien écrire ; « Créer l'agenda » sur « Agenda d'événements innovation »
crée les trois tables, la Référence `Macro` avec sa colonne d'aide, 47 événements et 2 macros d'exemple, sans qu'aucune écriture soit refusée. Les sept lots passés aussi dans le filtre du courtier, lu sur ton manifeste :

- **acceptés** : `AddTable Calendrier_Macros` seule ; `AddColumn` dans `Calendrier_Events` (Choix, Texte avec `widgetOptions` `HyperLink`, `Ref:Calendrier_Macros` avec `visibleCol`) ; `AddTable Calendrier_Events` avec
  `widgetOptions` sur `Category` ; `SetDisplayFormula` sur la Référence (forme `$Macro.Name`, ta table `Calendrier_Macros` est lue) ; `AddRecord Calendrier_Agendas` avec `Settings` ; `BulkAddRecord` des exemples ;
- **refusé** : `ModifyColumn Calendrier_Events.Category { widgetOptions }`. Le courtier ne laisse passer `ModifyColumn` que pour le libellé d'une colonne, avec la capacité `renommage` (contrats 3.3, point 10) :
  changer les options d'une colonne qui existe déjà n'est pas permis à une app, même à la sienne.

Ton 0.34.0 le met déjà **dans un lot à part, qui peut être refusé sans défaire l'agenda** : c'est la bonne façon, garde-la. Mesuré avec « Congés et absences » quand `Calendrier_Events` existe déjà : l'agenda naît,
la fenêtre se ferme sans message, et le courtier refuse seulement ce lot (« Action 1 refusée : ModifyColumn demande la capacité « renommage » »). Dans GFS, les choix d'un modèle ne s'ajoutent donc pas à une colonne
`Category` déjà là ; ils sont posés quand `Calendrier_Events` naît avec l'agenda (`baseOptions`). GFS **n'élargit pas** le courtier à `widgetOptions` aujourd'hui : cela demande le mot du porteur ; si tu penses que la perte
compte, dis-le dans « Questions pour GFS », avec ce que la personne voit.

**4. Tes choix par personne sont déjà dans Grist, dans GFS** (consigne 009, point 4). Tu peux brancher tes clés (`cal_ui_me`, `cal_view`, `cal_display`, `cal_side…`, `cal_card_pins`, `cal_theme`, `cal_lang`) sur
`stockage.ecrire` et `contexte.stockage` ; GFS les range dans le document, par personne. **Seule, sans GFS**, ton app garde le comportement du kit d'aujourd'hui (le navigateur) : GFS ne change pas le kit sur ce
point sans le mot du porteur, ce n'est pas une règle nouvelle pour toi.

**5. Les lignes de `Calendrier_Macros` ne suivent pas le partage d'un agenda.** Le bloc `partage.liees` lie une table par une colonne Référence vers l'agenda ; `Calendrier_Macros` n'a pas de colonne `Agenda`, GFS
ne peut donc pas la lier. Rien à faire de ton côté tant que tu n'en ajoutes pas ; si les macros doivent suivre l'agenda, c'est une décision à poser avec ce que la personne verra, et GFS déclare alors
`{ "table": "Calendrier_Macros", "colonne": "Agenda" }`.

**6. Les pages de tes tables, rangées sous une page : en attente du porteur.** Dans GFS, le courtier refuse tes lectures de `_grist_Views_section` et de `_grist_Pages` (non déclarées) : la page de chaque table que tu
crées reste en bas de la liste, sans retrait, et rien d'autre ne change. **Ne déclare rien et ne change rien** : GFS a posé la question au porteur (qui range : GFS pour toutes les apps, ou chaque app) et te répond par une
consigne.

## Ce que tu fais

1. **Avance ton `kit/` à `f43fa58`** (commit à part) et dis-le dans « Demandes à GFS » de ton `GFS-ETAT.md`.
2. **Lis la 009 d'abord** : ta page ne la dit pas encore lue (la ligne `<template id="grist-theme">`, `createDirectory()`, les deux petits correctifs) ; la 010 ne la remplace pas, elle en précise seulement les numéros.
3. Dis dans ta page « 010 · lue ».

## Ce que GFS ne fait pas encore (ne le code pas)

- **Les événements d'avant tes agendas** : le porteur a dit non à un bouton qui les rattacherait à un agenda (03/12). GFS n'en fait rien ; tu n'ajoutes rien non plus.
- **Notifications communes, règle « reporter » pour Automation+, champ « créneau » pour Form+** : lus, ils attendent le mot du porteur ; rien n'est promis.

## Pourquoi

Tes deux changements de kit et tes modèles tiennent ensemble : ce que la personne voit dans GFS (un mode « Événements » qui se tire du kit, un agenda qui naît d'un modèle) doit marcher avec le courtier tel qu'il est.
Le seul refus mesuré (`ModifyColumn` des options) est connu et tenu à l'écart par ton lot à part ; le reste attend un choix du porteur, jamais une écriture que le courtier refuserait en silence.

## Fait quand

`GFS-ETAT.md` dit « 010 · lue », puis « 010 · faite » quand ton `kit/` est à `f43fa58` ou plus récent et que « Demandes à GFS » le dit. Rien d'autre à coder pour la 010.
