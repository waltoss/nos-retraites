/**
 * Quotients de mortalité projetés de l'Insee (projections de population 2026).
 *
 * Entrées : quatre classeurs dans `data/raw/insee-mortalite-projetee/`, téléchargés s'ils n'y
 * sont pas. `hyp_mortalite.xlsx` porte les trois hypothèses jusqu'en 2125 ; les classeurs de
 * scénario servent aux années observées et au recoupement.
 * Sortie : les blocs mesurés de `data/references/mortalite-projetee.json` (quotients, espérances
 * de vie publiées, citations lues dans les feuilles, empreintes, contrôles) ; ses notes écrites à
 * la main restent.
 * À relancer : si l'Insee révise un classeur. Puis `bun scripts/build/vie.ts`.
 *
 * Le script échoue plutôt que d'écrire si un classeur n'a plus la forme attendue (libellés,
 * années, âges) ou si les classeurs ne se recoupent plus entre eux. Il recalcule l'espérance de
 * vie publiée à partir des quotients, ce qui a tranché la lecture « âge atteint dans l'année ».
 */
import { type Cellule, type Feuille, lireClasseur } from "../lib/classeur.ts";
import { arrondi, brut, mettreAJour } from "../lib/reference.ts";
import { lireJson } from "../lib/sortie.ts";

const REFERENCE = "data/references/mortalite-projetee.json";
const DOSSIER = "data/raw/insee-mortalite-projetee";
const ADRESSES = {
	"hyp_mortalite.xlsx":
		"https://www.insee.fr/fr/statistiques/fichier/8990899/hyp_mortalite.xlsx",
	"00_central.xlsx":
		"https://www.insee.fr/fr/statistiques/fichier/8990852/00_central.xlsx",
	"13_ev_haute.xlsx":
		"https://www.insee.fr/fr/statistiques/fichier/8990856/13_ev_haute.xlsx",
	"14_ev_basse.xlsx":
		"https://www.insee.fr/fr/statistiques/fichier/8990856/14_ev_basse.xlsx",
} as const;
type Fichier = keyof typeof ADRESSES;

/** Par hypothèse : ses onglets dans hyp_mortalite.xlsx, son classeur de scénario, son libellé. */
const HYPOTHESES = {
	central: {
		feuilles: { femmes: "centralF", hommes: "centralH" },
		classeur: "00_central.xlsx",
		libelle: "hypothèse d'espérance de vie centrale",
	},
	esperanceDeVieBasse: {
		feuilles: { femmes: "basF", hommes: "basH" },
		classeur: "14_ev_basse.xlsx",
		libelle: "hypothèse d'espérance de vie basse",
	},
	esperanceDeVieHaute: {
		feuilles: { femmes: "hautF", hommes: "hautH" },
		classeur: "13_ev_haute.xlsx",
		libelle: "hypothèse d'espérance de vie haute",
	},
} as const;
type Hypothese = keyof typeof HYPOTHESES;
const NOMS = Object.keys(HYPOTHESES) as Hypothese[];
const SEXES = ["femmes", "hommes"] as const;
type Sexe = (typeof SEXES)[number];
const AGES = Array.from({ length: 121 }, (_, a) => a);
const ESPERANCES = {
	naissance: "Espérance de vie à la naissance",
	a60Ans: "Espérance de vie à 60 ans",
	a65Ans: "Espérance de vie à 65 ans",
} as const;
type Esperances = Record<keyof typeof ESPERANCES, number[]>;

/** Première année de hyp_mortalite.xlsx, première et dernière des classeurs de scénario. */
const DEBUT_LONG = 2023;
const FIN_LONG = 2125;
const DEBUT_SCENARIO = 1962;
const FIN_SCENARIO = 2070;
const OBSERVE = { debut: 2017, fin: 2022, dernierAge: 105 };

function exiger(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(`mortalité projetée : ${message}`);
}
const suite = (de: number, a: number) =>
	Array.from({ length: a - de + 1 }, (_, i) => de + i);
const nombres = (v: Cellule[]): v is number[] =>
	v.every((x) => typeof x === "number");
const textesDe = (lignes: Feuille) =>
	lignes.map((r) => r[0]).filter((v): v is string => typeof v === "string");
