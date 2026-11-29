/**
 * Convertit les barèmes sourcés (data/baremes/*.json) en séries annuelles normalisées
 * pour le moteur (packages/engine/src/baremes/france.data.json).
 *
 * Choix de normalisation, tous discutables et à revoir :
 * - montants en francs convertis en euros au taux légal (1 € = 6,55957 F) ;
 * - une valeur par année civile : celle en vigueur en cours d'année (dernière date d'effet de l'année ou avant) ;
 * - une génération coupée en sous-périodes prend la règle de la sous-période la plus longue ;
 * - les âges sont arrondis au trimestre supérieur ;
 * - barème par génération : celui des pensions prenant effet à partir du 1er septembre 2026.
 *
 * Entrées : data/baremes/cnav.json, cnav-generations-anciennes.json, agirc-arrco.json ; data/references/salaires.json et projections.json (hypothèses du COR).
 * Sorties : packages/engine/src/baremes/france.data.json.
 * À relancer : après toute correction d'un barème sourcé ; puis build/historique.ts, qui lit cette sortie.
 */
import { ecrireJson, lireJson, type Source } from "../lib/sortie.ts";

const FRF_PAR_EUR = 6.55957;
const ANNEE_REFERENCE = 2026;
const lire = (f: string) => lireJson(`data/baremes/${f}`);
/** Les valeurs d'une rubrique, qu'elle les range sous `valeurs` (à côté de sa source) ou non. */
const v = (bloc: Source): Source => bloc?.valeurs ?? bloc;
/** Dernier élément d'une liste triée par la source, qui ne doit pas être vide. */
function dernier<T>(liste: T[], quoi: string): T {
	const x = liste.at(-1);
	if (x === undefined)
		throw new Error(`${quoi} : aucune valeur dans la source`);
	return x;
}

/** Montant daté, en euros ou dans la monnaie de l'époque. */
type Montant = { montant: number; unite: string } | null;
/** Règles d'une génération pour ceux nés entre deux dates. */
interface Periode {
	neDu: string;
	neAu: string;
	ageLegal: { ans: number; mois: number };
	ageTauxPleinAutomatique: { ans: number; mois: number };
	dureeAssuranceTauxPlein: number;
	nombreMeilleuresAnneesSam?: number;
	dureeReferenceProratisation?: number;
}
const arrondi = (x: number, n = 6) => Number(x.toFixed(n));

type Serie = Record<number, number>;

/** Série annuelle à partir d'entrées datées : la valeur retenue est la dernière entrée dont l'année est ≤ l'année. */
function parAnnee(
	entrees: { dateEffet: string; valeur: number | null }[],
	debut: number,
	fin: number,
): Serie {
	const tri = entrees
		.filter((e) => e.valeur !== null)
		.sort((a, b) => a.dateEffet.localeCompare(b.dateEffet));
	const serie: Serie = {};
	for (let annee = debut; annee <= fin; annee++) {
		let retenue: number | null = null;
		for (const e of tri)
			if (Number(e.dateEffet.slice(0, 4)) <= annee) retenue = e.valeur;
		if (retenue !== null) serie[annee] = retenue;
	}
	return serie;
}

const cnav = await lire("cnav.json");
/** Générations 1930 à 1947 et séries d'avant 1970, pour simuler les retraités les plus âgés. */
const anciennes = await lire("cnav-generations-anciennes.json");
const aa = await lire("agirc-arrco.json");

