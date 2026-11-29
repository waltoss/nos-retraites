# Scripts : des sources publiées aux chiffres du site

Tout chiffre du simulateur vient d'une source publique et se régénère avec les scripts de ce
dossier. Les recoupements et les backtests aussi : n'importe qui peut les rejouer et lire, ligne
par ligne, ce que le modèle donne face à ce qui est publié.

```
sources publiées (Insee, Drees, COR, Cnav, Agirc-Arrco, Légifrance…)
   │  sources/     télécharge dans data/raw (non versionné) et extrait
   ▼
data/baremes, data/references            chaque valeur avec source, url, date
   │  build/       dérive
   ▼
packages/engine/src/**/*.data.json       ce que lit le moteur
apps/web/src/*.json                      ce que le site affiche sans calculer
   │  calibrate/   règle les hypothèses libres
   │  validate/    confronte le modèle à ce qui est publié
   ▼
écarts face aux statistiques publiées    affichés sur la page Modèle, bornés dans packages/engine/test
```

Tout se lance depuis la racine du dépôt, avec [Bun](https://bun.sh) :

```sh
bun run data             # liste les étapes et leurs scripts
bun run data build       # reconstruit toutes les données du moteur, dans l'ordre
bun run data validate    # rejoue toute la validation
bun scripts/build/vie.ts # ou un script seul
```

`scripts/run.ts` ne sait qu'une chose : l'ordre, chaque script lisant ce que les précédents ont écrit.

Un script de `build/` relancé sans changement de ses entrées réécrit ses sorties à l'identique :
`git status` doit rester vide. L'en-tête de chaque script donne ses choix de méthode, ses
entrées, ses sorties et quand le relancer.

## Construire les données du moteur

| Script | Ce qu'il écrit | À partir de |
| --- | --- | --- |
| `build/baremes.ts` | barème du privé par année et par génération (`baremes/france.data.json`) | `data/baremes` (Cnav, Agirc-Arrco), hypothèses du COR |
| `build/historique.ts` | séries historiques du générateur et des barèmes (taux moyens, salaire moyen, temps partiel, minimum contributif…) | références historiques, barème déjà dérivé |
| `build/fonction-publique.ts` | barème des régimes de fonctionnaires | `fonction-publique.json` |
| `build/independants.ts` | barème des artisans et commerçants, deux hypothèses du générateur | `data/baremes/independants.json`, `independants.json` |
| `build/population-publique.ts` | part de chaque génération dans chaque régime de fonctionnaires | `fonction-publique.json`, pyramides de l'Insee |
| `build/population.ts` | poids de la population simulée, pyramides projetées, `recoupement.json` | `population.json`, `projections.json` |
| `build/mortalite.ts` | survie relative selon la pension, pour les poids | `mortalite.json` |
| `build/vie.ts` | lois de mortalité et de perte d'autonomie, pour les vies | `mortalite-projetee.json`, `mortalite-par-age.json`, `autonomie.json` |
| `build/systeme.ts` | cadrage du système entier sur le COR, postes de ressources | `projections.json` |
| `build/reserves.ts` | réserve de l'Agirc-Arrco, patrimoine net du système | `reserves.json` |
| `build/politiques.ts` | fourchettes des politiques familiales (`politiques.json`) | `elasticites.json`, `recoupements.json` |
| `build/accueil.ts` | chiffres figés de la loi actuelle et de chaque scénario type (`accueil.json`) | le moteur lui-même, par le worker du site |

`build/accueil.ts --verifie` échoue si `accueil.json` n'est plus à jour : à lancer après tout
changement du moteur, des barèmes, de la population ou des scénarios.

## Régler et valider

| Script | Ce qu'il confronte | Écrit |
| --- | --- | --- |
| `calibrate/calage.ts` | carrières générées face à la génération 1953 (Drees) ; `--ajuste` cherche, `--ecrit` enregistre | `hypotheses.data.json`, `calage.json` |
| `validate/backtest.ts` | la loi de chaque génération face à l'observé de 2010 à 2024 ; rien n'y est réglé | `backtest.json` |
| `validate/decompose-backtest.ts` | les écarts du backtest, par composante et par génération | rien |
| `validate/backtest-public.ts` | fonctionnaires face aux statistiques de l'État et de la CNRACL | rien |
| `validate/backtest-independants.ts` | artisans et commerçants face à la Drees | rien |
| `validate/backtest-salaries-agricoles.ts` | salariés agricoles face à la Drees et à la MSA | rien |
| `validate/projection.ts` | projection de la loi actuelle face au COR | `recoupement-projection.json`, `recoupement-demographie.json` |
| `validate/departs.ts` | départs simulés par année : âge, motifs, décote et surcote | rien |
| `validate/vies.ts` | âges de décès et de perte d'autonomie face à l'Insee et à la Drees | rien |
| `validate/drees.ts` | photographie du scénario de référence | rien |

Les trois backtests par régime acceptent des options (`--part-f`, `--duree`…) pour essayer
d'autres hypothèses sans les écrire : elles se règlent à la main, puis se recopient dans le
fichier d'hypothèses.

## Après un calage

L'ordre compte : chaque étape lit ce que la précédente a écrit.

```sh
bun scripts/calibrate/calage.ts --ajuste --ecrit
bun scripts/build/population-publique.ts
bun scripts/build/population.ts
bun scripts/build/systeme.ts
bun scripts/validate/projection.ts
bun scripts/validate/backtest.ts
bun scripts/build/accueil.ts
bun test packages --update-snapshots   # seulement si le changement des résultats est voulu
```

## Lire une source

`data/raw/` n'est pas versionné : on y range les fichiers téléchargés, un dossier par source.
Trois références se régénèrent entièrement par script, à l'octet près, depuis ces fichiers
(l'en-tête de chaque script dit quoi télécharger) :

| Script | Référence produite | Source |
| --- | --- | --- |
| `sources/mortalite-projetee.ts` | `mortalite-projetee.json` | Insee, projections de population 2026 |
| `sources/mortalite-par-age.ts` | `mortalite-par-age.json` | Insee, tables de mortalité par niveau de vie |
| `sources/autonomie.ts` | `autonomie.json` | Drees, Études et Résultats n° 1327 |

Les autres références ont été lues dans leur source (PDF convertis en texte, classeurs, pages
web) sans que les scripts d'extraction soient conservés : `historique.json` et
`fonction-publique.json` le signalent. Chaque valeur y porte sa source, son adresse, sa date et
souvent sa page, ce qui permet de la vérifier une à une, pas de la régénérer d'un coup. Toute
nouvelle lecture par script range le sien dans `sources/`.

## Code partagé

- `lib/sortie.ts` : écrire un JSON dérivé dans le format du dépôt, lire un JSON sourcé, options
  de la ligne de commande, ligne « modèle face à l'observé ».
- `lib/references.ts` : indice des prix du COR et pyramides des âges de l'Insee, lus de la même
  façon par les backtests.

`bun run verify` contrôle aussi les scripts (types et lint).
