/** Les résultats d'un scénario tels que les pages les affichent : l'année photographiée et les durées de vie. */
import {
	type AnneeSysteme,
	BAREMES_FRANCE as B,
	type DureesDeVie,
	detailFonctionPublique,
	dureesDeVie,
	LOIS_AUTONOMIE,
	LOIS_DE_MORTALITE,
	type Pension,
	poidsDeLAnnee,
	type Resultat,
	tirerVies,
	type Vies,
} from "@nos-retraites/engine";
import type { ScenarioMoteur } from "../leviers";
import {
	type FaitsFonctionPublique,
	type ResultatLeger,
	SEUIL_PRIMES,
} from "./protocole";
import {
	cumulEquilibre,
	fonctionPublique,
	type Monde,
	type Scene,
	scene,
	systemeDe,
} from "./scenes";

function faitsFonctionPublique(
	sc: Scene,
	annee: number,
): FaitsFonctionPublique {
	const { preparation, projection } = fonctionPublique(sc);
	const a = projection.annees.find((x) => x.annee === annee);
	const poids = poidsDeLAnnee(preparation, annee);
	const groupes = { peu: { n: 0, s: 0 }, beaucoup: { n: 0, s: 0 } };
	// Âge de départ des civils partis pour ancienneté : les militaires et les invalides partent
	// bien plus tôt, pour d'autres raisons que l'âge légal.
	const ages = { n: 0, s: 0 };
	preparation.population.forEach((individu, k) => {
		const p = preparation.pensions[k] as Pension;
		if (Math.abs(p.liquidation.annee - annee) > 2) return;
		const c = individu.carriere;
		const d = detailFonctionPublique(p);
		// La pension de fonctionnaire seule, retraite additionnelle comprise : celle du privé est comptée ailleurs.
		const mensuelle = d ? (d.pensionAnnuelle + d.rafp) / 12 : 0;
		if (
			!c.fonctionPublique ||
			c.fonctionPublique.regime === "militaire" ||
			d?.motif === "invalidite" ||
			mensuelle === 0
		)
			return;
		ages.n += poids[k] as number;
		ages.s += ((poids[k] as number) * p.liquidation.age) / 4;
		const derniere =
			c.annees[p.liquidation.annee - 1 - (c.annees[0]?.annee ?? 0)];
		if (!derniere || derniere.primes === undefined) return;
		const part = derniere.primes / (derniere.salaireBrut - derniere.primes);
		const g = part >= SEUIL_PRIMES ? groupes.beaucoup : groupes.peu;
		g.n += poids[k] as number;
		g.s += (poids[k] as number) * mensuelle;
	});
	return {
		cotisants: a?.cotisants ?? 0,
		retraites: a?.retraites ?? 0,
		pensions: a?.pensions ?? 0,
		pensionMoyenne: a?.pensionMoyenne ?? 0,
		ageMoyenDepart: ages.n ? ages.s / ages.n : 0,
		nouveaux: {
			peuDePrimes: groupes.peu.n ? groupes.peu.s / groupes.peu.n : 0,
			beaucoupDePrimes: groupes.beaucoup.n
				? groupes.beaucoup.s / groupes.beaucoup.n
				: 0,
		},
	};
}

/** Une photographie sans ses tableaux par individu, complétée du système entier la même année. */
export function leger(r: Resultat, s: ScenarioMoteur): ResultatLeger {
	const sc = scene(s);
	const {
		pensionParIndividu: _p,
		poidsParIndividu: _w,
		cotisations,
		pensions,
		...reste
	} = r;
	return {
		...reste,
		cotisations: {
			resume: cotisations.resume,
			histogramme: cotisations.histogramme,
		},
		pensions: { resume: pensions.resume, histogramme: pensions.histogramme },
		fonctionPublique: faitsFonctionPublique(sc, r.anneeReference),
		systeme: systemeDe(s).find(
			(a) => a.annee === r.anneeReference,
		) as AnneeSysteme,
		cumulEquilibre: cumulEquilibre(s),
	};
}

/** Générations dont on regarde la durée de retraite, et combien de voisines on leur ajoute. */
export const GENERATIONS_VIES = [1970, 1985, 2000];
const VOISINES_VIES = 3;
const GRAINE_VIES = 20270;
/** Les vies ne dépendent pas du scénario : une fois par population. */
const viesDesMondes = new WeakMap<Monde, Vies>();

/** Durées de retraite et d'autonomie d'un scénario, par génération et cinquième de pension. */
export function vies(s: ScenarioMoteur): DureesDeVie[] {
	const sc = scene(s);
	let v = viesDesMondes.get(sc.monde);
	if (!v) {
		v = tirerVies(sc.preparation, LOIS_DE_MORTALITE, LOIS_AUTONOMIE, {
			annee: B.anneeReference + 1,
			graine: GRAINE_VIES,
		});
		viesDesMondes.set(sc.monde, v);
	}
	const tirees = v;
	return GENERATIONS_VIES.map((g) =>
		dureesDeVie(sc.preparation, tirees, [g - VOISINES_VIES, g + VOISINES_VIES]),
	);
}
