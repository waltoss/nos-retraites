/**
 * Barèmes du droit en vigueur. Ce module cache le format des données générées
 * (`france.data.json`, scripts/build/baremes.ts) : le reste du moteur ne lit que `Baremes`.
 */
import fp from "./fonctionPublique.data.json" with { type: "json" };
import data from "./france.data.json" with { type: "json" };
import { BAREME_INDEPENDANTS } from "./independants.ts";
import micoPasse from "./minimumContributif.data.json" with { type: "json" };
import moyens from "./tauxMoyens.data.json" with { type: "json" };
import {
	type BaremeFonctionPublique,
	type Baremes,
	type SerieAnnuelle,
	valeur,
} from "./types.ts";

/**
 * Barèmes français, générés par scripts/build/baremes.ts à partir de data/baremes.
 *
 * Simplifications du calcul des points de retraite complémentaire avant 2019 :
 * - avant 1999, la caisse Arrco est supposée être l'UNIRS, dont les points sont convertis en points Arrco ;
 * - de 1957 à 2018 les points sont attribués au taux moyen réellement pratiqué chaque année
 *   (Agirc-Arrco, scripts/build/historique.ts), et non au taux de chaque entreprise ;
 * - la garantie minimale de points des cadres (1989 à 2018) vaut pour une année complète ;
 * - avant 1960, les points sont reconstitués au barème de 1960, à salaire égal en part du plafond.
 */
const a = data.agircArrco;
const serie = (s: Record<string, number>) => s as unknown as SerieAnnuelle;
const tranche = (salaire: number, bas: number, haut: number) =>
	Math.max(0, Math.min(salaire, haut) - bas);

type Tranche = "arrcoTranche1" | "arrcoTranche2" | "agircTrancheB";
/** Taux moyen de l'année ; avant la première année connue, le taux obligatoire relevé du rapport initial. */
const tauxMoyen = (tranche: Tranche, annee: number): number =>
	(moyens[tranche] as Record<string, number>)[annee] ??
	valeur(serie(a.tauxContractuel[tranche]), annee) *
		(moyens.rapportInitial[tranche] ?? 1);
const garantie = moyens.garantieMinimaleDePoints;

/** Première année des séries de prix d'achat du point. */
const PREMIERE_ANNEE_POINTS = Math.min(
	...Object.keys(a.prixAchat.unirs).map(Number),
);

function pointsAnnee(
	annee: number,
	salaireBrut: number,
	pass: number,
	cadre: boolean,
): number {
	if (annee < PREMIERE_ANNEE_POINTS) {
		// Avant la première année connue, les droits sont reconstitués comme si le salaire,
		// à même distance du plafond, avait été perçu cette année-là.
		return pointsAnnee(
			PREMIERE_ANNEE_POINTS,
			(salaireBrut / pass) *
				valeur(serie(data.cnav.pass), PREMIERE_ANNEE_POINTS),
			valeur(serie(data.cnav.pass), PREMIERE_ANNEE_POINTS),
			cadre,
		);
	}
	if (annee >= 2019) {
		return (
			(tranche(salaireBrut, 0, pass) *
				a.tauxContractuel.tranche1 *
				moyens.agircArrcoTranche1 +
				tranche(salaireBrut, pass, 8 * pass) * a.tauxContractuel.tranche2) /
			valeur(serie(a.prixAchat.agircArrco), annee)
		);
	}
	// Points Arrco : prix d'achat Arrco depuis 1999, UNIRS converti avant.
	const prixArrco =
		annee >= 1999
			? valeur(serie(a.prixAchat.arrco), annee)
			: valeur(serie(a.prixAchat.unirs), annee) / a.conversion.unirs;
	let cotisationsArrco =
		tranche(salaireBrut, 0, pass) * tauxMoyen("arrcoTranche1", annee);
	let pointsAgirc = 0;
	if (cadre) {
		const cotisationsAgirc =
			tranche(salaireBrut, pass, 4 * pass) * tauxMoyen("agircTrancheB", annee) +
			(annee >= 1991
				? tranche(salaireBrut, 4 * pass, 8 * pass) *
					valeur(serie(a.tauxContractuel.agircTrancheC), annee)
				: 0);
		const acquis = cotisationsAgirc / valeur(serie(a.prixAchat.agirc), annee);
		const minimum =
			annee >= garantie.debut && annee <= garantie.fin
				? garantie.pointsAgircParAn
				: 0;
		pointsAgirc = Math.max(acquis, minimum) * a.conversion.agirc;
	} else {
		cotisationsArrco +=
			tranche(salaireBrut, pass, 3 * pass) * tauxMoyen("arrcoTranche2", annee);
	}
	return cotisationsArrco / prixArrco + pointsAgirc;
}

