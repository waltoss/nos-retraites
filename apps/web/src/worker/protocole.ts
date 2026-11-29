/**
 * Ce que le site peut demander au moteur, et ce qu'il reçoit. Le moteur tourne dans un Web Worker :
 * rien d'autre que ces messages ne passe entre lui et les pages, et les saisies restent dans le navigateur.
 */
import type {
	AnneeSysteme,
	Carriere,
	CompteCarriere,
	DureesDeVie,
	EcartDecile,
	Pension,
	Projection,
	ProjectionCapitalisation,
	RegimeFonctionPublique,
	Resultat,
	StatutFonctionnaire,
} from "@nos-retraites/engine";
import type { ScenarioMoteur } from "../leviers";

export type ResultatLeger = Omit<
	Resultat,
	"cotisations" | "pensions" | "pensionParIndividu" | "poidsParIndividu"
> & {
	cotisations: Omit<Resultat["cotisations"], "valeurs">;
	pensions: Omit<Resultat["pensions"], "valeurs">;
	/** L'équation du système entier, tous régimes, l'année photographiée. */
	systeme: AnneeSysteme;
	fonctionPublique: FaitsFonctionPublique;
	/**
	 * Écart de solde du système entier face à la loi actuelle, cumulé jusqu'à la fin
	 * de la projection, en euros de l'année de référence et sans intérêts.
	 */
	cumulEquilibre: number;
};

/** Les fonctionnaires civils de l'État, des collectivités et des hôpitaux, l'année photographiée. */
export interface FaitsFonctionPublique {
	cotisants: number;
	retraites: number;
	/** Pensions versées dans l'année, en euros. */
	pensions: number;
	/** Pension mensuelle moyenne des retraités. */
	pensionMoyenne: number;
	ageMoyenDepart: number;
	/**
	 * Première pension mensuelle de ceux qui partent autour de cette année-là (cinq années groupées),
	 * selon que leurs primes pèsent moins ou plus que le seuil, en part du traitement.
	 */
	nouveaux: { peuDePrimes: number; beaucoupDePrimes: number };
}

/** Part du traitement à partir de laquelle un fonctionnaire a « beaucoup de primes ». */
export const SEUIL_PRIMES = 0.3;

export type TrancheAge = "seniors" | "actifs" | "jeunes";

/** Qui l'on regarde dans la population : les salariés du privé ou les fonctionnaires. */
export type ChampSimule = "prive" | "public";

export interface FiltrePortraits {
	/** Absent, les salariés du privé. */
	champ?: ChampSimule;
	sexe: "F" | "H" | "tous";
	niveau: "tous" | "bas" | "milieu" | "haut" | "touches";
	ages: TrancheAge;
}

export interface ResumePortrait {
	id: number;
	sexe: "F" | "H";
	anneeNaissance: number;
	enfants: number;
	cadre: boolean;
	reference: { mensuelle: number; age: number };
	scenario: { mensuelle: number; age: number };
	/** Nombre de personnes réelles que cet individu représente. */
	poids: number;
	/** Personnes réelles dont ce portrait tient lieu dans la liste affichée ; null si le tirage n'est pas représentatif. */
	represente: number | null;
	/** Salaire moyen à temps plein sur la carrière, en part du plafond. */
	niveauSalaire: number;
	anneesEmploi: number;
	/** Régimes qui lui versent une pension ou un capital, avec la loi actuelle. */
	regimes: string[];
	/** Pour un fonctionnaire : son régime, sa catégorie et le poids de ses primes dans son traitement. */
	fonctionPublique?: StatutFonctionnaire & { partPrimes: number };
}

export interface DetailPortrait {
	id: number;
	champ: ChampSimule;
	reference: { carriere: Carriere; compte: CompteCarriere; pension: Pension };
	scenario: { carriere: Carriere; compte: CompteCarriere; pension: Pension };
}

/** Ce que l'utilisateur dit de lui : rien d'autre ne sert à trouver les carrières qui lui ressemblent. */
export interface ProfilMoi {
	anneeNaissance: number;
	sexe: "F" | "H";
	/** Salaire brut mensuel de l'année de référence, ramené à un temps plein ; primes comprises pour un fonctionnaire. */
	salaireMensuel: number;
	/** Présent pour un fonctionnaire : son régime. */
	regime?: RegimeFonctionPublique;
}

/** Premier quartile, médiane et troisième quartile. */
export type Fourchette = [bas: number, mediane: number, haut: number];

export interface ResultatMoi {
	/** Carrières simulées retenues. */
	effectif: number;
	/** Bornes des salaires mensuels et des années de naissance retenus. */
	salaires: [min: number, max: number];
	generations: [min: number, max: number];
	reference: { age: Fourchette; pension: Fourchette };
	scenario: { age: Fourchette; pension: Fourchette };
	/** Écart moyen, personne par personne, entre le scénario et la loi actuelle ; l'âge en trimestres entiers. */
	ecart: { age: number; pension: number };
	/** Ce que la pension devient après le départ, en euros constants. */
	suite: { reference: SuitePension; scenario: SuitePension };
}

/** Pension mensuelle du milieu à chaque âge, de l'âge de départ du milieu à 80 ans. */
export interface SuitePension {
	ageDebut: number;
	pensions: number[];
}

/** Une vie choisie pour montrer le calcul pas à pas : son portrait et tout son détail. */
export interface Exemple {
	resume: ResumePortrait;
	detail: DetailPortrait;
}

export type Requete =
	| { type: "init"; taille: number }
	| { type: "run"; id: number; scenario: ScenarioMoteur; annee: number }
	| {
			type: "decisions";
			id: number;
			scenarios: ScenarioMoteur[];
			annee: number;
	  }
	| {
			type: "portraits";
			id: number;
			scenario: ScenarioMoteur;
			filtre: FiltrePortraits;
			nombre: number;
	  }
	| {
			type: "portrait";
			id: number;
			scenario: ScenarioMoteur;
			individu: number;
			champ?: ChampSimule;
	  }
	| { type: "projection"; id: number; scenario: ScenarioMoteur }
	| { type: "exemples"; id: number; scenario: ScenarioMoteur }
	| { type: "vies"; id: number; scenario: ScenarioMoteur }
	| { type: "moi"; id: number; scenario: ScenarioMoteur; profil: ProfilMoi };

export type Reponse =
	| { type: "ready" }
	| {
			type: "result";
			id: number;
			reference: ResultatLeger;
			courant: ResultatLeger;
			ecarts: EcartDecile[];
	  }
	| {
			type: "decisions";
			id: number;
			reference: ResultatLeger;
			resultats: ResultatLeger[];
	  }
	| {
			type: "portraits";
			id: number;
			portraits: ResumePortrait[];
			/** Personnes réelles représentées par l'ensemble où les portraits sont tirés. */
			total: number;
	  }
	| { type: "portrait"; id: number; detail: DetailPortrait }
	| { type: "exemples"; id: number; exemples: Exemple[] }
	| { type: "moi"; id: number; resultat: ResultatMoi | null }
	| {
			type: "vies";
			id: number;
			/** Années de naissance regardées, chacune avec les trois générations d'avant et d'après. */
			generations: number[];
			reference: DureesDeVie[];
			courant: DureesDeVie[];
	  }
	| {
			type: "projection";
			id: number;
			reference: Projection;
			courant: Projection;
			systeme: { reference: AnneeSysteme[]; courant: AnneeSysteme[] };
			/** L'étage par capitalisation du scénario, s'il en a un. */
			capitalisation: ProjectionCapitalisation | null;
			anneeEffet: number;
	  };
