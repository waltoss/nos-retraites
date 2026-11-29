# nos-retraites.app

Simulateur citoyen, indépendant et libre du système de retraite français.

**[nos-retraites.app](https://nos-retraites.app)** | [Ce que le modèle sait faire](https://nos-retraites.app/modele) | [Vocabulaire](CONTEXT.md) | [Contribuer](CONTRIBUTING.md)

![La page Simuler : on recule l'âge légal, la courbe du solde et le total à trouver d'ici 2070 changent](docs/simuler.gif)

Réglez l'âge de départ, le calcul des pensions, les cotisations ou la natalité, et voyez ce que cela change jusqu'en 2070 : pour les comptes du système, pour chaque génération, pour une carrière qui ressemble à la vôtre. L'outil est fait pour les débats de la présidentielle de 2027. Il ne recommande rien.

Ce site n'est pas un service public et ne remplace ni M@rel ni votre relevé de carrière.

## Principes

- **Neutre.** Aucun levier n'est mis en avant. Chaque hypothèse a sa fourchette et ses controverses.
- **Sourcé.** Chaque paramètre porte sa source, son adresse et sa date. Aucun chiffre n'est écrit de mémoire.
- **Vérifiable.** Le modèle rejoue 2010-2024 et publie ses écarts avec ce qui a été observé. N'importe qui peut relancer cette validation.
- **Privé.** Tout le calcul tourne dans le navigateur. Pas de serveur, pas de mesure d'audience, aucune saisie ne quitte l'appareil.

## Démarrer

Il faut [Bun](https://bun.sh).

```sh
bun install
bun run dev        # le site, sur http://localhost:3000
bun test packages  # les tests du moteur
```

Avant de proposer un changement :

```sh
bun run verify     # format, lint, types, tests, chiffres figés de l'accueil
```

## Comment ça marche

Tout part d'une équation : **cotisations + autres ressources + besoin de financement = pensions**. Chaque levier déplace un de ses termes.

Le moteur est une microsimulation. Il invente une population de carrières (salaires, chômage, enfants, changements de régime) réglée sur les statistiques publiées, applique à chacune les vraies règles de liquidation, puis pèse le tout sur les projections démographiques de l'Insee, année après année.

```
réglages de l'utilisateur
        │  apps/web/src/leviers.ts      politique → scénario (règles, facteurs, démographie)
        ▼
packages/engine                         scénario → carrières → pensions → comptes du système
        │  dans un Web Worker (apps/web/src/worker)
        ▼
pages du site                           courbes, distributions, portraits
```

Le moteur ne connaît ni les curseurs ni le site. Un scénario est un objet de données ; un régime est un module derrière une interface.

## Le dépôt

| Dossier | Contenu |
|---|---|
| [`packages/engine`](packages/engine) | Le moteur : fonctions pures, sans dépendance, qui tournent dans un navigateur, sous Bun ou dans un Worker. |
| [`apps/web`](apps/web) | Le site : TanStack Start et React, hébergé sur Cloudflare. |
| [`scripts`](scripts) | La chaîne de données : des sources publiées aux fichiers du moteur, et la validation. |
| [`data/baremes`](data/baremes) | Les règles de droit, par régime, avec leurs sources. |
| [`data/references`](data/references) | Les chiffres publiés auxquels le modèle est réglé ou comparé. |
| [`CONTEXT.md`](CONTEXT.md) | Le vocabulaire du domaine. Un terme, une définition, un identifiant de code. |

## Ce qui est simulé, ce qui ne l'est pas

Sont simulés avec leurs vraies règles : le régime général et l'Agirc-Arrco, les fonctionnaires civils et militaires, les salariés agricoles, les artisans et commerçants passés par le salariat. Les autres régimes sont un bloc réglé sur les projections du Conseil d'orientation des retraites.

Les limites et les écarts mesurés sont publiés sur la page [Modèle](https://nos-retraites.app/modele). Ce sont des ordres de grandeur, pas une prévision.

## Rejouer la validation

```sh
bun run data validate               # tout : 2010-2024 rejoué, projection face au COR, espérance de vie…
bun scripts/validate/backtest.ts    # ou un seul recoupement
```

Les bornes tolérées sont écrites dans les tests (`packages/engine/test`). Le détail de la chaîne est dans [`scripts/README.md`](scripts/README.md).

## Licence

[AGPL-3.0](LICENSE). Si vous faites tourner une version modifiée en ligne, son code doit être publié.
