/**
 * Mise à jour d'une référence versionnée par le script de sa source.
 *
 * Un fichier de `data/references` mêle deux choses : des valeurs mesurées dans un fichier publié,
 * que le script sait relire, et des notes écrites à la main (objet, limites, citations d'un PDF).
 * Le script ne possède que les premières. Il donne donc l'arbre de ses mesures, et ce module les
 * reporte dans le fichier à leur place, sans rien réécrire d'autre : ni les notes, ni la mise en
 * page, ni l'écriture d'un nombre resté égal. Relancer un script sur une source inchangée ne
 * change pas un octet, et un chiffre révisé par l'éditeur ressort seul dans le diff.
 *
 * La forme, elle, ne bouge pas : une clé ou une longueur de tableau que le fichier n'a pas est une
 * erreur. Une nouvelle édition de la source se range à la main avant de relancer le script.
 */
import { RACINE } from "./sortie.ts";

/**
 * Ce qu'un script mesure : un arbre partiel de la référence, fait d'objets, de tableaux et de
 * valeurs simples (nombre, texte, booléen, `null`).
 */
export type Mesures = object;

type Noeud =
	| { type: "feuille"; debut: number; fin: number; valeur: unknown }
	| { type: "tableau"; elements: Noeud[] }
	| { type: "objet"; champs: Map<string, Noeud> };

/**
 * Reporte les mesures dans la référence (chemin relatif à la racine du dépôt) et dit combien de
 * valeurs ont changé. Avec `ecrire: false`, compare sans toucher au fichier.
 */
export async function mettreAJour(
	chemin: string,
	mesures: Mesures,
	{ ecrire = true }: { ecrire?: boolean } = {},
): Promise<number> {
	const url = new URL(chemin, RACINE);
	const texte = await Bun.file(url).text();
	const remplacements: { debut: number; fin: number; texte: string }[] = [];
	comparer(lire(texte), mesures, chemin, remplacements);
	if (remplacements.length === 0) {
		console.log(`${chemin} : à jour`);
		return 0;
	}
	let sortie = texte;
	for (const r of remplacements.sort((a, b) => b.debut - a.debut))
		sortie = sortie.slice(0, r.debut) + r.texte + sortie.slice(r.fin);
	if (ecrire) await Bun.write(url, sortie);
	console.log(
		`${chemin} : ${remplacements.length} valeurs ${ecrire ? "mises à jour" : "différentes (fichier laissé tel quel)"}`,
	);
	return remplacements.length;
}

function comparer(
	noeud: Noeud,
	mesure: unknown,
	ou: string,
	remplacements: { debut: number; fin: number; texte: string }[],
): void {
	if (Array.isArray(mesure)) {
		if (noeud.type !== "tableau" || noeud.elements.length !== mesure.length)
			throw new Error(
				`${ou} : tableau de ${mesure.length} valeurs mesuré, la référence n'a pas cette forme`,
			);
		mesure.forEach((m, i) => {
			comparer(noeud.elements[i] as Noeud, m, `${ou}[${i}]`, remplacements);
		});
	} else if (mesure !== null && typeof mesure === "object") {
		if (noeud.type !== "objet")
			throw new Error(`${ou} : objet mesuré, la référence n'en a pas ici`);
		for (const [cle, m] of Object.entries(mesure)) {
			const enfant = noeud.champs.get(cle);
			if (!enfant) throw new Error(`${ou}.${cle} : absent de la référence`);
			comparer(enfant, m, `${ou}.${cle}`, remplacements);
		}
	} else {
		if (
			mesure !== null &&
			!["number", "string", "boolean"].includes(typeof mesure)
		)
			throw new Error(`${ou} : mesure de type ${typeof mesure}`);
		if (noeud.type !== "feuille")
			throw new Error(`${ou} : valeur simple mesurée, la référence a un bloc`);
		if (typeof mesure === "number" && !Number.isFinite(mesure))
			throw new Error(`${ou} : mesure non finie`);
		if (noeud.valeur !== mesure)
			remplacements.push({
				debut: noeud.debut,
				fin: noeud.fin,
				texte: JSON.stringify(mesure),
			});
	}
}

/** Lit un texte JSON en gardant, pour chaque valeur simple, sa place dans le texte. */
function lire(texte: string): Noeud {
	let p = 0;
	const blancs = () => {
		while (" \t\n\r".includes(texte[p] ?? "x")) p++;
	};
	const attendre = (c: string) => {
		blancs();
		if (texte[p] !== c)
			throw new Error(`JSON illisible : « ${c} » attendu au caractère ${p}`);
		p++;
	};
	const feuille = (): Noeud => {
		const debut = p;
		if (texte[p] === '"') {
			p++;
			while (texte[p] !== '"') p += texte[p] === "\\" ? 2 : 1;
			p++;
		} else while (!",]} \t\n\r".includes(texte[p] ?? ",")) p++;
		return {
			type: "feuille",
			debut,
			fin: p,
			valeur: JSON.parse(texte.slice(debut, p)),
		};
	};
	const valeur = (): Noeud => {
		blancs();
		if (texte[p] === "[") {
			p++;
			const elements: Noeud[] = [];
			blancs();
			if (texte[p] === "]") p++;
			else
				for (;;) {
					elements.push(valeur());
					blancs();
					if (texte[p] === "]") {
						p++;
						break;
					}
					attendre(",");
				}
			return { type: "tableau", elements };
		}
		if (texte[p] === "{") {
			p++;
			const champs = new Map<string, Noeud>();
			blancs();
			if (texte[p] === "}") p++;
			else
				for (;;) {
					blancs();
					const cle = feuille();
					attendre(":");
					champs.set((cle as { valeur: string }).valeur, valeur());
					blancs();
					if (texte[p] === "}") {
						p++;
						break;
					}
					attendre(",");
				}
			return { type: "objet", champs };
		}
		return feuille();
	};
	return valeur();
}

/**
 * Le fichier brut d'une source dans `data/raw` (non versionné) : téléchargé à l'adresse donnée
 * s'il n'y est pas encore. Rend son chemin, relatif à la racine du dépôt.
 */
export async function brut(chemin: string, adresse: string): Promise<URL> {
	const url = new URL(chemin, RACINE);
	if (!(await Bun.file(url).exists())) {
		console.log(`téléchargement de ${adresse}`);
		const reponse = await fetch(adresse, {
			headers: { "User-Agent": "nos-retraites-data" },
		});
		if (!reponse.ok)
			throw new Error(
				`${adresse} : réponse ${reponse.status}. Téléchargez le fichier à la main dans ${chemin}.`,
			);
		await Bun.write(url, reponse);
	}
	return url;
}

/**
 * Arrondi décimal au plus proche de la valeur exacte du nombre, au pair quand elle tombe juste
 * au milieu (0,125 → 0,12) : la règle des références, que `toFixed` ne suit pas dans ce seul cas.
 */
export function arrondi(x: number, decimales: number): number {
	if (x < 0) return -arrondi(-x, decimales);
	// Trente chiffres de plus suffisent à voir si la valeur exacte s'arrête sur un 5.
	const long = x.toFixed(decimales + 30);
	const coupe = long.indexOf(".") + 1 + decimales;
	const tronque = long.slice(0, coupe);
	const milieu = /^50+$/.test(long.slice(coupe));
	const pair = "02468".includes(
		tronque.at(-1) === "." ? (tronque.at(-2) ?? "0") : (tronque.at(-1) ?? "0"),
	);
	return milieu && pair ? Number(tronque) : Number(x.toFixed(decimales));
}
