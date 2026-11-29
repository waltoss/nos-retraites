import { createRng, graineIndividu } from "./rng.ts";

/**
 * Vie d'un individu : l'âge de son décès et celui où il perd son autonomie, tirés une fois.
 *
 * Le moteur compte les vivants par des poids (`poidsDeLAnnee`), qui contiennent déjà la mortalité :
 * les vies ne servent donc jamais aux finances. Elles servent aux durées (années de retraite, années
 * autonomes) et à leur dispersion, pesées par un poids fixe d'avant mortalité. Elles ne dépendent pas
 * du scénario : le rang de pension qui règle la mortalité est celui de la loi actuelle.
 *
 * Les âges de ce module sont des âges exacts, en années et fractions d'année. Les quotients de
 * l'Insee, eux, sont en âge atteint dans l'année : `quotients[t][a]` est la chance qu'une personne
 * en vie au 1er janvier de l'année où elle atteint l'âge a meure dans cette année. Au 1er janvier
 * elle a en moyenne a − 0,5 an : c'est le décalage d'une demi-année de `survieA` et `ageAuSeuil`.
 */

type Sexe = "F" | "H";

/** Dernier âge suivi : au-delà, plus personne. */
export const AGE_ULTIME = 110;

/** Ce qu'il faut pour écrire la loi de survie de n'importe quel groupe. */
export interface LoisDeMortalite {
	/**
	 * Quotients de mortalité par âge atteint dans l'année, une table tous les `pas` ans à partir de
	 * `anneeDebut` ; entre deux tables, interpolation du logarithme ; avant la première et après la
	 * dernière, la table la plus proche. Une seule table : la mortalité d'un moment, figée.
	 */
	anneeDebut: number;
	pas: number;
	quotients: Record<"femmes" | "hommes", number[][]>;
	/**
	 * Survie relative selon le vingtième de pension (0 = les plus basses) : chance d'être en vie à
	 * un âge, rapportée à celle de l'ensemble, à partir de `ageRelatif` où elle vaut 1.
	 */
	ageRelatif: number;
	relatif: Record<"femmes" | "hommes", number[][]>;
}

const cle = (sexe: Sexe) => (sexe === "F" ? "femmes" : "hommes");

/** Chance de mourir dans l'année où l'on atteint un âge, une année donnée, pour l'ensemble d'un sexe. */
export function quotient(
	lois: LoisDeMortalite,
	sexe: Sexe,
	annee: number,
	age: number,
): number {
	const tables = lois.quotients[cle(sexe)];
	const lire = (t: number[] | undefined) =>
		t ? (t[Math.min(t.length - 1, age)] ?? 1) : 1;
	if (tables.length < 2) return lire(tables[0]);
	const position = Math.max(
		0,
		Math.min(tables.length - 1, (annee - lois.anneeDebut) / lois.pas),
	);
	const i = Math.min(tables.length - 2, Math.floor(position));
	const avant = lire(tables[i]);
	const apres = lire(tables[i + 1]);
	if (avant <= 0 || apres <= 0) return Math.max(0, avant);
	const part = position - i;
	if (part === 0) return avant;
	if (part === 1) return apres;
	return Math.min(
		1,
		Math.exp((1 - part) * Math.log(avant) + part * Math.log(apres)),
	);
}

/**
 * Loi de survie d'une génération et d'un vingtième de pension, à lire avec `survieA`,
 * `ageAuSeuil` et `anneesRestantes`. `courbe[a]` est la part encore en vie au 1er janvier de
 * l'année où l'on atteint l'âge a, parmi ceux qui l'étaient à `depuis` (1 jusque-là). Une
 * génération traverse les années : son quotient à l'âge a est celui de l'année de naissance + a.
 */
export function loiDeSurvie(
	lois: LoisDeMortalite,
	sexe: Sexe,
	anneeNaissance: number,
	vingtieme: number,
	depuis = 0,
): Float64Array {
	const relatifs = lois.relatif[cle(sexe)];
	const table = relatifs[Math.max(0, Math.min(relatifs.length - 1, vingtieme))];
	const relatif = (age: number) =>
		age <= lois.ageRelatif || !table
			? 1
			: (table[Math.min(table.length - 1, age - lois.ageRelatif)] ?? 1);
	const courbe = new Float64Array(AGE_ULTIME + 2).fill(1);
	const debut = Math.max(0, Math.min(AGE_ULTIME, Math.floor(depuis + 0.5)));
	let ensemble = 1;
	const base = relatif(debut);
	for (let age = debut; age <= AGE_ULTIME; age++) {
		ensemble *= 1 - quotient(lois, sexe, anneeNaissance + age, age);
		// Une survie relative qui monte plus vite que l'ensemble ne baisse ne ressuscite personne.
		courbe[age + 1] = Math.min(
			courbe[age] as number,
			(ensemble * relatif(age + 1)) / base,
		);
	}
	courbe[AGE_ULTIME + 1] = 0;
	return courbe;
}

