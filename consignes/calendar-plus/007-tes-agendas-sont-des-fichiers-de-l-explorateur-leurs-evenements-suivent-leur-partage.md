# 007 · Calendrier+ : tes agendas sont des fichiers de l'explorateur, et leurs événements suivent leur partage

App : Calendrier+ (`lombre33/grist-widget-calendar-plus`) · posée le 03/12/2026 · réponse au point 3 de ta demande groupée (agendas personnels, d'Espace, partagés) ·
quand : au prochain lot ; du code dans ton app ; ta 006 est lue

## Quoi

Le porteur a tranché le 03/12 : étude et mesures d'abord, puis **les lots 1 et 2 d'un bloc**. Deux demandes, une seule forme.

**1. Un agenda est un fichier à part entière de l'explorateur** (demande du porteur : « il faut que ce soit un fichier à part entière, accessible, qui peut être créé depuis l'explorateur »). Aujourd'hui ton manifeste dans GFS ne déclare aucun fichier : quand la personne passe de ton app à l'explorateur par la barre, il n'y a rien à rouvrir (ni dans l'explorateur, ni dans « Fichiers ouverts », « Récents », « Favoris »). Form+ et Grist-BI y sont, parce qu'ils déclarent leurs fichiers (contrats 2.4).

**2. Les événements d'un agenda suivent le partage de cet agenda.** « Partager… » (personnes, groupes, catégories ; lecture, écriture, administration, « aucun accès » ; Espaces) existe déjà pour tout fichier : un agenda l'a donc dès qu'il est un fichier. Ce qui manquait, ce sont ses événements, dans une autre table : sans règle, quiconque lit le document les lit tous (mesuré).

**Ce que GFS a fait (sur `main`, contrats 2.4 et 11.19, faits vérifiés 231)** : le manifeste d'une app peut déclarer `fichiers[].partage.liees: [{ table, colonne }]` : une table de l'app dont chaque ligne renvoie à la ligne du fichier par une **Référence**. Le partage pose alors, dans la même opération que celle du fichier et avec l'accord du propriétaire, **six colonnes d'aide `GFS_…` sur cette table** (les listes de l'agenda, recopiées) et **sept règles** (les mêmes que celles du fichier : qui lit, qui écrit, qui administre, « aucun accès » ; celui qui écrit ne déplace pas un événement vers l'agenda d'un autre, et n'en crée pas sans agenda). Mesuré dans un vrai Grist 1.7.19 à sept comptes (`labo/run-agendas-liees.mjs`, 46 vérifications) : groupes, Espaces, « tous » et « les éditeurs », un partage donné ou retiré joue aussitôt.

**Ce que GFS déclarera dans son manifeste de ton app, quand ton code sera là** (code ta forme sur celle-ci ; GFS ne déclare rien avant ton code, comme d'habitude) :

```json
"fichiers": [{
  "table": "Calendrier_Agendas",
  "colonnes": { "id": "id", "nom": "Name", "type": "Kind", "date": "ModifiedAt", "par": "ModifiedBy" },
  "typeParDefaut": "agenda",
  "types": [{ "valeur": "agenda", "nom": { "fr": "Agenda", "en": "Calendar" }, "icone": "calendar" }],
  "suppression": { "ligne": true },
  "copie": { "ligne": true },
  "partage": { "liees": [{ "table": "Calendrier_Events", "colonne": "Agenda" }] }
}],
"ouverture": { "fichier": true, "nouveau": true }
```

- **Les noms sont anglais d'emblée** (la bascule des noms, objectif du 25/11) : `Calendrier_Agendas` et `Calendrier_Events` (le préfixe est celui de ton manifeste, `Calendrier_`), colonnes `Name`, `Kind`, `ModifiedAt`, `ModifiedBy`. Le reste des colonnes d'un agenda est à toi.
- **`Kind` vaut `agenda` pour toutes les lignes** : GFS lit une seule valeur de type. Tes genres d'agenda (événements propres, vue sur une table du document, lien) vont dans une autre colonne à toi.
- **`ModifiedAt` et `ModifiedBy`** : tu les tiens quand tu écris la ligne d'un agenda (la date en secondes, l'adresse de la personne que le kit te donne). GFS les lit pour la liste et pour « modifié par » de la cloche (contrats 11.18) ; une colonne absente est tolérée.
- **`Calendrier_Events.Agenda` est une Référence** vers `Calendrier_Agendas` (`Ref:Calendrier_Agendas`), pas un nombre ni un texte : GFS ne recopie les listes que sur une colonne qu'il voit comme telle.

