# @nos-retraites/engine

Le moteur de [nos-retraites.app](https://nos-retraites.app) : une microsimulation du système de retraite français, en fonctions pures, qui tourne à l'identique dans un navigateur, un script Bun ou un Worker.

```ts
import { BAREMES_FRANCE, carriereType, computePension } from "@nos-retraites/engine";

// Né en 1970, salarié du privé de 22 à 67 ans, payé au plafond de la Sécurité sociale.
const carriere = carriereType(1970, 22, 67, 1, BAREMES_FRANCE);
const pension = computePension(carriere, BAREMES_FRANCE);

pension.liquidation.age / 4; // 65 : l'âge est stocké en trimestres
pension.mensuelleBrute; // 2 791 € par mois, en euros de 2026
pension.parRegime; // { cnav: …, agircArrco: … }
```

## Ce que le moteur garantit

- **Fonctions pures.** Aucun état global, aucun accès au réseau ni au DOM. Les données (barèmes, pyramides, hypothèses) sont des JSON versionnés, importés.
- **Reproductible.** Tout aléa vient d'une graine : la même graine rend la même population et les mêmes résultats, au bit près sur une même plateforme et au 15e chiffre d'une plateforme à l'autre. `test/photographie.test.ts` fige chaque pension et chaque année projetée, à 8 chiffres significatifs.
- **Sourcé.** Chaque paramètre porte sa source, son URL et sa date de lecture, dans `data/` à la racine du dépôt.
- **Validé en public.** Le backtest 2010-2024 et ses tolérances sont dans `test/backtest.test.ts` ; ses écarts sont publiés sur le site.

## Un scénario dans le temps

```ts
import {
	BAREMES_FRANCE, CHAMP_PRIVE, PYRAMIDES_PROJETEES, SCENARIO_REFERENCE,
	generatePopulationEntiere, prepareProjection, projeter,
	type OptionsProjection,
} from "@nos-retraites/engine";

const population = generatePopulationEntiere(
	{ ...SCENARIO_REFERENCE, taille: 2000 },
	BAREMES_FRANCE,
);
const options: OptionsProjection = {
	debut: 2026,
	fin: 2070,
	anneeEffet: 2028, // les règles du scénario s'appliquent à ceux qui partent depuis 2028
	pyramides: PYRAMIDES_PROJETEES,
	champ: CHAMP_PRIVE,
};
const projette = (regles = {}) =>
	projeter(prepareProjection(population, BAREMES_FRANCE, regles, options));

const loiActuelle = projette();
const a65ans = projette({ ageLegal: 65 * 4 });

a65ans.annees.find((a) => a.annee === 2050); // { cotisants, retraites, cotisations, pensions, … }
```

Ces deux exemples sont exécutés par `test/exemple.test.ts`.

## Les concepts, dans l'ordre où on en a besoin

1. **Carrière.** L'unité de la simulation : une suite d'années, chacune avec son état (emploi, chômage…), son salaire et son *affiliation*, le statut sous lequel elle est travaillée.
2. **Barèmes.** Le droit en vigueur, par génération (`BAREMES_FRANCE`). Montants en euros de l'année de référence.
3. **Règles d'un scénario.** Une réforme est un objet de données (`ReglesScenario`) : `{ ageLegal: 65 * 4 }`. Tout champ absent garde le droit en vigueur. Le moteur ne connaît aucune réforme par son nom.
4. **Modèle.** Les affiliations et les régimes inscrits (`MODELE`). Chaque affiliation est un module derrière une même interface ; ajouter un régime n'oblige pas à toucher au moteur (`test/modele.test.ts`).
5. **Population et champ.** 20 000 à 50 000 carrières synthétiques. Un *champ* dit quels régimes on regarde ; chaque individu pèse, année après année, le nombre de personnes réelles de son âge et de son sexe. Personne ne meurt : la mortalité est dans les poids.
6. **Préparation, puis lecture.** `prepareProjection` calcule la pension de chacun une fois ; `projeter` (trajectoires) et `photographier` (distributions d'une année) ne font que lire.
7. **Système entier.** `computeSysteme` ajoute les régimes non simulés, en bloc calé sur les projections du Conseil d'orientation des retraites.
8. **Vies.** `tirerVies` donne à chacun un âge de décès et de perte d'autonomie, pour les durées de retraite seulement, jamais pour les finances.

Le vocabulaire est défini dans [`CONTEXT.md`](../../CONTEXT.md). Conventions : termes métier en français sans accents, le reste en anglais ; âges de départ et durées en trimestres ; pensions mensuelles brutes.

## Carte des modules

| Module | Ce qu'il cache |
| --- | --- |
| `types.ts` | Carrière, individu, pension |
| `affiliation.ts`, `modele.ts`, `affiliations/` | Le contrat d'un régime avec le moteur, et les régimes de la France |
| `regimes/` | Les formules de chaque caisse (Cnav, Agirc-Arrco, fonction publique, RCI) |
| `compte.ts`, `liquidation.ts`, `decisions.ts` | Droits acquis, coordination entre affiliations, âge de départ |
| `baremes/`, `regles.ts` | Droit en vigueur ; comment une règle de scénario devient un barème |
| `generateur/` | Tout l'aléa des carrières et ses hypothèses calées |
| `population/`, `ponderation.ts` | Pyramides de l'Insee, champs, poids |
| `simulation.ts`, `projection.ts` | Population synthétique ; un scénario dans le temps |
| `systeme.ts`, `ressources.ts`, `reserve.ts`, `capitalisation.ts` | Du champ simulé au système entier |
| `vie.ts`, `vies.ts` | Mortalité et autonomie par personne |
| `rng.ts`, `stats.ts` | Aléa reproductible, statistiques pondérées |

Seul ce que `src/index.ts` exporte est public.

## Développer

```sh
bun test packages            # tests, tolérances de calage comprises
bun test packages --update-snapshots   # après un changement voulu des résultats
bunx tsc --noEmit -p packages/engine
```

Licence : AGPL-3.0-only.