/** Part encore en vie à un âge exact. */
export function survieA(courbe: Float64Array, age: number): number {
	const x = Math.max(0, Math.min(courbe.length - 1, age + 0.5));
	const i = Math.min(courbe.length - 2, Math.floor(x));
	return (
		(courbe[i] as number) +
		(x - i) * ((courbe[i + 1] as number) - (courbe[i] as number))
	);
}

/** Âge exact où une loi de survie passe sous un seuil. */
export function ageAuSeuil(courbe: Float64Array, seuil: number): number {
	for (let i = 0; i < courbe.length - 1; i++) {
		const avant = courbe[i] as number;
		const apres = courbe[i + 1] as number;
		// Strictement sous le seuil : un seuil de 1 donne l'âge où la courbe commence à baisser.
		if (apres < seuil)
			return i - 0.5 + (avant > apres ? (avant - seuil) / (avant - apres) : 0);
	}
	return courbe.length - 1.5;
}

/** Nombre moyen d'années encore à vivre pour une personne en vie à un âge exact. */
export function anneesRestantes(courbe: Float64Array, age: number): number {
	const base = survieA(courbe, age);
	if (base <= 0) return 0;
	// Trapèzes entre l'âge demandé, puis chaque 1er janvier.
	let borne = age;
	let hauteur = base;
	let annees = 0;
	for (let i = Math.floor(age + 0.5) + 1; i < courbe.length; i++) {
		const suivante = i - 0.5;
		const h = courbe[i] as number;
		annees += ((hauteur + h) / 2) * (suivante - borne);
		borne = suivante;
		hauteur = h;
	}
	return annees / base;
}

/** Âge exact au décès d'une personne en vie à `depuis`, selon sa longévité (entre 0 et 1). */
export function ageAuDeces(
	courbe: Float64Array,
	depuis: number,
	longevite: number,
): number {
	return Math.max(
		depuis,
		ageAuSeuil(courbe, survieA(courbe, depuis) * (1 - longevite)),
	);
}

/** Les penchants de vie d'un individu, tirés de son identifiant : les mêmes à chaque calcul. */
export function penchantsDeVie(
	graine: number,
	id: number,
): { longevite: number; autonomie: number } {
	// Graine décalée : ces tirages ne doivent rien à ceux de la carrière.
	const rng = createRng(graineIndividu(graine ^ 0x5bd1e995, id));
	return { longevite: rng.next(), autonomie: rng.next() };
}

/**
 * Ce qu'il faut pour dire si et quand un individu perd son autonomie, par sexe et par cinquième
 * de pension de la Drees. Les cinquièmes mêlent femmes et hommes : `seuils` donne, pour chaque
 * sexe, le rang de pension (entre 0 et 1, parmi les personnes du même sexe) où l'on change de
 * cinquième.
 */
export interface LoisAutonomie {
	/** La chance de perdre son autonomie avant de mourir monte en ligne droite entre ces deux âges de décès. */
	ageDebut: number;
	ageFin: number;
	seuils: Record<"femmes" | "hommes", number[]>;
	/** Cette chance pour un décès à `ageFin` ou après, plafonnée à 1. */
	niveau: Record<"femmes" | "hommes", number[]>;
	/** Durée moyenne entre la perte d'autonomie et le décès, en années. */
	duree: Record<"femmes" | "hommes", number[]>;
}

/**
 * Âge exact où un individu perd son autonomie, ou `null` s'il la garde jusqu'au bout. Elle se perd
 * d'autant plus souvent que l'on meurt âgé, et précède le décès d'une durée tirée du même penchant.
 */
export function ageDePerteAutonomie(
	lois: LoisAutonomie,
	sexe: Sexe,
	/** Rang de pension parmi les personnes du même sexe, entre 0 et 1. */
	rang: number,
	ageDeces: number,
	autonomie: number,
): number | null {
	const s = cle(sexe);
	const seuils = lois.seuils[s];
	let groupe = seuils.findIndex((x) => rang < x);
	if (groupe < 0) groupe = seuils.length;
	const pente = Math.max(
		0,
		Math.min(1, (ageDeces - lois.ageDebut) / (lois.ageFin - lois.ageDebut)),
	);
	const chance = Math.min(1, (lois.niveau[s][groupe] ?? 0) * pente);
	if (autonomie >= chance) return null;
	// Parmi ceux qui la perdent, le penchant rapporté à la chance est encore un tirage entre 0 et 1.
	const duree =
		-(lois.duree[s][groupe] ?? 0) * Math.log(1 - autonomie / chance);
	return Math.max(lois.ageDebut, ageDeces - duree);
}
