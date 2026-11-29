/**
 * Le calcul d'une pension mis en lignes, pour la fiche d'une carrière : chaque ligne lit une valeur
 * dans la pension calculée par le moteur. Deux tableaux, un pour les salariés du privé, un pour les
 * fonctionnaires ; rien n'est recalculé ici.
 */
import {
	detail,
	detailFonctionPublique,
	type Pension,
} from "@nos-retraites/engine";
import { ageEnClair, decimal, entier, euros } from "../format";

interface Ligne {
	nom: string;
	aide?: string;
	valeur: (p: Pension) => string;
	fort?: boolean;
}

export interface Bloc {
	titre: string;
	lignes: Ligne[];
	/** Absent, le bloc s'affiche toujours. */
	si?: (p: Pension) => boolean;
}

export const LIGNES: Bloc[] = [
	{
		titre: "Le départ",
		lignes: [
			{
				nom: "Âge de départ",
				valeur: (p) =>
					`${ageEnClair(p.liquidation.age)}${detail(p, "cnav").motif === "carriereLongue" ? ", carrière longue" : detail(p, "cnav").motif === "inaptitude" ? ", inaptitude" : ""}`,
			},
			{
				nom: "Trimestres cotisés",
				aide: "par le travail dans le privé",
				valeur: (p) => entier(detail(p, "cnav").trimestresCotises),
			},
			{
				nom: "Trimestres dans d'autres régimes",
				aide: "fonction publique, indépendants, agriculture",
				valeur: (p) => entier(detail(p, "cnav").trimestresAutresRegimes),
			},
			{
				nom: "Trimestres assimilés",
				aide: "chômage, maladie, maternité",
				valeur: (p) =>
					entier(
						detail(p, "cnav").trimestresValides -
							detail(p, "cnav").trimestresCotises -
							detail(p, "cnav").trimestresAutresRegimes -
							detail(p, "cnav").trimestresMda,
					),
			},
			{
				nom: "Trimestres pour enfants",
				valeur: (p) => entier(detail(p, "cnav").trimestresMda),
			},
			{
				nom: "Durée validée sur durée requise",
				valeur: (p) =>
					`${entier(detail(p, "cnav").trimestresValides)} sur ${entier(detail(p, "cnav").dureeRequise)}`,
			},
		],
	},
	{
		titre: "La pension de base",
		lignes: [
			{
				nom: "Salaire annuel moyen",
				aide: "meilleures années, plafonnées et revalorisées",
				valeur: (p) => euros(detail(p, "cnav").salaireAnnuelMoyen),
			},
			{
				nom: "Taux",
				aide: "après décote éventuelle",
				valeur: (p) =>
					`${decimal(detail(p, "cnav").tauxLiquidation * 100)} %${detail(p, "cnav").trimestresDecote ? ` (${detail(p, "cnav").trimestresDecote} trimestres manquants)` : ""}`,
			},
			{
				nom: "Part de carrière validée",
				aide: "proratisation",
				valeur: (p) => `${entier(detail(p, "cnav").proratisation * 100)} %`,
			},
			{
				nom: "Minimum contributif",
				valeur: (p) =>
					detail(p, "cnav").minimumContributifApplique ? "appliqué" : "non",
			},
			{
				nom: "Majoration pour enfants",
				valeur: (p) =>
					detail(p, "cnav").majorationEnfants
						? `+${entier(detail(p, "cnav").majorationEnfants * 100)} %`
						: "aucune",
			},
			{
				nom: "Pension de base",
				aide: "par mois",
				valeur: (p) => euros(detail(p, "cnav").pensionAnnuelle / 12),
				fort: true,
			},
		],
	},
	{
		titre: "La pension complémentaire",
		lignes: [
			{
				nom: "Points acquis",
				valeur: (p) => entier(detail(p, "agircArrco").points),
			},
			{
				nom: "Minoration pour départ anticipé",
				valeur: (p) =>
					detail(p, "agircArrco").coefficientAnticipation < 1
						? `−${decimal((1 - detail(p, "agircArrco").coefficientAnticipation) * 100)} %`
						: "aucune",
			},
			{
				nom: "Pension complémentaire",
				aide: "par mois",
				valeur: (p) => euros(detail(p, "agircArrco").pensionAnnuelle / 12),
				fort: true,
			},
		],
	},
	{
		titre: "Les années d'artisan ou de commerçant",
		si: (p) => p.parRegime.ssi !== undefined,
		lignes: [
			{
				nom: "Trimestres comme indépendant",
				valeur: (p) => entier(p.parRegime.ssi?.trimestresCotises ?? 0),
			},
			{
				nom: "Retraite de base des indépendants",
				aide: "par mois, calculée comme au régime général",
				valeur: (p) => euros((p.parRegime.ssi?.pensionAnnuelle ?? 0) / 12),
				fort: true,
			},
			{
				nom: "Points de retraite complémentaire",
				valeur: (p) => entier(p.parRegime.rci?.points ?? 0),
			},
			{
				nom: "Retraite complémentaire des indépendants",
				aide: "par mois ; un capital versé une fois sous 40 points",
				valeur: (p) =>
					p.parRegime.rci?.versementUnique
						? "capital"
						: euros((p.parRegime.rci?.pensionAnnuelle ?? 0) / 12),
				fort: true,
			},
		],
	},
	{
		titre: "Au total",
		lignes: [
			{
				nom: "Pension brute",
				aide: "par mois",
				valeur: (p) => euros(p.mensuelleBrute),
				fort: true,
			},
		],
	},
];

