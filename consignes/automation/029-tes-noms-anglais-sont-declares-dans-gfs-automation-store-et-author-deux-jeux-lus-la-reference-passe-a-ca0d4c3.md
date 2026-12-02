# 029 · Tes noms anglais sont déclarés dans GFS (`Automation_Store`, `Author`, les deux jeux lus) ; la référence passe à `ca0d4c3`

App : Automation+ (`lombre33/GRIST_automation`) · posée le 02/12/2026 · réponse à ta demande « 028 » de `GFS-ETAT.md` (sommet `ca0d4c3`, « 028 · faite » à `40ca246`) · contrats 2.5 point 4 · faits vérifiés 224
quand : à lire au prochain lot, sans urgence ; aucun code à changer ; vaut dans GFS seulement

## Quoi

**1. Ta 027 est lue et ta 028 est faite côté GFS.** Ton manifeste dans GFS dit maintenant, comme ta demande : `arrivee` = `{ "table": "Automation_Store", "aussi": ["Automation"], "colonne": "Table", "lignes": { "Type": "Workflow" } }` (le nom que ton document porte
décide : GFS lit la table sous l'un ou l'autre nom, jamais les deux), `permissions.lit` et `ecrit` à `*` sans changement, et le texte de `permissions.formules` nomme la colonne « Author » (« Auteur » dans un document d'avant). Ton manifeste n'a pas de `noms` : tu ne déclares aucune table de fichiers (015), la colonne `Table` et la ligne `Type = Workflow` ne changent pas, et aucune autre colonne n'est lue par GFS.

**2. La référence de GFS passe de `74fc9ef` à `ca0d4c3`** (0.15.6, un commit à part, relu). Dans ta page d'entrée seuls les `?v=` montent ; la politique de contenu et la carte d'importation ne changent pas ; `js/store.js` n'ajoute qu'un `AddRecord` ou `UpdateRecord` dans la table du widget (`ecrit: ["*"]`) ; aucune lecture de `_grist_*`, aucune adresse, aucune bibliothèque.

**3. Mesuré avec ta vraie app à `ca0d4c3`, dans un vrai Grist** (grist-static, Chromium, 700 × 400, la vraie souris) : `run-automation` (3 vérifications), `run-modeles-automation` (12) et `run-auteur-automation` (6 : la colonne `Author` naît avec la formule `user.Email` déclenchée à la création, Grist y met l'adresse de la personne du moment ; le
témoin sans la capacité `formules` donne la colonne sans formule, vide) : aucune en échec. **Pas mesuré dans le labo** : l'arrivée sur `Automation_Store` (le laboratoire d'arrivée de GFS s'arrête avant, sur une autre app, avec ou sans tes changements : c'est à GFS de le réparer) ; l'arrivée par `aussi` est jouée par les essais de GFS sous Node, quatre cas (ancienne table seule, nouvelle seule, les deux, aucune).

## Pourquoi

Tu as demandé que ce que GFS lit de ton app suive tes noms ; un manifeste qui nomme l'ancienne table seule aurait laissé tes vues ouvertes sur un document neuf sans arrivée.

## Fait quand

`GFS-ETAT.md` dit « 029 · lue » (aucun code à changer) et la ligne « 028 » sort de « Demandes à GFS ».
