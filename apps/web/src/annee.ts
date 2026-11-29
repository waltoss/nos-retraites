/** Années de la projection que l'on peut regarder. */
export const ANNEES = [2030, 2040, 2050, 2070] as const;
/** Année regardée quand l'adresse n'en dit rien. */
export const ANNEE_DEFAUT = 2040;

/** Lit l'année regardée dans les paramètres d'une URL ; toute autre valeur donne l'année par défaut. */
export function lireAnnee(search: Record<string, unknown>): number {
	const v = Number(search.annee);
	return (ANNEES as readonly number[]).includes(v) ? v : ANNEE_DEFAUT;
}
