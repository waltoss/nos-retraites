/**
 * Lectures de `data/references/projections.json` que plusieurs scripts refont à l'identique :
 * l'indice des prix du COR et les pyramides des âges de l'Insee au 1er janvier.
 */
import projections from "../../data/references/projections.json" with {
	type: "json",
};
import type { Pyramide } from "../../packages/engine/src/index.ts";

const prix = projections.hypothesesEconomiquesCOR.prix.indice as {
	anneeDebut: number;
	valeurs: number[];
};

/** Indice des prix du COR (celui de l'Insee pour les années observées). */
export function indiceDesPrix(annee: number): number {
	const v = prix.valeurs[annee - prix.anneeDebut];
	if (v === undefined)
		throw new Error(`Année ${annee} absente de l'indice des prix du COR`);
	return v;
}

/** Valeur d'une série annuelle indexée par année, qui échoue quand l'année manque. */
export function lireSerie(
	serie: Record<string, number | null>,
	annee: number,
): number {
	const v = serie[annee];
	if (v === null || v === undefined)
		throw new Error(`Année ${annee} absente d'une série`);
	return v;
}

const population = projections.populationProjetee.scenarios.central
	.population as unknown as {
	anneeDebut: number;
	femmes: number[][];
	hommes: number[][];
};

/** Dernier âge des pyramides du moteur : les plus âgés y sont regroupés. */
export const AGE_MAX = 96;

/**
 * Pyramides des âges de chaque année, du scénario central de l'Insee (observé pour le passé).
 * Même convention que la pondération : l'âge du moteur est l'âge révolu de l'Insee plus un.
 */
export function pyramidesInsee(
	debut: number,
	fin: number,
): Record<number, Pyramide> {
	const pyramides: Record<number, Pyramide> = {};
	for (let annee = debut; annee <= fin; annee++) {
		const ligne = (table: number[][]) => {
			const insee = table[annee - population.anneeDebut];
			if (!insee)
				throw new Error(`Année ${annee} absente des pyramides de l'Insee`);
			const v = new Array<number>(AGE_MAX + 1).fill(0);
			for (let age = 1; age <= AGE_MAX; age++)
				v[age] =
					age === AGE_MAX
						? insee.slice(age - 1).reduce((s, x) => s + x, 0)
						: (insee[age - 1] as number);
			return v;
		};
		pyramides[annee] = {
			annee,
			femmes: ligne(population.femmes),
			hommes: ligne(population.hommes),
		};
	}
	return pyramides;
}
