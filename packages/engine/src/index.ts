/**
 * Interface publique du moteur. Tout ce qui n'est pas exporté ici est un détail d'implémentation
 * et peut changer sans prévenir.
 *
 * Le chemin habituel : `generatePopulationEntiere` → `prepareProjection` → `projeter` ou
 * `photographier`, puis `computeSysteme` pour passer du champ simulé au système entier.
 * Une pension seule : `computePension`. Le vocabulaire est défini dans `CONTEXT.md`.
 */

// biome-ignore-all assist/source/organizeImports: sections ordonnées à la main, dans l'ordre où on en a besoin

// --- Carrières, pensions et vocabulaire de base ---
export type {
	AffiliationId,
	AgeTrimestres,
	AnneeCarriere,
	Carriere,
	CategorieFonctionnaire,
	DetailAgircArrco,
	DetailCnav,
	DetailFonctionPublique,
	DetailRci,
	DetailRegime,
	DetailsParRegime,
	Duree,
	Etat,
	Individu,
	Liquidation,
	MetierIndependant,
	Pension,
	Profil,
	RegimeFonctionPublique,
	RegimeId,
	Sexe,
	StatutFonctionnaire,
} from "./types.ts";
export {
	detail,
	detailFonctionPublique,
	estIndependant,
	estSalarie,
	moisParEtat,
	profilDepuis,
} from "./types.ts";

// --- Modèle : affiliations, régimes, décisions ---
export type {
	Affiliation,
	Liquide,
	Modele,
	OptionsLiquidation,
	Regime,
} from "./affiliation.ts";
export { reglesGenerationFonctionPublique } from "./affiliations/fonctionPublique.ts";
export type { CompteCarriere, Cumul } from "./compte.ts";
export { cumulJusqua, ouvrirCompte } from "./compte.ts";
export type { Decisions, Depart } from "./decisions.ts";
export { DECISIONS } from "./decisions.ts";
export type { OptionsPension } from "./liquidation.ts";
export {
	buildCompte,
	computeCotisations,
	computePension,
	cotisationsAnnee,
} from "./liquidation.ts";
export { MODELE } from "./modele.ts";
export {
	salaireAnnuelMoyen,
	trimestresManquants,
	trimestresMda,
} from "./regimes/cnav.ts";
export type { GenerationFonctionnaire } from "./regimes/fonctionPublique.ts";
export { computeFonctionPublique } from "./regimes/fonctionPublique.ts";

// --- Barèmes et règles d'un scénario ---
export { BAREMES_FICTIFS } from "./baremes/fictifs.ts";
export { BAREMES_FRANCE } from "./baremes/france.ts";
export { BAREME_INDEPENDANTS } from "./baremes/independants.ts";
export type {
	BaremeAgircArrco,
	BaremeCnav,
	BaremeFonctionPublique,
	BaremeGeneration,
	BaremeIndependants,
	Baremes,
	SerieAnnuelle,
} from "./baremes/types.ts";
export { baremeGeneration, valeur } from "./baremes/types.ts";
export type { Ecretement, ReglesScenario } from "./regles.ts";
export {
	appliquerRegles,
	avanceDebut,
	ecreter,
	reglesGeneration,
	reglesUniverselles,
} from "./regles.ts";

// --- Population : générateur, hypothèses, pondération ---
export { carriereType, generateCarriere } from "./generateur/carriere.ts";
export type {
	ComportementDepart,
	Facteurs,
	Hypotheses,
} from "./generateur/hypotheses.ts";
export { HYPOTHESES } from "./generateur/hypotheses.ts";
export {
	HYPOTHESES_INDEPENDANTS,
	revenuRelatif,
} from "./generateur/hypothesesIndependants.ts";
export { HYPOTHESES_PUBLIQUES } from "./generateur/hypothesesPubliques.ts";
export {
	HYPOTHESES_SALARIES_AGRICOLES,
	partSalariesAgricoles,
} from "./generateur/hypothesesSalariesAgricoles.ts";
export type { Champ, Pyramide } from "./ponderation.ts";
export { departDuChamp, pensionDuChamp, ponderer } from "./ponderation.ts";
export { CHAMP_PUBLIC } from "./population/fonctionPublique.ts";
export type { Demographie, SurvieRelative } from "./population/france.ts";
export {
	CHAMP_PRIVE,
	NIVEAUX_DEMOGRAPHIE,
	PYRAMIDE_FRANCE,
	PYRAMIDES_PROJETEES,
	pyramidesProjetees,
	SURVIE_SELON_PENSION,
	trancheDeDuree,
} from "./population/france.ts";

