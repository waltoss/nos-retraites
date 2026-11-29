/**
 * Ce que les scripts partagent pour écrire leurs sorties : fichiers JSON dérivés, options de la
 * ligne de commande, lignes « modèle face à l'observé » sur la console.
 */

/** Racine du dépôt, avec sa barre finale. */
export const RACINE = new URL("../../", import.meta.url);

/**
 * Écrit un JSON dérivé à un chemin relatif à la racine du dépôt, suivi d'un saut de ligne.
 * `indente` : une tabulation par niveau, pour les fichiers relus dans les diffs ; sinon sur une ligne.
 */
export async function ecrireJson(
	chemin: string,
	valeur: unknown,
	{ indente = false }: { indente?: boolean } = {},
): Promise<void> {
	await Bun.write(
		new URL(chemin, RACINE),
		`${JSON.stringify(valeur, null, indente ? "\t" : undefined)}\n`,
	);
}

/**
 * Les barèmes et références sourcés n'ont pas de schéma : chaque rubrique garde la forme de sa
 * source. Les scripts qui les parcourent en entier les lisent sans type et décrivent sur place
 * les seules formes qu'ils utilisent.
 */
// biome-ignore lint/suspicious/noExplicitAny: voir ci-dessus
export type Source = any;

/** Lit un JSON versionné à un chemin relatif à la racine du dépôt. */
export async function lireJson<T = Source>(chemin: string): Promise<T> {
	return (await Bun.file(new URL(chemin, RACINE)).json()) as T;
}

/** Valeur numérique d'une option `--nom valeur` de la ligne de commande, ou la valeur par défaut. */
export function option(nom: string, defaut: number): number {
	const i = process.argv.indexOf(nom);
	return i < 0 ? defaut : Number(process.argv[i + 1]);
}

/** Affiche une mesure du modèle face à la valeur observée, avec l'écart en pourcentage. */
export const ligneEcart =
	(largeur: number) =>
	(nom: string, modele: number, observe: number, unite = ""): void => {
		const ecart = observe ? (modele / observe - 1) * 100 : 0;
		console.log(
			`  ${nom.padEnd(largeur)} modèle ${modele.toFixed(2).padStart(10)}  observé ${observe.toFixed(2).padStart(10)} ${unite.padEnd(4)} ${ecart >= 0 ? "+" : ""}${ecart.toFixed(1)} %`,
		);
	};
