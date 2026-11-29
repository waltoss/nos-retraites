/** Les individus simulés montrés un par un : portraits de la page Carrières, vies d'exemple de la page Modèle. */
import {
	BAREMES_FRANCE as B,
	type Carriere,
	detailFonctionPublique,
	estIndependant,
	estSalarie,
	type Individu,
	moisParEtat,
	type Pension,
	valeur,
} from "@nos-retraites/engine";
import type { ScenarioMoteur } from "../leviers";
import { regimesVerseurs } from "../regimes";
import type {
	Exemple,
	FiltrePortraits,
	ResumePortrait,
	TrancheAge,
} from "./protocole";
import { DROIT, detail, scene, vue } from "./scenes";

/** Niveau de salaire et durée d'emploi d'une carrière avant le départ, pour l'habillage des portraits. */
function profil(
	c: Carriere,
	anneeDepart: number,
): { niveauSalaire: number; anneesEmploi: number } {
	let mois = 0;
	let somme = 0;
	for (const a of c.annees) {
		if (a.annee >= anneeDepart) break;
		const m = moisParEtat(a).emploi;
		// Les années d'artisan ou de commerçant ne sont pas des années de salaire.
		if (m === 0 || a.salaireBrut <= 0 || estIndependant(a)) continue;
		mois += m;
		// Salaire ramené à un temps plein sur l'année, en part du plafond de l'époque.
		somme +=
			(a.salaireBrut / (a.quotite ?? 1) / valeur(B.cnav.pass, a.annee)) * 12;
	}
	return { niveauSalaire: mois ? somme / mois : 0, anneesEmploi: mois / 12 };
}

const TRANCHES: Record<TrancheAge, [min: number, max: number]> = {
	seniors: [60, 96],
	actifs: [40, 59],
	jeunes: [20, 39],
};

/** Part des primes dans le traitement, la dernière année en poste avant le départ. */
function partPrimes(c: Carriere, anneeDepart: number): number {
	for (let k = c.annees.length - 1; k >= 0; k--) {
		const a = c.annees[k];
		if (a && a.annee < anneeDepart && a.primes !== undefined)
			return a.primes / Math.max(1, a.salaireBrut - a.primes);
	}
	return 0;
}

type Vue = ReturnType<typeof vue>;

/** Le portrait d'un individu : qui il est, ce qu'il touche avec la loi actuelle et dans le scénario. */
function resume(reference: Vue, courant: Vue, i: number): ResumePortrait {
	const c = (reference.population[i] as Individu).carriere;
	const r = reference.pensions[i] as Pension;
	const p = courant.pensions[i] as Pension;
	return {
		id: i,
		sexe: c.sexe,
		anneeNaissance: c.anneeNaissance,
		enfants: c.enfants.length,
		cadre: c.cadre,
		reference: { mensuelle: r.mensuelleBrute, age: r.liquidation.age },
		scenario: { mensuelle: p.mensuelleBrute, age: p.liquidation.age },
		poids: reference.poids[i] as number,
		represente: null,
		...profil(c, r.liquidation.annee),
		regimes: regimesVerseurs(r),
		...(c.fonctionPublique
			? {
					fonctionPublique: {
						...c.fonctionPublique,
						partPrimes: partPrimes(c, r.liquidation.annee),
					},
				}
			: {}),
	};
}

/**
 * Des portraits tirés dans la population filtrée, un au milieu de chaque part égale du poids :
 * la liste affichée ressemble à la population, sauf pour « les plus touchés ».
 */
export function portraits(
	s: ScenarioMoteur,
	filtre: FiltrePortraits,
	nombre: number,
): { portraits: ResumePortrait[]; total: number } {
	const reference = vue(scene(DROIT), filtre.champ);
	const courant = vue(scene(s), filtre.champ);
	const [ageMin, ageMax] = TRANCHES[filtre.ages];
	const tous: ResumePortrait[] = [];
	for (let i = 0; i < reference.population.length; i++) {
		const individu = reference.population[i] as Individu;
		const c = individu.carriere;
		const age = B.anneeReference - c.anneeNaissance;
		const poids = reference.poids[i] as number;
		if (age < ageMin || age > ageMax || poids === 0) continue;
		if (!reference.duChamp(c)) continue;
		if (filtre.sexe !== "tous" && c.sexe !== filtre.sexe) continue;
		const r = reference.pensions[i] as Pension;
		// Un fonctionnaire qui n'a pas encore pris son poste n'a rien à montrer.
		if (c.fonctionPublique && r.mensuelleBrute === 0) continue;
		tous.push(resume(reference, courant, i));
	}
	tous.sort((x, y) => x.reference.mensuelle - y.reference.mensuelle);
	const poids = (liste: ResumePortrait[]) =>
		liste.reduce((t, p) => t + p.poids, 0);
	/** Tranche de la liste triée, entre deux parts du poids total. */
	const tranche = (de: number, a: number) => {
		const total = poids(tous);
		let cumul = 0;
		return tous.filter((p) => {
			const milieu = (cumul + p.poids / 2) / total;
			cumul += p.poids;
			return milieu >= de && milieu < a;
		});
	};
	let choisis = tous;
	if (filtre.niveau === "bas") choisis = tranche(0, 1 / 3);
	else if (filtre.niveau === "milieu") choisis = tranche(1 / 3, 2 / 3);
	else if (filtre.niveau === "haut") choisis = tranche(2 / 3, 1.01);
	else if (filtre.niveau === "touches") {
		const effet = (p: ResumePortrait) =>
			Math.abs(p.scenario.mensuelle - p.reference.mensuelle) /
				Math.max(1, p.reference.mensuelle) +
			Math.abs(p.scenario.age - p.reference.age) / 40;
		choisis = [...tous]
			.sort((x, y) => effet(y) - effet(x))
			.slice(0, Math.max(nombre, Math.floor(tous.length / 10)));
	}
	// Tirage représentatif : un portrait au milieu de chaque part égale du poids total.
	const total = poids(choisis);
	const pris: ResumePortrait[] = [];
	let cumul = 0;
	let k = 0;
	for (const p of choisis) {
		cumul += p.poids;
		while (k < nombre && cumul >= ((k + 0.5) / nombre) * total) {
			if (pris[pris.length - 1] !== p) pris.push(p);
			k++;
		}
	}
	const part = filtre.niveau === "touches" ? null : total / pris.length;
	return {
		portraits: pris.map((p) => ({ ...p, represente: part })),
		total,
	};
}

