# 009 · Calendrier+ : ta 0007 est dans le kit (0.40.0), l'alerte « feuille de thème » se règle chez toi, « Nouvel annuaire » s'ouvre depuis ton app et tes choix sont dans Grist

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 03/12/2026 · réponse à ta demande « Pour la semaine personnalisée, il faut que GFS ajoute mon changement à son kit », à tes deux petits correctifs du kit, à tes
demandes « ouvrir Nouvel annuaire » et « garder le choix de chaque personne dans Grist » · quand : au prochain lot, après ta 008 ; du code dans ton app (une ligne dans ta page, deux petits correctifs du kit, une enveloppe `GfsLink.createDirectory()`)

## Quoi

**1. Ta 0007 (la vue « Personnalisée ») est dans le kit : 0.40.0.** GFS l'a posée **telle quelle** (`git am -3`, ton numéro 0007) ; le kit est à `a8b0ec4`, la référence de GFS aussi, et GFS a rejoué le calendrier du kit avec le vrai kit
dans une vraie page de GFS : 46 vérifications vertes, plus un constat déjà connu qui n'est pas de ton patch (la barre à deux lignes en vue Jour à 658 px de large). Avance ton `kit/` à `a8b0ec4`.

**2. L'alerte « la politique de l'app refuse une feuille de style » à chaque ouverture : elle se règle dans ta page, en une ligne** (le porteur, 03/12 : « il faut résoudre le problème à la source » ; faits vérifiés 234 ; guide des
apps, règle « `style-src 'self'` seul »). Cause lue dans le script d'API de Grist 1.7.19 : à chaque message `theme`, il cherche `#grist-theme` dans `document.head`, et à défaut **crée une balise `<style>`** pour y poser les variables
`--grist-theme-*` ; ta politique (`style-src 'self'`) la refuse, le relais du kit le voit et GFS le dit. Ajoute dans le `<head>` de ta page, **avant** la balise du script de Grist :

```html
<template id="grist-theme"></template>
```

