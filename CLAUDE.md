# nos-retraites.app

Simulateur citoyen, indépendant et open source (AGPL-3.0) du système de retraite français, pour les débats de la présidentielle 2027 : chacun règle les leviers et voit leurs effets collectifs (comptes du système, générations) et individuels (sa pension), jusqu'en 2070.

À lire avant de coder : `CONTEXT.md` (le vocabulaire, obligatoire avant de nommer quoi que ce soit), puis le README du dossier touché (`packages/engine`, `apps/web`, `scripts`).

## Carte

- `packages/engine` : le moteur. Fonctions pures, aucune dépendance, graine fixe, isomorphe (navigateur, Bun, Worker). API publique dans `src/index.ts`.
- `apps/web` : le site (TanStack Start, React, Cloudflare). Le moteur y tourne dans un Web Worker (`src/worker/`, protocole dans `protocole.ts`). Pas de backend, pas de mesure d'audience.
- `scripts` : la chaîne de données, par étape : `sources/` (télécharge et extrait vers `data/references`), `build/` (écrit les `*.data.json` du moteur et les JSON du site), `calibrate/`, `validate/`. Entrée unique : `bun run data`.
- `data/baremes`, `data/references` : règles de droit et chiffres publiés, chacun avec `source`, `url`, `date`. `data/raw` est ignoré.

## Invariants de conception

- **Équation** : cotisations + autres ressources + besoin de financement = pensions. Tout levier se rattache à un terme.
- **Deux étages** : politique → facteur (hypothèse sourcée, fourchette) dans `apps/web/src/leviers.ts` ; facteur → système dans le moteur. Un scénario est un objet de données ; le moteur ne connaît ni les curseurs ni les politiques. Un levier se définit une seule fois, dans `leviers.ts`.
- **Affiliations** : chaque année de carrière porte son affiliation ; un régime est un module de `affiliations/` derrière l'interface `Affiliation`. `liquidation.ts` et `projection.ts` ne connaissent que cette interface.
- **Une seule population** : salariés du privé puis fonctionnaires ; `CHAMP_PRIVE` et `CHAMP_PUBLIC` disent qui l'on regarde. Les régimes non simulés sont un bloc résiduel réglé sur le COR, qui ne suit que les règles communes à tous (`reglesUniverselles`).
- **Poids, pas décès** : les finances pèsent chaque individu par année sur les pyramides de l'Insee. Les vies tirées (`vie.ts`, `vies.ts`) ont leur propre graine et ne servent qu'aux indicateurs de durée de vie, jamais aux finances.
- **Référence** : le droit en vigueur, par génération. Une réforme s'applique à partir de 2028, à ceux qui ne sont pas encore partis.
- **Modules profonds** : un module cache une décision et expose peu. On ne découpe pas un fichier parce qu'il est long ; on n'exporte pas une aide interne.

## Règles

- Termes métier et acronymes en français sans accents, tels que définis dans `CONTEXT.md` (`decote`, `trimestresValides`) ; tout le reste en anglais (`computePension`). Un terme absent de `CONTEXT.md` y est ajouté avant d'entrer dans le code.
- Aucun chiffre codé sans avoir été lu dans sa source. Il entre dans `data/` avec `source`, `url`, `date`, puis un script de `build/` le dérive. Ne jamais citer un chiffre de mémoire, ni modifier un JSON dérivé à la main.
- Un commentaire dit ce que le code ne dit pas (unité, convention, raison).
- Neutralité : aucune recommandation, leviers à égalité, controverses dites. Indépendance : rien qui évoque un site de l'État. Incertitude visible : fourchettes, écarts publiés, « ne remplace pas M@rel ». Vie privée : aucune saisie ne quitte le navigateur.
- Budget : 20 000 individus simulés en moins de 500 ms sur mobile.

## Faire un changement

1. `bun run verify` doit passer avant et après : format, lint, types (moteur, site, scripts), tests, chiffres figés de l'accueil.
2. **Les résultats ne doivent pas bouger par accident.** `photographie.test.ts` fige chaque pension et chaque année projetée à 8 chiffres significatifs (le dernier bit des fonctions mathématiques dépend du système). Un refactor n'y change rien. Si le changement est voulu : `bun test packages --update-snapshots`, puis dire ce qui bouge et de combien.
3. Après tout changement du moteur, des barèmes, de la population ou de `scenarios.ts` : `bun scripts/build/accueil.ts` (l'accueil et la page Programmes affichent des chiffres figés).
4. Après un changement dans `data/` : `bun run data build`. Relancée sans changement, elle laisse `git status` vide.
5. Après un calage (`scripts/calibrate/calage.ts --ajuste --ecrit`) : l'ordre est dans `scripts/README.md`.
6. Un changement d'hypothèse ou de règle se juge sur la validation : `bun run data validate`, bornes dans `packages/engine/test`. Les écarts connus sont publiés sur la page Modèle (`apps/web/src/modele/validation.ts`).

## Interface

- Pensée pour le téléphone d'abord : vérifier à 390 px de large, puis à 375. Le résultat principal d'une page tient sur un écran.
- Peu de texte : une phrase, le reste dans une bulle (`components/Info.tsx`). Montrer en graphique plutôt qu'en phrase.
- Rien ne bouge quand une valeur change : réserver la place des nombres et des lignes en attente.
- Pas de bibliothèque de graphiques : SVG et CSS.
- CSS dans `apps/web/src/styles/`, un fichier par composant ou par page ; ce qui sert à plusieurs va dans `commun.css`. Un composant supprimé emporte ses règles.

## Commandes

`bun run dev`, `bun run verify`, `bun test packages`, `bun run build`, `bun run data [sources|build|validate]`, `bun run --cwd apps/web deploy` (production, nos-retraites.app, config dans `apps/web/cloudflare.config.ts`).

Commit, push et mise en production : seulement sur demande. Le travail se fait sur `main`.