// --- CNAV ---
const pass: Serie = {};
for (const [annee, e] of Object.entries<NonNullable<Montant>>(v(cnav.pass))) {
	pass[Number(annee)] = arrondi(
		e.unite === "FRF" ? e.montant / FRF_PAR_EUR : e.montant,
		2,
	);
}
// Avant 1970 : contre-valeurs en euros publiées par le COR (anciens francs et francs déjà convertis).
for (const [annee, montant] of Object.entries<number>(
	anciennes.pass.contreValeurEurosSelonCOR,
)) {
	if (pass[Number(annee)] === undefined) pass[Number(annee)] = montant;
}
const coefficientsRevalorisation: Serie = { [ANNEE_REFERENCE]: 1 };
for (const [annee, c] of Object.entries<number>(
	v(anciennes.coefficientsRevalorisation),
)) {
	coefficientsRevalorisation[Number(annee)] = c;
}
for (const [annee, c] of Object.entries<number>(
	v(cnav.coefficientsRevalorisation),
)) {
	if (typeof c === "number") coefficientsRevalorisation[Number(annee)] = c;
}
const seuilTrimestre: Serie = {};
for (const [annee, e] of Object.entries<Montant>(
	v(cnav.validationTrimestre).salaireMinimumPourUnTrimestre,
)) {
	if (e?.montant)
		seuilTrimestre[Number(annee)] = arrondi(
			e.unite === "FRF" ? e.montant / FRF_PAR_EUR : e.montant,
			2,
		);
}
const heures = v(cnav.validationTrimestre).heuresSmicParTrimestre as {
	de: number;
	a: number | null;
	heures: number;
}[];
const premieresHeures = heures[0];
if (!premieresHeures)
	throw new Error(
		"Heures de SMIC par trimestre : aucune période dans la source",
	);
const heuresPour = (annee: number) =>
	heures.find((h) => annee >= h.de && (h.a === null || annee <= h.a))?.heures ??
	premieresHeures.heures;
const smicHoraire: Serie = {};
for (const [annee, seuil] of Object.entries(seuilTrimestre)) {
	if (Number(annee) >= premieresHeures.de)
		smicHoraire[Number(annee)] = arrondi(seuil / heuresPour(Number(annee)), 4);
}
// Avant la règle des 200 heures de SMIC, un trimestre se validait par un montant fixe.
// On l'exprime en « SMIC horaire équivalent » pour que le moteur retrouve exactement ce seuil.
const DIVISEUR_ANCIEN_FRANC = 100;
for (const [annee, e] of Object.entries<Montant>(
	v(anciennes.validationTrimestre).salaireMinimumPourUnTrimestre,
)) {
	const a = Number(annee);
	if (!e?.montant || smicHoraire[a] !== undefined) continue;
	const francs =
		e.unite === "anciens francs"
			? e.montant / DIVISEUR_ANCIEN_FRANC
			: e.montant;
	smicHoraire[a] = arrondi(francs / FRF_PAR_EUR / heuresPour(a), 6);
}

const trimestres = (age: { ans: number; mois: number }) =>
	age.ans * 4 + Math.ceil(age.mois / 3);
const parGeneration: Record<
	number,
	{
		ageLegal: number;
		dureeRequise: number;
		ageTauxPleinAutomatique: number;
		nbMeilleuresAnnees?: number;
		dureeProratisation?: number;
		carriereLongue?: {
			debutAvant: number;
			age: number;
			dureeCotisee: number;
		}[];
	}