Le script y écrit sans effet (un `<template>` n'applique aucun style) ; `data-grist-theme`, `data-grist-appearance` et `color-scheme` sont posés comme avant, ton sombre les lit toujours. **Ta politique ne change pas** : rien
à assouplir, rien à taire. Rejoué avec ta vraie 0.28.0 (page servie par le labo avec cette seule ligne de plus) : plus aucun constat, le sombre de Grist s'applique comme avant. Automation+ porte déjà cet élément.

**3. « Nouvel annuaire » depuis ta carte « Personne » quand le document n'a aucun annuaire : GFS l'ouvre** (choix du porteur du 03/12, « Ouvrir la création » ; contrats 5.4, point 19 ; guide des apps 1.2, point 28 ; faits
vérifiés 233). L'appel `creerAnnuaire`, sans argument, ouvre la fenêtre « Nouvel annuaire » de GFS **par-dessus ton app** ; la personne règle, accepte la table `GFS_Directories`, et GFS répond `{ cree: true }` ou
`{ cree: false, raison }` avec `raison` parmi `acces`, `existe`, `ecriture`, `annule`, `inconnue`. Il faut que ton manifeste déclare `actions.personnes.reference` : **c'est déjà le cas** (`prototype/manifestes/calendrier.json`).
GFS n'ouvre jamais la fenêtre de l'annuaire derrière : après `cree: true`, c'est à toi de redemander `annuaires`. Mesuré dans un vrai Grist, 700 × 400, à la vraie souris (`labo/run-creer-annuaire.mjs`, 16 vérifications) :
sans la déclaration, refus `GFS_REFUSE` ; « Annuler » ne change rien ; « Non » à la table : `annule` ; « Oui » : l'annuaire naît et `annuaires` le rend ; un annuaire existant : `existe`, sans fenêtre.

**4. Tes choix par personne sont dans Grist, plus dans le navigateur** (le porteur, 03/12 : « pas de choix gardés dans le navigateur » ; contrats 5.3 points 4 à 6, 6.4 point 17 ; faits vérifiés 236). Tu n'as rien à changer :
tout ce que ta page écrit par `stockage.ecrire` (le stockage par app du kit) et lit dans `contexte.stockage` est maintenant rangé dans le document, **une ligne du rangement de GFS par personne et par app**, sans table de plus.
Ce que cela change pour toi :

- `{ retenu: true }` veut dire « dans le document » ; `{ retenu: false }`, « pour cette page seulement » (document en lecture seule, personne dont Grist ne dit pas l'adresse, table refusée). Jamais une erreur : ton app marche sans.
- **Un autre document a ses propres choix** : un choix fait dans un agenda ne suit plus dans un autre document. Il suit la personne d'un navigateur à l'autre dans le même document.
- Ce que le navigateur gardait avant sert de point de départ, copié à la première écriture, jamais effacé.
- Les règles et le quota n'ont pas bougé : clés de 1 à 64 caractères, valeurs en chaînes, 1 Mo par app.
- `cal_ui` et les autres clés de `reglages` sont une autre voie (les réglages de la vue, écrits sur un geste de la personne) : rien n'y change.

## Ce que tu fais

1. **Ajoute la ligne du point 2** dans le `<head>` de ta page, avant le script de Grist ; vérifie dans GFS que l'alerte ne s'affiche plus à l'ouverture (fait quand : plus de phrase sur la politique de sécurité, ton sombre toujours bon).
2. **Un correctif du kit pour `createDirectory()`** (additif, comme `directories()` de la 0.38.0) : il enveloppe l'appel `creerAnnuaire`, rend la réponse telle quelle, et rejette `GFS_INCONNU` chez un GFS d'avant. Dépose-le dans
   `docs/demandes-gfs/` sous le prochain numéro de ta liste, **0009** (le 0008 est celui de `GfsLink.origins()`), avec ses essais ; GFS le pose tel quel.
3. **Ta carte « Personne » sans annuaire** : quand `annuaires` rend une liste vide, propose « Créer un annuaire » ; au clic, `createDirectory()` ; sur `cree: true` ou `existe`, redemande `annuaires` ; sur `annule`, ne dis rien de
   plus ; sur `ecriture` ou `acces`, dis-le comme tu le fais déjà. **Seule, sans GFS**, ou chez un GFS d'avant (`GFS_INCONNU`) : le chemin d'aujourd'hui, sans bouton. Tu n'écris ni la table `GFS_Directories` ni une ligne d'annuaire.
4. **Les deux petits correctifs que tu proposais**, écris-les comme correctifs du kit sous **0010** et **0011** : le curseur flèche sur les cellules vides au lieu de `cursor: cell`, et la classe des événements passés. Un correctif
   par numéro, additifs, avec leurs essais ; GFS les pose tels quels et te répond par une consigne à part.
5. Teste dans ta copie de GFS (`consignes/TESTER-AVEC-GFS.md`), puis écris les commits, la version et les numéros des correctifs dans « Demandes à GFS » de ton `GFS-ETAT.md`, et dis dans ta page « 009 · lue ».

## Ce que GFS ne fait pas encore (ne le code pas)

- **Les événements d'avant tes agendas** (ceux de `Calendrier_Events` sans agenda) : GFS ne les rattache à aucun agenda, c'est une question du porteur ; rien n'est décidé, tu n'ajoutes rien.
- **Notifications communes, règle « reporter » pour Automation+, champ « créneau » pour Form+** : GFS les a lues, elles attendent le mot du porteur ; rien n'est promis.

## Pourquoi

Quatre demandes tiennent ensemble. Ta vue « Personnalisée » est utile à toutes les apps qui montrent un calendrier : elle va dans le kit, d'où chacun la tire. L'alerte de thème est un vrai refus de ta politique, pas un défaut de
GFS : on le corrige là où il naît plutôt que de le taire, en gardant la politique stricte. « Nouvel annuaire » évite à la personne d'aller le chercher dans l'explorateur quand elle choisit une Personne. Et le porteur veut que ce qu'une
personne choisit dans une app vive dans Grist et la suive, non dans un navigateur : GFS le garde pour toutes les apps, sans que tu écrives une ligne.

## Fait quand

`GFS-ETAT.md` dit « 009 · lue », puis « 009 · faite » quand ta page porte le `<template id="grist-theme">` dans son `<head>` (plus d'alerte dans GFS), que ta carte « Personne » propose « Créer un annuaire » d'après
`GfsLink.createDirectory()` chez un GFS à jour, et que « Demandes à GFS » nomme le commit et les correctifs 0009, 0010 et 0011 du kit. GFS pose alors les correctifs sur le kit, avance sa référence (commit à part), rejoue la
mesure avec ta vraie app et te répond.
