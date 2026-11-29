/**
 * Les scénarios déjà calculés. Générer une population et liquider ses pensions prend l'essentiel
 * du temps : ce module décide ce qui se garde (une population par jeu de facteurs, une préparation
 * par scénario, les projections à la demande) et ce qui s'oublie. Le reste du worker demande une
 * scène et ne sait rien de ce cache.
 */
import {
	type AnneeSysteme,
	ajouterInterets,
	ajouterRessources,
	appliquerCapitalisation,
	BAREMES_FRANCE as B,
	buildComptes,
	type Carriere,
	CHAMP_PRIVE,
	CHAMP_PUBLIC,
	type CompteCarriere,
	computePensions,
	computeSysteme,
	type Facteurs,
	generatePopulationEntiere,
	generatePopulationPublique,
	type Individu,
	type Pension,
	type Preparation,
	type Projection,
	type ProjectionCapitalisation,
	prepareProjection,
	projeter,
	projeterCapitalisation,
	pyramidesProjetees,
	rechamper,
	reglesUniverselles,
	SCENARIO_REFERENCE,
	SURVIE_SELON_PENSION,
} from "@nos-retraites/engine";
import { ANNEE_EFFET, type ScenarioMoteur } from "../leviers";
import type { ChampSimule } from "./protocole";

const FIN_PROJECTION = 2070;

export interface Monde {
	population: Individu[];
	comptes: CompteCarriere[];
}

/** Un scénario prêt à être regardé : sa population, ses pensions, ses trajectoires. */
export interface Scene {
	scenario: ScenarioMoteur;
	monde: Monde;
	preparation: Preparation;
	projection: Projection | null;
	/** Les fonctionnaires du même scénario, préparés à la demande. */
	fonctionPublique: { preparation: Preparation; projection: Projection } | null;
	systeme: AnneeSysteme[] | null;
	/** Projections de la capitalisation déjà calculées, par réglage. */
	capitalisations: Map<string, ProjectionCapitalisation>;
}

let taille = SCENARIO_REFERENCE.taille;
const mondes = new Map<string, Monde>();
let publique: Individu[] | null = null;
const scenes = new Map<string, Scene>();
let pensionsReference: Pension[] | null = null;
/** La loi actuelle : le scénario auquel tout est comparé. */
export const DROIT: ScenarioMoteur = {
	regles: {},
	facteurs: {},
	demographie: {},
};

/** Une population par jeu de facteurs ; ils ne changent les carrières qu'à partir de l'année d'effet. */
function monde(facteurs: Facteurs): Monde {
	const cle = JSON.stringify(facteurs);
	let m = mondes.get(cle);
	if (!m) {
		// Une seule population : les salariés du privé, que les facteurs d'emploi touchent, puis
		// les fonctionnaires, les mêmes dans tous les scénarios.
		publique ??= generatePopulationPublique(B);
		const population = generatePopulationEntiere(
			{ ...SCENARIO_REFERENCE, taille, facteurs, anneeEffet: ANNEE_EFFET },
			B,
			publique,
		);
		m = { population, comptes: buildComptes(population, B) };
		if (mondes.size >= 4) {
			const ancienne = [...mondes.keys()].find((k) => k !== "{}");
			if (ancienne) mondes.delete(ancienne);
		}
		mondes.set(cle, m);
	}
	return m;
}

/**
 * Ce qui change les carrières et les pensions. Les ressources nouvelles et la capitalisation
 * s'ajoutent après coup : les régler ne recalcule pas la population.
 */
const coeur = (s: ScenarioMoteur): ScenarioMoteur => ({
	regles: s.regles,
	facteurs: s.facteurs,
	demographie: s.demographie,
});

/** Le scénario prêt à être regardé ; calculé une fois, puis gardé tant qu'il sert. */
export function scene(complet: ScenarioMoteur): Scene {
	const s = coeur(complet);
	const cle = JSON.stringify(s);
	let sc = scenes.get(cle);
	if (!sc) {
		const base = monde({});
		if (!pensionsReference)
			pensionsReference = computePensions(base.population, B, {}, base.comptes);
		const sansFacteur = Object.keys(s.facteurs).length === 0;
		const m = sansFacteur ? base : monde(s.facteurs);
		sc = {
			scenario: s,
			monde: m,
			preparation: prepareProjection(m.population, B, s.regles, {
				debut: B.anneeReference,
				fin: FIN_PROJECTION,
				pyramides: pyramidesProjetees(s.demographie),
				champ: CHAMP_PRIVE,
				survie: SURVIE_SELON_PENSION,
				anneeEffet: ANNEE_EFFET,
				comptes: m.comptes,
				// Avant la réforme les carrières sont les mêmes : les pensions déjà liquidées aussi.
				pensionsReference: sansFacteur ? pensionsReference : undefined,
			}),
			projection: null,
			fonctionPublique: null,
			systeme: null,
			capitalisations: new Map(),
		};
		if (scenes.size >= 4) {
			const ancienne = [...scenes.keys()].find(
				(k) => k !== JSON.stringify(DROIT),
			);
			if (ancienne) scenes.delete(ancienne);
		}
		scenes.set(cle, sc);
	}
	return sc;
}

