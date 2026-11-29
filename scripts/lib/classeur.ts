/**
 * Lecture d'un classeur Excel (.xlsx) sans dépendance. Un classeur est une archive zip de fichiers
 * XML ; ce module cache l'archive, les chaînes partagées et le repérage des cellules, et ne rend
 * que des feuilles en tableaux de valeurs. Il ne lit que ce dont les sources statistiques ont
 * besoin : nombres, textes, cellules vides. Ni dates, ni formules (leur dernière valeur calculée
 * est lue), ni mise en forme.
 */
import { inflateRawSync } from "node:zlib";

/** Valeur d'une cellule : `null` quand elle est vide ou absente. */
export type Cellule = number | string | boolean | null;

/**
 * Feuille en lignes puis colonnes, à partir de A1 : `feuille[2][0]` est la cellule A3. Toutes les
 * lignes ont la même longueur, celle de la colonne la plus à droite qui porte une valeur.
 */
export type Feuille = Cellule[][];

/** Lit toutes les feuilles d'un classeur, par nom d'onglet. */
export async function lireClasseur(
	chemin: string | URL,
): Promise<Record<string, Feuille>> {
	const fichiers = decompresser(
		new Uint8Array(await Bun.file(chemin).arrayBuffer()),
	);
	const texte = (nom: string): string => {
		const f = fichiers.get(nom);
		if (!f) throw new Error(`${chemin} : ${nom} absent du classeur`);
		// Fins de ligne normalisées, comme le veut XML.
		return f().replace(/\r\n?/g, "\n");
	};
	const chaines = fichiers.has("xl/sharedStrings.xml")
		? [
				...texte("xl/sharedStrings.xml").matchAll(
					/<si\b[^>]*?(?:\/>|>(.*?)<\/si>)/gs,
				),
			].map((m) => texteDe(m[1] ?? ""))
		: [];
	const cibles = new Map(
		[
			...texte("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g),
		].map((m) => [attribut(m[0], "Id"), attribut(m[0], "Target")]),
	);
	const feuilles: Record<string, Feuille> = {};
	for (const m of texte("xl/workbook.xml").matchAll(/<sheet\b[^>]*>/g)) {
		const cible = cibles.get(attribut(m[0], "r:id"));
		if (!cible) throw new Error(`${chemin} : onglet sans fichier (${m[0]})`);
		const nom = cible.startsWith("/") ? cible.slice(1) : `xl/${cible}`;
		feuilles[decoder(attribut(m[0], "name"))] = lireFeuille(
			texte(nom),
			chaines,
		);
	}
	return feuilles;
}

function lireFeuille(xml: string, chaines: string[]): Feuille {
	const lignes: Cellule[][] = [];
	let largeur = 0;
	for (const m of xml.matchAll(/<c\b([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
		const attributs = m[1] ?? "";
		const contenu = m[2] ?? "";
		const repere = /^([A-Z]+)(\d+)$/.exec(attribut(attributs, "r"));
		if (!repere) throw new Error(`cellule sans repère : ${m[0].slice(0, 80)}`);
		const brut = /<v>(.*?)<\/v>/s.exec(contenu)?.[1];
		const type = attribut(attributs, "t");
		let valeur: Cellule = null;
		if (type === "inlineStr") valeur = texteDe(contenu);
		else if (brut === undefined) valeur = null;
		else if (type === "s") valeur = chaines[Number(brut)] ?? null;
		else if (type === "str" || type === "e") valeur = decoder(brut);
		else if (type === "b") valeur = brut === "1";
		else valeur = Number(brut);
		if (valeur === null) continue;
		const colonne = colonneDe(repere[1] as string);
		const ligne = Number(repere[2]) - 1;
		while (lignes.length <= ligne) lignes.push([]);
		(lignes[ligne] as Cellule[])[colonne] = valeur;
		largeur = Math.max(largeur, colonne + 1);
	}
	return lignes.map((l) =>
		Array.from({ length: largeur }, (_, c) => l[c] ?? null),
	);
}

/** Rang d'une colonne à partir de ses lettres : A → 0, Z → 25, AA → 26. */
function colonneDe(lettres: string): number {
	let n = 0;
	for (const l of lettres) n = n * 26 + l.charCodeAt(0) - 64;
	return n - 1;
}

/** Texte d'un élément de chaîne : ses morceaux `<t>` mis bout à bout, sans les lectures phonétiques. */
function texteDe(xml: string): string {
	return [
		...xml.replace(/<rPh\b.*?<\/rPh>/gs, "").matchAll(/<t\b[^>]*>(.*?)<\/t>/gs),
	]
		.map((m) => decoder(m[1] ?? ""))
		.join("");
}

function attribut(balise: string, nom: string): string {
	return new RegExp(`(?:^|\\s)${nom}="([^"]*)"`).exec(balise)?.[1] ?? "";
}

const ENTITES: Record<string, string> = {
	amp: "&",
	lt: "<",
	gt: ">",
	quot: '"',
	apos: "'",
};

function decoder(texte: string): string {
	return texte
		.replace(/&(#x[0-9a-fA-F]+|#\d+|\w+);/g, (tout, e: string) =>
			e.startsWith("#x")
				? String.fromCodePoint(Number.parseInt(e.slice(2), 16))
				: e.startsWith("#")
					? String.fromCodePoint(Number(e.slice(1)))
					: (ENTITES[e] ?? tout),
		)
		.replace(/_x([0-9A-Fa-f]{4})_/g, (_, h: string) =>
			String.fromCharCode(Number.parseInt(h, 16)),
		);
}

/**
 * Les fichiers d'une archive zip, par nom, lus à la demande. Le répertoire est à la fin de
 * l'archive ; seuls les deux modes que produit Excel sont reconnus (stocké, compressé).
 */
function decompresser(zip: Uint8Array): Map<string, () => string> {
	const vue = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
	let fin = zip.length - 22;
	while (fin >= 0 && vue.getUint32(fin, true) !== 0x06054b50) fin--;
	if (fin < 0)
		throw new Error("archive zip illisible : répertoire introuvable");
	const fichiers = new Map<string, () => string>();
	let p = vue.getUint32(fin + 16, true);
	for (let n = vue.getUint16(fin + 10, true); n > 0; n--) {
		if (vue.getUint32(p, true) !== 0x02014b50)
			throw new Error("archive zip illisible : entrée de répertoire attendue");
		const methode = vue.getUint16(p + 10, true);
		const taille = vue.getUint32(p + 20, true);
		const longueurNom = vue.getUint16(p + 28, true);
		const enTete = vue.getUint32(p + 42, true);
		const nom = new TextDecoder().decode(
			zip.subarray(p + 46, p + 46 + longueurNom),
		);
		fichiers.set(nom, () => {
			const debut =
				enTete +
				30 +
				vue.getUint16(enTete + 26, true) +
				vue.getUint16(enTete + 28, true);
			const octets = zip.subarray(debut, debut + taille);
			if (methode !== 0 && methode !== 8)
				throw new Error(`${nom} : compression zip ${methode} non gérée`);
			return new TextDecoder().decode(
				methode === 0 ? octets : inflateRawSync(octets),
			);
		});
		p +=
			46 +
			longueurNom +
			vue.getUint16(p + 30, true) +
			vue.getUint16(p + 32, true);
	}
	return fichiers;
}
