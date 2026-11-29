/**
 * Recoupement des vies (`vie.ts`) : ce que le moteur donne face à ce que publient l'Insee et la
 * Drees, avant d'afficher quoi que ce soit.
 *
 * 1. Les lois seules : espérance de vie à 60 et 65 ans de l'ensemble (Insee, projections 2026),
 *    puis par vingtième de niveau de vie (Insee, tables 2020-2024), sans et avec l'atténuation.
 * 2. Avec la population simulée : âge moyen au décès et durée de retraite par cinquième de pension
 *    et par sexe, aux conditions de mortalité de 2017, face à la Drees (Études et Résultats n° 1327).
 * 3. Les tirages : la moyenne des âges tirés pour chaque individu face au calcul exact.
 * 4. La perte d'autonomie : part de ceux qui la perdent, âge moyen à ce moment et années de
 *    retraite sans elle, aux conditions de 2017, face à la Drees. La part est ce sur quoi le
 *    tirage est réglé ; l'âge et la durée n'ont pas été visés.
 * 5. Les vies tirées face aux quotients complets de l'Insee : part d'une génération encore en vie
 *    à 65, 75, 85 et 95 ans, tous niveaux de pension confondus.
 * 6. Les vies tirées face aux poids qui servent aux finances : survivants entre 65 et 85 ans
 *    d'une génération, en tout puis pour les pensions basses et hautes.
 * 7. Ceux qui meurent avant la retraite : part des décès entre 30 et 64 ans par vingtième, tables
 *    de l'Insee 2020-2024 face aux lois du moteur.
 *
 * Entrées : data/references/mortalite-projetee.json, mortalite-par-age.json, mortalite.json, autonomie.json.
 * Sorties : aucune, tout est affiché.
 * À relancer : après build/vie.ts ou tout changement de `vie.ts` et `vies.ts`.
 */
import autonomie from "../../data/references/autonomie.json" with {
	type: "json",
};
import mortalite from "../../data/references/mortalite.json" with {
	type: "json",
};
import parAge from "../../data/references/mortalite-par-age.json" with {
	type: "json",
};
import projetee from "../../data/references/mortalite-projetee.json" with {
	type: "json",
};
import {
	ageAuDeces,
	ageDePerteAutonomie,
	anneesRestantes,
	BAREMES_FRANCE as B,
	buildComptes,
	CHAMP_PRIVE,
	cleDe,
	generatePopulationEntiere,
	LOIS_DE_MORTALITE as LOIS,
	LOIS_AUTONOMIE,
	type LoisDeMortalite,
	loiDeSurvie,
	PYRAMIDES_PROJETEES,
	penchantsDeVie,
	poidsDeLAnnee,
	prepareProjection,
	SCENARIO_REFERENCE,
	STRATES,
	SURVIE_SELON_PENSION,
	survieA,
	tirerVies,
} from "../../packages/engine/src/index.ts";

type Sexe = "femmes" | "hommes";
const SEXES: Sexe[] = ["femmes", "hommes"];
const code = (s: Sexe) => (s === "femmes" ? "F" : "H") as "F" | "H";
const f = (x: number, n = 1) => x.toFixed(n).padStart(6);
const ligne = (...c: (string | number)[]) => console.log(c.join("  "));

/** La mortalité d'un moment : une seule table, la même chaque année. */
const moment = (
	quotients: Record<Sexe, number[]>,
	relatif = LOIS.relatif,
): LoisDeMortalite => ({
	...LOIS,
	quotients: { femmes: [quotients.femmes], hommes: [quotients.hommes] },
	relatif,
});

// 1a. L'ensemble, face aux espérances de vie publiées avec les projections.
console.log("\n1a. Espérance de vie du moment, ensemble (moteur | Insee)");
const central = projetee.scenarios.central as unknown as Record<
	Sexe,
	{ esperanceDeViePubliee: Record<string, number[]> }
