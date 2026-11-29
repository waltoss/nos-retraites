/**
 * Tables de mortalité par vingtième de niveau de vie de l'Insee, période 2020-2024.
 *
 * Entrée : `data/raw/insee-morta-niv/morta_niv.xlsx`, téléchargé s'il n'y est pas.
 * Sortie : les blocs mesurés de `data/references/mortalite-par-age.json` (survie, quotients,
 * contrôles, notes de l'Insee lues dans les feuilles) ; ses notes écrites à la main restent.
 * À relancer : si l'Insee révise le fichier. Une nouvelle période demande de relire les feuilles.
 *
 * Le script échoue plutôt que d'écrire si les feuilles n'ont plus la forme attendue, si
 * l(x+1) = l(x) × (1 − q(x)) n'est plus vérifié, ou si la survie à partir de 60 ans ne recoupe
 * plus celle de `mortalite.json`. L'espérance de vie recalculée de trois façons (bloc `controles`)
 * est ce qui a établi le repère d'âge du fichier.
 */
import { type Cellule, lireClasseur } from "../lib/classeur.ts";
import { arrondi, brut, mettreAJour } from "../lib/reference.ts";
import { lireJson } from "../lib/sortie.ts";

const REFERENCE = "data/references/mortalite-par-age.json";
const ADRESSE =
	"https://www.insee.fr/fr/statistiques/fichier/8670202/morta_niv.xlsx";

const FEUILLES = { femmes: "F - 2020_2024", hommes: "H - 2020_2024" } as const;
type Sexe = keyof typeof FEUILLES;
const SEXES = Object.keys(FEUILLES) as Sexe[];
const LIBELLES = [
	"Ensemble",
	...Array.from({ length: 20 }, (_, i) => `${5 * i}-${5 * i + 5}%`),
];
const GROUPES = [
	"ensemble",
	...Array.from({ length: 20 }, (_, i) => `v${String(i + 1).padStart(2, "0")}`),
];
const COLONNES = [
	"Quotient de mortalité, pour 100 000",
	"Survie à l’âge x",
	"Espérance de vie à l’âge x",
];
/** Groupes dont les contrôles sont gardés dans la référence. */
const TEMOINS = ["ensemble", "v01", "v20"];

function exiger(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(`morta_niv.xlsx : ${message}`);
}
const nombre = (v: Cellule | undefined): v is number => typeof v === "number";

/** Les trois colonnes d'un groupe, telles que publiées (pour 100 000, espérance en années). */
interface Table {
	q: number[];
	l: number[];
	e: Cellule[];
}

const classeur = await lireClasseur(
	await brut("data/raw/insee-morta-niv/morta_niv.xlsx", ADRESSE),
);

const tables = {} as Record<Sexe, Record<string, Table>>;
const notes = {} as Record<Sexe, string[]>;
let ages: number[] = [];
for (const sexe of SEXES) {
	const lignes = classeur[FEUILLES[sexe]];
	exiger(lignes, `onglet « ${FEUILLES[sexe]} » absent`);
	const tete = (i: number) => lignes[i]?.[0];
	exiger(tete(3) === "PERIOD : 2020-2024", `période inattendue (${tete(3)})`);
	exiger(
		tete(1) === "CHAMP : France hors Mayotte",
		`champ inattendu (${tete(1)})`,
	);
	exiger(
		tete(2) === (sexe === "femmes" ? "SEXE : Femme" : "SEXE : Homme"),
		`sexe inattendu (${tete(2)})`,
	);
	exiger(tete(7) === "Âge", "ligne d'en-tête des âges déplacée");
	const groupes = lignes[5] ?? [];
	const colonnes = lignes[6] ?? [];
	const donnees = lignes.slice(8).filter((r) => nombre(r[0]));
	const agesLus = donnees.map((r) => Math.trunc(r[0] as number));
	exiger(
		agesLus.every((a, i) => a === i),
		"les âges ne se suivent plus à partir de 0",
	);
	if (sexe === "femmes") ages = agesLus;
	else exiger(agesLus.join() === ages.join(), "âges différents selon le sexe");
	notes[sexe] = lignes
		.slice(8 + donnees.length)
		.map((r) => r[0])
		.filter((v): v is string => typeof v === "string");
	tables[sexe] = {};
	GROUPES.forEach((g, k) => {
		const c = 1 + 3 * k;
		exiger(
			groupes[c] === LIBELLES[k],
			`groupe ${groupes[c]} au lieu de ${LIBELLES[k]}`,
		);
		exiger(
			COLONNES.every((nom, j) => colonnes[c + j] === nom),
			`colonnes du groupe ${LIBELLES[k]} inattendues`,
		);
		const q = donnees.map((r) => r[c]);
		const l = donnees.map((r) => r[c + 1]);
		exiger(
			q.every(nombre) && l.every(nombre),
			`valeur non numérique (${sexe}, ${g})`,
		);
		exiger(l[0] === 100000, `l(0) différent de 100 000 (${sexe}, ${g})`);
		for (let i = 0; i + 1 < l.length; i++) {
			const [ici, suivant, quotient] = [l[i], l[i + 1], q[i]] as number[];
			exiger(
				Math.abs(
					(suivant as number) -
						(ici as number) * (1 - (quotient as number) / 1e5),
				) < 1e-6,
				`l(x+1) ≠ l(x) × (1 − q(x)) à ${i} ans (${sexe}, ${g})`,
			);
			exiger(
				(suivant as number) < (ici as number),
				`survie non décroissante (${sexe}, ${g})`,
			);
		}
		(tables[sexe] as Record<string, Table>)[g] = {
			q: q as number[],
			l: l as number[],
			e: donnees.map((r) => r[c + 2] ?? null),
		};
	});
	exiger(
		groupes.slice(1 + 3 * GROUPES.length).every((v) => v === null),
		"colonnes en plus à droite des 21 groupes",
	);
}
const table = (s: Sexe, g: string) => tables[s][g] as Table;