// --- Simulation : population synthétique et photographie de l'année de référence ---
export type {
	EcartDecile,
	GroupeSexe,
	Resultat,
	Scenario,
} from "./simulation.ts";
export {
	buildComptes,
	compareScenarios,
	GENERATIONS_PONDEREES,
	generatePopulation,
	generatePopulationEntiere,
	generatePopulationPublique,
	runSimulation,
	SCENARIO_PUBLIC,
	SCENARIO_REFERENCE,
} from "./simulation.ts";

// --- Projection : un scénario dans le temps ---
export type {
	AnneeProjetee,
	GenerationProjetee,
	OptionsProjection,
	Preparation,
	Projection,
	PyramidesProjetees,
} from "./projection.ts";
export {
	cleDe,
	computePensions,
	indexation,
	pensionVersee,
	photographier,
	poidsDeLAnnee,
	prepareProjection,
	projeter,
	rechamper,
	runProjection,
} from "./projection.ts";

// --- Système entier : bloc résiduel, ressources, réserves, capitalisation ---
export type { AnneeCadrage, AnneeSysteme, Cadrage } from "./systeme.ts";
export { CADRAGE_COR, computeSysteme } from "./systeme.ts";
export type {
	Assiette,
	PosteId,
	PosteRessources,
	RessourceNouvelle,
} from "./ressources.ts";
export {
	ASSIETTES,
	ajouterRessources,
	CALCULS_RESSOURCES,
	POSTES_RESSOURCES,
	SOURCE_RESSOURCES,
} from "./ressources.ts";
export type {
	AnneeReserve,
	FluxRegime,
	HypothesesReserve,
} from "./reserve.ts";
export {
	ajouterInterets,
	cadrerFlux,
	fluxComplementaire,
	PATRIMOINE_SYSTEME,
	projeterReserve,
	RESERVE_AGIRC_ARRCO,
} from "./reserve.ts";
export type {
	AnneeCapitalisation,
	Capitalisation,
	GenerationCapitalisation,
	ProjectionCapitalisation,
} from "./capitalisation.ts";
export {
	appliquerCapitalisation,
	facteurDeRente,
	projeterCapitalisation,
	RENDEMENTS_CAPITALISATION,
	SOURCES_CAPITALISATION,
} from "./capitalisation.ts";

// --- Vies : âge au décès et perte d'autonomie de chacun ---
export {
	LOIS_AUTONOMIE,
	LOIS_DE_MORTALITE,
	SOURCE_LOIS_AUTONOMIE,
	SOURCE_LOIS_DE_MORTALITE,
} from "./population/vie.ts";
export type { LoisAutonomie, LoisDeMortalite } from "./vie.ts";
export {
	AGE_ULTIME,
	ageAuDeces,
	ageAuSeuil,
	ageDePerteAutonomie,
	anneesRestantes,
	loiDeSurvie,
	penchantsDeVie,
	quotient,
	survieA,
} from "./vie.ts";
export type { DureeDeVie, DureesDeVie, Vies } from "./vies.ts";
export { dureesDeVie, STRATES, tirerVies } from "./vies.ts";

// --- Utilitaires : aléa reproductible et statistiques pondérées ---
export type { Rng } from "./rng.ts";
export { createRng, graineIndividu } from "./rng.ts";
export type { Histogramme, Resume } from "./stats.ts";
export { histogramme, moyenne, resume } from "./stats.ts";
