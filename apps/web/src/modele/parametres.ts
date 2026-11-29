/**
 * Ce que la page Modèle affiche des paramètres : les règles lues dans les barèmes du moteur et les
 * hypothèses du générateur de carrières, mises en phrases. Aucun chiffre n'est écrit ici : tout est
 * lu dans les données du moteur, avec sa source.
 */
import {
	BAREMES_FRANCE as B,
	baremeGeneration,
	HYPOTHESES as H,
	HYPOTHESES_PUBLIQUES,
} from "@nos-retraites/engine";
import { ageEnClair, decimal, entier, euros } from "../format";
import type sources from "../sources.json";

type CleSource = keyof typeof sources;
const g1969 = baremeGeneration(B.cnav, 1969);
const g1964 = baremeGeneration(B.cnav, 1964);
const A = B.anneeReference;

const exact = (x: number) =>
	x.toLocaleString("fr-FR", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});

export const PARAMETRES: { nom: string; valeur: string; source: CleSource }[] =
	[
		{
			nom: "Âge légal, génération 1964",
			valeur: ageEnClair(g1964.ageLegal),
			source: "parGeneration",
		},
		{
			nom: "Âge légal, génération 1969 et suivantes",
			valeur: ageEnClair(g1969.ageLegal),
			source: "parGeneration",
		},
		{
			nom: "Durée requise, génération 1969 et suivantes",
			valeur: `${g1969.dureeRequise} trimestres`,
			source: "parGeneration",
		},
		{
			nom: "Âge du taux plein automatique",
			valeur: ageEnClair(g1969.ageTauxPleinAutomatique),
			source: "parGeneration",
		},
		{
			nom: `Plafond de la Sécurité sociale ${A}`,
			valeur: `${entier(B.cnav.pass[A] ?? 0)} € par an`,
			source: "pass",
		},
		{
			nom: "Années retenues pour le salaire annuel moyen",
			valeur: `les ${B.cnav.nbMeilleuresAnnees} meilleures`,
			source: "salaireAnnuelMoyen",
		},
		{
			nom: "Revalorisation des salaires passés",
			valeur: `table ${A} (un salaire de 2000 compte pour ${decimal((B.cnav.coefficientsRevalorisation[2000] ?? 1) * 100)} %)`,
			source: "coefficientsRevalorisation",
		},
		{
			nom: "Taux plein",
			valeur: `${entier(B.cnav.tauxPlein * 100)} %`,
			source: "tauxPlein",
		},
		{
			nom: "Décote par trimestre manquant",
			valeur: `${(B.cnav.decoteParTrimestre * 100).toLocaleString("fr-FR")} point de taux, ${B.cnav.decoteTrimestresMax} trimestres au plus`,
			source: "decote",
		},
		{
			nom: "Surcote par trimestre",
			valeur: `${(B.cnav.surcoteParTrimestre * 100).toLocaleString("fr-FR")} %`,
			source: "surcote",
		},
		{
			nom: "Salaire qui valide un trimestre",
			valeur: `${entier(B.cnav.heuresSmicParTrimestre(A))} heures de SMIC`,
			source: "validationTrimestre",
		},
		{
			nom: "Trimestres par enfant pour la mère",
			valeur: `${B.cnav.mdaParEnfant}`,
			source: "mda",
		},
		{
			nom: "Majoration pour trois enfants",
			valeur: `${entier(B.cnav.majorationTroisEnfants * 100)} %`,
			source: "majorationEnfants",
		},
		{
			nom: "Minimum contributif",
			valeur: B.cnav.minimumContributif
				? `${exact(B.cnav.minimumContributif.annuel / 12)} € par mois, ${exact(B.cnav.minimumContributif.annuelMajore / 12)} € majoré`
				: "aucun",
			source: "minimumContributif",
		},
		{
			nom: "Cotisation vieillesse de base",
			valeur: `${(B.cnav.tauxCotisation.plafonne * 100).toLocaleString("fr-FR")} % sous le plafond, ${(B.cnav.tauxCotisation.deplafonne * 100).toLocaleString("fr-FR")} % sur tout le salaire`,
			source: "tauxCotisationVieillesse",
		},
		{
			nom: "Valeur du point Agirc-Arrco",
			valeur: `${B.agircArrco.valeurDeServiceDuPoint.toLocaleString("fr-FR")} €`,
			source: "valeurDeServiceDuPoint",
		},
		{
			nom: "Taux qui donnent des points",
			valeur: `${(B.agircArrco.cotisation.tauxTranche1 * 100).toLocaleString("fr-FR")} % sous le plafond, ${entier(B.agircArrco.cotisation.tauxTranche2 * 100)} % au-dessus`,
			source: "tauxAgircArrco",
		},
		{
			nom: "Taux d'appel",
			valeur: `${entier(B.agircArrco.cotisation.tauxAppel * 100)} %`,
			source: "tauxAgircArrco",
		},
		{
			nom: "Contributions sans points",
			valeur: `${(B.agircArrco.cotisation.cegTranche1 * 100).toLocaleString("fr-FR")} % et ${(B.agircArrco.cotisation.cegTranche2 * 100).toLocaleString("fr-FR")} %, plus ${(B.agircArrco.cotisation.cet * 100).toLocaleString("fr-FR")} % au-dessus du plafond`,
			source: "contributions",
		},
		{
			nom: "Minoration de la complémentaire",
			valeur: "1 % par trimestre manquant, puis 1,25 % au-delà de 12",
			source: "coefficientsAnticipation",
		},
		{
			nom: "Points et taux d'avant 2019",
			valeur: "séries Arrco et Agirc reconstituées",
			source: "historiqueArrco",
		},
	];

