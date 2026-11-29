/**
 * Lois de mortalité du moteur (packages/engine/src/population/vie.data.json), pour tirer la vie
 * de chaque individu (`vie.ts`).
 *
 * Deux sources :
 * - les quotients de mortalité projetés de l'Insee, hypothèse centrale, par sexe, année et âge
 *   atteint dans l'année (data/references/mortalite-projetee.json). On en garde une table tous les
 *   cinq ans à partir de 2026 : le moteur interpole le logarithme entre deux. 2026 est la première
 *   année lissée par l'Insee ; les années 2023 à 2025 du fichier sont des quotients bruts ;
 * - les tables par vingtième de niveau de vie de l'Insee (data/references/mortalite-par-age.json),
 *   dont on tire la survie de chaque vingtième rapportée à celle de l'ensemble, à partir de 30 ans.
 *   Le modèle classe par pension, pas par niveau de vie du ménage : l'écart est atténué du même
 *   exposant que pour les poids de la projection (`build/mortalite.ts`), puis recentré pour que
 *   la moyenne des vingt vingtièmes soit celle de l'ensemble à chaque âge.
 *
 * Et la perte d'autonomie, d'après la Drees (data/references/autonomie.json : part des retraités
 * qui perçoivent un jour l'allocation personnalisée d'autonomie et durée moyenne de perception,
 * par sexe et cinquième de pension, mortalité de 2017). La source ne donne aucune répartition par
 * âge : on suppose que la chance de perdre son autonomie avant de mourir monte en ligne droite
 * avec l'âge du décès, de `AGE_DEBUT_APA` à `AGE_FIN_APA`, et on règle son niveau, groupe par
 * groupe, pour retrouver la part publiée. Les deux âges ont été choisis pour approcher l'âge
 * moyen d'entrée publié, qui n'est pas visé directement (`bun scripts/validate/vies.ts`).
 *
 * Entrées : data/references/mortalite-projetee.json, mortalite-par-age.json, autonomie.json.
 * Sorties : packages/engine/src/population/vie.data.json.
 * À relancer : après toute correction de ces références ; puis validate/vies.ts.
 */

import apa from "../../data/references/autonomie.json" with { type: "json" };
import parAge from "../../data/references/mortalite-par-age.json" with {
	type: "json",
};
import projetee from "../../data/references/mortalite-projetee.json" with {
	type: "json",
};
import { ecrireJson } from "../lib/sortie.ts";

/** Le même exposant que `build/mortalite.ts` : les deux mécanismes racontent la même mortalité. */
const ATTENUATION = 0.6;
const ANNEE_DEBUT = 2026;
const PAS = 5;
const AGE_MAX = 110;
/** Avant cet âge, le niveau de vie mesuré est surtout celui des parents. */
const AGE_RELATIF = 30;

type Sexe = "femmes" | "hommes";
const SEXES: Sexe[] = ["femmes", "hommes"];
const chiffres = (x: number, n: number) => Number(x.toPrecision(n));

const central = projetee.scenarios.central as unknown as Record<
	Sexe,
	{ quotients: number[][] }
>;
const annees: number[] = [];
for (let a = ANNEE_DEBUT; a <= projetee.anneeFin; a += PAS) annees.push(a);
const quotients = (sexe: Sexe) =>
	annees.map((annee) => {
		const ligne = central[sexe].quotients[annee - projetee.anneeDebut];
		if (!ligne) throw new Error(`Pas de quotients pour ${annee}`);
		return Array.from({ length: AGE_MAX + 1 }, (_, age) =>
			chiffres(ligne[age] ?? 1, 5),
		);
	});

const survie = parAge.survie as unknown as Record<
	Sexe,
	Record<string, number[]>
>;
const dernierAge = parAge.ages.length - 1;
const relatif = (sexe: Sexe) => {
	const ensemble = survie[sexe].ensemble as number[];
	const brut = Array.from({ length: 20 }, (_, v) => {
		const t = survie[sexe][`v${String(v + 1).padStart(2, "0")}`] as number[];
		const rapport = (age: number) =>
			(t[age] as number) / (ensemble[age] as number);
		return Array.from(
			{ length: dernierAge - AGE_RELATIF + 1 },
			(_, i) =>
				(rapport(AGE_RELATIF + i) / rapport(AGE_RELATIF)) ** ATTENUATION,
		);
	});
	// Vingt groupes de même taille : leur moyenne doit rester l'ensemble.
	return brut.map((ligne) =>
		ligne.map((x, i) =>
			chiffres(x / (brut.reduce((t, l) => t + (l[i] as number), 0) / 20), 5),
		),
	);
};

// Perte d'autonomie : niveau réglé sur la part de bénéficiaires de chaque groupe de la Drees.
const AGE_DEBUT_APA = 60;
const AGE_FIN_APA = 95;
const observe = projetee.observe as unknown as Record<
	Sexe,
	{ quotients: number[][] }
>;
const groupes = apa.parQuintile as unknown as Record<
	Sexe,
	Record<
		string,
		{
			poidsPct: number;
			ageMoyenDepart: number;
			tousLieux: {
				partBeneficiairesPct: number;
				dureeMoyenneApaBeneficiaires: number;
			};
		}
	>
