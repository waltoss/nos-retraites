/** Paramètres légaux normalisés, tels que le moteur les consomme. Les valeurs viennent de data/baremes. */

/** Une valeur par année civile ; se lit avec `valeur`, qui prolonge la série hors de sa plage. */
export type SerieAnnuelle = Readonly<Record<number, number>>;

/** Paramètres du régime général qui dépendent de l'année de naissance. Âges et durées en trimestres. */
export interface BaremeGeneration {
	/** Âge légal d'ouverture des droits, en trimestres. */
	ageLegal: number;
	/** Durée d'assurance requise pour le taux plein, en trimestres. */
	dureeRequise: number;
	/** Âge du taux plein automatique, en trimestres. */
	ageTauxPleinAutomatique: number;
	/** Nombre de meilleures années du salaire annuel moyen, quand il diffère de la règle générale. */
	nbMeilleuresAnnees?: number;
	/** Durée de référence de la proratisation, quand elle diffère de la durée requise. */
	dureeProratisation?: number;
	/** Départs anticipés pour carrière longue ouverts à cette génération. */
	carriereLongue?: ReadonlyArray<BorneCarriereLongue>;
}

/** Une porte de la retraite anticipée pour carrière longue. */
export interface BorneCarriereLongue {
	/** Il faut avoir commencé à cotiser avant la fin de l'année civile de cet âge. */
	debutAvant: number;
	/** Âge de départ possible, en trimestres. */
	age: number;
	/** Durée cotisée ou réputée cotisée exigée, en trimestres. */
	dureeCotisee: number;
}

/** Barème du régime général (Cnav) : séries annuelles et paramètres par génération. */
export interface BaremeCnav {
	/** Plafond annuel de la Sécurité sociale, en euros. */
	pass: SerieAnnuelle;
	/** SMIC horaire brut, en euros. */
	smicHoraire: SerieAnnuelle;
	/** Coefficients de revalorisation des salaires portés au compte, vers l'année de référence. */
	coefficientsRevalorisation: SerieAnnuelle;
	parGeneration: Readonly<Record<number, BaremeGeneration>>;
	nbMeilleuresAnnees: number;
	tauxPlein: number;
	/** Points de taux perdus par trimestre manquant (0,625 point = 0.00625). */
	decoteParTrimestre: number;
	decoteTrimestresMax: number;
	/** Majoration de pension par trimestre de surcote. */
	surcoteParTrimestre: number;
	/** Trimestres de majoration de durée d'assurance par enfant, attribués à la mère. */
	mdaParEnfant: number;
	majorationTroisEnfants: number;
	/** Conditions communes de la retraite anticipée pour carrière longue ; absentes, elle n'existe pas. */
	carriereLongue?: {
		/** Trimestres cotisés exigés avant la fin de l'année civile de l'âge de début. */
		trimestresDebut: number;
		/** Trimestres non cotisés comptés comme cotisés, au plus, sur toute la carrière. */
		plafondsReputes: {
			chomage: number;
			maladie: number;
			avpf: number;
			/** Trimestres de majoration pour enfants comptés comme cotisés. */
			majorationsEnfants: number;
		};
		/** Première année de départ où les majorations pour enfants comptent. */
		majorationsEnfantsDepuis: number;
	};
	/** Jours indemnisés qui valident un trimestre assimilé. */
	/** Maternité : un trimestre par tranche de jours indemnisés, et au moins celui de l'accouchement. */
	joursParTrimestreAssimile: {
		chomage: number;
		maladie: number;
		maternite?: number;
	};
	/** Heures de SMIC nécessaires pour valider un trimestre, selon l'année. */
	heuresSmicParTrimestre(annee: number): number;
	minimumContributif: {
		annuel: number;
		annuelMajore: number;
		trimestresCotisesPourMajoration: number;
		/** Plafond annuel de la pension totale, tous régimes, au-delà duquel le minimum est écrêté. */
		plafondTousRegimesAnnuel: number | null;
	} | null;
	/**
	 * Minimum contributif des départs passés, en euros de l'année de référence ;
	 * rien pour l'année de référence et après, où `minimumContributif` s'applique.
	 */
	minimumContributifPasse?(annee: number):
		| {
				annuel: number;
				annuelMajore: number;
				plafondTousRegimesAnnuel: number | null;
		  }
		| undefined;
	/** Évolution du minimum contributif en euros constants selon l'année de départ, base 1 l'année de référence. */
	indiceMinimumContributif?(annee: number): number;
	/** Taux de cotisation vieillesse (salarié + employeur) de l'année de référence. */
	tauxCotisation: { plafonne: number; deplafonne: number };
}

