/**
 * Les exemples du README, exécutés : si l'interface publique change, ce test casse avant la
 * documentation. Garder le code des deux `test` identique à celui du README.
 */
import { expect, test } from "bun:test";
import {
	BAREMES_FRANCE,
	CHAMP_PRIVE,
	carriereType,
	computePension,
	generatePopulationEntiere,
	type OptionsProjection,
	PYRAMIDES_PROJETEES,
	prepareProjection,
	projeter,
	SCENARIO_REFERENCE,
} from "../src/index.ts";

test("README : une pension", () => {
	// Né en 1970, salarié du privé de 22 à 67 ans, payé au plafond de la Sécurité sociale.
	const carriere = carriereType(1970, 22, 67, 1, BAREMES_FRANCE);
	const pension = computePension(carriere, BAREMES_FRANCE);

	expect(pension.liquidation.age / 4).toBe(65); // l'âge est stocké en trimestres
	expect(Math.round(pension.mensuelleBrute)).toBe(2791); // euros de 2026, par mois
	expect(Object.keys(pension.parRegime)).toEqual(["cnav", "agircArrco"]);
});

test("README : un scénario dans le temps", () => {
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

	const en2050 = (p: typeof loiActuelle) =>
		p.annees.find((a) => a.annee === 2050);
	expect(en2050(a65ans)?.retraites).toBeLessThan(
		en2050(loiActuelle)?.retraites ?? 0,
	);
	expect(en2050(a65ans)?.pensions).toBeLessThan(
		en2050(loiActuelle)?.pensions ?? 0,
	);
});