>;
for (const annee of [2026, 2040, 2070]) {
	const lois = moment({
		femmes: Array.from({ length: 111 }, (_, a) =>
			LOIS.quotients.femmes.length ? loisQuotient("F", annee, a) : 1,
		),
		hommes: Array.from({ length: 111 }, (_, a) => loisQuotient("H", annee, a)),
	});
	for (const sexe of SEXES)
		for (const [age, cleInsee] of [
			[60, "a60Ans"],
			[65, "a65Ans"],
		] as const) {
			const neutre = lois.relatif[sexe].map((l) => l.map(() => 1));
			const e = anneesRestantes(
				loiDeSurvie(
					{ ...lois, relatif: { femmes: neutre, hommes: neutre } },
					code(sexe),
					1900,
					0,
					age,
				),
				age,
			);
			const insee =
				central[sexe].esperanceDeViePubliee[cleInsee]?.[
					annee - projetee.anneeDebut
				];
			ligne(annee, sexe.padEnd(7), `à ${age} ans`, f(e, 2), "|", insee ?? "?");
		}
}
function loisQuotient(sexe: "F" | "H", annee: number, age: number): number {
	const tables = LOIS.quotients[sexe === "F" ? "femmes" : "hommes"];
	const position = Math.max(
		0,
		Math.min(tables.length - 1, (annee - LOIS.anneeDebut) / LOIS.pas),
	);
	const i = Math.min(tables.length - 2, Math.floor(position));
	const a = tables[i]?.[age] ?? 1;
	const b = tables[i + 1]?.[age] ?? 1;
	const p = position - i;
	return Math.exp((1 - p) * Math.log(a) + p * Math.log(b));
}

// 1b. Par vingtième de niveau de vie, aux conditions de 2020-2024.
console.log(
	"\n1b. Espérance de vie à 60 ans par vingtième, 2020-2024 (Insee | sans atténuation | moteur)",
);
const tables = parAge.quotients as unknown as Record<
	Sexe,
	Record<string, number[]>
>;
const survies = parAge.survie as unknown as Record<
	Sexe,
	Record<string, number[]>
>;
const publiees = mortalite.parNiveauDeVie.periodes[
	"2020-2024"
] as unknown as Record<
	Sexe,
	Record<string, { esperanceDeVie: Record<string, number> }>
>;
const ensemble2022 = {
	femmes: tables.femmes.ensemble as number[],
	hommes: tables.hommes.ensemble as number[],
};
const sansAttenuation = (sexe: Sexe) =>
	Array.from({ length: 20 }, (_, v) => {
		const t = survies[sexe][`v${String(v + 1).padStart(2, "0")}`] as number[];
		const e = survies[sexe].ensemble as number[];
		const r = (a: number) => (t[a] as number) / (e[a] as number);
		return Array.from(
			{ length: t.length - LOIS.ageRelatif },
			(_, i) => r(LOIS.ageRelatif + i) / r(LOIS.ageRelatif),
		);
	});
const brut = moment(ensemble2022, {
	femmes: sansAttenuation("femmes"),
	hommes: sansAttenuation("hommes"),
});
const attenue = moment(ensemble2022);
for (const sexe of SEXES)
	for (const v of [0, 4, 9, 14, 19]) {
		const e = (lois: LoisDeMortalite) =>
			anneesRestantes(loiDeSurvie(lois, code(sexe), 1900, v, 60), 60);
		const insee =
			publiees[sexe][`v${String(v + 1).padStart(2, "0")}`]?.esperanceDeVie[
				"60"
			];
		ligne(
			sexe.padEnd(7),
			`v${String(v + 1).padStart(2, "0")}`,
			f(insee ?? 0, 2),
			"|",
			f(e(brut), 2),
			"|",
			f(e(attenue), 2),
		);
	}

// 2. La population simulée, aux conditions de 2017, face à la Drees.
const population = generatePopulationEntiere(SCENARIO_REFERENCE, B);
const prep = prepareProjection(
	population,
	B,
	{},
	{
		debut: B.anneeReference,
		fin: 2070,
		pyramides: PYRAMIDES_PROJETEES,
		champ: CHAMP_PRIVE,
		survie: SURVIE_SELON_PENSION,
		anneeEffet: 2028,
		comptes: buildComptes(population, B),
	},
);
const observe = projetee.observe as unknown as Record<
	Sexe,
	{ quotients: number[][] }