> = {};
for (const [annee, periodes] of Object.entries<Periode[]>({
	...v(anciennes.parGeneration),
	...v(cnav.parGeneration),
})) {
	const duree = (p: Periode) =>
		new Date(p.neAu).getTime() - new Date(p.neDu).getTime();
	const p = [...periodes].sort((a, b) => duree(b) - duree(a))[0];
	if (!p) throw new Error(`Génération ${annee} : aucune règle dans la source`);
	const regle: (typeof parGeneration)[number] = {
		ageLegal: trimestres(p.ageLegal),
		dureeRequise: p.dureeAssuranceTauxPlein,
		ageTauxPleinAutomatique: trimestres(p.ageTauxPleinAutomatique),
	};
	parGeneration[Number(annee)] = regle;
	if (p.nombreMeilleuresAnneesSam && p.nombreMeilleuresAnneesSam !== 25)
		regle.nbMeilleuresAnnees = p.nombreMeilleuresAnneesSam;
	if (
		p.dureeReferenceProratisation &&
		p.dureeReferenceProratisation !== p.dureeAssuranceTauxPlein
	)
		regle.dureeProratisation = p.dureeReferenceProratisation;
}
// Carrière longue : la dernière génération décrite vaut pour les suivantes.
type BorneLongue = {
	debutAvant: number;
	age: { ans: number; mois: number };
	dureeCotisee: number;
};
const longues = v(cnav.carriereLongue);
const derniereLongue = Math.max(
	...Object.keys(longues.parGeneration).map(Number),
);
for (const [annee, regle] of Object.entries(parGeneration)) {
	const bornes = longues.parGeneration[Math.min(Number(annee), derniereLongue)];
	if (bornes)
		regle.carriereLongue = bornes.map((x: BorneLongue) => ({
			debutAvant: x.debutAvant,
			age: trimestres(x.age),
			dureeCotisee: x.dureeCotisee,
		}));
}
const mico = v(cnav.minimumContributif)[ANNEE_REFERENCE];
const plafonds = mico.plafondTousRegimesMensuel;
const plafondMensuel = Array.isArray(plafonds)
	? plafonds[plafonds.length - 1].montant
	: plafonds;
const taux = v(cnav.tauxCotisationVieillesse)[ANNEE_REFERENCE];

// --- Agirc-Arrco ---
const prix = v(aa.prixAchatDuPoint);
const enEuros = (serie: { dateEffet: string; valeurEnEuros?: number }[]) =>
	serie.map((e) => ({
		dateEffet: e.dateEffet,
		valeur: e.valeurEnEuros ?? null,
	}));
const t = v(aa.tauxCotisation);
const pourcent = (
	serie: { dateEffet: string; tauxEnPourcent: number | null }[],
) =>
	serie.map((e) => ({
		dateEffet: e.dateEffet,
		valeur: e.tauxEnPourcent === null ? null : e.tauxEnPourcent / 100,
	}));
const depuis2019 = Object.fromEntries(
	t.agircArrcoDepuis2019.tranches.map(
		(x: { tranche: string; tauxContractuelEnPourcent: number }) => [
			x.tranche,
			x.tauxContractuelEnPourcent / 100,
		],
	),
);
const service = v(aa.valeurDeServiceDuPoint).agircArrco.serie as {
	dateEffet: string;
	valeur: number;
}[];
const valeurDeService = dernier(
	service.filter((s) => s.dateEffet <= `${ANNEE_REFERENCE}-12-31`),
	"Valeur de service du point Agirc-Arrco",
).valeur;
const prixAgircArrco: Serie = {};
for (const e of prix.agircArrco.serie)
	if (e.valeur !== null) prixAgircArrco[e.annee] = e.valeur;
const anticipation = [
	1,
	...v(aa.coefficientsAnticipation).selonTrimestresManquants.map(
		(e: { coefficient: number }) => e.coefficient,
	),
];
const contributions = v(aa.contributions);

// --- Projection en euros constants ---
// Après l'année de référence, les séries suivent les hypothèses du COR (scénario 0,7 %),
// déflatées par son indice des prix : tout reste exprimé en euros de l'année de référence.
// Au-delà de 2070, la dernière croissance réelle est prolongée.
const FIN_PROJECTION = 2130;
const hypotheses = (await lireJson("data/references/salaires.json"))
	.remunerationMoyenneParTete;
const prixCor = hypotheses.autresSeriesDuMemeFichier
	.indicePrixConsommationYComprisTabac_sc0_7.valeurs as Record<string, number>;
