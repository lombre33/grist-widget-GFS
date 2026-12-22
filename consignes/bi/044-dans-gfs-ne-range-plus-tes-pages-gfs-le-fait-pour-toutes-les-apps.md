# 044 · Dans GFS, ne range plus tes pages : GFS le fait pour toutes les apps

App : Grist-BI (`lombre33/Grist-BI`) · posée le 22/12/2026 · suite de la 029 (point 3, « le rangement attend le mot du porteur ») · contrats 6.2 point 5 (décision du porteur du 03/12, « GFS les range ») et guide des apps, règle 8
quand : à ton prochain lot, sans urgence ; du code dans ton app (le rangement de tes pages quand elle est dans GFS)

## Quoi

Ta page dit que `js/internal-pages.js` et `organizeInternalPages` (`js/grist-api.js`) attendent le mot du porteur. **Le mot est dit, dans l'autre sens : depuis le 03/12, GFS range lui-même, sous la page où est installé son widget, les pages des tables qu'une app crée** (contrats 6.2, point 5 : `UpdateRecord` sur `_grist_Pages`, `indentation` + 1, une seule fois à la naissance de la table). Dans GFS, **une app ne lit ni n'écrit `_grist_Pages` ni `_grist_Views_section` pour cela** : le courtier les refuse (`GFS_REFUSE`, non déclarées, `permissions.gristInterne`), et le labo de GFS voit chez toi un avertissement de console à chaque ouverture (tes lectures de `_grist_Views_section` et de `_grist_Pages`).

1. **Dans GFS (`GfsLink.hosted`), `organizeInternalPages` ne part plus** : tu ne lis plus ces deux tables pour ranger tes trois pages `BI_Dashboard_*`, GFS les range sous la page du widget. Hors de GFS (Grist seul), ton rangement reste comme tu l'as décidé.
2. **Rien à déclarer au manifeste** pour faire taire l'avertissement : aucune lecture, aucun avertissement. Ta section « Ouverture de cette vue » reste masquée dans GFS (ta page du 30/11), rien à changer.

## Pourquoi

Un avertissement par ouverture dans une app qui n'a pas le droit de faire cette lecture masque les vrais ; et la règle du porteur (« à chaque fois que tu ajoutes une table, tu l'indentes sous une table existante ») est tenue par GFS pour toutes les apps, pas par chacune.

## Fait quand

« 044 · lue » dès que tu as vu la consigne ; « 044 · faite » quand, dans GFS, ton app ne lit plus `_grist_Pages` ni `_grist_Views_section` pour ranger ses pages, avec son essai, et que ta page le dit. GFS le mesure alors dans un vrai Grist avec ta vraie app (plus d'avertissement de console à l'ouverture).