>;
const en2017 = moment({
	femmes: observe.femmes.quotients[0] as number[],
	hommes: observe.hommes.quotients[0] as number[],
});
const cle = cleDe(CHAMP_PRIVE);
/** Générations qui partent autour d'aujourd'hui : la mortalité selon la pension les a peu triées. */
const GENERATIONS = [1958, 1964];
type Ligne = {
	k: number;
	sexe: Sexe;
	pension: number;
	depart: number;
	poids: number;
	vingtieme: number;
	naissance: number;
};
const lignes: Ligne[] = [];
population.forEach((individu, k) => {
	const c = individu.carriere;
	const p = prep.pensions[k];
	if (!p || !prep.releve[k] || p.mensuelleBrute <= 0) return;
	if (c.anneeNaissance < (GENERATIONS[0] as number)) return;
	if (c.anneeNaissance > (GENERATIONS[1] as number)) return;
	lignes.push({
		k,
		sexe: c.sexe === "F" ? "femmes" : "hommes",
		pension: p.mensuelleBrute,
		depart: (prep.montants.ageDebut[k] as number) / 4,
		poids:
			CHAMP_PRIVE.part(65, c.sexe, c.anneeNaissance + 65, c) /
			(prep.simules.get(cle(individu)) ?? 1),
		vingtieme: prep.vingtiemes[k] as number,
		naissance: c.anneeNaissance,
	});
});
// Cinquièmes de pension tous sexes confondus, comme la Drees.
lignes.sort((x, y) => x.pension - y.pension);
const total = lignes.reduce((t, l) => t + l.poids, 0);
let cumul = 0;
const cinquieme = new Map<number, number>();
for (const l of lignes) {
	cinquieme.set(l.k, Math.min(4, Math.floor((5 * cumul) / total)));
	cumul += l.poids;
}
const drees = autonomie.parQuintile as unknown as Record<
	Sexe,
	Record<
		string,
		{ poidsPct: number; ageMoyenDepart: number; dureeEspereeRetraite: number }
	>
>;
console.log(
	`\n2. Générations ${GENERATIONS.join("-")}, mortalité de 2017 : part du groupe, âge de départ, durée de retraite, âge au décès (moteur | Drees, générations 1946-1950)`,
);
const courbes = new Map<string, Float64Array>();
const courbe2017 = (l: Ligne) => {
	const c = `${l.sexe}${l.vingtieme}`;
	let x = courbes.get(c);
	if (!x) {
		x = loiDeSurvie(en2017, code(l.sexe), 1900, l.vingtieme, 30);
		courbes.set(c, x);
	}
	return x;
};
for (const sexe of SEXES) {
	const duSexe = lignes.filter((l) => l.sexe === sexe);
	const poidsSexe = duSexe.reduce((t, l) => t + l.poids, 0);
	for (let q = 0; q < 5; q++) {
		const groupe = duSexe.filter((l) => cinquieme.get(l.k) === q);
		const w = groupe.reduce((t, l) => t + l.poids, 0);
		const moyenne = (g: (l: Ligne) => number) =>
			groupe.reduce((t, l) => t + l.poids * g(l), 0) / (w || 1);
		const depart = moyenne((l) => l.depart);
		const duree = moyenne((l) => anneesRestantes(courbe2017(l), l.depart));
		const d = drees[sexe][`q${q + 1}`];
		ligne(
			sexe.padEnd(7),
			`q${q + 1}`,
			`${f((100 * w) / poidsSexe)} % | ${f(d?.poidsPct ?? 0)} %`,
			`  départ ${f(depart)} | ${f(d?.ageMoyenDepart ?? 0)}`,
			`  durée ${f(duree)} | ${f(d?.dureeEspereeRetraite ?? 0)}`,
			`  décès ${f(depart + duree)} | ${f((d?.ageMoyenDepart ?? 0) + (d?.dureeEspereeRetraite ?? 0))}`,
		);
	}
}

