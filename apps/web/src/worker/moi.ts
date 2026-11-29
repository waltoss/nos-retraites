/** « Et moi » : ce que deviennent, dans un scénario, les carrières simulées qui ressemblent à l'utilisateur. */
import {
	BAREMES_FRANCE as B,
	estIndependant,
	type Individu,
	moisParEtat,
	type Pension,
	type Preparation,
	pensionVersee,
} from "@nos-retraites/engine";
import type { ScenarioMoteur } from "../leviers";
import type {
	ChampSimule,
	Fourchette,
	ProfilMoi,
	ResultatMoi,
	SuitePension,
} from "./protocole";
import { DROIT, fonctionPublique, type Scene, scene, vue } from "./scenes";

const AGE_FIN_SUITE = 80;

const quartiles = (valeurs: number[]): Fourchette => {
	const tri = [...valeurs].sort((x, y) => x - y);
	const q = (p: number) => tri[Math.round(p * (tri.length - 1))] ?? 0;
	return [q(0.25), q(0.5), q(0.75)];
};
const MIN_RESSEMBLANTS = 40;

/** Les carrières simulées qui ressemblent à l'utilisateur, et ce qu'elles deviennent dans le scénario. */
export function moi(s: ScenarioMoteur, profil: ProfilMoi): ResultatMoi | null {
	const champ: ChampSimule = profil.regime ? "public" : "prive";
	const reference = vue(scene(DROIT), champ);
	const courant = vue(scene(s), champ);
	const preparationDe = (sc: Scene) =>
		champ === "public" ? fonctionPublique(sc).preparation : sc.preparation;
	// Les fonctionnaires simulés sont moins nombreux : on élargit un peu la génération.
	const ecartMax = profil.regime ? 3 : 2;
	const minimum = profil.regime ? 25 : MIN_RESSEMBLANTS;
	const candidats: { i: number; salaire: number; distance: number }[] = [];
	reference.population.forEach((individu, i) => {
		const c = individu.carriere;
		if (c.sexe !== profil.sexe || !reference.duChamp(c)) return;
		if (profil.regime && c.fonctionPublique?.regime !== profil.regime) return;
		if (Math.abs(c.anneeNaissance - profil.anneeNaissance) > ecartMax) return;
		const a = c.annees[B.anneeReference - (c.annees[0]?.annee ?? 0)];
		if (!a || a.salaireBrut <= 0 || estIndependant(a)) return;
		const mois = moisParEtat(a).emploi;
		if (mois < 6) return;
		const salaire = a.salaireBrut / (a.quotite ?? 1) / mois;
		candidats.push({
			i,
			salaire,
			distance: Math.abs(Math.log(salaire / profil.salaireMensuel)),
		});
	});
	if (candidats.length < minimum) return null;
	candidats.sort((x, y) => x.distance - y.distance);
	// À 10 % près du salaire indiqué, ou les plus proches s'ils sont trop peu nombreux.
	const proches = candidats.filter((c) => c.distance < Math.log(1.1));
	const retenus =
		proches.length >= minimum ? proches : candidats.slice(0, minimum);
	const lire = (sc: { pensions: Pension[] }) => {
		const pensions = retenus.map((c) => sc.pensions[c.i] as Pension);
		return {
			age: quartiles(pensions.map((p) => p.liquidation.age)),
			pension: quartiles(pensions.map((p) => p.mensuelleBrute)),
		};
	};
	const ecarts = retenus.map((c) => {
		const r = reference.pensions[c.i] as Pension;
		const p = courant.pensions[c.i] as Pension;
		return {
			age: p.liquidation.age - r.liquidation.age,
			pension: p.mensuelleBrute - r.mensuelleBrute,
		};
	});
	// La pension de chacun à un âge donné : sa première pension, puis ce que la revalorisation
	// et la valeur du point en font. Qui n'est pas encore parti compte pour sa première pension.
	const suite = (prep: Preparation, ageDepart: number): SuitePension => {
		const ageDebut = Math.min(AGE_FIN_SUITE, Math.ceil(ageDepart / 4));
		const pensions: number[] = [];
		for (let age = ageDebut; age <= AGE_FIN_SUITE; age++)
			pensions.push(
				quartiles(
					retenus.map((c) => {
						const p = prep.pensions[c.i] as Pension;
						const naissance = (prep.population[c.i] as Individu).carriere
							.anneeNaissance;
						const depart = pensionVersee(prep, c.i, p.liquidation.annee);
						const versee = pensionVersee(prep, c.i, naissance + age);
						return depart && versee !== null
							? (p.mensuelleBrute * versee) / depart
							: p.mensuelleBrute;
					}),
				)[1],
			);
		return { ageDebut, pensions };
	};
	const lus = { reference: lire(reference), scenario: lire(courant) };
	const generations = retenus.map(
		(c) => (reference.population[c.i] as Individu).carriere.anneeNaissance,
	);
	const salaires = retenus.map((c) => c.salaire);
	return {
		effectif: retenus.length,
		salaires: [Math.min(...salaires), Math.max(...salaires)],
		generations: [Math.min(...generations), Math.max(...generations)],
		...lus,
		suite: {
			reference: suite(preparationDe(scene(DROIT)), lus.reference.age[1]),
			scenario: suite(preparationDe(scene(s)), lus.scenario.age[1]),
		},
		ecart: {
			age: Math.round(ecarts.reduce((t, e) => t + e.age, 0) / ecarts.length),
			pension: ecarts.reduce((t, e) => t + e.pension, 0) / ecarts.length,
		},
	};
}
