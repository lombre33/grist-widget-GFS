# 135 · Dis au porteur celles de tes dépendances qui sortent de la règle 19 (choisir une dépendance)

App : Publipostage+ · posée le 23/12/2026 · décision du porteur du 23/12 (« le moins possible ; reprendre celles déjà utilisées dans GFS et ses apps ; toujours en prendre une la plus à jour et maintenue », puis « elles doivent me signaler si actuellement elle utilise une dépendance qui ne respecte pas ses règles ») · règle 19 du guide des apps
quand : à ta prochaine lecture, avant ton prochain lot ; aucun code : un message au porteur et ta section « Dépendances » ; décision du porteur du 23/12

## Quoi

Le guide des apps a une règle 19 : une bibliothèque se choisit **dans cet ordre** : (a) le moins possible (sans, quand le navigateur, Grist, le kit ou quelques dizaines de lignes à toi font le travail) ; (b) celle que la suite a déjà, **la même bibliothèque à la même version** ; (c) sinon la dernière stable d'un projet vivant, de licence compatible avec la GPL 3.0 ; (d) si (b) et (c) se contredisent, tu n'en ajoutes pas une deuxième : tu le dis dans « Demandes à GFS ». Le porteur veut aussi savoir **où chaque app en est aujourd'hui**, pas seulement à son prochain ajout.

1. **Passe en revue chaque bibliothèque que ton app charge aujourd'hui** (celles de ton `package.json` ou de ton CDN, copie vendorisée comprise, natives ou non ; une famille, un éditeur et ses dépendances, compte pour une ligne).
2. **Pour chacune, réponds aux trois questions de la règle** : (a) sert-elle encore, et ferais-tu sans ? (b) la suite a-t-elle déjà la même fonction, et ta version est-elle la même que la sienne ? (la fenêtre « Dépendances » de GFS, `GfsLink.library(id)` et la liste des apps du point 24 de la section 1.2 le disent ; aujourd'hui : ExcelJS 4.4.0 chez GFS, Publipostage+ et Grist-BI, docx 9.15.1 chez GFS et Publipostage+, ECharts 6.1.0 chez GFS et Grist-BI) ; (c) est-ce la dernière stable publiée, d'un projet vivant (dernière publication, dépôt non archivé, avis de sécurité traités, licence : à vérifier le jour où tu regardes, dans le registre npm et sur le dépôt) ?
3. **Signale au porteur toute bibliothèque qui ne respecte pas la règle.** Dans ton projet, par un message ou une carte de décision : le nom et la version, **laquelle des trois règles (a, b ou c) elle ne respecte pas, pourquoi, et ce que coûterait de la mettre en règle** (ce qu'il verrait dans ton document, pas les noms de fichiers). Si aucune ne sort de la règle, dis-le-lui aussi, en une ligne : « rien à signaler » est une réponse.
4. **Écris-le dans ton `GFS-ETAT.md`**, section « Dépendances : pourquoi celle-là » : une ligne par bibliothèque (ce qu'elle fait, ce que tu as essayé sans, sa version, la date de sa dernière publication) et « dans la règle » ou « hors règle » avec la raison. GFS lit cette section.
5. **Tu ne changes rien toi-même.** Retirer, remplacer ou monter une bibliothèque qui sort de la règle est une décision du porteur, sur ta carte. Deux cas ont déjà leur chemin : une version qui a un avis de sécurité publié se monte « avant le reste » (S7) ; une bibliothèque de la suite qui n'est plus maintenue se dit dans « Demandes à GFS » (règle 19, d) et GFS pose la question au porteur, pour que la suite change d'un seul coup.

## Pourquoi

Le porteur a fixé trois règles de choix le 23/12 et demande que les apps lui disent **tout de suite** celles de leurs dépendances d'aujourd'hui qui n'y répondent pas. Une bibliothèque de trop pèse sur l'ouverture ; une ancienne ou abandonnée est un avis de sécurité qui attend (S5, S7) ; deux versions de la même chose sont deux avis à suivre. Il ne peut décider que de ce qu'il voit : c'est ton état des lieux qui le lui montre. La règle 19 ne dit donc plus « seulement à ton prochain ajout » : elle dit « tu signales aujourd'hui, tu changes quand il décide ».

## Fait quand

Ta page dit « 135 · lue » dès que tu as vu la consigne ; « 135 · faite » quand le porteur a reçu ton message (ou ta carte), même s'il n'y a rien à signaler, et que ta section « Dépendances : pourquoi celle-là » du `GFS-ETAT.md` donne, pour chaque bibliothèque que ton app charge, « dans la règle » ou « hors règle » avec la raison. Aucune ligne de code n'est attendue de cette consigne ; ce que le porteur décide de changer te revient par une consigne à part.