/** Barèmes du droit en vigueur en France, générés depuis `data/baremes` (scripts/build/baremes.ts). Montants en euros de `anneeReference`. */
export const BAREMES_FRANCE: Baremes = {
	anneeReference: data.anneeReference,
	independants: BAREME_INDEPENDANTS,
	cnav: {
		pass: serie(data.cnav.pass),
		smicHoraire: serie(data.cnav.smicHoraire),
		coefficientsRevalorisation: serie(data.cnav.coefficientsRevalorisation),
		parGeneration: data.cnav
			.parGeneration as unknown as Baremes["cnav"]["parGeneration"],
		nbMeilleuresAnnees: data.cnav.nbMeilleuresAnnees,
		tauxPlein: data.cnav.tauxPlein,
		decoteParTrimestre: data.cnav.decoteParTrimestre,
		decoteTrimestresMax: data.cnav.decoteTrimestresMax,
		surcoteParTrimestre: data.cnav.surcoteParTrimestre,
		mdaParEnfant: data.cnav.mdaParEnfant,
		majorationTroisEnfants: data.cnav.majorationTroisEnfants,
		// service-public.gouv.fr, fiches F31249 et F1761 (voir data/baremes/cnav.json, periodesAssimilees).
		carriereLongue: data.cnav.carriereLongue,
		joursParTrimestreAssimile: { chomage: 50, maladie: 60, maternite: 90 },
		heuresSmicParTrimestre: (annee) => (annee >= 2014 ? 150 : 200),
		minimumContributif: data.cnav.minimumContributif,
		minimumContributifPasse: (annee) => {
			if (annee >= data.anneeReference) return undefined;
			const passe = micoPasse.parAnnee as Record<
				string,
				{ annuel: number; annuelMajore: number; plafondAnnuel: number | null }
			>;
			const premiere = Math.min(...Object.keys(passe).map(Number));
			const m = passe[Math.max(premiere, annee)];
			return (
				m && {
					annuel: m.annuel,
					annuelMajore: m.annuelMajore,
					plafondTousRegimesAnnuel: m.plafondAnnuel,
				}
			);
		},
		// Le minimum contributif suit le SMIC (hypothèse du COR) : en euros constants, il monte avec lui.
		indiceMinimumContributif: (annee) =>
			annee <= data.anneeReference
				? 1
				: valeur(serie(data.cnav.smicHoraire), annee) /
					valeur(serie(data.cnav.smicHoraire), data.anneeReference),
		tauxCotisation: data.cnav.tauxCotisation,
	},
	agircArrco: {
		pointsAnnee,
		valeurDeServiceDuPoint: a.valeurDeServiceDuPoint,
		indiceValeurDeService: serie(a.indiceValeurDeService),
		cotisation: {
			// Taux moyen réellement pratiqué, un peu au-dessus du taux obligatoire.
			tauxTranche1: a.tauxContractuel.tranche1 * moyens.agircArrcoTranche1,
			tauxTranche2: a.tauxContractuel.tranche2,
			plafondTranche2EnPass: 8,
			tauxAppel: a.tauxAppel,
			cegTranche1: a.cegTranche1,
			cegTranche2: a.cegTranche2,
			cet: a.cet,
		},
		coefficientAnticipation: (n) =>
			a.coefficientsAnticipation[
				Math.max(
					0,
					Math.min(a.coefficientsAnticipation.length - 1, Math.round(n)),
				)
			] as number,
		majorationTroisEnfants: a.majorationTroisEnfants,
	},
	// Généré par scripts/build/fonction-publique.ts.
	fonctionPublique: {
		tauxPlein: fp.tauxPlein,
		tauxMaximalAvecBonifications: fp.tauxMaximalAvecBonifications,
		surcoteParTrimestre: fp.surcoteParTrimestre,
		decote: (annee) => {
			const table = fp.decote as Record<
				string,
				{ taux: number; plafond: number }
			>;
			const premiere = Math.min(...Object.keys(table).map(Number));
			// Avant la première année, la décote n'existait pas dans la fonction publique.
			if (annee < premiere) return { taux: 0, plafond: 0 };
			return (
				table[annee] ?? {
					taux: fp.decoteParTrimestre,
					plafond: fp.decoteTrimestresMax,
				}
			);
		},
		servicesActifs: fp.servicesActifs,
		parGeneration:
			fp.parGeneration as unknown as BaremeFonctionPublique["parGeneration"],
		valeurPoint: serie(fp.valeurPoint),
		minimumGaranti: fp.minimumGaranti,
		droitsFamiliaux: fp.droitsFamiliaux,
		tauxCotisation: fp.tauxCotisation,
		bonificationDuCinquieme: fp.bonificationDuCinquieme,
		rafp: {
			...fp.rafp,
			valeurAcquisition: serie(fp.rafp.valeurAcquisition),
			valeurService: fp.rafp.valeurService ?? 0,
		},
	},
};
