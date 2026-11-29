/**
 * Lois de mortalité et de perte d'autonomie de la France, lues dans `vie.data.json`
 * (scripts/build/vie.ts).
 */
import type { LoisAutonomie, LoisDeMortalite } from "../vie.ts";
import data from "./vie.data.json" with { type: "json" };

/**
 * Lois de mortalité de la France : quotients projetés de l'Insee (hypothèse centrale, une table
 * tous les cinq ans) et survie relative selon le vingtième de pension (scripts/build/vie.ts).
 */
export const LOIS_DE_MORTALITE: LoisDeMortalite = {
	anneeDebut: data.anneeDebut,
	pas: data.pas,
	quotients: data.quotients,
	ageRelatif: data.ageRelatif,
	relatif: data.relatif,
};

/**
 * Perte d'autonomie en France : entrée dans l'allocation personnalisée d'autonomie, réglée sur la
 * part de bénéficiaires par sexe et cinquième de pension de la Drees (scripts/build/vie.ts).
 */
export const LOIS_AUTONOMIE: LoisAutonomie = {
	ageDebut: data.autonomie.ageDebut,
	ageFin: data.autonomie.ageFin,
	seuils: data.autonomie.seuils,
	niveau: data.autonomie.niveau,
	duree: data.autonomie.duree,
};

/** D'où viennent les lois de perte d'autonomie, pour l'affichage des sources. */
export const SOURCE_LOIS_AUTONOMIE = {
	source: data.autonomie.source,
	url: data.autonomie.url,
	date: data.autonomie.date,
};

/** D'où viennent les lois de mortalité, pour l'affichage des sources. */
export const SOURCE_LOIS_DE_MORTALITE = {
	source: data.source,
	urls: data.urls,
	date: data.date,
};