// 3. Les tirages : chaque individu reçoit un âge de décès, leur moyenne doit redonner le calcul exact.
console.log(
	"\n3. Durée de retraite des mêmes générations, mortalité projetée de leur génération : calcul exact | moyenne des âges tirés",
);
const GRAINE = 20270;
for (const sexe of SEXES)
	for (let q = 0; q < 5; q++) {
		const groupe = lignes.filter(
			(l) => l.sexe === sexe && cinquieme.get(l.k) === q,
		);
		const w = groupe.reduce((t, l) => t + l.poids, 0) || 1;
		let exact = 0;
		let tire = 0;
		for (const l of groupe) {
			const courbe = loiDeSurvie(
				LOIS,
				code(l.sexe),
				l.naissance,
				l.vingtieme,
				l.depart,
			);
			exact += l.poids * anneesRestantes(courbe, l.depart);
			tire +=
				l.poids *
				(ageAuDeces(
					courbe,
					l.depart,
					penchantsDeVie(GRAINE, (population[l.k] as { id: number }).id)
						.longevite,
				) -
					l.depart);
		}
		ligne(
			sexe.padEnd(7),
			`q${q + 1}`,
			`${String(groupe.length).padStart(5)} individus`,
			f(exact / w, 2),
			"|",
			f(tire / w, 2),
		);
	}

// 4. La perte d'autonomie, aux conditions de 2017, par cinquième de pension de la Drees.
console.log(
	"\n4. Perte d'autonomie, mortalité de 2017 : part qui la perd, âge moyen à ce moment, années de retraite autonomes (moteur | Drees)",
);
const apa = autonomie.parQuintile as unknown as Record<
	Sexe,
	Record<
		string,
		{
			dureeEspereeRetraiteSansApa: number;
			dureeEspereeRetraite: number;
			tousLieux: { partBeneficiairesPct: number; ageMoyenEntreeApa: number };
		}
	>
>;
const TIRAGES = 40;
for (const sexe of SEXES) {
	const seuils = LOIS_AUTONOMIE.seuils[sexe];
	for (let q = 0; q < 5; q++) {
		let poids = 0;
		let perdent = 0;
		let age = 0;
		let autonomes = 0;
		let retraite = 0;
		for (const l of lignes) {
			if (l.sexe !== sexe) continue;
			const rang = (l.vingtieme + 0.5) / 20;
			const groupe = seuils.findIndex((x) => rang < x);
			if ((groupe < 0 ? 4 : groupe) !== q) continue;
			const courbe = courbe2017(l);
			const p = penchantsDeVie(GRAINE, (population[l.k] as { id: number }).id);
			for (let t = 0; t < TIRAGES; t++) {
				const deces = ageAuDeces(
					courbe,
					l.depart,
					(p.longevite + t / TIRAGES) % 1,
				);
				const perte = ageDePerteAutonomie(
					LOIS_AUTONOMIE,
					code(sexe),
					rang,
					deces,
					(p.autonomie + t * 0.6180339887) % 1,
				);
				const w = l.poids / TIRAGES;
				poids += w;
				retraite += w * (deces - l.depart);
				autonomes +=
					w * (Math.max(l.depart, Math.min(deces, perte ?? deces)) - l.depart);
				if (perte !== null) {
					perdent += w;
					age += w * Math.max(l.depart, perte);
				}
			}
		}
		const d = apa[sexe][`q${q + 1}`];
		ligne(
			sexe.padEnd(7),
			`q${q + 1}`,
			`part ${f((100 * perdent) / (poids || 1))} % | ${f(d?.tousLieux.partBeneficiairesPct ?? 0)} %`,
			`  âge ${f(age / (perdent || 1))} | ${f(d?.tousLieux.ageMoyenEntreeApa ?? 0)}`,
			`  part autonome de la retraite ${f((100 * autonomes) / (retraite || 1))} % | ${f((100 * (d?.dureeEspereeRetraiteSansApa ?? 0)) / (d?.dureeEspereeRetraite || 1))} %`,
		);
	}
}

