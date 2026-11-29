/**
 * Population synthétique et photographie de l'année de référence. La population ne dépend que de
 * la graine et des hypothèses, jamais des règles : deux scénarios comparent donc les mêmes
 * individus.
 */
import type { Baremes } from "./baremes/types.ts";
import type { CompteCarriere } from "./compte.ts";
import { generateCarriere } from "./generateur/carriere.ts";
import { generateCarriereFonctionPublique } from "./generateur/fonctionPublique.ts";
import {
	appliquerFacteurs,
	type Facteurs,
	HYPOTHESES,
	type Hypotheses,
} from "./generateur/hypotheses.ts";
import {
	HYPOTHESES_PUBLIQUES,
	type HypothesesPubliques,
} from "./generateur/hypothesesPubliques.ts";
import {
	buildCompte,
	computePension,
	cotisationsAnnee,
} from "./liquidation.ts";
import {
	anneeDuChamp,
	type Champ,
	departDuChamp,
	dureeDuChamp,
	type Pyramide,
	pensionDuChamp,
	ponderer,
	releveDuChamp,
} from "./ponderation.ts";
import { CHAMP_PRIVE, PYRAMIDE_FRANCE } from "./population/france.ts";
import {
	baremesPour,
	type ReglesScenario,
	reglesGeneration,
	reglesPour,
} from "./regles.ts";
import { createRng, graineIndividu } from "./rng.ts";
import { type Histogramme, histogramme, type Resume, resume } from "./stats.ts";
import type { Individu, Liquidation, Pension } from "./types.ts";

/** Ce qui définit une population simulée et sa photographie. */
export interface Scenario {
	/** Nombre d'individus simulés. */
	taille: number;
	graine: number;
	/** Générations simulées, bornes incluses. */
	generations: readonly [debut: number, fin: number];
	regles?: ReglesScenario;
	facteurs?: Facteurs;
	/** Année à partir de laquelle les facteurs s'appliquent ; absente, ils valent pour toute la carrière. */
	anneeEffet?: number;
	hypotheses?: Hypotheses;
	/** Sans pondération, chaque individu compte pour une personne. */
	ponderation?: { pyramide: Pyramide; champ: Champ };
}

/** Générations qui ont de 96 à 18 ans l'année de référence : celles que la pondération couvre. */
export const GENERATIONS_PONDEREES = [1930, 2008] as const;
/** S'y ajoutent les générations qui auront 18 ans d'ici la fin de la projection. */
const GENERATIONS_REFERENCE = [1930, 2052] as const;

/** Droit en vigueur, salariés du privé pondérés sur la population de la France. */
export const SCENARIO_REFERENCE: Scenario = {
	taille: 30000,
	graine: 2025,
	generations: GENERATIONS_REFERENCE,
	ponderation: { pyramide: PYRAMIDE_FRANCE, champ: CHAMP_PRIVE },
};

/** Population synthétique : dépend de la graine et des hypothèses, pas des règles du scénario. */
export function generatePopulation(scenario: Scenario, b: Baremes): Individu[] {
	const [debut, fin] = scenario.generations;
	const nbGenerations = fin - debut + 1;
	const base = scenario.hypotheses ?? HYPOTHESES;
	const modifiees = appliquerFacteurs(base, scenario.facteurs);
	// Avec une année d'effet, les carrières suivent les hypothèses de base puis les hypothèses modifiées.
	const h = scenario.anneeEffet === undefined ? modifiees : base;
	const bascule =
		scenario.anneeEffet === undefined
			? undefined
			: { annee: scenario.anneeEffet, hypotheses: modifiees };
	const population: Individu[] = [];
	for (let id = 0; id < scenario.taille; id++) {
		const anneeNaissance = debut + (id % nbGenerations);
		const rng = createRng(graineIndividu(scenario.graine, id));
		population.push({
			id,
			poids: 1,
			carriere: generateCarriere(anneeNaissance, rng, h, b, bascule),
		});
	}
	return scenario.ponderation
		? ponderer(
				population,
				scenario.ponderation.pyramide,
				scenario.ponderation.champ,
			)
		: population;
}

