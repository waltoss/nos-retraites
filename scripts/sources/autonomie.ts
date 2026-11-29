/**
 * Allocation personnalisée d'autonomie des retraités (Drees, Études et Résultats n° 1327).
 *
 * Entrée : `data/raw/drees-apa/export.csv`, l'export complet du jeu de données de la Drees,
 * téléchargé s'il n'y est pas.
 * Sortie : les blocs mesurés de `data/references/autonomie.json` (ventilations par quintile et
 * décile de pension, par sexe, contrôles) ; les passages lus dans le PDF de l'étude
 * (`texteER1327`, limites, champ) y sont des notes écrites à la main, que le script relit pour
 * ses recoupements mais ne régénère pas.
 * À relancer : si la Drees révise le jeu. Puis `bun scripts/build/vie.ts`.
 *
 * Les valeurs sont recopiées à la précision du jeu ; les clés dérivées sont marquées CALCULÉ dans
 * `definitions`. Le script échoue si le jeu n'a plus 2 205 lignes ou si un groupe n'a plus les
 * neuf types d'APA attendus.
 */

import { arrondi, brut, mettreAJour } from "../lib/reference.ts";
import { lireJson } from "../lib/sortie.ts";

const REFERENCE = "data/references/autonomie.json";
const JEU =
	"proportions-de-beneficiaires-de-l-apa-ages-d-entree-et-durees-de-benefice-de-la-prestation-parmi";
const ADRESSE = `https://data.drees.solidarites-sante.gouv.fr/api/explore/v2.1/catalog/datasets/${JEU}/exports/csv?delimiter=%3B`;

/** Colonnes du jeu. */
const C = {
	critere: "critere_de_ventilation",
	categorie: "categorie",
	sexe: "sexe",
	type: "type_d_apa",
	poids: "poids_de_la_categorie_parmi_les_retraites_gen_1946_a_1950",
	age: "age_moyen_de_depart_a_la_retraite_ans",
	duree: "duree_esperee_de_retraite_a_la_liquidation_en_annees",
	dureeApa: "duree_esperee_en_retraite_et_dans_l_apa_en_annees",
	part: "part_de_la_duree_esperee_d_apa_dans_la_duree_totale_de_retraite_en",
	beneficiaires:
		"proportion_de_beneficiaires_de_l_apa_au_cours_de_la_retraite_en",
	entree: "age_moyen_a_l_entree_dans_l_apa_pour_ses_beneficiaires",
	dureeBeneficiaires:
		"duree_moyenne_de_perception_de_l_apa_pour_ses_beneficiaires_en_annees",
} as const;
const LIEUX = {
	"APA (tous lieux)": "tousLieux",
	"APA à domicile": "domicile",
	"APA en établissement": "etablissement",
} as const;
type Lieu = (typeof LIEUX)[keyof typeof LIEUX];
const GIRS = { "GIR 1 ou 2": "gir1ou2", "GIR 3 ou 4": "gir3ou4" } as const;
const SEXES = {
	Femmes: "femmes",
	Hommes: "hommes",
	Ensemble: "ensemble",
} as const;
type Sexe = (typeof SEXES)[keyof typeof SEXES];
const QUINTILES = Object.fromEntries(
	[1, 2, 3, 4, 5].map((i) => [`Q${i}`, `q${i}`]),
);
/** Le jeu écrit « D 1 » à « D 9 », puis « D10 ». */
const DECILES = Object.fromEntries(
	Array.from({ length: 10 }, (_, k) => [
		`D${String(k + 1).padStart(2, " ")}`,
		`d${String(k + 1).padStart(2, "0")}`,
	]),
);
const DROIT_DIRECT = ["Type de droit", "Retraités de droit direct"] as const;

function exiger(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(`jeu APA de la Drees : ${message}`);
}

/** Lit un CSV à séparateur « ; », champs entre guillemets compris (ils peuvent contenir des retours à la ligne). */
function lireCsv(texte: string): Record<string, string>[] {
	const lignes: string[][] = [[]];
	let champ = "";
	let cite = false;
	const source = texte.replace(/^﻿/, "");
	for (let i = 0; i < source.length; i++) {
		const c = source[i] as string;
		const ligne = lignes.at(-1) as string[];
		if (cite) {
			if (c === '"' && source[i + 1] === '"') {
				champ += '"';
				i++;
			} else if (c === '"') cite = false;
			else champ += c;
		} else if (c === '"') cite = true;
		else if (c === ";") {
			ligne.push(champ);
			champ = "";
		} else if (c === "\n" || c === "\r") {
			if (c === "\r" && source[i + 1] === "\n") i++;
			ligne.push(champ);
			champ = "";
			lignes.push([]);
		} else champ += c;
	}
	if (champ !== "" || (lignes.at(-1) as string[]).length > 0)
		(lignes.at(-1) as string[]).push(champ);
	const [entetes, ...reste] = lignes.filter((l) => l.length > 0);
	exiger(entetes, "fichier vide");
	return reste.map((l) =>
		Object.fromEntries(entetes.map((nom, k) => [nom, l[k] ?? ""])),
	);
}

