/**
 * Vies tirées pour chaque individu simulé. Elles ne servent qu'aux indicateurs de durée de vie :
 * les finances gardent les poids annuels, où personne ne meurt. Elles ne dépendent pas du
 * scénario, seul l'âge de départ change.
 */
import { cleDe, type Preparation } from "./projection.ts";
import type { Individu, Pension } from "./types.ts";
import {
	ageAuDeces,
	ageDePerteAutonomie,
	type LoisAutonomie,
	type LoisDeMortalite,
	loiDeSurvie,
	penchantsDeVie,
} from "./vie.ts";

/**
 * Vies de toute une population, et ce qu'elles donnent une fois croisées avec l'âge de départ
 * d'un scénario : combien atteignent la retraite, combien d'années elle dure, combien en autonomie.
 *
 * Un individu simulé représente des centaines de personnes réelles, qui ne meurent pas toutes au
 * même âge : il reçoit donc plusieurs vies, une par strate de longévité, réparties régulièrement
 * autour de son penchant. Les moyennes en sont bien moins bruitées qu'avec un seul tirage.
 */
export const STRATES = 8;

/** Âge à partir duquel on suit la vie des générations qui ne sont pas encore adultes. */
const AGE_ADULTE = 20;
/** Une retraite plus courte que cela est comptée comme courte. */
const RETRAITE_COURTE = 10;

/** Vies tirées pour une population : `STRATES` vies par individu. */
export interface Vies {
	/** Âge exact au décès : `deces[k * STRATES + s]` pour l'individu k et la strate s. */
	deces: Float32Array;
	/** Âge exact de la perte d'autonomie, au même rang ; `NaN` pour qui la garde jusqu'au bout. */
	perteAutonomie: Float32Array;
}

/**
 * Tire les vies de la population d'une préparation. Chacun est en vie au 1er janvier de `annee`
 * (ou à vingt ans, pour les générations plus jeunes) ; sa mortalité est celle de sa génération et
 * de son vingtième de pension avec la loi actuelle (`prep.vingtiemes`), donc la même dans tous les
 * scénarios d'une même population.
 */
export function tirerVies(
	prep: Preparation,
	mortalite: LoisDeMortalite,
	autonomie: LoisAutonomie,
	options: { annee: number; graine: number },
): Vies {
	const n = prep.population.length;
	const deces = new Float32Array(n * STRATES);
	const perteAutonomie = new Float32Array(n * STRATES).fill(Number.NaN);
	const courbes = new Map<string, Float64Array>();
	for (let k = 0; k < n; k++) {
		const individu = prep.population[k] as Individu;
		const c = individu.carriere;
		const vingtieme = prep.vingtiemes[k] as number;
		const depuis = Math.max(AGE_ADULTE, options.annee - c.anneeNaissance - 0.5);
		const cle = `${c.sexe}${c.anneeNaissance} ${vingtieme}`;
		let courbe = courbes.get(cle);
		if (!courbe) {
			courbe = loiDeSurvie(
				mortalite,
				c.sexe,
				c.anneeNaissance,
				vingtieme,
				depuis,
			);
			courbes.set(cle, courbe);
		}
		const penchants = penchantsDeVie(options.graine, individu.id);
		for (let s = 0; s < STRATES; s++) {
			const age = ageAuDeces(
				courbe,
				depuis,
				(penchants.longevite + s / STRATES) % 1,
			);
			deces[k * STRATES + s] = age;
			const perte = ageDePerteAutonomie(
				autonomie,
				c.sexe,
				(vingtieme + 0.5) / 20,
				age,
				// Nombre d'or : d'une strate à l'autre, l'autonomie ne suit pas la longévité.
				(penchants.autonomie + s * 0.6180339887) % 1,
			);
			if (perte !== null)
				perteAutonomie[k * STRATES + s] = Math.max(depuis, perte);
		}
	}
	return { deces, perteAutonomie };
}