/** Indice réel d'une série nominale du COR, base 1 l'année de référence. */
function indiceReel(
	nominal: Record<string, number>,
): (annee: number) => number {
	const reel = (a: number) => (nominal[a] as number) / (prixCor[a] as number);
	const derniere = Math.max(
		...Object.keys(nominal)
			.map(Number)
			.filter((a) => prixCor[a] !== undefined),
	);
	const croissance = reel(derniere) / reel(derniere - 1);
	return (annee) =>
		annee <= derniere
			? reel(annee) / reel(ANNEE_REFERENCE)
			: (reel(derniere) / reel(ANNEE_REFERENCE)) *
				croissance ** (annee - derniere);
}
const indicePass = indiceReel(
	hypotheses.autresSeriesDuMemeFichier.plafondSecuriteSocialeAnnuel_sc0_7
		.valeurs,
);
const indiceSmic = indiceReel(
	hypotheses.autresSeriesDuMemeFichier.smicAnnuelBrut_sc0_7.valeurs,
);
// Point Agirc-Arrco : hypothèses du COR (accord de 2023 jusqu'en 2037, puis rendement constant).
const point = (await lireJson("data/references/projections.json"))
	.hypothesesReglementairesCOR.pointAgircArrco;
const enSerie = (x: { anneeDebut: number; valeurs: number[] }) =>
	Object.fromEntries(x.valeurs.map((valeur, i) => [x.anneeDebut + i, valeur]));
const indicePrixAchat = indiceReel(enSerie(point.valeurAchat));
const indiceService = indiceReel(enSerie(point.valeurServiceMoyenneAnnuelle));
/** Valeur de service du point en euros constants, base 1 l'année de référence : elle vaut pour toutes les pensions en cours. */
const indiceValeurDeService: Serie = {};
for (let a = ANNEE_REFERENCE; a <= FIN_PROJECTION; a++) {
	indiceValeurDeService[a] = arrondi(indiceService(a), 5);
	if (a === ANNEE_REFERENCE) continue;
	pass[a] = arrondi((pass[ANNEE_REFERENCE] as number) * indicePass(a), 2);
	smicHoraire[a] = arrondi(
		(smicHoraire[ANNEE_REFERENCE] as number) * indiceSmic(a),
		4,
	);
	prixAgircArrco[a] = arrondi(
		(prixAgircArrco[ANNEE_REFERENCE] as number) * indicePrixAchat(a),
		4,
	);
}