const lignes = lireCsv(
	await Bun.file(await brut("data/raw/drees-apa/export.csv", ADRESSE)).text(),
);
exiger(lignes.length === 2205, `${lignes.length} lignes au lieu de 2 205`);

const cle = (...k: string[]) => k.join("\u0000");
const index = new Map<string, Record<string, string>>();
for (const r of lignes) {
	const k = cle(
		r[C.critere] ?? "",
		r[C.categorie] ?? "",
		r[C.sexe] ?? "",
		r[C.type] ?? "",
	);
	exiger(!index.has(k), `ligne en double : ${k.replaceAll("\u0000", " / ")}`);
	index.set(k, r);
}
const nombre = (r: Record<string, string>, colonne: string): number | null =>
	r[colonne] === "" || r[colonne] === undefined ? null : Number(r[colonne]);

interface DureesApa {
	dureeEspereeApa: number;
	partDureeApaPct: number;
}
interface ParLieu extends DureesApa {
	partBeneficiairesPct: number;
	ageMoyenEntreeApa: number;
	dureeMoyenneApaBeneficiaires: number;
	gir1ou2: DureesApa;
	gir3ou4: DureesApa;
}
type Groupe = Record<Lieu, ParLieu> & {
	poidsPct: number;
	ageMoyenDepart: number;
	dureeEspereeRetraite: number;
	/** CALCULÉ : durée de retraite moins durée espérée dans l'APA, à une décimale. */
	dureeEspereeRetraiteSansApa: number;
};

/** Un groupe du jeu (critère, catégorie, sexe) : ses neuf lignes, une par type d'APA. */
function groupe(critere: string, categorie: string, sexe: string): Groupe {
	const ou = `${critere} / ${categorie} / ${sexe}`;
	const ligne = (type: string) => {
		const r = index.get(cle(critere, categorie, sexe, type));
		exiger(r, `ligne absente : ${ou} / ${type}`);
		return r;
	};
	const durees = (r: Record<string, string>): DureesApa => {
		const d = {
			dureeEspereeApa: nombre(r, C.dureeApa),
			partDureeApaPct: nombre(r, C.part),
		};
		exiger(
			d.dureeEspereeApa !== null && d.partDureeApaPct !== null,
			`durée d'APA vide : ${ou}`,
		);
		return d as DureesApa;
	};
	const base = (r: Record<string, string>) =>
		[nombre(r, C.poids), nombre(r, C.age), nombre(r, C.duree)].join();
	const premiere = ligne("APA (tous lieux)");
	const parLieu = {} as Record<Lieu, ParLieu>;
	for (const [libelle, lieu] of Object.entries(LIEUX) as [string, Lieu][]) {
		const r = ligne(libelle);
		exiger(
			base(r) === base(premiere),
			`poids, âge ou durée différents selon le type d'APA : ${ou}`,
		);
		const propres = {
			partBeneficiairesPct: nombre(r, C.beneficiaires),
			ageMoyenEntreeApa: nombre(r, C.entree),
			dureeMoyenneApaBeneficiaires: nombre(r, C.dureeBeneficiaires),
		};
		exiger(
			Object.values(propres).every((v) => v !== null),
			`valeur vide : ${ou} / ${libelle}`,
		);
		const parGir = {} as Record<"gir1ou2" | "gir3ou4", DureesApa>;
		for (const [libelleGir, gir] of Object.entries(GIRS) as [
			string,
			"gir1ou2" | "gir3ou4",
		][]) {
			const rg = ligne(`${libelle}, ${libelleGir}`);
			exiger(
				base(rg) === base(premiere),
				`poids, âge ou durée différents par GIR : ${ou}`,
			);
			exiger(
				rg[C.beneficiaires] === "" &&
					rg[C.entree] === "" &&
					rg[C.dureeBeneficiaires] === "",
				`le jeu donne maintenant des proportions par GIR : ${ou}`,
			);
			parGir[gir] = durees(rg);
		}
		parLieu[lieu] = {
			...durees(r),
			...(propres as Record<keyof typeof propres, number>),
			...parGir,
		};
	}
	const [poidsPct, ageMoyenDepart, dureeEspereeRetraite] = [
		nombre(premiere, C.poids),
		nombre(premiere, C.age),
		nombre(premiere, C.duree),
	];
	exiger(
		poidsPct !== null &&
			ageMoyenDepart !== null &&
			dureeEspereeRetraite !== null,
		`poids, âge ou durée vide : ${ou}`,
	);
	return {
		poidsPct,
		ageMoyenDepart,
		dureeEspereeRetraite,
		dureeEspereeRetraiteSansApa: arrondi(
			dureeEspereeRetraite - parLieu.tousLieux.dureeEspereeApa,
			1,
		),
		...parLieu,
	};
}