const parGroupe = (colonne: "q" | "l") =>
	Object.fromEntries(
		SEXES.map((s) => [
			s,
			Object.fromEntries(
				GROUPES.map((g) => [
					g,
					table(s, g)[colonne].map((v) => arrondi(v / 1e5, 6)),
				]),
			),
		]),
	) as Record<Sexe, Record<string, number[]>>;
const survie = parGroupe("l");
const quotients = parGroupe("q");

/**
 * Espérance de vie à l'âge x recalculée depuis les tableaux arrondis, sans demi-année : somme
 * arrêtée à 104 ans, puis prolongée au-delà avec le dernier quotient gardé constant.
 */
function esperances(S: number[], q: number[], x: number) {
	let tronquee = 0;
	for (let a = x + 1; a < S.length; a++) tronquee += S[a] as number;
	const dernier = q.at(-1) as number;
	const prolongee = tronquee + ((S.at(-1) as number) * (1 - dernier)) / dernier;
	return {
		tronquee: tronquee / (S[x] as number),
		prolongee: prolongee / (S[x] as number),
	};
}

const controles = {} as Record<
	Sexe,
	Record<string, Record<string, Record<string, number>>>
>;
let pire = 0;
for (const s of SEXES) {
	controles[s] = {};
	for (const g of GROUPES)
		for (const x of [0, 60]) {
			const { tronquee, prolongee } = esperances(
				survie[s][g] as number[],
				quotients[s][g] as number[],
				x,
			);
			const publiee = table(s, g).e[x];
			exiger(
				nombre(publiee) &&
					tronquee - 0.005 <= publiee &&
					publiee <= prolongee + 0.005,
				`espérance de vie publiée hors de l'encadrement recalculé (${s}, ${g}, ${x} ans)`,
			);
			pire = Math.max(
				pire,
				Math.abs(prolongee - publiee),
				Math.abs(tronquee - publiee),
			);
			if (TEMOINS.includes(g)) {
				controles[s][g] ??= {};
				(controles[s][g] as Record<string, unknown>)[`a${x}`] = {
					publiee: arrondi(publiee, 2),
					sommeArreteeA104: arrondi(tronquee, 2),
					sommeProlongee: arrondi(prolongee, 2),
					avecDemiAnnee: arrondi(prolongee + 0.5, 2),
				};
			}
		}
}
console.log(
	`âges ${ages[0]} à ${ages.at(-1)} ; pire écart entre espérance de vie recalculée et publiée : ${pire.toFixed(4)} an`,
);

// Notes de l'Insee au pied des feuilles, les mêmes pour les deux sexes.
exiger(
	notes.femmes.join("\n") === notes.hommes.join("\n"),
	"notes différentes selon le sexe",
);
const noteAges = notes.femmes.find((n) => n.includes("âge atteint"));
const sourceInsee = notes.femmes.find((n) => n.startsWith("Source :"));
const avertissements = notes.femmes.filter((n) => n.includes("précaution"));
exiger(
	noteAges && sourceInsee && avertissements.length === 2,
	"notes de pied de feuille changées",
);

/** Premier âge à partir duquel le quotient publié ne change plus : le même pour les 21 groupes. */
const plateau = (s: Sexe): number => {
	const debuts = new Set(
		GROUPES.map((g) => {
			const q = table(s, g).q;
			let i = q.length - 1;
			while (i > 0 && q[i - 1] === q[i]) i--;
			return ages[i] as number;
		}),
	);
	exiger(
		debuts.size === 1,
		`plateau des quotients différent selon le groupe (${s})`,
	);
	return [...debuts][0] as number;
};

// Recoupement avec la survie à partir de 60 ans déjà rangée dans mortalite.json.
interface DejaRange {
	survivantsA60Pour100000: number;
	survie: number[];
	esperanceDeVie: Record<string, number>;
}
const dejaRange = (await lireJson("data/references/mortalite.json"))
	.parNiveauDeVie.periodes["2020-2024"] as Record<
	Sexe,
	Record<string, DejaRange>
>;
let pireSurvie = 0;
for (const s of SEXES)
	for (const g of GROUPES) {
		const r = dejaRange[s][g] as DejaRange;
		const t = table(s, g);
		const S = survie[s][g] as number[];
		exiger(
			Math.abs((t.l[60] as number) - r.survivantsA60Pour100000) <= 0.05 + 1e-9,
			`l(60) ne recoupe plus mortalite.json (${s}, ${g})`,
		);
		r.survie.forEach((v, i) => {
			pireSurvie = Math.max(
				pireSurvie,
				Math.abs((S[60 + i] as number) / (S[60] as number) - v),
			);
		});
		for (const [age, v] of Object.entries(r.esperanceDeVie))
			exiger(
				Math.abs((t.e[Number(age)] as number) - v) <= 0.005 + 1e-9,
				`espérance de vie à ${age} ans ne recoupe plus mortalite.json (${s}, ${g})`,
			);
	}
console.log(
	`recoupement avec mortalite.json : 42 groupes, pire écart de survie depuis 60 ans ${pireSurvie.toExponential(1)}`,
);

await mettreAJour(REFERENCE, {
	noteInseeAges: noteAges.trim(),
	avertissementInsee: avertissements.map((n) => n.trim()),
	sourceInsee: sourceInsee.trim(),
	conventions: { sexes: SEXES, groupes: GROUPES },
	ages,
	plateauxDesQuotients: {
		femmes: plateau("femmes"),
		hommes: plateau("hommes"),
	},
	survie,
	quotients,
	controles,
});