const sortie = {
	anneeReference: ANNEE_REFERENCE,
	cnav: {
		pass,
		smicHoraire,
		seuilTrimestre,
		coefficientsRevalorisation,
		parGeneration,
		carriereLongue: {
			trimestresDebut: longues.trimestresDebut,
			plafondsReputes: longues.plafondsReputes,
			majorationsEnfantsDepuis: longues.majorationsEnfantsDepuis,
		},
		nbMeilleuresAnnees: v(cnav.salaireAnnuelMoyen)
			.nombreMeilleuresAnneesCasGeneral,
		tauxPlein: v(cnav.tauxPlein).tauxPleinPct / 100,
		decoteParTrimestre:
			v(cnav.decote).pointsDeTauxParTrimestreGenerations1953EtSuivantes / 100,
		decoteTrimestresMax: v(cnav.decote).plafondTrimestres,
		surcoteParTrimestre: v(cnav.surcote).majorationParTrimestrePct / 100,
		mdaParEnfant: v(cnav.mda).totalMaximumParEnfant,
		majorationTroisEnfants: v(cnav.majorationEnfants).tauxPct / 100,
		minimumContributif: {
			annuel: mico.simpleAnnuel,
			annuelMajore: mico.majoreAnnuel,
			trimestresCotisesPourMajoration: v(cnav.minimumContributif)
				.seuilTrimestresCotisesPourMajoration,
			plafondTousRegimesAnnuel: arrondi(plafondMensuel * 12, 2),
		},
		tauxCotisation: {
			plafonne: arrondi(
				(taux.salariePlafonneePct + taux.employeurPlafonneePct) / 100,
			),
			deplafonne: arrondi(
				(taux.salarieDeplafonneePct + taux.employeurDeplafonneePct) / 100,
			),
		},
	},
	agircArrco: {
		prixAchat: {
			agircArrco: prixAgircArrco,
			arrco: parAnnee(enEuros(prix.arrco.serie), 1999, 2018),
			unirs: parAnnee(enEuros(prix.arrcoUnirsAvant1999.serie), 1960, 1998),
			agirc: parAnnee(enEuros(prix.agirc.serie), 1960, 2018),
		},
		tauxContractuel: {
			arrcoTranche1: parAnnee(
				pourcent(t.arrcoAvant2019.tauxContractuelTranche1ouA),
				1962,
				2018,
			),
			arrcoTranche2: parAnnee(
				pourcent(
					t.arrcoAvant2019.tauxContractuelTranche2NonCadres
						.entreprisesCreeesAvant1997,
				),
				1962,
				2018,
			),
			agircTrancheB: parAnnee(
				pourcent(
					t.agircAvant2019.tauxContractuelTrancheB.entreprisesCreeesAvant1981,
				),
				1960,
				2018,
			),
			agircTrancheC: parAnnee(
				pourcent(
					t.agircAvant2019.tauxContractuelTrancheC.entreprisesCreeesAvant1981,
				),
				1960,
				2018,
			),
			tranche1: depuis2019.tranche1,
			tranche2: depuis2019.tranche2,
		},
		conversion: {
			agirc: v(aa.conversion2019).coefficientPointsAgircVersAgircArrco,
			/** Coefficient UNIRS vers Arrco de 1999, lu dans les barèmes IPP seulement. */
			unirs: 0.387417,
		},
		valeurDeServiceDuPoint: valeurDeService,
		indiceValeurDeService,
		tauxAppel: t.agircArrcoDepuis2019.pourcentageAppel / 100,
		cegTranche1: contributions.ceg.tranche1.tauxGlobal / 100,
		cegTranche2: contributions.ceg.tranche2.tauxGlobal / 100,
		cet: contributions.cet.tauxGlobal / 100,
		coefficientsAnticipation: anticipation,
		majorationTroisEnfants: 0.1,
	},
};

await ecrireJson("packages/engine/src/baremes/france.data.json", sortie, {
	indente: true,
});
console.log(
	`PASS ${ANNEE_REFERENCE} : ${pass[ANNEE_REFERENCE]} € | point : ${valeurDeService} € | générations ${Object.keys(parGeneration)[0]}-${Object.keys(parGeneration).at(-1)}`,
);
for (const g of [1955, 1960, 1963, 1964, 1965, 1966, 1968, 1969, 1975])
	console.log(g, JSON.stringify(parGeneration[g]));
console.log(
	"PASS 1975/1990/2001/2002:",
	pass[1975],
	pass[1990],
	pass[2001],
	pass[2002],
	"| smic 1980/2000/2013/2014/2026:",
	smicHoraire[1980],
	smicHoraire[2000],
	smicHoraire[2013],
	smicHoraire[2014],
	smicHoraire[2026],
);
console.log(
	"coef 1980/2000/2020/2025:",
	coefficientsRevalorisation[1980],
	coefficientsRevalorisation[2000],
	coefficientsRevalorisation[2020],
	coefficientsRevalorisation[2025],
);
console.log(
	"taux:",
	JSON.stringify(sortie.cnav.tauxCotisation),
	"mico:",
	JSON.stringify(sortie.cnav.minimumContributif),
);
console.log(
	"unirs 1975/1998:",
	sortie.agircArrco.prixAchat.unirs[1975],
	sortie.agircArrco.prixAchat.unirs[1998],
	"arrco 1999/2015/2018:",
	sortie.agircArrco.prixAchat.arrco[1999],
	sortie.agircArrco.prixAchat.arrco[2015],
	sortie.agircArrco.prixAchat.arrco[2018],
);