// 5. Les vies tirées face aux quotients complets de l'Insee.
const vies = tirerVies(prep, LOIS, LOIS_AUTONOMIE, {
	annee: B.anneeReference + 1,
	graine: GRAINE,
});
const complets = projetee.scenarios.central as unknown as Record<
	Sexe,
	{ quotients: number[][] }
>;
/** Part d'une génération en vie au 1er janvier 2026 qui l'est encore au 1er janvier de l'année de ses `age` ans. */
const survieInsee = (sexe: Sexe, naissance: number, age: number) => {
	let s = 1;
	for (let annee = B.anneeReference + 1; annee < naissance + age; annee++)
		s *=
			1 -
			(complets[sexe].quotients[
				Math.min(annee, projetee.anneeFin) - projetee.anneeDebut
			]?.[annee - naissance] ?? 1);
	return s;
};
const poidsFixe = (k: number) => {
	const individu = population[k];
	if (!individu || !prep.releve[k]) return 0;
	const c = individu.carriere;
	return (
		CHAMP_PRIVE.part(65, c.sexe, c.anneeNaissance + 65, c) /
		(prep.simules.get(cle(individu)) ?? 1)
	);
};
console.log(
	"\n5. Encore en vie à 65, 75, 85, 95 ans parmi ceux qui le sont en 2026 (vies tirées | Insee, quotients complets)",
);
for (const centre of [1970, 1985, 2000])
	for (const sexe of SEXES) {
		const ages = [65, 75, 85, 95];
		const tire = ages.map(() => 0);
		const insee = ages.map(() => 0);
		let total = 0;
		population.forEach((individu, k) => {
			const c = individu.carriere;
			if (Math.abs(c.anneeNaissance - centre) > 3) return;
			if ((c.sexe === "F" ? "femmes" : "hommes") !== sexe) return;
			const w = poidsFixe(k);
			if (w <= 0) return;
			total += w;
			ages.forEach((age, i) => {
				let vivants = 0;
				for (let t = 0; t < STRATES; t++)
					if ((vies.deces[k * STRATES + t] as number) > age - 0.5) vivants++;
				tire[i] = (tire[i] as number) + (w * vivants) / STRATES;
				insee[i] =
					(insee[i] as number) + w * survieInsee(sexe, c.anneeNaissance, age);
			});
		});
		ligne(
			`nés vers ${centre}`,
			sexe.padEnd(7),
			ages
				.map(
					(age, i) =>
						`${age} ans ${f((100 * (tire[i] as number)) / total)} % | ${f((100 * (insee[i] as number)) / total)} %`,
				)
				.join("   "),
		);
	}

// 6. Les vies tirées face aux poids des finances, génération 1960 : en 2025 elle a 65 ans.
console.log(
	"\n6. Génération 1957-1963 : survivants à 75, 85 et 95 ans pour 100 à 65 ans (vies tirées | poids des finances)",
);
const anneeDe = (naissance: number, age: number) => naissance + age;
const poidsParAnnee = new Map<number, Float64Array>();
const poidsEn = (annee: number) => {
	let p = poidsParAnnee.get(annee);
	if (!p) {
		p = poidsDeLAnnee(prep, annee);
		poidsParAnnee.set(annee, p);
	}
	return p;
};
for (const sexe of SEXES)
	for (const [nom, garde] of [
		["tous", () => true],
		["pensions basses (5 premiers vingtièmes)", (v: number) => v < 5],
		["pensions hautes (5 derniers vingtièmes)", (v: number) => v >= 15],
	] as const) {
		const ages = [75, 85, 95];
		const tire = ages.map(() => 0);
		const poids = ages.map(() => 0);
		let base = 0;
		let basePoids = 0;
		population.forEach((individu, k) => {
			const c = individu.carriere;
			if (Math.abs(c.anneeNaissance - 1960) > 3) return;
			if ((c.sexe === "F" ? "femmes" : "hommes") !== sexe) return;
			if (!garde(prep.vingtiemes[k] as number)) return;
			const w = poidsFixe(k);
			if (w <= 0) return;
			// Les vies : parmi les strates en vie à 65 ans.
			for (let t = 0; t < STRATES; t++) {
				const deces = vies.deces[k * STRATES + t] as number;
				if (deces <= 64.5) continue;
				base += w;
				ages.forEach((age, i) => {
					if (deces > age - 0.5) tire[i] = (tire[i] as number) + w;
				});
			}
			// Les poids : ce que l'individu pèse l'année de ses 65 ans, puis plus tard.
			basePoids += poidsEn(
				Math.max(B.anneeReference, anneeDe(c.anneeNaissance, 65)),
			)[k] as number;
			ages.forEach((age, i) => {
				poids[i] =
					(poids[i] as number) +
					(poidsEn(Math.min(2070, anneeDe(c.anneeNaissance, age)))[
						k
					] as number);
			});
		});
		ligne(
			sexe.padEnd(7),
			nom.padEnd(40),
			ages
				.map(
					(age, i) =>
						`${age} ans ${f((100 * (tire[i] as number)) / (base || 1))} | ${f((100 * (poids[i] as number)) / (basePoids || 1))}`,
				)
				.join("   "),
		);
	}