const FP = B.fonctionPublique;
const fpGeneration = (categorie: "sedentaire" | "actif" | "superActif") =>
	FP?.parGeneration[categorie][1980];
const SRE = "https://retraitesdeletat.gouv.fr/actif/le-calcul-de-ma-retraite";
const JAUNE_URL =
	"https://www2.assemblee-nationale.fr/static/17/Annexes-DL/PLF_2027/12-Jaune-2027-Pensions-de-retraite-fonction-publique.pdf";
/** Règles de la fonction publique, lues sur les sites des régimes et dans le rapport annexé au budget. */
export const PARAMETRES_PUBLICS: {
	nom: string;
	valeur: string;
	url: string;
}[] = FP
	? [
			{
				nom: "Base de la pension",
				valeur: "traitement des six derniers mois, sans les primes",
				url: `${SRE}/la-formule-de-calcul`,
			},
			{
				nom: "Taux pour une carrière complète",
				valeur: `${entier(FP.tauxPlein * 100)} %, ${entier(FP.tauxMaximalAvecBonifications * 100)} % au plus avec les bonifications`,
				url: `${SRE}/la-formule-de-calcul`,
			},
			{
				nom: "Âge légal, génération 1974 et suivantes",
				valeur: `${ageEnClair(fpGeneration("sedentaire")?.ageLegal ?? 0)} ; ${ageEnClair(fpGeneration("actif")?.ageLegal ?? 0)} en catégorie active ; ${ageEnClair(fpGeneration("superActif")?.ageLegal ?? 0)} pour les policiers et surveillants de prison`,
				url: JAUNE_URL,
			},
			{
				nom: "Services exigés en catégorie active",
				valeur: `${FP.servicesActifs.actif / 4} ans, ${FP.servicesActifs.superActif / 4} ans pour les policiers et surveillants`,
				url: JAUNE_URL,
			},
			{
				nom: "Âge où la décote disparaît",
				valeur: `${ageEnClair(fpGeneration("sedentaire")?.ageAnnulationDecote ?? 0)} ; ${ageEnClair(fpGeneration("actif")?.ageAnnulationDecote ?? 0)} en catégorie active`,
				url: `${SRE}/la-decote`,
			},
			{
				nom: "Décote par trimestre manquant",
				valeur: `${(FP.decote(2030).taux * 100).toLocaleString("fr-FR")} % de la pension, ${FP.decote(2030).plafond} trimestres au plus ; mise en place par étapes de 2006 à 2020`,
				url: `${SRE}/la-decote`,
			},
			{
				nom: "Surcote par trimestre",
				valeur: `${(FP.surcoteParTrimestre * 100).toLocaleString("fr-FR")} %`,
				url: `${SRE}/la-surcote`,
			},
			{
				nom: "Minimum garanti",
				valeur: `${exact(FP.minimumGaranti.annuel / 12)} € par mois pour 40 ans de services, ${(FP.minimumGaranti.partA15Ans * 100).toLocaleString("fr-FR")} % de ce montant pour 15 ans`,
				url: `${SRE}/le-minimum-garanti`,
			},
			{
				nom: "Trimestres par enfant pour la mère",
				valeur: `${FP.droitsFamiliaux.bonificationAvant} trimestres de services pour un enfant né avant ${FP.droitsFamiliaux.anneeBascule}, ${FP.droitsFamiliaux.mdaDepuis} trimestres de durée d'assurance ensuite`,
				url: `${SRE}/les-bonifications`,
			},
			{
				nom: "Valeur du point d'indice",
				valeur: `${exact(FP.valeurPoint[A] ?? 0)} € par an, inchangée depuis juillet 2023`,
				url: "https://www.fonction-publique.gouv.fr/etre-agent-public/ma-remuneration/connaitre-le-point-dindice",
			},
			{
				nom: "Cotisation de l'agent",
				valeur: `${(FP.tauxCotisation.agent * 100).toLocaleString("fr-FR")} % du traitement`,
				url: JAUNE_URL,
			},
			{
				nom: "Contribution de l'employeur",
				valeur: `${(FP.tauxCotisation.employeur.sre * 100).toLocaleString("fr-FR")} % du traitement pour l'État, ${(FP.tauxCotisation.employeur.cnracl * 100).toLocaleString("fr-FR")} % pour les collectivités et les hôpitaux`,
				url: JAUNE_URL,
			},
			{
				nom: "Retraite additionnelle sur les primes",
				valeur: `${entier(FP.rafp.taux * 100)} % des primes, dans la limite de ${entier(FP.rafp.plafondAssiette * 100)} % du traitement`,
				url: "https://www.rafp.fr/employeur/calcul-et-versement-des-cotisations",
			},
		]
	: [];

