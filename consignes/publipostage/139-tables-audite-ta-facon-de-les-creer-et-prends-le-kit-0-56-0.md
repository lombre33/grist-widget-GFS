# 139 · Tables : audite ta façon de les créer (règle 20 du guide) et prends le kit 0.56.0

App : Publipostage+ · posée le 23/12/2026 · décision du porteur du 23/12 : un audit de la gestion des tables de chaque app, des ajouts clairs au kit, puis un audit individuel de chaque app par une consigne, pour qu'elle prenne en compte le nouveau cadrage
quand : à ton prochain lot, **audit d'abord**, sans urgence ; du code dans ton app seulement après l'audit (ce qui contredit la règle 4) ; décision du porteur du 23/12

## Quoi

1. **Avance ton `kit/` à 0.56.0.** Ta référence est à 0.50.0 à la dernière lecture ; le `CHANGELOG.md` du kit dit, version par version, ce qui change pour toi. Pour la version du kit seulement, cette consigne remplace celle du 0.55.0 (0.55.0 : la liste de tables d'une fenêtre, le bouton de suppression en danger, la liste des adresses) : le reste de celle-là tient.
2. **Lis la règle 20 du guide des apps** et la section « Créer les tables d'une app » du README du kit : `Tables.create({ api, wanted, hosted, ask, only, ownSection })` et ses pièces (`plan`, `actions`, `settle`, `parentView`, `nestAction`). Le module n'a aucun texte : tes mots, ta fenêtre (`Dialogs.confirm({ tables })`) et tes rôles restent à toi.
3. **Fais ton audit, sans rien changer au passage.** Ajoute à ton `GFS-ETAT.md` une section **« Tables : mon audit »** : pour chaque table de ton app (nom, rôle, où et quand elle naît), et pour chacun des points (a) à (g) de la règle 20, ce que ton app fait (le fichier), ce qui manque et pourquoi ; « rien à signaler » compris. Dis ton commit.
4. **Ce que l'audit de GFS a vu chez toi** (lu dans ton dépôt à `d7d4b01` le 23/12, rien rejoué dans un vrai Grist ; corrige-moi si le code a changé) :
   - ta fenêtre d'accord (`js/table-consent.js`) est une seule fenêtre pour toutes tes tables et ne donne que le préfixe `Publipostage_` : passe par la liste du kit (`Dialogs.confirm({ tables })`, les neuf noms et leurs rôles, déjà écrits dans `tables.roles` de GFS) ;
   - `addTableIfMissing` (`js/grist-api.js`) relit la liste des tables avant d'écrire mais ne lit pas le nom que Grist rend pour l'`AddTable` : un double « Nom2 » ne serait pas retiré (`Tables.settle`) ;
   - ton `js/page-tree.js` range les pages jusque dans GFS (ton manifeste déclare des écritures dans `_grist_Pages`) alors que GFS les range pour toutes les apps (règle 4, contrats 6.2 point 5) : d'après ton code, il double le travail de GFS, ce qui n'est pas mesuré ; et il range les pages sous celle des modèles, repliée par défaut, quand la règle dit sous la page du widget : dis dans l'audit si c'est voulu, GFS tranchera ;
   - tes versions ont leur consigne (137) ; ce qui se déclare pour elles se déclare de la même façon pour toute table liée à un fichier (règle 20, point f).
5. **Ensuite**, dans ton prochain lot : ce qui contredit la règle 4 (écrite avant) se corrige ; pour le reste, reprends `Tables` à la place de ton code quand tu touches à la création, et retire le code qu'il remplace (jamais deux façons dans ton dépôt). Une table que ton app ne peut pas faire naître par le kit (le fichier de la personne la nomme) : dis laquelle et pourquoi.
6. Ce qui ne se règle pas dans ton dépôt (une déclaration à GFS, un manque du kit, un cas que le module ne couvre pas) : écris-le dans « Demandes à GFS » de ton `GFS-ETAT.md`.
7. Dis ta version du kit dans « Changements qui touchent GFS ».

## Pourquoi

L'audit des tables du 23/12 a lu les sept apps : une seule faute nette à la règle 4 (Grist-BI), mais cinq façons de demander l'accord, un nom rendu par Grist lu par quatre apps sur sept et jamais un double retiré, quatre codes qui rangent une page. Le kit ne disait rien de la création d'une table ; il le dit et le fait maintenant (0.56.0). Le porteur veut que chaque app audite la sienne avant de changer quoi que ce soit, puis prenne le cadrage.

## Fait quand

Ta référence au kit dit 0.56.0, ton `GFS-ETAT.md` a sa section « Tables : mon audit » (chaque table, chaque point de (a) à (g)), les écarts à la règle 4 sont corrigés ou dits, le code que `Tables` remplace est retiré (ou la raison de le garder est dite), et ta page dit « 139 · faite ».