/** Taille et graine de la population de fonctionnaires simulée à côté de celle du privé. */
export const SCENARIO_PUBLIC = {
	taille: 14760,
	graine: 2027,
	generations: GENERATIONS_REFERENCE,
} as const;

/**
 * Population synthétique des fonctionnaires de l'État, des collectivités et des hôpitaux.
 * Les poids viennent du champ de la fonction publique, année par année, dans la projection.
 */
export function generatePopulationPublique(
	b: Baremes,
	h: HypothesesPubliques = HYPOTHESES_PUBLIQUES,
	scenario: {
		taille: number;
		graine: number;
		generations: readonly [number, number];
	} = SCENARIO_PUBLIC,
): Individu[] {
	const [debut, fin] = scenario.generations;
	const nbGenerations = fin - debut + 1;
	const population: Individu[] = [];
	for (let id = 0; id < scenario.taille; id++) {
		const rng = createRng(graineIndividu(scenario.graine, id));
		population.push({
			id,
			poids: 1,
			carriere: generateCarriereFonctionPublique(
				debut + (id % nbGenerations),
				rng,
				h,
				b,
			),
		});
	}
	return population;
}

/**
 * La population entière du modèle : les salariés du privé puis les fonctionnaires, chacun compté
 * une fois. Les poids viennent de `CHAMP_PRIVE` ou de `CHAMP_PUBLIC`, qui pèsent chacun de la même
 * façon ; le champ choisi dit seulement quels régimes on regarde.
 */
export function generatePopulationEntiere(
	scenario: Scenario,
	b: Baremes,
	publique: Individu[] = generatePopulationPublique(b),
): Individu[] {
	const prive = generatePopulation({ ...scenario, ponderation: undefined }, b);
	const population = [
		...prive,
		...publique.map((i, k) => ({ ...i, id: prive.length + k })),
	];
	return scenario.ponderation
		? ponderer(
				population,
				scenario.ponderation.pyramide,
				scenario.ponderation.champ,
			)
		: population;
}

/** Comptes de carrière de la population : indépendants des règles du scénario, à calculer une seule fois. */
export function buildComptes(
	population: Individu[],
	b: Baremes,
): CompteCarriere[] {
	return population.map((i) => buildCompte(i.carriere, b));
}

/** Retraités d'un sexe. Pensions mensuelles brutes, âge de départ en années. */
export interface GroupeSexe {
	effectif: number;
	pensionMoyenne: number;
	pensionMediane: number;
	ageMoyenDepart: number;
}

/** Photographie d'une année : les deux distributions (cotisations, pensions) et leurs agrégats. */
export interface Resultat {
	/** Année photographiée. */
	anneeReference: number;
	/** Cotisations vieillesse annuelles des individus en emploi l'année photographiée. */
	cotisations: {
		valeurs: Float64Array;
		resume: Resume;
		histogramme: Histogramme;
	};
	/** Pensions mensuelles brutes des individus déjà partis l'année de référence. */
	pensions: { valeurs: Float64Array; resume: Resume; histogramme: Histogramme };
	/** Personnes représentées : sommes des poids. */
	effectifs: { cotisants: number; retraites: number; autres: number };
	/** Sommes annuelles pondérées, en euros. */
	masses: { cotisations: number; pensions: number };
	parSexe: { F: GroupeSexe; H: GroupeSexe };
	/** Parts parmi les retraités. */
	parts: {
		minimumContributif: number;
		decote: number;
		surcote: number;
		/** Départs à l'âge du taux plein automatique, faute de durée suffisante. */
		tauxPleinParAge: number;
	};
	/** Part des individus de 60 à 69 ans déjà partis à la retraite l'année de référence. */
	partRetraitesSexagenaires: number;
	/** Âge moyen de départ des retraités, en années. */
	ageMoyenDepart: number;
	/** Pension mensuelle de chaque individu, dans l'ordre de la population ; NaN s'il n'est pas retraité. */
	pensionParIndividu: Float64Array;
	/** Poids de chaque individu l'année regardée, dans l'ordre de la population. */
	poidsParIndividu?: Float64Array;
	dureeMs: number;
}

