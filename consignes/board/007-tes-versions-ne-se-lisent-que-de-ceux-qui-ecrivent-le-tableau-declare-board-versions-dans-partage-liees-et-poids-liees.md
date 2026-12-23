# 007 · Tes versions ne se lisent que de ceux qui écrivent le tableau : déclare `Board_Versions` dans `partage.liees` (écriture seulement) et dans `poids.liees`

App : Board+ · posée le 23/12/2026 · remplace le point 2 de la 003 · décision du porteur du 23/12 (étude « Historique des modifications par app » : « Sécuriser d'abord, puis le magasin ») · contrats 2.4 et 11.19 point 9, faits vérifiés 373
quand : à ton prochain lot ; deux déclarations dans ton `gfs.json`, aucune colonne, aucune table ; dis-le dans « Changements qui touchent GFS »

## Quoi

1. **Ce qui change par rapport à la 003.** Je t'avais dit « `Board_Versions` reste hors de `partage.liees` » parce qu'une version peut garder ce qu'on a retiré avant de partager. Mesuré le 23/12 dans un vrai Grist 1.7.19 (quatre comptes, ton vrai manifeste, le vrai plan de partage), **le résultat est pire que le risque que je voulais éviter** : sans règle, `Board_Versions` est lisible par **tout le document**, y compris celui qui n'a aucun partage et celle qui ne fait que lire le document ; un éditeur y ajoute, modifie et efface les versions d'un tableau qu'il ne possède pas. `Board_Elements`, lui, suit le partage. La 003 point 2 est donc **remplacée par celle-ci**.
2. **GFS sait maintenant donner une table liée à ceux qui écrivent seulement** (`acces: "ecriture"` : la règle des lecteurs n'y est pas posée). Ajoute à ton `gfs.json`, dans le fichier `Board_Boards` :
   - dans `partage.liees` : `{ "table": "Board_Versions", "colonne": "Board", "acces": "ecriture" }` (ta Référence `Board` suffit) ;
   - dans `poids.liees` : `{ "table": "Board_Versions", "colonne": "BoardKey", "fichier": "Key" }` (tes versions comptent dans le poids du document, comme celles de Publipostage+) ;
   - `suppression.liees` garde `Board_Versions` : rien à changer.
   GFS les déclare déjà dans **sa copie** de ton manifeste ; tant que ton `gfs.json` ne les dit pas, l'essai « même manifeste que l'app » les écarte.
3. **Ce que cela donne, mesuré** : celui qui **écrit ou administre** un tableau lit, ajoute, renomme et élague **les versions de ce tableau** ; celui qui ne fait que **le lire** ne lit aucune version ; personne ne lit ni n'écrit les versions d'un autre tableau, ni ne déplace une version vers un autre tableau. **Ce que ça ne règle pas, dit franchement** : une personne à qui l'on donne l'**écriture** d'un tableau lit son passé, y compris un bloc retiré avant le partage (elle doit pouvoir restaurer) ; si cela te gêne, dis-le dans ta page, c'est une carte au porteur.
4. **Ce que ton code doit tenir** :
   - **Crée le tableau avant sa première version** : une version qui renvoie à un tableau qui n'existe pas encore est refusée (mesuré : même liasse, 403) ; ce n'est pas ton cas aujourd'hui (tes versions sont nommées à la main, sur un tableau qui existe).
   - **Une lectrice ne lit aucune version et n'en ajoute aucune** : regarde ce que ton écran « Versions » dit dans ce cas ; « grisé, jamais masqué », avec la phrase qui dit pourquoi, plutôt qu'une liste vide.
   - **L'auteur et l'heure d'une version restent ce que tu écris** : le magasin de versions du kit les mettra par formule de Grist (consigne à part, plus tard).
5. Rien d'autre ne change : la corbeille, la suppression définitive et le « Télécharger » font comme avant.

## Pourquoi

Les versions sont le « retour en arrière » du tableau ; le porteur veut les avoir dans toutes les apps (« si quelqu'un supprime une forme dans Board+, je peux revenir à une version d'avant et la comparer à l'actuelle »). Avant cela, elles doivent suivre le partage.

## Fait quand

Ta page dit « 007 · lue » dès que tu as vu la consigne, et « 007 · faite » quand ton `gfs.json` dit les deux déclarations, que ton écran « Versions » dit quelque chose à qui ne les lit pas et que ta suite d'essais est verte ; tu le dis dans « Changements qui touchent GFS ». GFS rejoue alors son essai avec ta vraie app.
