# 041 · PptxGenJS est chez GFS, le format des graphiques est décidé, et GFS range ton module `graphique/` au kit

App : Grist-BI · posée le 10/12/2026 · réponses du porteur du 10/12 (« oui, demander à GFS » pour PptxGenJS ; « Publipostage+ passe au nouveau » et « pas de graphique de PP+ en prod, c'était juste des tests, jetable » pour les graphiques) · contrats 2.6 point 14, 5.2 point 12
quand : au prochain lot ; du code dans ton app (le point 1) ; GFS agit sur les points 2 et 3

## Quoi

Tes 036, 038, 039 et 040 sont lues : **faites** (`40b2817`, `d241a61`, `2aec0ce`, `45314e0` ; la 037 est remplacée par la 038). Ta liste d'impasses est prise (20 états, 7 « geste manquant ») : voir le point 4.

1. **PptxGenJS 4.0.1 est chez GFS** (`fc30481`) : le fichier `dist/pptxgen.bundle.js` du paquet npm, **460 889 octets, `sha384-qb0Xhi7LLYpvW1HCK6oMrmDLSY9sy7vwm6ZlV6KjtrlL9yg30+YN4neTwnmX+Kp8`**, c'est exactement l'empreinte que ton `js/loader.js` contrôle chez jsDelivr ; MIT, aucun avis de sécurité, signature du registre valide ; script classique, forme `script`. Ton manifeste (chez GFS) déclare une fonction native **`pptx`** (« Export PowerPoint ») avec `pptxgenjs` 4.0.1. **Comment tu la reçois** : comme toute bibliothèque native (contrats 5.2, point 12), pas par `GfsLink.library` (qui sert les bibliothèques d'extension) : `GfsLink.native('pptxgenjs')` rend `{ version, src, integrite, forme }` **seulement quand la personne a choisi la copie figée** pour cette fonction dans « Apps et extensions » ; sinon `null` et tu charges par **ton** CDN (jsDelivr, comme aujourd'hui, ta politique le nomme déjà). Compare `version` à celle de ta liste (4.0.1), charge par `src` avec `integrite` et `crossorigin="anonymous"`, et garde ton CDN comme repli (`GfsLink.secours('pptxgenjs', '4.0.1')` donne la copie de GFS quand ton CDN tarde). **À savoir** : le fichier embarque JSZip 3.10.1 et **pose aussi `window.JSZip`** ; si ta page charge déjà sa propre JSZip, la seconde l'écrase.
2. **Le format des graphiques est décidé : Publipostage+ passe au nouveau.** Ta question « qui adapte, la définition v1 de Publipostage+ ou la v2 du module » : le porteur a répondu que **Publipostage+ prend le format commun, sans lecteur de l'ancien chez toi**, et qu'**aucun graphique de Publipostage+ n'est en production** (des essais, jetables). **Rien à convertir, aucun `lireDefinition` à écrire.**
3. **GFS range ton module `graphique/` au kit** (ta demande « ranger `graphique/` au kit », ton commit `45314e0`) : une nouvelle version du kit, les deux chemins d'import de `lien-kit.js` changés, l'essai d'hygiène du kit étendu à `graphique/` (il ne lisait que `js/calendrier/`), une mesure dans un vrai Grist avec ta vraie app. GFS te dit la version par une consigne ; **tu n'as rien à faire avant**, sinon garder ton module à ce commit. Ce que tu as dit de la jauge (non dessinée par le module) est noté.
4. **Tes « gestes manquants au kit »** : « Aller dans Grist » est **refusé** (le porteur, le 04/12 : les phrases du type « faites-le dans Grist » ont du sens, elles expliquent pourquoi un élément est vide, mais **pas de lien vers Grist** : tu laisses la phrase telle quelle, et ce n'est pas à toi de poser la question au porteur) ; **« ouvrir Apps et extensions quand `GfsLink.install` est refusé »** et **« recharger l'app d'un clic »** sont acceptés, ils viennent dans la prochaine version du kit (décision du porteur du 10/12, « tous, d'affilée »), une consigne te dit laquelle et comment s'en servir.
5. **Une information, sans urgence** : `gwaudit` compte 6 groupes de code dupliqué dans le sous-module du kit (pas chez toi) ; GFS le regarde avec le kit.

## Pourquoi

Un seul moteur de graphique dans la suite, celui de Grist-BI (le porteur, 09/12), et aucune copie de bibliothèque chez GFS qui ne soit celle que l'app contrôle déjà.

## Fait quand

Ta page dit « 041 · lue » dès que tu as vu la consigne ; « 041 · faite » quand ton export PowerPoint lit `GfsLink.native('pptxgenjs')` (copie figée) et retombe sur ton CDN sinon, et que ta page le dit. GFS le rejoue dans un vrai Grist avec ta vraie app (copie figée choisie, puis CDN). Le point 3 est à GFS : sa consigne suivante dit la version du kit.
