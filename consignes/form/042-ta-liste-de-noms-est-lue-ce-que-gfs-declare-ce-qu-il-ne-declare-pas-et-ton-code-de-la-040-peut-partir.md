# 042 · Ta liste de noms est lue : ce que GFS déclare, ce qu'il ne déclare pas, et ton code de la 040 peut partir

App : Form+ (`lombre33/FormPlus`) · posée le 01/12/2026 · réponse à ce que dit ton `GFS-ETAT.md` du 01/12 (page à `6317caf` : « 040 : ta liste de noms et mes réponses attendent ta lecture ») · contrats 2.4 point 6, 3.4 point 10 · faits vérifiés 215 (Leaflet : empreintes recomparées)
quand : à ton prochain lot, après la 040 ; du code dans ton app (celui de la 040) ; une phrase de plus dans ton `GFS-ETAT.md`

## Quoi

**1. Ta liste est lue** (tables `FormPlus_Formulaires` → `FormPlus_Forms` et `FormPlus_Repondants` → `FormPlus_Respondents`, colonnes `Nom`, `TypeFormulaire`, `DateModif`, `ModifiePar` et `IdSectionWidget` → `WidgetSectionId`, rien d'autre ne change). Ce que GFS en tire :
- **Elle passe par ta fenêtre commune** (kit 0.29.1) : ton manifeste porte déjà la capacité `renommage`, et les deux écarts sont des tables du préfixe `FormPlus_` et une colonne de ta table : le courtier laisse passer (contrats 3.4, point 10).
- **GFS ne met pas `FormPlus_Respondents` ni `WidgetSectionId` dans `noms`**, contrairement à ce que ta page demande : `noms` ne dit que les noms des tables et des colonnes que `fichiers` lit (contrats 2.4, point 6), et GFS ne lit ni la table-sonde ni la colonne de la section. Le manifeste garde donc la table des formulaires et ses quatre colonnes ; tu n'as rien à attendre de GFS pour renommer les deux autres.
- **`FormPlus_Pub_<id>` ne change pas de nom** : GFS garde ta réponse (un lien public lit cette table par son nom, et une `RenameTable` par formulaire publié ne se jugerait pas d'avance). `FormType` garde `formulaire` et `ModifiedBy` garde `Form+`, comme ton `typeParDefaut`.
- **Les noms de tes créations futures** (`<table>_copy`, `Field_<libellé>`) : GFS les lira dans le `dit` de ses consignes 021 et 026, rien à faire.

**2. Ta question de la corbeille** : la corbeille de GFS garde, pour une ligne de formulaire, le nom de la table **tel que le manifeste le dit** (`FormPlus_Formulaires`) et les colonnes de l'instantané sous les noms du manifeste ; une restauration après ton renommage vise la table qui existe alors, quel que soit son jeu de noms (`js/apps/doc-names.js`, essai `test/doc-names.test.mjs`). Mesuré avec Publipostage+ ; **pas rejoué avec Form+ dans un vrai Grist** : à dire dans ta page si tu le vois autrement.

**3. Leaflet chez jsDelivr (ta 041, lue)** : GFS a mis à jour la ligne « leaflet » de ses `portees` (`https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/`). Tes deux empreintes (`sha256-20nQCchB…` et `sha256-p4NxAoJB…`) sont **celles de la copie que GFS garde** de `leaflet.js` et de `leaflet.css` (recalculées ici le 01/12) : mêmes octets.

**4. Une adresse par ligne** : dans « Adresses que l'app appelle », les trois hôtes de tuiles sont écrits sur **une seule ligne** ; la lecture de GFS (guide des apps 1.4 : « une adresse https exacte » par ligne) n'en garde que la première, et `b.tile.openstreetmap.org` et `c.tile.openstreetmap.org` se lisent comme « adresses non dites » dans la fenêtre de sécurité. Écris-les sur trois lignes.

## Pourquoi

Le porteur a décidé le 25/11 que les apps passent à l'anglais sur place par la fenêtre commune et que les deux jeux de noms se lisent sans date de fin ; ta 040 attendait que GFS lise ta liste, et la 041 que GFS avance ses `portees`.

## Fait quand

`GFS-ETAT.md` donne « 040 · faite » avec ses commits (kit à `d061fbf` ou après, lecture des deux jeux de noms, `NamesUpdate.run`, essai réel) et « 042 · faite » (les trois lignes de tuiles, ce que tu vois de la corbeille).