/** Borne haute de l'histogramme des cotisations, en euros par an. */
export const MAX_COTISATION = 30000;
/** Borne haute de l'histogramme des pensions, en euros par mois. */
export const MAX_PENSION = 5000;
/** Nombre de classes des deux histogrammes. */
export const NB_CLASSES = 40;

/**
 * Photographie de l'année de référence : qui cotise combien, qui perçoit combien.
 * Les règles du scénario sont appliquées ici ; passer les barèmes du droit en vigueur.
 */
export function runSimulation(
	population: Individu[],
	b: Baremes,
	regles: ReglesScenario = {},
	comptes?: CompteCarriere[],
	/** Ce qui compte comme un cotisant et comme une pension : par défaut, les salariés du privé. */
	champ: Champ = CHAMP_PRIVE,
): Resultat {
	const debut = performance.now();
	const propres = regles.parAffiliation || regles.parGeneration;
	const annee = b.anneeReference;
	const cotisations: number[] = [];
	const poidsCotisations: number[] = [];
	const pensions: number[] = [];
	const poidsPensions: number[] = [];
	const parSexe = {
		F: { valeurs: [] as number[], poids: [] as number[] },
		H: { valeurs: [] as number[], poids: [] as number[] },
	};
	const ages = { F: 0, H: 0 };
	const pensionParIndividu = new Float64Array(population.length).fill(
		Number.NaN,
	);
	let autres = 0;
	let sexagenaires = 0;
	let sexagenairesRetraites = 0;
	let minimum = 0;
	let decote = 0;
	let surcote = 0;
	let parAge = 0;

	for (let i = 0; i < population.length; i++) {
		const individu = population[i] as Individu;
		const c = individu.carriere;
		const w = individu.poids;
		const age = annee - c.anneeNaissance;
		let compte = comptes?.[i];
		// Les règles de l'individu : celles du scénario, ou celles de sa génération et de son affiliation.
		let r = regles;
		if (propres) {
			compte ??= buildCompte(c, b);
			r = reglesPour(regles, c.anneeNaissance, compte.affiliation);
		}
		const be = baremesPour(b, r);
		const g = reglesGeneration(c.anneeNaissance, b, r);
		let pension: Pension | null = null;
		let depart: Liquidation | null = null;
		// Inutile de calculer la pension de ceux qui n'atteignent dans l'année ni l'âge légal ni un âge de départ anticipé.
		const premierAge = Math.min(
			g.ageLegal,
			...(g.carriereLongue ?? []).map((x) => x.age),
		);
		if ((age + 1) * 4 > premierAge) {
			compte ??= buildCompte(c, b);
			// Parti ou non, qui n'a pas de compte dans le champ n'y est pas retraité.
			if (!releveDuChamp(champ, compte)) continue;
			const p = computePension(c, be, { regles: r, compte });
			depart = departDuChamp(champ, p);
			if (depart.annee <= annee) pension = p;
		}
		const sexagenaire = age >= 60 && age < 70;
		if (sexagenaire) sexagenaires += w;
		if (pension) {
			if (sexagenaire) sexagenairesRetraites += w;
			const mensuelle = pensionDuChamp(champ, pension);
			pensions.push(mensuelle);
			poidsPensions.push(w);
			pensionParIndividu[i] = mensuelle;
			parSexe[c.sexe].valeurs.push(mensuelle);
			parSexe[c.sexe].poids.push(w);
			const ageDepart = depart?.age ?? pension.liquidation.age;
			ages[c.sexe] += (ageDepart / 4) * w;
			const duree = dureeDuChamp(champ, pension);
			if (duree.minimumApplique) minimum += w;
			if (duree.trimestresDecote > 0) decote += w;
			if (duree.trimestresSurcote > 0) surcote += w;
			if (
				ageDepart >= g.ageTauxPleinAutomatique &&
				duree.trimestresValides < g.dureeRequise
			)
				parAge += w;
			continue;
		}
		const a =
			c.annees[
				age - (c.annees[0] ? c.annees[0].annee - c.anneeNaissance : age)
			];
		if (a && a.salaireBrut > 0 && anneeDuChamp(champ, a)) {
			const cotisation = cotisationsAnnee(a, be);
			cotisations.push(cotisation.base + cotisation.complementaire);
			poidsCotisations.push(w);
		} else if (releveDuChamp(champ, compte ?? buildCompte(c, b))) {
			autres += w;
		}
	}

	const vc = Float64Array.from(cotisations);
	const vp = Float64Array.from(pensions);
	const resumeCotisations = resume(vc, poidsCotisations);
	const resumePensions = resume(vp, poidsPensions);
	const n = Math.max(1e-9, resumePensions.effectif);
	const groupe = (sexe: "F" | "H"): GroupeSexe => {
		const v = parSexe[sexe];
		const r = resume(v.valeurs, v.poids);
		return {
			effectif: r.effectif,
			pensionMoyenne: r.moyenne,
			pensionMediane: r.mediane,
			ageMoyenDepart: r.effectif ? ages[sexe] / r.effectif : 0,
		};
	};
	return {
		anneeReference: annee,
		cotisations: {
			valeurs: vc,
			resume: resumeCotisations,
			histogramme: histogramme(
				vc,
				MAX_COTISATION,
				NB_CLASSES,
				poidsCotisations,
			),
		},
		pensions: {
			valeurs: vp,
			resume: resumePensions,
			histogramme: histogramme(vp, MAX_PENSION, NB_CLASSES, poidsPensions),
		},
		effectifs: {
			cotisants: resumeCotisations.effectif,
			retraites: resumePensions.effectif,
			autres,
		},
		masses: {
			cotisations: resumeCotisations.moyenne * resumeCotisations.effectif,
			pensions: resumePensions.moyenne * resumePensions.effectif * 12,
		},
		parSexe: { F: groupe("F"), H: groupe("H") },
		parts: {
			minimumContributif: minimum / n,
			decote: decote / n,
			surcote: surcote / n,
			tauxPleinParAge: parAge / n,
		},
		partRetraitesSexagenaires: sexagenaires
			? sexagenairesRetraites / sexagenaires
			: 0,
		ageMoyenDepart: resumePensions.effectif
			? (ages.F + ages.H) / resumePensions.effectif
			: 0,
		pensionParIndividu,
		dureeMs: performance.now() - debut,
	};
}