// 6 bis. Pourquoi les poids perdent plus de monde que les vies : ce n'est pas la mortalité. Les deux
// lisent la même survie relative selon la pension ; l'écart vient de la part du champ, qui change
// avec l'âge pour un même individu, et des pyramides, qui comptent aussi les migrations.
console.log(
	"\n6 bis. Entre 65 et 75 ans, génération 1957-1963 : survie relative selon la pension (poids | vies), puis part du champ à 75 ans rapportée à celle de 65 ans",
);
for (const sexe of SEXES)
	for (const [nom, garde] of [
		["pensions basses", (v: number) => v < 5],
		["pensions hautes", (v: number) => v >= 15],
	] as const) {
		const vingtiemes = Array.from({ length: 20 }, (_, v) => v).filter(garde);
		const moyenne = (g: (v: number) => number) =>
			vingtiemes.reduce((t, v) => t + g(v), 0) / vingtiemes.length;
		const desPoids = moyenne(
			(v) =>
				SURVIE_SELON_PENSION(code(sexe), v, 75) /
				SURVIE_SELON_PENSION(code(sexe), v, 65),
		);
		const desVies = moyenne(
			(v) =>
				(LOIS.relatif[sexe][v]?.[75 - LOIS.ageRelatif] ?? 1) /
				(LOIS.relatif[sexe][v]?.[65 - LOIS.ageRelatif] ?? 1),
		);
		let a65 = 0;
		let a75 = 0;
		population.forEach((individu, k) => {
			const c = individu.carriere;
			if (Math.abs(c.anneeNaissance - 1960) > 3 || !prep.releve[k]) return;
			if ((c.sexe === "F" ? "femmes" : "hommes") !== sexe) return;
			if (!garde(prep.vingtiemes[k] as number)) return;
			a65 += CHAMP_PRIVE.part(65, c.sexe, c.anneeNaissance + 65, c);
			a75 += CHAMP_PRIVE.part(75, c.sexe, c.anneeNaissance + 75, c);
		});
		ligne(
			sexe.padEnd(7),
			nom.padEnd(16),
			`survie relative ${f(desPoids, 3)} | ${f(desVies, 3)}`,
			`  part du champ ${f(a75 / (a65 || 1), 3)}`,
		);
	}

// 7. Ceux qui meurent avant la retraite, aux conditions de 2020-2024.
console.log(
	"\n7. Décès entre 30 et 64 ans pour 100 personnes de 30 ans, 2020-2024 (Insee | moteur, écart atténué)",
);
for (const sexe of SEXES)
	for (const v of [0, 4, 9, 14, 19]) {
		const t = survies[sexe][`v${String(v + 1).padStart(2, "0")}`] as number[];
		const insee = 1 - (t[64] as number) / (t[30] as number);
		const courbe = loiDeSurvie(attenue, code(sexe), 1900, v, 29.5);
		const moteur = 1 - survieA(courbe, 63.5) / survieA(courbe, 29.5);
		ligne(
			sexe.padEnd(7),
			`v${String(v + 1).padStart(2, "0")}`,
			`${f(100 * insee)} % | ${f(100 * moteur)} %`,
		);
	}