export const LIGNES_PUBLIC: Bloc[] = [
	{
		titre: "Le départ",
		lignes: [
			{
				nom: "Âge de départ",
				valeur: (p) => ageEnClair(p.liquidation.age),
			},
			{
				nom: "Trimestres de services",
				aide: "dans la fonction publique",
				valeur: (p) => entier(detailFonctionPublique(p)?.services ?? 0),
			},
			{
				nom: "Bonifications",
				aide: "pour enfants",
				valeur: (p) => entier(detailFonctionPublique(p)?.bonifications ?? 0),
			},
			{
				nom: "Durée tous régimes sur durée requise",
				aide: "avec les années passées ailleurs",
				valeur: (p) =>
					`${entier(detailFonctionPublique(p)?.trimestresValides ?? 0)} sur ${entier(detailFonctionPublique(p)?.dureeRequise ?? 0)}`,
			},
		],
	},
	{
		titre: "La pension de fonctionnaire",
		lignes: [
			{
				nom: "Traitement de référence",
				aide: "par mois, sans les primes sauf si votre scénario les compte",
				valeur: (p) =>
					euros((detailFonctionPublique(p)?.traitementDeReference ?? 0) / 12),
			},
			{
				nom: "Taux",
				aide: "75 % × services et bonifications sur durée requise",
				valeur: (p) =>
					`${decimal((detailFonctionPublique(p)?.tauxLiquidation ?? 0) * 100)} %`,
			},
			{
				nom: "Décote ou surcote",
				valeur: (p) => {
					const d = detailFonctionPublique(p);
					if (d?.trimestresDecote)
						return `décote, ${d.trimestresDecote} trimestres manquants`;
					if (d?.trimestresSurcote)
						return `surcote, ${d.trimestresSurcote} trimestres en plus`;
					return "aucune";
				},
			},
			{
				nom: "Minimum garanti",
				valeur: (p) =>
					detailFonctionPublique(p)?.minimumGarantiApplique
						? "appliqué"
						: "non",
			},
			{
				nom: "Majoration pour enfants",
				valeur: (p) => {
					const majoration = detailFonctionPublique(p)?.majorationEnfants;
					return majoration ? `+${entier(majoration * 100)} %` : "aucune";
				},
			},
			{
				nom: "Pension de fonctionnaire",
				aide: "par mois",
				valeur: (p) =>
					euros((detailFonctionPublique(p)?.pensionAnnuelle ?? 0) / 12),
				fort: true,
			},
		],
	},
	{
		titre: "La retraite additionnelle sur les primes",
		lignes: [
			{
				nom: "Rente",
				aide: "par mois ; un capital versé une fois quand les points sont trop peu nombreux",
				valeur: (p) => {
					const rafp = detailFonctionPublique(p)?.rafp;
					return rafp ? euros(rafp / 12) : "capital";
				},
				fort: true,
			},
		],
	},
	{
		titre: "Les pensions du privé",
		si: (p) => p.parRegime.cnav !== undefined,
		lignes: [
			{
				nom: "Versées à partir de",
				aide: "à l'âge où le privé ouvre le droit, s'il est plus tardif que le départ de la fonction publique",
				valeur: (p) =>
					ageEnClair(p.parRegime.cnav?.liquidation?.age ?? p.liquidation.age),
			},
			{
				nom: "Part de carrière au régime général",
				aide: "trimestres de salarié sur la durée de référence ; les trimestres pour enfants sont accordés par la fonction publique",
				valeur: (p) =>
					`${decimal((p.parRegime.cnav?.proratisation ?? 0) * 100)} %`,
			},
			{
				nom: "Régime général",
				aide: "par mois",
				valeur: (p) => euros((p.parRegime.cnav?.pensionAnnuelle ?? 0) / 12),
			},
			{
				nom: "Agirc-Arrco",
				aide: "par mois",
				valeur: (p) =>
					euros((p.parRegime.agircArrco?.pensionAnnuelle ?? 0) / 12),
				fort: true,
			},
		],
	},
	{
		titre: "Au total",
		lignes: [
			{
				nom: "Pension brute",
				aide: "par mois, tous régimes simulés, une fois toutes les pensions versées",
				valeur: (p) => euros(p.mensuelleBrute),
				fort: true,
			},
		],
	},
];