function ligneDe(lignes: Feuille, libelle: string): Cellule[] {
	const l = lignes.find(
		(r) => typeof r[0] === "string" && r[0].trim() === libelle,
	);
	exiger(l, `libellé introuvable : ${libelle}`);
	return l;
}
function esperancesDe(lignes: Feuille, sexe: Sexe, annees: number): Esperances {
	const lire = (libelle: string) => {
		const v = ligneDe(lignes, `${libelle} des ${sexe}`).slice(1, 1 + annees);
		exiger(nombres(v), `${libelle} des ${sexe} : valeur non numérique`);
		return v;
	};
	return {
		naissance: lire(ESPERANCES.naissance),
		a60Ans: lire(ESPERANCES.a60Ans),
		a65Ans: lire(ESPERANCES.a65Ans),
	};
}

const classeurs = {} as Record<Fichier, Record<string, Feuille>>;
const empreintes = {} as Record<Fichier, { sha256: string }>;
for (const f of Object.keys(ADRESSES) as Fichier[]) {
	const chemin = await brut(`${DOSSIER}/${f}`, ADRESSES[f]);
	classeurs[f] = await lireClasseur(chemin);
	empreintes[f] = {
		sha256: new Bun.CryptoHasher("sha256")
			.update(await Bun.file(chemin).arrayBuffer())
			.digest("hex"),
	};
}
function feuille(fichier: Fichier, onglet: string): Feuille {
	const lignes = classeurs[fichier][onglet];
	exiger(lignes, `onglet ${onglet} absent de ${fichier}`);
	return lignes;
}

/** Un onglet de hyp_mortalite.xlsx : quotients pour 100 000 par [année][âge], de 2023 à 2125. */
function lireLong(onglet: string, sexe: Sexe) {
	const lignes = feuille("hyp_mortalite.xlsx", onglet);
	const annees = suite(DEBUT_LONG, FIN_LONG);
	exiger(
		lignes[1]?.[0] === "Âge atteint dans l'année",
		`${onglet} : en-tête des âges`,
	);
	exiger(
		lignes[1].slice(1, 1 + annees.length).join() === annees.join(),
		`${onglet} : années attendues de ${DEBUT_LONG} à ${FIN_LONG}`,
	);
	const parAge = AGES.map((a) => {
		const r = lignes[2 + a] ?? [];
		exiger(r[0] === a, `${onglet} : âge ${a} attendu ligne ${3 + a}`);
		const v = r.slice(1, 1 + annees.length);
		exiger(nombres(v), `${onglet} : quotient non numérique à ${a} ans`);
		return v;
	});
	exiger(
		lignes[123]?.[0] === "En âge révolu :",
		`${onglet} : bloc des espérances de vie`,
	);
	return {
		q: annees.map((_, i) => parAge.map((v) => v[i] as number)),
		ev: esperancesDe(lignes, sexe, annees.length),
		textes: textesDe(lignes),
	};
}

/** Un onglet de mortalité d'un classeur de scénario : 1962 à 2070, cellules vides aux grands âges observés. */
function lireScenario(fichier: Fichier, sexe: Sexe) {
	const onglet = sexe === "femmes" ? "hyp_mortaliteF" : "hyp_mortaliteH";
	const lignes = feuille(fichier, onglet);
	const annees = suite(DEBUT_SCENARIO, FIN_SCENARIO);
	const titre = (libelle: string) => {
		const i = lignes.findIndex(
			(r) => typeof r[0] === "string" && r[0].trim() === libelle,
		);
		exiger(i >= 0, `${fichier} : bloc « ${libelle} » introuvable`);
		return i;
	};
	exiger(
		(lignes[1] ?? []).slice(1, 1 + annees.length).join() === annees.join(),
		`${fichier} ${onglet} : années attendues de ${DEBUT_SCENARIO} à ${FIN_SCENARIO}`,
	);
	exiger(
		lignes[2]?.[0] === "Quotients de mortalité pour 100 000 par âge atteint",
		`${fichier} ${onglet} : titre du bloc des quotients`,
	);
	const bloc = (premiere: number) =>
		annees.map((_, i) =>
			AGES.map((a) => {
				const r = lignes[premiere + a] ?? [];
				exiger(
					r[0] === a,
					`${fichier} ${onglet} : âge ${a} attendu ligne ${premiere + a + 1}`,
				);
				return (r[1 + i] ?? null) as number | null;
			}),
		);
	titre("Survie par âge atteint dans l'année");
	const debutProportion = titre(
		"Proportion de décès dans l'année avant la date anniversaire (à partir de 2023)",
	);
	const proportion = suite(1, 120).map((a) => {
		const r = lignes[debutProportion + a] ?? [];
		exiger(
			r[0] === a && typeof r[1] === "number",
			`${fichier} ${onglet} : proportion à ${a} ans`,
		);
		return r[1];
	});
	return {
		q: bloc(3),
		survieAgeRevolu: bloc(titre("Survie par âge révolu") + 1),
		ev: esperancesDe(lignes, sexe, annees.length),
		/** `proportion[a - 1]` : part des décès de l'année avant l'anniversaire, à l'âge atteint a. */
		proportion,
		textes: textesDe(lignes),
	};
}