/** Barème de la retraite complémentaire des salariés du privé (Agirc-Arrco). */
export interface BaremeAgircArrco {
	/**
	 * Points acquis sur une année de salaire, exprimés en points Agirc-Arrco
	 * (les points Arrco et Agirc d'avant 2019 sont convertis).
	 */
	pointsAnnee(
		annee: number,
		salaireBrut: number,
		pass: number,
		cadre: boolean,
	): number;
	/** Valeur de service du point pour l'année de référence, en euros. */
	valeurDeServiceDuPoint: number;
	/** Évolution de la valeur de service en euros constants, base 1 l'année de référence. Absente, elle suit les prix. */
	indiceValeurDeService?: SerieAnnuelle;
	/** Paramètres de cotisation de l'année de référence. */
	cotisation: {
		/** Taux contractuel sur la tranche 1, jusqu'à 1 PASS. */
		tauxTranche1: number;
		/** Taux contractuel sur la tranche 2, au-delà de 1 PASS. */
		tauxTranche2: number;
		plafondTranche2EnPass: number;
		/** Taux d'appel (1,27 = 127 %). */
		tauxAppel: number;
		/** Contribution d'équilibre général, sans points. */
		cegTranche1: number;
		cegTranche2: number;
		/** Contribution d'équilibre technique, due sur tout le salaire dès qu'il dépasse 1 PASS. */
		cet: number;
	};
	/** Coefficient d'anticipation selon le nombre de trimestres manquants (0 à 20). */
	coefficientAnticipation(trimestresManquants: number): number;
	majorationTroisEnfants: number;
}

/** Âges et durée d'une génération de fonctionnaires, en trimestres. */
export interface GenerationFonctionPublique {
	ageLegal: number;
	dureeRequise: number;
	ageAnnulationDecote: number;
}

/** Régimes des fonctionnaires (SRE et CNRACL), dont les règles de calcul sont les mêmes. */
export interface BaremeFonctionPublique {
	/** Taux appliqué au traitement pour une durée de services complète. */
	tauxPlein: number;
	/** Taux maximal quand des bonifications s'ajoutent aux services. */
	tauxMaximalAvecBonifications: number;
	surcoteParTrimestre: number;
	/** Part de pension perdue par trimestre manquant et nombre maximal de trimestres, selon l'année d'atteinte de l'âge d'ouverture. */
	decote(annee: number): { taux: number; plafond: number };
	/** Trimestres de services exigés pour partir au titre d'une catégorie active. */
	servicesActifs: { actif: number; superActif: number };
	parGeneration: Readonly<
		Record<
			"sedentaire" | "actif" | "superActif",
			Readonly<Record<number, GenerationFonctionPublique>>
		>
	>;
	/** Valeur annuelle du point d'indice, en euros. */
	valeurPoint: SerieAnnuelle;
	minimumGaranti: {
		/** Montant annuel pour 40 ans de services, en euros de l'année de référence. */
		annuel: number;
		partA15Ans: number;
		parAnDe15A30: number;
		parAnDe30A40: number;
		/** Première année de départ où il faut une pension sans décote pour y avoir droit. */
		conditionDepuis: number;
	};
	droitsFamiliaux: {
		/** Année de naissance de l'enfant à partir de laquelle la bonification laisse place à une majoration de durée d'assurance. */
		anneeBascule: number;
		bonificationAvant: number;
		mdaDepuis: number;
		bonificationDepuis: { anneeDEffet: number; trimestres: number };
		majorationTroisEnfants: number;
		majorationParEnfantSupplementaire: number;
	};
	/** Taux de l'année de référence, en part du traitement. */
	tauxCotisation: {
		agent: number;
		employeur: { sre: number; cnracl: number; militaire: number };
	};
	/** Militaires : bonification d'un cinquième des services, dans la limite d'un nombre de trimestres. */
	bonificationDuCinquieme: { part: number; plafond: number };
	rafp: {
		premiereAnnee: number;
		/** Part du traitement au-delà de laquelle les primes ne cotisent plus. */
		plafondAssiette: number;
		taux: number;
		valeurAcquisition: SerieAnnuelle;
		valeurService: number;
		/** En dessous de ce nombre de points, la prestation est un capital et non une rente. */
		seuilCapital: number;
		/** Coefficient selon l'âge de départ, à partir de 62 ans. */
		majorationSelonAge: ReadonlyArray<number>;
	};
}