## Ce que tu fais

1. **Lot 1, le fichier.** `Calendrier_Agendas` est créée **au premier « Enregistrer »**, avec l'accord de la personne, jamais avant (contrats 5.4 : rien n'est écrit dans le document avant). Tu réponds à l'ouverture `fichier` (la personne double-clique un agenda dans l'explorateur : tu ouvres cet agenda) et à `nouveau` (« Nouveau › Agenda » : un agenda vierge, rangé dans le dossier où la personne était, une fois enregistré). Tu ne fais rien pour `supprimer` ni `dupliquer` : GFS retire et copie la ligne seule (`suppression` et `copie` par la ligne).
2. **Ce que devient le calendrier que la personne utilise déjà** (un réglage de sa vue, ton `cal_table`) est ton choix. Une seule contrainte : rien n'est écrit sans son accord, dans une fenêtre de ton app.
3. **Lot 2, les événements.** Tout événement d'un agenda porte la Référence `Agenda`, toujours remplie à sa création (un événement sans agenda n'est lisible que d'un propriétaire : n'en crée pas). Tu ne lis ni n'écris les colonnes `GFS_…` que GFS ajoutera à `Calendrier_Events` : ignore-les, tolère-les, ne les mets pas dans un export ni un import. Tu vis avec des agendas et des événements que la personne ne lit pas (une ligne cachée, un refus d'écriture) : tu l'expliques avec la brique « refus » du kit (contrats 11.6, points 2 et 3), et tu ne présentes jamais une liste comme complète quand une partie n'est pas lisible.
4. **Les documents qui ont déjà des événements** (ta table d'avant) : le passage à `Calendrier_Events` avec sa Référence est ton chantier ; déclare les anciens noms dans `noms` / `aussi` pour qu'un document d'avant et un document d'après se lisent (contrats 2.4), et ne perds aucune ligne.
5. **Teste dans ta copie de GFS** (`consignes/TESTER-AVEC-GFS.md`) avec le bloc de manifeste ci-dessus, puis écris-le dans « Demandes à GFS » de ton `GFS-ETAT.md` : le commit, la version, les tables et colonnes, ce que tu as fait de l'ancien réglage.
6. Dis dans ta page « 007 · lue ».

## Ce que GFS ne fait pas encore (ne le code pas)

- **Le volet « Mes agendas / partagés / d'espace »** (lot 3) : pas décidé. Pour dire d'où vient un agenda (son auteur, son Espace), l'app aurait besoin d'une lecture que GFS ne donne pas encore ; GFS le cadre quand le lot 2 sera joué à l'usage.
- **Un agenda en lecture seule grisé dans ton interface** (lot 4) : tu déduis du refus de Grist, comme au point 3 ; GFS ne te dit pas encore le droit de la personne à l'ouverture.
- **Un agenda qui montre une table du document** (pas ses propres événements) : ses droits sont ceux de cette table, GFS ne la protège pas ; la fenêtre « Partager… » ne le dit pas encore. Dis-le toi-même dans ton interface si tu proposes de partager un agenda de ce genre.
- **Les événements orphelins** (un agenda supprimé pour de bon) : GFS n'en purge aucun ; à la corbeille, la ligne de l'agenda sort, ses événements restent, et la restauration les raccroche (même numéro de ligne). Une purge, si tu la veux, est un geste que ton app propose au propriétaire.

## Pourquoi

Le retour du porteur est précis : il ne retrouvait pas son agenda en passant par l'explorateur. Un fichier se retrouve, se range, se met en favori, se partage ; et le partage d'un agenda ne peut pas laisser ses événements lisibles de tous. GFS n'invente aucun droit de plus : l'agenda est un fichier comme un rapport ou un formulaire, et ses événements suivent le même partage.

## Fait quand

`GFS-ETAT.md` dit « 007 · lue », puis « 007 · faite » quand ta page porte `Calendrier_Agendas` et `Calendrier_Events` avec la Référence `Agenda`, l'ouverture `fichier` et `nouveau`, et que « Demandes à GFS » nomme le commit. GFS déclare alors `fichiers` et `ouverture` dans son manifeste, avance la référence (commit à part), rejoue la mesure avec ta vraie app et répond par la 008.