const parSexe = <T>(f: (sexe: Sexe) => T) =>
	({ femmes: f("femmes"), hommes: f("hommes") }) as Record<Sexe, T>;
const long = Object.fromEntries(
	NOMS.map((h) => [h, parSexe((x) => lireLong(HYPOTHESES[h].feuilles[x], x))]),
) as Record<Hypothese, Record<Sexe, ReturnType<typeof lireLong>>>;
const constante = parSexe((x) =>
	lireLong(x === "femmes" ? "mortcteF" : "mortcteH", x),
);
const scenario = Object.fromEntries(
	NOMS.map((h) => [h, parSexe((x) => lireScenario(HYPOTHESES[h].classeur, x))]),
) as Record<Hypothese, Record<Sexe, ReturnType<typeof lireScenario>>>;
const central = scenario.central;

// 1. hyp_mortalite.xlsx et les classeurs de scénario portent les mêmes valeurs de 2023 à 2070.
const decalage = DEBUT_LONG - DEBUT_SCENARIO;
const communes = FIN_SCENARIO - DEBUT_LONG + 1;
for (const h of NOMS)
	for (const x of SEXES) {
		const a = long[h][x];
		const b = scenario[h][x];
		for (let i = 0; i < communes; i++) {
			exiger(
				a.q[i]?.every((v, age) => v === b.q[decalage + i]?.[age]),
				`quotients de ${DEBUT_LONG + i} différents entre hyp_mortalite.xlsx et ${HYPOTHESES[h].classeur} (${x})`,
			);
			exiger(
				a.ev.naissance[i] === b.ev.naissance[decalage + i],
				`espérance de vie de ${DEBUT_LONG + i} différente entre les deux classeurs (${h}, ${x})`,
			);
		}
	}

// 2. Première année où une variante s'écarte du central ; passé observé identique partout.
const premiereDifference = (q: number[][], reference: number[][]) => {
	const i = q.findIndex((r, k) => r.join() !== reference[k]?.join());
	exiger(i >= 0, "variante identique au central");
	return DEBUT_LONG + i;
};
const premiere = Object.fromEntries(
	NOMS.filter((h) => h !== "central").map((h) => [
		h,
		parSexe((x) => premiereDifference(long[h][x].q, long.central[x].q)),
	]),
) as Record<Exclude<Hypothese, "central">, Record<Sexe, number>>;
console.log("première année différente du central :", premiere, {
	esperanceDeVieConstante: parSexe((x) =>
		premiereDifference(constante[x].q, long.central[x].q),
	),
});
for (const h of NOMS)
	for (const x of SEXES) {
		exiger(
			scenario[h][x].q
				.slice(0, decalage)
				.every((r, i) => r.join() === central[x].q[i]?.join()),
			`années observées de ${HYPOTHESES[h].classeur} différentes du central (${x})`,
		);
		exiger(
			scenario[h][x].proportion.join() === central[x].proportion.join(),
			`proportion de décès avant l'anniversaire différente dans ${HYPOTHESES[h].classeur} (${x})`,
		);
	}

// 3. Tous les quotients recopiés sont strictement entre 0 et 100 000.
for (const h of NOMS)
	for (const x of SEXES)
		exiger(
			long[h][x].q.every((r) => r.every((v) => v > 0 && v < 100000)),
			`quotient hors de ]0 ; 100 000[ (${h}, ${x})`,
		);

/**
 * Espérance de vie à la naissance selon la lecture « âge atteint dans l'année » : survie par âge
 * atteint S(a+1) = S(a)(1 − q(a)), survie en âge révolu l(x) = S(x) − p(x)(S(x) − S(x+1)), puis
 * 0,5 + somme des l(x) pour x ≥ 1. Rend aussi l(x), pour le recoupement avec le classeur.
 */
function esperanceInsee(q: number[], proportion: number[]) {
	const S = [1];
	for (const a of AGES) S.push((S[a] as number) * (1 - (q[a] as number)));
	const l = [1];
	let somme = 0;
	for (let x = 1; x <= 120; x++) {
		const v =
			(S[x] as number) -
			(proportion[x - 1] as number) * ((S[x] as number) - (S[x + 1] as number));
		l.push(v);
		somme += v;
	}
	return { esperance: 0.5 + somme, l };
}