const parSexe = (critere: string, categorie: string) =>
	Object.fromEntries(
		Object.entries(SEXES).map(([libelle, s]) => [
			s,
			groupe(critere, categorie, libelle),
		]),
	) as Record<Sexe, Groupe>;

/** Un critère du jeu par sexe puis par catégorie, avec l'ensemble des retraités de droit direct. */
function ventilation(critere: string, categories: Record<string, string>) {
	const parCategorie = (libelle: string): Record<string, Groupe> => ({
		...Object.fromEntries(
			Object.entries(categories).map(([categorie, nom]) => [
				nom,
				groupe(critere, categorie, libelle),
			]),
		),
		ensemble: groupe(...DROIT_DIRECT, libelle),
	});
	return {
		femmes: parCategorie("Femmes"),
		hommes: parCategorie("Hommes"),
		ensemble: parCategorie("Ensemble"),
	} satisfies Record<Sexe, unknown>;
}

// Identités entre colonnes, sur les 245 groupes du jeu : écart absolu maximal de chacune.
const groupes = new Set(
	lignes.map((r) =>
		cle(r[C.critere] ?? "", r[C.categorie] ?? "", r[C.sexe] ?? ""),
	),
);
exiger(groupes.size === 245, `${groupes.size} groupes au lieu de 245`);
const ecarts = { apa: 0, part: 0, girDuree: 0, girPart: 0, lieux: 0 };
const pire = (nom: keyof typeof ecarts, e: number) => {
	ecarts[nom] = Math.max(ecarts[nom], Math.abs(e));
};
for (const k of groupes) {
	const [critere, categorie, sexe] = k.split("\u0000") as [
		string,
		string,
		string,
	];
	const g = groupe(critere, categorie, sexe);
	for (const lieu of Object.values(LIEUX)) {
		const x = g[lieu];
		pire(
			"apa",
			x.dureeEspereeApa -
				(x.partBeneficiairesPct / 100) * x.dureeMoyenneApaBeneficiaires,
		);
		pire(
			"part",
			x.partDureeApaPct - (100 * x.dureeEspereeApa) / g.dureeEspereeRetraite,
		);
		pire(
			"girDuree",
			x.dureeEspereeApa - x.gir1ou2.dureeEspereeApa - x.gir3ou4.dureeEspereeApa,
		);
		pire(
			"girPart",
			x.partDureeApaPct - x.gir1ou2.partDureeApaPct - x.gir3ou4.partDureeApaPct,
		);
	}
	pire(
		"lieux",
		g.tousLieux.dureeEspereeApa -
			g.domicile.dureeEspereeApa -
			g.etablissement.dureeEspereeApa,
	);
}

const parQuintile = ventilation(
	"Quintile de pension de droit direct",
	QUINTILES,
);
const quintile = (s: Sexe, q: string) => parQuintile[s][q] as Groupe;

/** L'identité « durée totale = durée sans APA + part × durée des bénéficiaires », détaillée pour un groupe. */
function dureeTotale(s: Sexe, q: string) {
	const g = quintile(s, q);
	const t = g.tousLieux;
	const produit =
		(t.partBeneficiairesPct / 100) * t.dureeMoyenneApaBeneficiaires;
	return {
		dureeEspereeRetraite: g.dureeEspereeRetraite,
		dureeEspereeRetraiteSansApa: g.dureeEspereeRetraiteSansApa,
		dureeEspereeApa: t.dureeEspereeApa,
		partBeneficiairesPct: t.partBeneficiairesPct,
		dureeMoyenneApaBeneficiaires: t.dureeMoyenneApaBeneficiaires,
		partFoisDureeBeneficiaires: arrondi(produit, 2),
		sansApaPlusPartFoisDuree: arrondi(
			g.dureeEspereeRetraiteSansApa + produit,
			2,
		),
		ecartALaDureeTotale: arrondi(
			g.dureeEspereeRetraiteSansApa + produit - g.dureeEspereeRetraite,
			2,
		),
		partDureeApaPct: t.partDureeApaPct,
		partRecalculeePct: arrondi(
			(100 * t.dureeEspereeApa) / g.dureeEspereeRetraite,
			2,
		),
	};
}

