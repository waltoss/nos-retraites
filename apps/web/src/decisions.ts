import type { LevierId } from "./leviers";

/** Décisions types, appliquées une à une sur la page Décisions. */
export interface Decision {
	levier: LevierId;
	valeur: number;
	label: string;
}

export const DECISIONS: Decision[] = [
	{ levier: "ageLegal", valeur: 248, label: "Âge légal ramené à 62 ans" },
	{ levier: "ageLegal", valeur: 260, label: "Âge légal porté à 65 ans" },
	{
		levier: "dureeRequise",
		valeur: 176,
		label: "Durée requise portée à 44 ans",
	},
	{
		levier: "meilleuresAnnees",
		valeur: 42,
		label: "Pension de base calculée sur 42 années",
	},
	{ levier: "tauxPlein", valeur: 48, label: "Taux plein ramené à 48 %" },
	{
		levier: "valeurPoint",
		valeur: 95,
		label: "Point complémentaire baissé de 5 %",
	},
	{
		levier: "revalorisation",
		valeur: -10,
		label: "Pensions revalorisées un point sous les prix",
	},
	{
		levier: "minimum",
		valeur: 120,
		label: "Minimum contributif relevé de 20 %",
	},
	{
		levier: "trimestresEnfant",
		valeur: 4,
		label: "4 trimestres par enfant au lieu de 8",
	},
	{
		levier: "majorationEnfants",
		valeur: 0,
		label: "Majoration pour trois enfants supprimée",
	},
	{
		levier: "cotisationBase",
		valeur: 1,
		label: "Un point de cotisation de base en plus",
	},
	{
		levier: "tauxAppel",
		valeur: 135,
		label: "Taux d'appel de la complémentaire à 135 %",
	},
	{
		levier: "traitementFonctionnaires",
		valeur: 25,
		label: "Pension des fonctionnaires sur les 25 meilleures années",
	},
	{
		levier: "primesFonctionnaires",
		valeur: 1,
		label: "Primes des fonctionnaires comptées dans la pension",
	},
	{
		levier: "categoriesActives",
		valeur: 0,
		label: "Départ anticipé des catégories actives supprimé",
	},
	{ levier: "chomage", valeur: 80, label: "Risque de chômage réduit de 20 %" },
	{
		levier: "seniors",
		valeur: 80,
		label: "Sorties de l'emploi après 55 ans réduites de 20 %",
	},
	{
		levier: "interruptions",
		valeur: 50,
		label: "Deux fois moins d'arrêts après une naissance",
	},
	{
		levier: "tempsPartiel",
		valeur: 50,
		label: "Deux fois moins de temps partiel des mères",
	},
	{
		levier: "salaireFemmes",
		valeur: 100,
		label: "Égalité de salaire entre femmes et hommes",
	},
	{
		levier: "natalite",
		valeur: 170,
		label: "Natalité à 1,70 enfant par femme",
	},
	{
		levier: "natalite",
		valeur: 120,
		label: "Natalité à 1,20 enfant par femme",
	},
	{
		levier: "immigration",
		valeur: 230,
		label: "Solde migratoire à 230 000 par an",
	},
	{
		levier: "immigration",
		valeur: 70,
		label: "Solde migratoire à 70 000 par an",
	},
	{
		levier: "creches",
		valeur: 20,
		label: "20 places d'accueil de plus pour 100 jeunes enfants",
	},
	{
		levier: "aidesFamilles",
		valeur: 10,
		label: "Un point de PIB d'aides aux familles en plus",
	},
];