const HP = HYPOTHESES_PUBLIQUES;
const points = (
	v: ReadonlyArray<readonly [number, number]>,
	f: (y: number) => string,
) => v.map(([x, y]) => `${x} : ${f(y)}`).join(", ");
const pc0 = (x: number) => `${entier(x * 100)} %`;
/** Paramètres des carrières de fonctionnaires, réglés à la main sur les statistiques des deux régimes. */
export const HYPOTHESES_FP: { nom: string; valeur: string }[] = [
	{
		nom: "Âge d'entrée dans la fonction publique",
		valeur: `à partir de ${HP.entree.sre.min} ans, ${decimal(HP.entree.sre.delaiMoyen.at(-1)?.[1] ?? 0)} ans plus tard en moyenne à l'État, ${decimal(HP.entree.cnracl.delaiMoyen.at(-1)?.[1] ?? 0)} ans dans les collectivités et les hôpitaux (${decimal(HP.entree.cnracl.delaiMoyen[0]?.[1] ?? 0)} ans pour les générations d'avant-guerre)`,
	},
	{
		nom: "Années d'avant l'entrée validées dans un autre régime",
		valeur: pc0(HP.partValideeAvantEntree),
	},
	{
		nom: "Traitement annuel d'un agent médian en fin de carrière, en 2024",
		valeur: `${euros(HP.traitement.niveau.sre)} à l'État, ${euros(HP.traitement.niveau.cnracl)} à la CNRACL`,
	},
	{
		nom: "Traitement selon l'âge, en part de celui de 55 ans, à l'État",
		valeur: points(HP.traitement.profil.sre, pc0),
	},
	{
		nom: "Retard de traitement de ceux qui entrent tard",
		valeur: `${pc0(HP.traitement.partAnciennete.sre)} des années de retard à l'État, ${pc0(HP.traitement.partAnciennete.cnracl)} à la CNRACL`,
	},
	{
		nom: "Traitement des femmes rapporté aux hommes, selon la génération",
		valeur: points(HP.traitement.ecartFemmes.sre, pc0),
	},
	{
		nom: "Hausse des grilles en plus du point d'indice",
		valeur: `${(HP.traitement.glissementDesGrilles * 100).toLocaleString("fr-FR")} % par an jusqu'en 2026`,
	},
	{
		nom: "Primes en part du traitement",
		valeur: `${pc0(HP.primes.enseignants)} pour les enseignants, ${pc0(HP.primes.autresSre)} pour les autres agents de l'État, ${pc0(HP.primes.cnracl)} à la CNRACL`,
	},
	{
		nom: "Part des catégories actives à l'État, selon la génération",
		valeur: points(HP.categories.sre.actif, pc0),
	},
	{
		nom: "Part des catégories actives à la CNRACL, selon la génération",
		valeur: points(HP.categories.cnracl.actif, pc0),
	},
	{
		nom: "Fonctionnaires qui continuent après le taux plein",
		valeur: `${pc0(HP.depart.sre.partSurcote)} à l'État, ${pc0(HP.depart.cnracl.partSurcote)} à la CNRACL, hors ceux qui ont commencé tôt`,
	},
];