// Recoupements avec les chiffres lus dans le PDF de l'étude, rangés à la main dans la référence.
const texte = (await lireJson(REFERENCE)).texteER1327 as {
	dureeRetraiteAvantApa: Record<"femmes" | "hommes", Record<string, number>>;
	encadre3: {
		sullivan: Record<
			Sexe,
			{ dureeEspereeRetraite: number } & Record<string, Record<Lieu, number>>
		>;
	};
};
const faceAuTexte = (s: "femmes" | "hommes") =>
	Object.fromEntries(
		["q1", "q5"].map((q) => {
			const g = quintile(s, q);
			const lu = texte.dureeRetraiteAvantApa[s][q] as number;
			return [
				q,
				{
					texteER1327: lu,
					dureeEspereeRetraiteSansApa: g.dureeEspereeRetraiteSansApa,
					ecart: arrondi(g.dureeEspereeRetraiteSansApa - lu, 1),
					parLaPart: arrondi(
						g.dureeEspereeRetraite * (1 - g.tousLieux.partDureeApaPct / 100),
						2,
					),
				},
			];
		}),
	);
const VARIABLES = [
	"dureeEspereeApa",
	"partBeneficiairesPct",
	"dureeMoyenneApaBeneficiaires",
	"partDureeApaPct",
	"ageMoyenEntreeApa",
] as const;
const ecartsEncadre3: Record<string, string | number>[] = [];
for (const s of Object.values(SEXES)) {
	const g = quintile(s, "ensemble");
	const lu = texte.encadre3.sullivan[s];
	exiger(
		lu.dureeEspereeRetraite === g.dureeEspereeRetraite,
		`durée de retraite de l'encadré 3 différente du jeu (${s})`,
	);
	for (const variable of VARIABLES)
		for (const lieu of Object.values(LIEUX)) {
			const encadre3 = (lu[variable] as Record<Lieu, number>)[lieu];
			const jeu = g[lieu][variable];
			if (arrondi(encadre3 - jeu, 1) !== 0)
				ecartsEncadre3.push({ sexe: s, variable, lieu, encadre3, jeu });
		}
}
console.log(
	`245 groupes ; ${ecartsEncadre3.length} écarts entre l'encadré 3 de l'étude et le jeu`,
);

const categoriesParCritere: Record<string, string[]> = {};
for (const r of lignes) {
	const critere = r[C.critere] ?? "";
	const liste = categoriesParCritere[critere] ?? [];
	categoriesParCritere[critere] = liste;
	const categorie = (r[C.categorie] ?? "").replaceAll("\n", " ");
	if (!liste.includes(categorie)) liste.push(categorie);
}
/** Ordre des points de code, celui de la référence. */
const tri = (v: string[]) =>
	[...v].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

await mettreAJour(REFERENCE, {
	meta: {
		variablesDuJeu: [
			C.critere,
			C.categorie,
			C.sexe,
			C.poids,
			C.age,
			C.duree,
			C.type,
			C.dureeApa,
			C.part,
			C.beneficiaires,
			C.entree,
			C.dureeBeneficiaires,
		],
		typesApaDuJeu: tri([...new Set(lignes.map((r) => r[C.type] ?? ""))]),
		criteresDeVentilationDuJeu: Object.fromEntries(
			Object.entries(categoriesParCritere).map(([k, v]) => [k, tri(v)]),
		),
	},
	parQuintile,
	parDecile: ventilation("Décile de pension de droit direct", DECILES),
	parQuintileRetraitePleine: ventilation(
		"Quintile de retraite pleine",
		QUINTILES,
	),
	parDecileRetraitePleine: ventilation("Décile de retraite pleine", DECILES),
	tousRetraites: {
		ensemble: parSexe("Ensemble", "Ensemble"),
		sansDroitPropre: parSexe("Type de droit", "Sans droit propre de retraite"),
	},
	parInaptitude: {
		oui: parSexe("Inaptitude ou invalidité dans au moins un régime", "Oui"),
		non: parSexe("Inaptitude ou invalidité dans au moins un régime", "Non"),
	},
	controles: {
		identites: {
			dureeApaEgalePartFoisDureeBeneficiaires: {
				ecartMaxAnnees: arrondi(ecarts.apa, 2),
			},
			partEgaleDureeApaSurDureeRetraite: {
				ecartMaxPoints: arrondi(ecarts.part, 2),
			},
			tousLieuxEgaleDomicilePlusEtablissement: {
				ecartMaxAnnees: arrondi(ecarts.lieux, 2),
			},
			gir: {
				ecartMaxAnnees: arrondi(ecarts.girDuree, 2),
				ecartMaxPoints: arrondi(ecarts.girPart, 2),
			},
			dureeTotale: {
				hommesQ1: dureeTotale("hommes", "q1"),
				femmesQ5: dureeTotale("femmes", "q5"),
			},
		},
		dureeAvantApaContreTexte: {
			femmes: faceAuTexte("femmes"),
			hommes: faceAuTexte("hommes"),
		},
		encadre3ContreJeu: { ecarts: ecartsEncadre3 },
	},
});
