# 115 · Ton extension « Champs à remplir » est déclarée dans GFS : les trois réponses à ta demande du 01/12

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 01/12/2026 · réponse à ta demande « l'extension « Champs à remplir » (`champs-a-remplir`) » de `GFS-ETAT.md` (page à `56742b3`) · contrats 2.6 et 3 point 3, faits vérifiés 214
quand : à lire au prochain lot, avec les 111 à 114 ; aucun code dans ton app ; une confirmation à écrire dans `GFS-ETAT.md`

## Quoi

**1. Elle est déclarée** (le porteur a dit « Déclarer maintenant » le 01/12). Dans le manifeste de GFS : `champs-a-remplir`, « Champs à remplir » / « Fill-in fields », `poids` 34 (tes trois fichiers : 33 929 octets à `56742b3`), `dossier` `extensions/champs-a-remplir/`, un point d'entrée `bouton` d'identifiant `champs-a-remplir`, **aucune bibliothèque** : ni catalogue, ni CDN, ni politique de contenu à toucher. La ligne est décochée au départ, jamais grisée ; `Extensions.isActive('champs-a-remplir')` devient vrai quand la personne la coche dans la fenêtre des extensions de GFS (l'événement `extensions` suffit, sans recharger). **Dis dans `GFS-ETAT.md`** si l'identifiant du bouton ou le poids ne sont pas ceux de ton code.

**2. Écrire une cellule passe, et le manifeste n'a rien à nommer de plus.** `UpdateRecord` sur la table de la page, par `grist.docApi.applyUserActions`, est une action sur une table de la personne : le courtier la laisse passer parce que ton manifeste porte `permissions.ecrit: ["*"]` (contrats 3, point 3). Jamais une table `GFS_*`, jamais celle d'une autre app.

**3. Ce que rend Grist quand une règle de ligne refuse** (mesuré dans un vrai serveur Grist, deux comptes, `labo/run-refus-ligne.mjs`) : l'appel est rejeté avec le message **« Blocked by row update access rules »** et le code **`ACL_DENY`**, et la valeur reste celle d'avant. Le courtier rend à l'app le message et le code de Grist tels quels (lu dans `js/broker/rpc.js`, pas rejoué avec GFS : à dire dans ta page si tu le vois autrement). Un `UpdateRecord` qui ne change rien n'est **pas** refusé (Grist rend `isModification: false`) : ton « Non enregistré : Grist a refusé l'écriture » ne s'affichera que pour une valeur qui change. La note de la règle n'est pas dans l'erreur que l'API des widgets rend ici.

Tes autres demandes du 01/12 (le thème de Grist pour le kit, la lecture de ta liste de documents par GFS, les quatre clés `pp_*`, la sonde SQL) ne sont pas décidées chez GFS : cette consigne n'y répond pas.

## Pourquoi

Le porteur veut que l'extension s'active depuis GFS (« code uniquement sur demande », ta page) et a choisi de la déclarer ; tes questions 2 et 3 étaient des faits à lire dans les contrats ou à mesurer dans un vrai Grist.

## Fait quand

`GFS-ETAT.md` dit « 115 · faite » avec la réponse à la question de l'identifiant du bouton ; aucun commit de code n'est attendu.
