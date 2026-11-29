# Le site

[nos-retraites.app](https://nos-retraites.app) : TanStack Start et React, hébergé sur Cloudflare. Aucun serveur ne calcule quoi que ce soit : le moteur tourne dans un Web Worker, dans le navigateur du visiteur.

```sh
bun run dev                    # depuis la racine du dépôt
bun run --cwd apps/web deploy  # mise en production
```

## Comment une page obtient un chiffre

```
src/leviers.ts        les curseurs, et leur traduction en scénario pour le moteur
      │
src/scenario.tsx      l'état partagé par les pages : réglages (dans l'adresse), année regardée,
      │               et `demander()` pour interroger le worker
      ▼
src/worker/           protocole.ts   ce qu'une page peut demander, ce qu'elle reçoit
                      scenes.ts      les scénarios déjà calculés, gardés tant qu'ils servent
                      resultats.ts, portraits.ts, moi.ts   une réponse par besoin d'affichage
```

Le scénario vit dans l'adresse de la page : la partager, c'est partager le réglage.

## Où est quoi

| Chemin | Contenu |
|---|---|
| `src/routes` | Une page par fichier : Accueil, Programmes, Simuler, Et moi, Décisions, Carrières, Modèle, Ressources. |
| `src/components` | Les graphiques et les blocs partagés. Pas de bibliothèque de graphiques : du SVG et du CSS. |
| `src/styles` | Le CSS, un fichier par composant ou par page, importés dans l'ordre par `src/styles.css`. |
| `src/leviers.ts` | Tous les leviers, définis une seule fois. |
| `src/scenarios.ts` | Les programmes de 2027 et les autres pistes du débat, comme des réglages. |
| `src/modele`, `src/carrieres` | Ce que les pages Modèle et Carrières lisent dans les données du moteur. |
| `src/*.json` | Chiffres écrits par les scripts (accueil, validation). Ne pas les modifier à la main. |

Les chiffres de l'accueil et de la page Programmes sont figés dans `src/accueil.json` pour s'afficher sans attendre le moteur. Après tout changement du moteur, des barèmes ou de `scenarios.ts` : `bun scripts/build/accueil.ts`.