/** Ce que vit un groupe, en moyenne sur tous ses membres, y compris ceux qui meurent avant leur départ. */
export interface DureeDeVie {
	/** Part de ceux qui sont encore en vie à leur âge de départ. */
	atteignentLeDepart: number;
	/** Âge moyen de départ prévu, en années. */
	ageDeDepart: number;
	/** Années de retraite, zéro pour qui meurt avant. */
	retraite: number;
	/** Parmi elles, années passées en autonomie. */
	autonome: number;
	/** Part de ceux dont la retraite dure moins de dix ans, ceux qui n'en ont pas compris. */
	retraiteCourte: number;
	/** Pension mensuelle brute moyenne au départ, tous régimes simulés, en euros de l'année de référence. */
	pensionMoyenne: number;
	/** Individus simulés du groupe : une moyenne sur trop peu d'individus ne vaut rien. */
	individus: number;
}

/** Durées de vie par cinquième de pension, pour tous puis par sexe. */
export type DureesDeVie = Record<"tous" | "femmes" | "hommes", DureeDeVie[]>;

/**
 * Durées de vie à la retraite des générations nées entre deux années, par cinquième de pension
 * (du plus bas au plus haut, parmi les personnes du même sexe et de la même génération, avec la
 * loi actuelle). L'âge de départ est celui du scénario de la préparation ; les vies, elles, sont
 * les mêmes d'un scénario à l'autre. Chacun pèse ce que sa cellule pèse dans sa génération à
 * 65 ans, comme dans `projeter` : un poids fixe, sans mortalité, puisque les vies la portent.
 */
export function dureesDeVie(
	prep: Preparation,
	vies: Vies,
	generations: [number, number],
): DureesDeVie {
	const { population, options } = prep;
	const cle = cleDe(options.champ);
	const vide = () =>
		Array.from({ length: 5 }, () => ({
			poids: 0,
			atteignent: 0,
			depart: 0,
			retraite: 0,
			autonome: 0,
			courte: 0,
			pension: 0,
			individus: 0,
		}));
	const sommes = { tous: vide(), femmes: vide(), hommes: vide() };
	for (let k = 0; k < population.length; k++) {
		const individu = population[k] as Individu;
		const c = individu.carriere;
		if (c.anneeNaissance < generations[0] || c.anneeNaissance > generations[1])
			continue;
		const p = prep.pensions[k] as Pension;
		if (!prep.releve[k] || !p || p.mensuelleBrute <= 0) continue;
		const w =
			options.champ.part(65, c.sexe, c.anneeNaissance + 65, c) /
			(prep.simules.get(cle(individu)) ?? 1) /
			STRATES;
		const depart = (prep.montants.ageDebut[k] as number) / 4;
		const cinquieme = Math.min(
			4,
			Math.floor((prep.vingtiemes[k] as number) / 4),
		);
		for (const groupe of [
			sommes.tous[cinquieme],
			sommes[c.sexe === "F" ? "femmes" : "hommes"][cinquieme],
		]) {
			if (!groupe) continue;
			groupe.individus++;
			for (let s = 0; s < STRATES; s++) {
				const deces = vies.deces[k * STRATES + s] as number;
				const perte = vies.perteAutonomie[k * STRATES + s] as number;
				const retraite = Math.max(0, deces - depart);
				const fin = Number.isNaN(perte) ? deces : Math.min(deces, perte);
				groupe.poids += w;
				groupe.depart += w * depart;
				groupe.pension += w * p.mensuelleBrute;
				groupe.retraite += w * retraite;
				groupe.autonome += w * Math.max(0, fin - depart);
				if (deces > depart) groupe.atteignent += w;
				if (retraite < RETRAITE_COURTE) groupe.courte += w;
			}
		}
	}
	const moyennes = (groupes: ReturnType<typeof vide>): DureeDeVie[] =>
		groupes.map((g) => {
			const w = g.poids || 1;
			return {
				atteignentLeDepart: g.atteignent / w,
				ageDeDepart: g.depart / w,
				retraite: g.retraite / w,
				autonome: g.autonome / w,
				retraiteCourte: g.courte / w,
				pensionMoyenne: g.pension / w,
				individus: g.individus,
			};
		});
	return {
		tous: moyennes(sommes.tous),
		femmes: moyennes(sommes.femmes),
		hommes: moyennes(sommes.hommes),
	};
}
