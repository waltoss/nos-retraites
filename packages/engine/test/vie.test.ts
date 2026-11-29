import { describe, expect, test } from "bun:test";
import projetee from "../../../data/references/mortalite-projetee.json" with {
	type: "json",
};
import { LOIS_DE_MORTALITE } from "../src/population/vie.ts";
import {
	ageAuDeces,
	ageAuSeuil,
	anneesRestantes,
	type LoisDeMortalite,
	loiDeSurvie,
	penchantsDeVie,
	quotient,
	survieA,
} from "../src/vie.ts";

/** Mortalité fictive : elle double tous les huit ans, et baisse de moitié en cinquante ans. */
const gompertz = (niveau: number) =>
	Array.from({ length: 111 }, (_, age) =>
		Math.min(1, niveau * 0.00002 * 2 ** (age / 8)),
	);
const LOIS: LoisDeMortalite = {
	anneeDebut: 2025,
	pas: 50,
	quotients: {
		femmes: [gompertz(0.7), gompertz(0.35)],
		hommes: [gompertz(1), gompertz(0.5)],
	},
	ageRelatif: 30,
	// Deux groupes : l'un survit moins que l'ensemble, l'autre plus.
	relatif: {
		femmes: [
			Array.from({ length: 81 }, (_, i) => 1 - i * 0.004),
			Array.from({ length: 81 }, (_, i) => 1 + i * 0.004),
		],
		hommes: [
			Array.from({ length: 81 }, (_, i) => 1 - i * 0.006),
			Array.from({ length: 81 }, (_, i) => 1 + i * 0.006),
		],
	},
};

