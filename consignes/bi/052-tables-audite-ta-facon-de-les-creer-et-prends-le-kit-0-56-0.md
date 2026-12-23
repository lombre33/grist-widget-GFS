# 052 · Tables : audite ta façon de les créer (règle 20 du guide) et prends le kit 0.56.0

App : Grist-BI · posée le 23/12/2026 · décision du porteur du 23/12 : un audit de la gestion des tables de chaque app, des ajouts clairs au kit, puis un audit individuel de chaque app par une consigne, pour qu'elle prenne en compte le nouveau cadrage
quand : à ton prochain lot, **audit d'abord**, sans urgence ; du code dans ton app seulement après l'audit (ce qui contredit la règle 4) ; décision du porteur du 23/12

## Quoi

1. **Avance ton `kit/` à 0.56.0.** Ta référence est à 0.50.0 à la dernière lecture ; le `CHANGELOG.md` du kit dit, version par version, ce qui change pour toi. Pour la version du kit seulement, cette consigne remplace celle du 0.55.0 (0.55.0 : la liste de tables d'une fenêtre, le bouton de suppression en danger, la liste des adresses) : le reste de celle-là tient.
2. **Lis la règle 20 du guide des apps** et la section « Créer les tables d'une app » du README du kit : `Tables.create({ api, wanted, hosted, ask, only, ownSection })` et ses pièces (`plan`, `actions`, `settle`, `parentView`, `nestAction`). Le module n'a aucun texte : tes mots, ta fenêtre (`Dialogs.confirm({ tables })`) et tes rôles restent à toi.
3. **Fais ton audit, sans rien changer au passage.** Ajoute à ton `GFS-ETAT.md` une section **« Tables : mon audit »** : pour chaque table de ton app (nom, rôle, où et quand elle naît), et pour chacun des points (a) à (g) de la règle 20, ce que ton app fait (le fichier), ce qui manque et pourquoi ; « rien à signaler » compris. Dis ton commit.
4. **Ce que l'audit de GFS a vu chez toi** (lu dans ton dépôt à `bfe6259` le 23/12, rien rejoué dans un vrai Grist ; corrige-moi si le code a changé) :
   - **`BI_Dashboard_Comments` et `BI_Dashboard_UserProbe` naissent à l'ouverture, sans accord** (`loadOrCreateComments` au démarrage de `main.js`, `getCurrentUserEmail` puis `ensureUserProbeTableExists`) : c'est l'écart que ton `GFS-ETAT.md` note depuis ta consigne 001 ; la 033 n'a déplacé que la table des rapports. À corriger : les commentaires au premier commentaire, la sonde d'identité au premier geste qui a besoin de l'adresse de la personne, et dans GFS pas de sonde du tout (l'identité vient de GFS : si tu ne la demandes pas, demande-la dans « Demandes à GFS ») ;
   - `actualAddTableId` compare l'identifiant rendu et laisse l'orphelin exprès (« jamais `RemoveTable` ») : `Tables.settle` ne retire que la table que CE lot vient de créer, nommée comme la tienne suivie de chiffres ; si tu veux garder ta règle, dis pourquoi dans l'audit ;
   - ton `js/internal-pages.js` lit et écrit `_grist_Pages` même dans GFS, que le courtier refuse (un avertissement par ouverture) : c'est ta consigne 044, déjà posée ;
   - les tables que tes imports de CSV créent portent le nom que la personne donne (exception du 03/11) : dis comment tu t'assures du nom que Grist rend, le kit n'en fait pas son affaire.
5. **Ensuite**, dans ton prochain lot : ce qui contredit la règle 4 (écrite avant) se corrige ; pour le reste, reprends `Tables` à la place de ton code quand tu touches à la création, et retire le code qu'il remplace (jamais deux façons dans ton dépôt). Une table que ton app ne peut pas faire naître par le kit (le fichier de la personne la nomme) : dis laquelle et pourquoi.
6. Ce qui ne se règle pas dans ton dépôt (une déclaration à GFS, un manque du kit, un cas que le module ne couvre pas) : écris-le dans « Demandes à GFS » de ton `GFS-ETAT.md`.
7. Dis ta version du kit dans « Changements qui touchent GFS ».

## Pourquoi

L'audit des tables du 23/12 a lu les sept apps : une seule faute nette à la règle 4 (Grist-BI), mais cinq façons de demander l'accord, un nom rendu par Grist lu par quatre apps sur sept et jamais un double retiré, quatre codes qui rangent une page. Le kit ne disait rien de la création d'une table ; il le dit et le fait maintenant (0.56.0). Le porteur veut que chaque app audite la sienne avant de changer quoi que ce soit, puis prenne le cadrage.

## Fait quand

Ta référence au kit dit 0.56.0, ton `GFS-ETAT.md` a sa section « Tables : mon audit » (chaque table, chaque point de (a) à (g)), les écarts à la règle 4 sont corrigés ou dits, le code que `Tables` remplace est retiré (ou la raison de le garder est dite), et ta page dit « 052 · faite ».