export function trajectoires(sc: Scene): Projection {
	if (!sc.projection) sc.projection = projeter(sc.preparation);
	return sc.projection;
}

/** Les fonctionnaires dans un scénario : la même population, regardée dans leur champ. */
export function fonctionPublique(sc: Scene) {
	if (!sc.fonctionPublique) {
		const preparation = rechamper(sc.preparation, CHAMP_PUBLIC);
		sc.fonctionPublique = { preparation, projection: projeter(preparation) };
	}
	return sc.fonctionPublique;
}

/** Le scénario étendu au système entier, année par année. */
function systeme(sc: Scene): AnneeSysteme[] {
	if (!sc.systeme) {
		// Les autres régimes ne suivent que les règles communes à tous : on projette aussi
		// le scénario sans ses règles propres au privé, quand il en a.
		const communes = reglesUniverselles(sc.scenario.regles);
		const universel =
			Object.keys(communes).length === Object.keys(sc.scenario.regles).length
				? sc
				: scene({ ...sc.scenario, regles: communes });
		sc.systeme = computeSysteme(
			trajectoires(scene(DROIT)),
			trajectoires(sc),
			undefined,
			trajectoires(universel),
			{
				reference: fonctionPublique(scene(DROIT)).projection,
				scenario: fonctionPublique(sc).projection,
			},
		);
	}
	return sc.systeme;
}

/** L'étage par capitalisation d'un scénario, projeté sur les salariés du privé. */
export function capitalisation(
	s: ScenarioMoteur,
): ProjectionCapitalisation | null {
	const c = s.capitalisation;
	if (!c || c.taux <= 0) return null;
	const sc = scene(s);
	const cle = JSON.stringify(c);
	let p = sc.capitalisations.get(cle);
	if (!p) {
		p = projeterCapitalisation(sc.preparation, c);
		if (sc.capitalisations.size >= 4) sc.capitalisations.clear();
		sc.capitalisations.set(cle, p);
	}
	return p;
}

/**
 * Le système entier d'un scénario complet : ses règles, puis ses ressources nouvelles et sa
 * capitalisation, enfin les intérêts que ses soldes successifs font rapporter ou coûter.
 */
export function systemeDe(s: ScenarioMoteur): AnneeSysteme[] {
	let annees = ajouterRessources(systeme(scene(s)), s.ressources);
	const p = capitalisation(s);
	if (p && s.capitalisation)
		annees = appliquerCapitalisation(annees, p, s.capitalisation);
	return ajouterInterets(annees);
}

/** Écart de solde du système entier face à la loi actuelle, cumulé sur la projection, sans intérêts. */
export function cumulEquilibre(s: ScenarioMoteur): number {
	const reference = systeme(scene(DROIT));
	return systemeDe(s).reduce(
		(t, a, i) => t + a.solde - (reference[i]?.solde ?? a.solde),
		0,
	);
}

/**
 * La population dans un scénario : ses carrières, ses pensions, ses poids l'année de référence.
 * Elle est une ; `duChamp` dit qui est montré quand on regarde les salariés du privé ou les fonctionnaires.
 */
export function vue(sc: Scene, champ: ChampSimule = "prive") {
	const fonctionnaires = champ === "public";
	return {
		population: sc.monde.population,
		comptes: sc.monde.comptes,
		pensions: sc.preparation.pensions,
		poids: sc.monde.population.map((i) => i.poids) as ArrayLike<number>,
		duChamp: (c: Carriere) =>
			(c.fonctionPublique !== undefined) === fonctionnaires,
	};
}

/** La carrière, le compte et la pension d'un individu dans un scénario. */
export function detail(sc: Scene, i: number, champ?: ChampSimule) {
	const v = vue(sc, champ);
	return {
		carriere: (v.population[i] as Individu).carriere,
		compte: v.comptes[i] as CompteCarriere,
		pension: v.pensions[i] as Pension,
	};
}

/** Change la taille de la population : tout ce qui était calculé est oublié, la loi actuelle est recalculée. */
export function reinitialiser(nouvelleTaille: number): void {
	taille = nouvelleTaille;
	mondes.clear();
	scenes.clear();
	pensionsReference = null;
	scene(DROIT);
}