/** La même, quotients lus à tort comme des quotients entre deux anniversaires. */
function esperanceNaive(q: number[]): number {
	let l = 1;
	let e = 0;
	for (const a of AGES) {
		const suivant = l * (1 - (q[a] as number));
		e += (l + suivant) / 2;
		l = suivant;
	}
	return e;
}

// 4. La survie en âge révolu publiée se retrouve à partir des quotients (2023 à 2070).
for (const x of SEXES) {
	let ecart = 0;
	for (let i = decalage; i < decalage + communes; i++) {
		const q = (central[x].q[i] as number[]).map((v) => v / 1e5);
		const { l } = esperanceInsee(q, central[x].proportion);
		for (const a of AGES)
			ecart = Math.max(
				ecart,
				Math.abs(
					(l[a] as number) * 1e5 -
						(central[x].survieAgeRevolu[i]?.[a] as number),
				),
			);
	}
	exiger(
		ecart < 1e-6,
		`survie en âge révolu non retrouvée (${x}, écart ${ecart})`,
	);
	console.log(
		`survie en âge révolu recalculée, ${x} : écart maximal ${ecart.toExponential(1)} pour 100 000`,
	);
}

/** Quotient pour 100 000 → probabilité à 6 chiffres significatifs, la précision de la référence. */
function probabilite(v: number): number {
	const p = Number((v / 1e5).toPrecision(6));
	exiger(p > 0 && p < 1, "probabilité hors de ]0 ; 1[");
	return p;
}
const arrondis = (v: number[]) => v.map((e) => arrondi(e, 4));
const esperancesPubliees = (
	ev: Esperances,
	de = 0,
	a = Number.POSITIVE_INFINITY,
) => ({
	naissance: arrondis(ev.naissance.slice(de, a)),
	a60Ans: arrondis(ev.a60Ans.slice(de, a)),
	a65Ans: arrondis(ev.a65Ans.slice(de, a)),
});

// 5. Espérance de vie à la naissance recalculée depuis les quotients arrondis de la référence.
const ANNEES_TEMOINS = [2025, 2026, 2070, 2125];
interface Controle {
	scenario: Hypothese;
	sexe: Sexe;
	annee: number;
	publieeDansLeClasseur: number;
	recalculeeMethodeInsee: number;
	recalculeeLectureNaive: number;
}
const controles: Controle[] = [];
const ecartsMax: Record<string, Record<string, number>> = {};
for (const h of NOMS)
	for (const x of SEXES) {
		let insee = 0;
		let naive = 0;
		long[h][x].q.forEach((ligne, i) => {
			const annee = DEBUT_LONG + i;
			const q = ligne.map(probabilite);
			const eInsee = esperanceInsee(q, central[x].proportion).esperance;
			const eNaive = esperanceNaive(q);
			const publiee = long[h][x].ev.naissance[i] as number;
			if (annee >= 2026) {
				insee = Math.max(insee, Math.abs(eInsee - publiee));
				naive = Math.max(naive, Math.abs(eNaive - publiee));
			}
			if (ANNEES_TEMOINS.includes(annee))
				controles.push({
					scenario: h,
					sexe: x,
					annee,
					publieeDansLeClasseur: arrondi(publiee, 4),
					recalculeeMethodeInsee: arrondi(eInsee, 4),
					recalculeeLectureNaive: arrondi(eNaive, 4),
				});
		});
		ecartsMax[`${h}.${x}`] = {
			ecartMaxMethodeInsee2026a2125: arrondi(insee, 4),
			ecartMaxLectureNaive2026a2125: arrondi(naive, 4),
		};
	}
console.log(
	"écart maximal à l'espérance de vie publiée, 2026 à 2125 (méthode Insee, lecture naïve) :",
	Object.entries(ecartsMax)
		.map(([k, e]) => `${k} ${Object.values(e).join(" / ")}`)
		.join(" ; "),
);

// Les espérances de vie annoncées par l'Insee sur sa page sont des notes de la référence.
const annoncees = (await lireJson(REFERENCE)).controles
	.esperanceDeVieNaissance as {
	annee: number;
	sexe: Sexe;
	annonceeParLInsee: number;
}[];
const estAnnonce = (c: Controle) =>
	c.scenario === "central" && (c.annee === 2025 || c.annee === 2070);