describe("vie", () => {
	test("le quotient s'interpole entre deux tables et se fige au-delà", () => {
		const q2025 = quotient(LOIS, "H", 2025, 70);
		const q2075 = quotient(LOIS, "H", 2075, 70);
		expect(q2075).toBeCloseTo(q2025 / 2, 10);
		expect(quotient(LOIS, "H", 2050, 70)).toBeCloseTo(q2025 / Math.SQRT2, 10);
		expect(quotient(LOIS, "H", 1990, 70)).toBe(q2025);
		expect(quotient(LOIS, "H", 2200, 70)).toBe(q2075);
		// Une seule table : la mortalité d'un moment, la même chaque année.
		const moment = {
			...LOIS,
			quotients: { femmes: [gompertz(1)], hommes: [gompertz(1)] },
		};
		expect(quotient(moment, "H", 2090, 70)).toBe(q2025);
	});

	test("une loi de survie part de 1, ne remonte jamais et finit à zéro", () => {
		const courbe = loiDeSurvie(LOIS, "F", 1980, 0, 45);
		// La loi part du 1er janvier de l'année des 45 ans : 44 ans et demi en moyenne.
		expect(survieA(courbe, 44.5)).toBe(1);
		expect(survieA(courbe, 20)).toBe(1);
		expect(survieA(courbe, 80)).toBeLessThan(1);
		for (let age = 45; age < 111; age++)
			expect(survieA(courbe, age + 1)).toBeLessThanOrEqual(
				survieA(courbe, age),
			);
		expect(survieA(courbe, 111)).toBe(0);
	});

	test("les femmes, les générations récentes et les hautes pensions vivent plus longtemps", () => {
		const e = (sexe: "F" | "H", naissance: number, vingtieme: number) =>
			anneesRestantes(loiDeSurvie(LOIS, sexe, naissance, vingtieme, 62), 62);
		expect(e("F", 1965, 0)).toBeGreaterThan(e("H", 1965, 0));
		expect(e("H", 2000, 0)).toBeGreaterThan(e("H", 1965, 0));
		expect(e("H", 1965, 1)).toBeGreaterThan(e("H", 1965, 0) + 1);
	});

	test("les années restantes se lisent à n'importe quel âge de la même loi", () => {
		// La loi d'une génération suivie depuis 50 ans dit aussi ce qui reste à 62 ans et 3 mois.
		const depuis50 = loiDeSurvie(LOIS, "H", 1970, 0, 50);
		const depuis62 = loiDeSurvie(LOIS, "H", 1970, 0, 62.25);
		expect(anneesRestantes(depuis50, 62.25)).toBeCloseTo(
			anneesRestantes(depuis62, 62.25),
			1,
		);
	});

	test("la longévité place chacun dans la loi de son groupe", () => {
		const courbe = loiDeSurvie(LOIS, "H", 1970, 0, 55);
		// La moitié de ceux qui sont en vie à 55 ans exactement.
		const mediane = ageAuSeuil(courbe, survieA(courbe, 55) / 2);
		expect(ageAuDeces(courbe, 55, 0.5)).toBe(mediane);
		expect(ageAuDeces(courbe, 55, 0.1)).toBeLessThan(mediane);
		expect(ageAuDeces(courbe, 55, 0.9)).toBeGreaterThan(mediane);
		// Personne ne meurt avant l'âge où on le sait en vie.
		expect(ageAuDeces(courbe, 55, 0)).toBeGreaterThanOrEqual(55);
		expect(ageAuDeces(courbe, 70.5, 0)).toBeGreaterThanOrEqual(70.5);
	});

	test("la moyenne des âges tirés retombe sur les années restantes de la loi", () => {
		const courbe = loiDeSurvie(LOIS, "F", 1975, 1, 50);
		const n = 20000;
		let total = 0;
		for (let id = 0; id < n; id++)
			total += ageAuDeces(courbe, 63.5, penchantsDeVie(42, id).longevite);
		expect(
			Math.abs(total / n - 63.5 - anneesRestantes(courbe, 63.5)),
		).toBeLessThan(0.25);
	});

	test("les penchants de vie sont les mêmes à chaque calcul et diffèrent d'un individu à l'autre", () => {
		expect(penchantsDeVie(42, 7)).toEqual(penchantsDeVie(42, 7));
		expect(penchantsDeVie(42, 7).longevite).not.toBe(
			penchantsDeVie(42, 8).longevite,
		);
	});

	test("les lois de la France redonnent l'espérance de vie publiée par l'Insee", () => {
		// Mortalité d'un moment : la table de l'année, la même à tous les âges, sans écart selon la pension.
		const publiee = projetee.scenarios.central as unknown as Record<
			"femmes" | "hommes",
			{ esperanceDeViePubliee: Record<string, number[]> }
		>;
		for (const annee of [2026, 2046, 2071])
			for (const sexe of ["femmes", "hommes"] as const) {
				const table = Array.from({ length: 111 }, (_, age) =>
					quotient(
						LOIS_DE_MORTALITE,
						sexe === "femmes" ? "F" : "H",
						annee,
						age,
					),
				);
				const neutre = LOIS_DE_MORTALITE.relatif[sexe].map((l) =>
					l.map(() => 1),
				);
				const moment: LoisDeMortalite = {
					...LOIS_DE_MORTALITE,
					quotients: { femmes: [table], hommes: [table] },
					relatif: { femmes: neutre, hommes: neutre },
				};
				for (const [age, cle] of [
					[60, "a60Ans"],
					[65, "a65Ans"],
				] as const) {
					const insee = publiee[sexe].esperanceDeViePubliee[cle]?.[
						annee - projetee.anneeDebut
					] as number;
					const e = anneesRestantes(
						loiDeSurvie(moment, "F", 1900, 0, age),
						age,
					);
					expect(Math.abs(e - insee)).toBeLessThan(0.05);
				}
			}
	});

	test("en France, la moyenne des vingt vingtièmes reste l'ensemble, et l'écart grandit avec l'âge", () => {
		for (const sexe of ["femmes", "hommes"] as const) {
			const r = LOIS_DE_MORTALITE.relatif[sexe];
			expect(r).toHaveLength(20);
			for (const i of [0, 30, 55]) {
				const moyenne = r.reduce((t, l) => t + (l[i] as number), 0) / 20;
				expect(moyenne).toBeCloseTo(1, 3);
			}
			expect(r[0]?.[55] as number).toBeLessThan(r[0]?.[30] as number);
			expect(r[19]?.[55] as number).toBeGreaterThan(r[19]?.[30] as number);
		}
	});
});
