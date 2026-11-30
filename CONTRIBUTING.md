# Contribuer

Merci de votre intérêt. Le plus utile, par ordre : signaler un chiffre faux ou une source périmée, relire une règle de droit, proposer un régime ou un levier manquant.

## Signaler un problème

Ouvrez une [issue](https://github.com/waltoss/nos-retraites/issues). Pour un chiffre contesté, donnez la page, le réglage (l'adresse de la page suffit, elle contient le scénario) et la source qui dit autre chose.

## Proposer un changement

```sh
bun install
bun run verify
```

Cette commande doit passer (format, lint, types, tests, chiffres figés de l'accueil) ; l'intégration continue la relance.

### Les règles du projet

1. **Aucun chiffre sans source.** Un paramètre entre dans `data/baremes` ou `data/references` avec `source`, `url` et `date`, lu dans le document et non cité de mémoire. Les scripts transforment ; seuls les fichiers dérivés sont versionnés (`data/raw` est ignoré).
2. **Le vocabulaire d'abord.** Les termes du métier s'écrivent en français sans accents, tels que définis dans [`CONTEXT.md`](CONTEXT.md) (`decote`, `trimestresValides`). Un terme nouveau y est ajouté avant d'entrer dans le code. Tout le reste est en anglais (`computePension`).
3. **Un changement de résultat se voit.** `photographie.test.ts` fige chaque pension et chaque année projetée, à 8 chiffres significatifs. Un refactor ne doit rien y changer. Un changement voulu se valide avec `bun test packages --update-snapshots`, et la demande de fusion dit ce qui bouge et pourquoi.
4. **Après un changement du moteur, des barèmes ou de la population** : `bun scripts/build/accueil.ts` refige les chiffres de l'accueil. L'ordre complet après un calage est dans [`scripts/README.md`](scripts/README.md).
5. **Neutralité.** Pas de recommandation, pas de levier mis en avant, rien qui évoque un site de l'État. Un texte du site dit ce que fait un levier, pas ce qu'il faut en penser.
6. **Vie privée.** Rien de ce que saisit un visiteur ne quitte son navigateur. Pas de serveur, pas de mesure d'audience.

### Le code

- Le moteur (`packages/engine`) est fait de fonctions pures : mêmes entrées, mêmes sorties, graine aléatoire fixe, aucune dépendance au navigateur.
- Un module cache une décision et expose peu. Avant d'exporter une fonction, demandez-vous qui d'autre a besoin de la connaître.
- Un commentaire dit ce que le code ne dit pas : l'unité, la convention, la raison. Pas ce que le nom dit déjà.
- Budget : une simulation de 20 000 individus en moins de 500 ms sur un téléphone.

### Ajouter un régime

Un régime est un module de `packages/engine/src/affiliations` derrière l'interface `Affiliation` (compte, liquidation, cotisations), enregistré dans le modèle. Le reste du moteur ne connaît que cette interface. `packages/engine/test/modele.test.ts` montre un régime ajouté de bout en bout.

### Ajouter un levier

Un levier se définit une seule fois, dans `apps/web/src/leviers.ts` : son curseur, puis sa traduction en règle ou en facteur dans `versScenario`. Si son effet repose sur une hypothèse (une élasticité, un comportement), elle va dans `data/references` avec sa fourchette.

## Licence

En contribuant, vous acceptez que votre contribution soit publiée sous [AGPL-3.0](LICENSE).