>;
const Q = ["q1", "q2", "q3", "q4", "q5"];
const relatifs = { femmes: relatif("femmes"), hommes: relatif("hommes") };
/** Part de chaque âge de décès parmi ceux qui sont en vie au départ, mortalité de 2017. */
const deces = (sexe: Sexe, v: number, depart: number) => {
	const q = observe[sexe].quotients[0] as number[];
	const r = (age: number) =>
		age <= AGE_RELATIF
			? 1
			: ((relatifs[sexe][v] as number[])[
					Math.min(dernierAge, age) - AGE_RELATIF
				] as number);
	const courbe = [1];
	let ensemble = 1;
	for (let age = 0; age <= AGE_MAX; age++) {
		ensemble *= 1 - (q[Math.min(q.length - 1, age)] as number);
		courbe.push(Math.min(courbe[age] as number, ensemble * r(age + 1)));
	}
	courbe[AGE_MAX + 1] = 0;
	const debut = Math.floor(depart + 0.5);
	return Array.from({ length: AGE_MAX + 1 - debut }, (_, i) => ({
		age: debut + i,
		part:
			((courbe[debut + i] as number) - (courbe[debut + i + 1] as number)) /
			(courbe[debut] as number),
	}));
};
const pente = (age: number) =>
	Math.max(
		0,
		Math.min(1, (age - AGE_DEBUT_APA) / (AGE_FIN_APA - AGE_DEBUT_APA)),
	);
const autonomie = (sexe: Sexe) => {
	const total = Q.reduce((t, q) => t + (groupes[sexe][q]?.poidsPct ?? 0), 0);
	// Les cinquièmes de la Drees mêlent femmes et hommes : chaque sexe y a sa part, d'où des seuils
	// de rang propres à chaque sexe (31 % des femmes sont dans le premier cinquième, 9 % des hommes).
	const seuils: number[] = [];
	let cumul = 0;
	const niveau = Q.map((q) => {
		const g = groupes[sexe][q];
		if (!g) throw new Error(`Groupe ${q} absent`);
		const bas = cumul;
		cumul += g.poidsPct / total;
		seuils.push(chiffres(cumul, 4));
		const morts = Array.from({ length: 20 }, (_, v) => ({
			poids: Math.max(0, Math.min(cumul, (v + 1) / 20) - Math.max(bas, v / 20)),
			v,
		}))
			.filter((x) => x.poids > 0)
			.flatMap((x) =>
				deces(sexe, x.v, g.ageMoyenDepart).map((d) => ({
					age: d.age,
					part: (d.part * x.poids) / (cumul - bas),
				})),
			);
		const part = (k: number) =>
			morts.reduce((t, d) => t + d.part * Math.min(1, k * pente(d.age)), 0);
		const cible = g.tousLieux.partBeneficiairesPct / 100;
		let min = 0;
		let max = 50;
		for (let i = 0; i < 60; i++) {
			const k = (min + max) / 2;
			if (part(k) < cible) min = k;
			else max = k;
		}
		return chiffres((min + max) / 2, 4);
	});
	return {
		seuils: seuils.slice(0, 4),
		niveau,
		duree: Q.map(
			(q) => groupes[sexe][q]?.tousLieux.dureeMoyenneApaBeneficiaires ?? 0,
		),
	};
};
const autonomies = { femmes: autonomie("femmes"), hommes: autonomie("hommes") };

const sortie = {
	source: `${projetee.source} ; ${parAge.source}`,
	urls: [projetee.url, parAge.url],
	date: projetee.date,
	hypothese: "centrale",
	attenuation: ATTENUATION,
	anneeDebut: ANNEE_DEBUT,
	pas: PAS,
	quotients: { femmes: quotients("femmes"), hommes: quotients("hommes") },
	ageRelatif: AGE_RELATIF,
	relatif: relatifs,
	autonomie: {
		source: apa.source,
		url: apa.url,
		date: apa.date,
		ageDebut: AGE_DEBUT_APA,
		ageFin: AGE_FIN_APA,
		seuils: {
			femmes: autonomies.femmes.seuils,
			hommes: autonomies.hommes.seuils,
		},
		niveau: {
			femmes: autonomies.femmes.niveau,
			hommes: autonomies.hommes.niveau,
		},
		duree: { femmes: autonomies.femmes.duree, hommes: autonomies.hommes.duree },
	},
};
await ecrireJson("packages/engine/src/population/vie.data.json", sortie);
for (const sexe of SEXES)
	console.log(
		sexe,
		`: ${annees.length} tables de ${annees[0]} à ${annees.at(-1)} ; survie relative à 85 ans, du vingtième le plus modeste au plus aisé :`,
		[0, 4, 9, 14, 19]
			.map((v) => sortie.relatif[sexe][v]?.[85 - AGE_RELATIF])
			.join(" "),
	);
for (const sexe of SEXES)
	console.log(
		sexe,
		": niveau de la perte d'autonomie par cinquième de pension :",
		sortie.autonomie.niveau[sexe].join(" "),
	);