/** Écart de pension entre deux scénarios, par dixième de la pension de référence. */
export interface EcartDecile {
	/** Pension moyenne du dixième dans le scénario de référence. */
	reference: number;
	/** Pension moyenne des mêmes individus dans le scénario, parmi ceux qui sont encore retraités. */
	scenario: number;
	/** Part du dixième qui n'est plus à la retraite dans le scénario. */
	partSortie: number;
}

/** Compare individu par individu les pensions de deux scénarios (`NaN` : pas à la retraite), par dixième de la pension de référence. */
export function compareScenarios(
	reference: Float64Array,
	scenario: Float64Array,
	poids?: ArrayLike<number>,
): EcartDecile[] {
	const retraites: number[] = [];
	let total = 0;
	const w = (i: number) => (poids ? (poids[i] as number) : 1);
	for (let i = 0; i < reference.length; i++) {
		if (!Number.isNaN(reference[i] as number)) {
			retraites.push(i);
			total += w(i);
		}
	}
	retraites.sort((x, y) => (reference[x] as number) - (reference[y] as number));
	const deciles: EcartDecile[] = [];
	let k = 0;
	let cumul = 0;
	for (let d = 0; d < 10; d++) {
		const seuil = ((d + 1) * total) / 10;
		let poidsDixieme = 0;
		let sommeReference = 0;
		let sommeScenario = 0;
		let restes = 0;
		while (
			k < retraites.length &&
			(d === 9 || cumul + w(retraites[k] as number) / 2 < seuil)
		) {
			const i = retraites[k] as number;
			const wi = w(i);
			cumul += wi;
			poidsDixieme += wi;
			sommeReference += (reference[i] as number) * wi;
			const p = scenario[i] as number;
			if (!Number.isNaN(p)) {
				sommeScenario += p * wi;
				restes += wi;
			}
			k++;
		}
		const taille = Math.max(1e-9, poidsDixieme);
		deciles.push({
			reference: sommeReference / taille,
			scenario: restes ? sommeScenario / restes : 0,
			partSortie: poidsDixieme ? 1 - restes / poidsDixieme : 0,
		});
	}
	return deciles;
}