/**
 * Deux vies du privé pour montrer le calcul : une carrière de salarié sans autre régime, et une
 * carrière passée en partie comme artisan ou commerçant. Chacune est la plus proche de la pension
 * médiane de ses semblables, parmi les générations qui viennent de partir.
 */
export function exemples(s: ScenarioMoteur): Exemple[] {
	const reference = vue(scene(DROIT));
	const courant = vue(scene(s));
	// Par type de carrière, les candidats et leurs années peu lisibles : sans emploi ou hors du modèle.
	const groupes: { i: number; creux: number }[][] = [[], []];
	reference.population.forEach((individu, i) => {
		const c = individu.carriere;
		const p = reference.pensions[i] as Pension;
		if (c.anneeNaissance < 1958 || c.anneeNaissance > 1962) return;
		if ((reference.poids[i] as number) === 0 || !reference.duChamp(c)) return;
		let prive = 0;
		let independant = 0;
		let creux = 0;
		for (const a of c.annees) {
			if (a.annee >= p.liquidation.annee) break;
			if (moisParEtat(a).emploi === 0) creux++;
			else if (estIndependant(a)) independant++;
			else if (estSalarie(a)) prive++;
			else creux++;
		}
		if (p.parRegime.rci?.versementUnique) return;
		if (independant === 0 && prive >= 38) groupes[0]?.push({ i, creux });
		else if (independant >= 10 && prive >= 10) groupes[1]?.push({ i, creux });
	});
	const choisis: Exemple[] = [];
	for (const candidats of groupes) {
		// Une vie lisible : le moins de creux qui laisse assez de candidats.
		let groupe: number[] = [];
		for (const seuil of [4, 8, 12, 20, 99]) {
			groupe = candidats.filter((c) => c.creux <= seuil).map((c) => c.i);
			if (groupe.length >= 5) break;
		}
		const tri = [...groupe].sort(
			(x, y) =>
				(reference.pensions[x] as Pension).mensuelleBrute -
				(reference.pensions[y] as Pension).mensuelleBrute,
		);
		const i = tri[Math.floor(tri.length / 2)];
		if (i === undefined) continue;
		choisis.push({
			resume: resume(reference, courant, i),
			detail: {
				id: i,
				champ: "prive",
				reference: detail(scene(DROIT), i),
				scenario: detail(scene(s), i),
			},
		});
	}
	const fonctionnaire = exempleFonctionnaire(s);
	if (fonctionnaire) choisis.push(fonctionnaire);
	return choisis;
}

/**
 * Un fonctionnaire de l'État pour montrer le calcul : sédentaire, sans invalidité, au moins trente
 * ans de services, le plus proche de la pension médiane de ses semblables.
 */
function exempleFonctionnaire(s: ScenarioMoteur): Exemple | null {
	const reference = vue(scene(DROIT), "public");
	const courant = vue(scene(s), "public");
	const candidats: number[] = [];
	reference.population.forEach((individu, i) => {
		const c = individu.carriere;
		const f = c.fonctionPublique;
		const p = reference.pensions[i] as Pension;
		if (!f || f.regime !== "sre" || f.categorie !== "sedentaire") return;
		if (f.ageInvalidite !== undefined) return;
		if (c.anneeNaissance < 1958 || c.anneeNaissance > 1962) return;
		if ((reference.poids[i] as number) === 0) return;
		if ((detailFonctionPublique(p)?.services ?? 0) < 120) return;
		candidats.push(i);
	});
	candidats.sort(
		(x, y) =>
			(reference.pensions[x] as Pension).mensuelleBrute -
			(reference.pensions[y] as Pension).mensuelleBrute,
	);
	const i = candidats[Math.floor(candidats.length / 2)];
	if (i === undefined) return null;
	return {
		resume: resume(reference, courant, i),
		detail: {
			id: i,
			champ: "public",
			reference: detail(scene(DROIT), i, "public"),
			scenario: detail(scene(s), i, "public"),
		},
	};
}