/**
 * Artisans et commerçants : une retraite de base calculée comme au régime général (ses règles
 * sont celles de `cnav`) et une complémentaire en points, le RCI.
 */
export type BaremeIndependants = {
	/**
	 * Points acquis sur une année de revenu, exprimés en points du RCI (les points des régimes
	 * des artisans et des commerçants d'avant 2013 sont convertis).
	 */
	pointsAnnee(
		annee: number,
		revenu: number,
		pass: number,
		metier: "artisan" | "commercant",
	): number;
	/** Valeur de service du point pour l'année de référence, en euros. */
	valeurDeServiceDuPoint: number;
	/** Part de la pension servie selon le nombre de trimestres manquants pour le taux plein (0 à 20). */
	coefficientAbattement(trimestresManquants: number): number;
	/** En dessous de ce nombre de points, un capital versé une fois tient lieu de pension. */
	seuilVersementUnique: number;
	/** Taux de cotisation de l'année de référence. */
	cotisation: {
		/** Retraite de base, sur le revenu sous le plafond puis sur tout le revenu. */
		basePlafonne: number;
		baseDeplafonne: number;
		/** Complémentaire, jusqu'à 1 PASS puis au-delà. */
		complementaireTranche1: number;
		complementaireTranche2: number;
		plafondTranche2EnPass: number;
	};
};

/** Tous les barèmes d'un calcul. Montants en euros de `anneeReference` ; fonction publique et indépendants sont facultatifs. */
export interface Baremes {
	anneeReference: number;
	cnav: BaremeCnav;
	agircArrco: BaremeAgircArrco;
	fonctionPublique?: BaremeFonctionPublique;
	independants?: BaremeIndependants;
}

const BORNES = new WeakMap<object, { min: number; max: number }>();

/** Lit une série annuelle ; hors plage, renvoie la valeur de l'année connue la plus proche. */
export function valeur(serie: SerieAnnuelle, annee: number): number {
	const v = serie[annee];
	if (v !== undefined) return v;
	let bornes = BORNES.get(serie);
	if (!bornes) {
		const annees = Object.keys(serie).map(Number);
		if (annees.length === 0) throw new Error("Série annuelle vide");
		bornes = { min: Math.min(...annees), max: Math.max(...annees) };
		BORNES.set(serie, bornes);
	}
	if (annee >= bornes.max) return serie[bornes.max] as number;
	if (annee <= bornes.min) return serie[bornes.min] as number;
	// Trou à l'intérieur de la série : on prend l'année connue précédente.
	for (let a = annee - 1; a >= bornes.min; a--) {
		const precedente = serie[a];
		if (precedente !== undefined) return precedente;
	}
	return serie[bornes.min] as number;
}

const BORNES_GENERATIONS = new WeakMap<object, { min: number; max: number }>();

/** Barème d'une génération ; hors du barème, celui de la génération connue la plus proche. */
export function baremeGeneration(
	b: BaremeCnav,
	anneeNaissance: number,
): BaremeGeneration {
	const g = b.parGeneration[anneeNaissance];
	if (g) return g;
	// Hors du barème : la génération connue la plus proche. Les bornes ne se cherchent qu'une fois,
	// cette lecture revient à chaque individu et chaque année d'une projection.
	let bornes = BORNES_GENERATIONS.get(b.parGeneration);
	if (!bornes) {
		const annees = Object.keys(b.parGeneration).map(Number);
		if (annees.length === 0) throw new Error("Barème par génération vide");
		bornes = { min: Math.min(...annees), max: Math.max(...annees) };
		BORNES_GENERATIONS.set(b.parGeneration, bornes);
	}
	return b.parGeneration[
		anneeNaissance < bornes.min ? bornes.min : bornes.max
	] as BaremeGeneration;
}
