/**
 * Extrait de data/references/elasticites.json ce que l'interface montre des politiques familiales :
 * la fourchette d'effet de chaque famille de politiques sur la natalité, et les études lues en texte complet.
 * Les fourchettes sont des lectures de la littérature, marquées comme extrapolations dans la source.
 *
 * Entrées : data/references/elasticites.json, recoupements.json.
 * Sorties : apps/web/src/politiques.json.
 * À relancer : après toute correction de ces références.
 */

import reference from "../../data/references/elasticites.json" with {
	type: "json",
};
import recoupements from "../../data/references/recoupements.json" with {
	type: "json",
};
import { ecrireJson } from "../lib/sortie.ts";

const c = recoupements.coutsPolitiquesFamiliales;
/** Ce qu'il faut pour chiffrer le coût public annuel de chaque politique. */
const couts = {
	placeAccueilEUR:
		c.coutPlaceAccueil.coutPublicAnnuelPlaceAccueilFormel.valeurEUR,
	enfantsDeMoinsDe3Ans:
		c.enfantsEtCouverture.enfantsDeMoinsDe3Ans.inseeFranceAu1erJanvier["2026"]
			.moinsDe3AnsSomme,
	congeParentalBrutMdEUR:
		c.congeParental.reformeCourDesComptes.coutNouveauDispositifMEUR / 1000,
	congeParentalNetMdEUR:
		c.congeParental.reformeCourDesComptes.coutNetMEUR / 1000,
	pointDePibMdEUR: c.pib2025.pibEurosCourantsMdEUR / 100,
	sources: [
		c.coutPlaceAccueil.coutPublicAnnuelPlaceAccueilFormel.source,
		"Insee, enfants de moins de 3 ans au 1er janvier 2026",
		"Cour des comptes, décembre 2024, tableau n° 13 : congé parental mieux indemnisé",
		c.pib2025.source,
	],
};

const FAMILLES = ["accueilJeunesEnfants", "congeParental", "aidesFinancieres"];
const familles = reference.synthese.familles
	.filter((f) => FAMILLES.includes(f.famille))
	.map((f) => ({
		id: f.famille,
		unite: f.leverDeReference,
		effet: f.effetSurEnfantsParFemme as {
			bas: number;
			central: number;
			haut: number;
		},
		nature: f.natureDominante,
		delai: f.delaiDEffet,
		base: f.baseDeLaFourchette,
		reserves: f.reserves,
	}));
const etudes = reference.estimations
	.filter(
		(e) => FAMILLES.includes(e.famille) && e.acces.startsWith("texte complet"),
	)
	.map((e) => ({
		famille: e.famille,
		pays: e.pays,
		politique: e.politique,
		annee: String(e.annee),
		effet: e.effet,
		nature: e.nature,
		source: e.source,
		url: e.url,
	}));
await ecrireJson(
	"apps/web/src/politiques.json",
	{ date: reference.date, familles, couts, etudes },
	{ indente: true },
);
console.log(
	`${familles.length} familles, ${etudes.length} études lues en texte complet`,
);
for (const f of familles)
	console.log(f.id, JSON.stringify(f.effet), "pour", f.unite);