const pc = (x: number) =>
	`${(x * 100).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %`;
export const HYPOTHESES: { nom: string; valeur: string }[] = [
	{
		nom: "Âge d'entrée dans la vie active",
		valeur: `${decimal(H.ageEntree.moyenne)} ans en moyenne depuis la génération 1975, ${decimal(H.ageEntree.moyenne + (H.decalageEntree[0]?.[1] ?? 0))} ans pour la génération 1953`,
	},
	{
		nom: "Salaire d'une personne médiane à 40 ans",
		valeur: `${pc((H.profilSalaire.find(([age]) => age === 40)?.[1] ?? 0) * H.niveauSalaire)} du plafond`,
	},
	{
		nom: "Dispersion des salaires",
		valeur: `écart-type du logarithme de ${H.sigmaPermanent.toLocaleString("fr-FR")}`,
	},
	{
		nom: "Salaire des femmes rapporté aux hommes",
		valeur: pc(H.ecartSalaireFemmes),
	},
	{
		nom: "Risque annuel de perdre son emploi",
		valeur: `${pc(H.depuisEmploi.chomage)} pour une personne médiane, plus en bas de l'échelle`,
	},
	{
		nom: "Durée moyenne d'une période de chômage",
		valeur: `${decimal(H.dureeMois.chomage)} mois`,
	},
	{
		nom: "Après 55 ans",
		valeur: `sorties de l'emploi × ${decimal(H.seniors.multiplicateurSorties)}, périodes hors emploi × ${decimal(H.seniors.multiplicateurDurees)}`,
	},
	{
		nom: "Congé maternité",
		valeur: `${H.dureeMois.maternite} mois par naissance`,
	},
	{
		nom: "Mères qui s'arrêtent après une naissance",
		valeur: `${pc(H.interruptionNaissance.probabilite)} par naissance pour la génération 1953, pour ${entier(H.interruptionNaissance.dureeMois / 12)} ans en moyenne ; ${pc(H.interruptionNaissance.partDefinitive)} ne reprennent jamais`,
	},
	{
		nom: "Carrières partielles en France",
		valeur: `${pc(H.carrierePartielle.part.F)} des femmes et ${pc(H.carrierePartielle.part.H)} des hommes, présents de ${H.carrierePartielle.dureeMin} à ${entier(H.carrierePartielle.dureeMax)} ans`,
	},
	{
		nom: "Mères au foyer dont les années sont validées",
		valeur: `${pc(H.avpf.part)}, tant que le dernier enfant a moins de 3 ans`,
	},
	{
		nom: "Mères à temps partiel",
		valeur: `${H.tempsPartielFemmes.meres.toLocaleString("fr-FR")} fois plus souvent que la moyenne des femmes, tant qu'un enfant a moins de 12 ans`,
	},
	{
		nom: "Nombre d'enfants",
		valeur: H.repartitionEnfants.map((p, n) => `${n} : ${pc(p)}`).join(", "),
	},
	{ nom: "Cadres", valeur: "le cinquième le mieux payé, environ" },
];