const faceALAnnonce = annoncees.map(({ annee, sexe, annonceeParLInsee }) => {
	const c = controles.find(
		(k) => k.scenario === "central" && k.sexe === sexe && k.annee === annee,
	);
	exiger(c, `contrôle absent pour ${annee}, ${sexe}`);
	return {
		annee,
		sexe,
		scenario: "central",
		annonceeParLInsee,
		publieeDansLeClasseur: c.publieeDansLeClasseur,
		recalculeeMethodeInsee: c.recalculeeMethodeInsee,
		ecartMethodeInsee: arrondi(c.recalculeeMethodeInsee - annonceeParLInsee, 4),
		recalculeeLectureNaive: c.recalculeeLectureNaive,
		ecartLectureNaive: arrondi(c.recalculeeLectureNaive - annonceeParLInsee, 4),
	};
});

// Années observées : âges 0 à 105 seulement dans la source.
const observe = parSexe((x) => {
	const de = OBSERVE.debut - DEBUT_SCENARIO;
	const a = OBSERVE.fin - DEBUT_SCENARIO + 1;
	return {
		quotients: central[x].q.slice(de, a).map((ligne) => {
			exiger(
				ligne.every((v, age) => (v === null) === age > OBSERVE.dernierAge),
				`années observées : âges attendus de 0 à ${OBSERVE.dernierAge} (${x})`,
			);
			return (ligne.slice(0, OBSERVE.dernierAge + 1) as number[]).map(
				probabilite,
			);
		}),
		esperanceDeViePubliee: esperancesPubliees(central[x].ev, de, a),
	};
});

const textesCentral = central.femmes.textes;
const noteConstante = constante.femmes.textes.find((t) => t.startsWith("Note"));
exiger(noteConstante, "note de l'onglet mortcteF introuvable");

await mettreAJour(REFERENCE, {
	fichiers: empreintes,
	champ: {
		"hyp_mortalite.xlsx": long.central.femmes.textes.slice(-2),
		"00_central.xlsx": textesCentral.filter((t) =>
			/^(Champ|France|Source)/.test(t),
		),
	},
	definitionDuQuotient: {
		citations: {
			"hyp_mortalite.xlsx, titre de l'onglet centralF":
				long.central.femmes.textes[0] ?? null,
			"hyp_mortalite.xlsx, en-tête de la colonne des âges":
				long.central.femmes.textes[1] ?? null,
			"00_central.xlsx, titre de l'onglet hyp_mortaliteF":
				textesCentral[0] ?? null,
			"00_central.xlsx, titre du bloc des quotients": textesCentral[1] ?? null,
			"00_central.xlsx, titres des blocs suivants": textesCentral.filter((t) =>
				/^(Survie|Proportion)/.test(t),
			),
			"hyp_mortalite.xlsx, note de l'onglet mortcteF": noteConstante,
		},
	},
	proportionDeDecesAvantLAnniversaire: {
		ageDebut: 1,
		ageFin: 120,
		...parSexe((x) => central[x].proportion),
	},
	ages: { debut: 0, fin: AGES.length - 1, nombre: AGES.length },
	anneeDebut: DEBUT_LONG,
	anneeFin: FIN_LONG,
	scenarios: Object.fromEntries(
		NOMS.map((h) => {
			const titres = parSexe((x) => long[h][x].textes[0] ?? "");
			exiger(
				titres.femmes.includes(HYPOTHESES[h].libelle),
				`titre de l'onglet ${HYPOTHESES[h].feuilles.femmes} sans « ${HYPOTHESES[h].libelle} »`,
			);
			return [
				h,
				{
					feuilles: HYPOTHESES[h].feuilles,
					classeurDeRecoupement: HYPOTHESES[h].classeur,
					titresDesFeuilles: titres,
					premiereAnneeDifferenteDuCentral:
						h === "central" ? null : premiere[h].femmes,
					...parSexe((x) => ({
						quotients: long[h][x].q.map((ligne) => ligne.map(probabilite)),
						esperanceDeViePubliee: esperancesPubliees(long[h][x].ev),
					})),
				},
			];
		}),
	),
	observe: {
		anneeDebut: OBSERVE.debut,
		anneeFin: OBSERVE.fin,
		ageDebut: 0,
		ageFin: OBSERVE.dernierAge,
		...observe,
	},
	controles: {
		esperanceDeVieNaissance: faceALAnnonce,
		autresPoints: controles.filter((c) => !estAnnonce(c)),
		ecartMaxSurToutesLesAnneesProjetees: ecartsMax,
	},
});
