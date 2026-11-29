/**
 * Départs à la retraite du scénario de référence, par année de départ : âge moyen, motifs,
 * décote et surcote. À comparer aux statistiques de `data/references/departs.json`.
 *
 * Entrées : la population simulée ; années en arguments (par défaut celles du script).
 * Sorties : aucune, tout est affiché.
 * À relancer : après tout changement des décisions de départ (`decisions.ts`).
 */
import {
	BAREMES_FRANCE as B,
	buildComptes,
	CHAMP_PRIVE,
	computePensions,
	departDuChamp,
	detail,
	generatePopulationEntiere,
	pensionDuChamp,
	SCENARIO_REFERENCE,
} from "../../packages/engine/src/index.ts";

const population = generatePopulationEntiere(SCENARIO_REFERENCE, B);
const pensions = computePensions(
	population,
	B,
	{},
	buildComptes(population, B),
);
const annees = process.argv.slice(2).map(Number).filter(Boolean);
const pct = (x: number) => `${(100 * x).toFixed(1)} %`;
for (const annee of annees.length ? annees : [2019, 2023, 2026, 2035, 2050]) {
	const t = {
		n: 0,
		age: 0,
		longue: 0,
		inaptitude: 0,
		decote: 0,
		trimestresDecote: 0,
		surcote: 0,
		trimestresSurcote: 0,
		tard: 0,
	};
	const parAge = new Map<number, number>();
	population.forEach((individu, k) => {
		const p = pensions[k];
		// Seuls ceux qui ont des droits comptent comme nouveaux retraités.
		if (
			!p ||
			departDuChamp(CHAMP_PRIVE, p).annee !== annee ||
			pensionDuChamp(CHAMP_PRIVE, p) <= 0
		)
			return;
		const w = individu.poids || 1;
		t.n += w;
		t.age += (w * departDuChamp(CHAMP_PRIVE, p).age) / 4;
		if (detail(p, "cnav").motif === "carriereLongue") t.longue += w;
		if (detail(p, "cnav").motif === "inaptitude") t.inaptitude += w;
		if (detail(p, "cnav").trimestresDecote > 0) {
			t.decote += w;
			t.trimestresDecote += w * detail(p, "cnav").trimestresDecote;
		}
		if (detail(p, "cnav").trimestresSurcote > 0) {
			t.surcote += w;
			t.trimestresSurcote += w * detail(p, "cnav").trimestresSurcote;
		}
		const a = Math.floor(departDuChamp(CHAMP_PRIVE, p).age / 4);
		if (a >= 67) t.tard += w;
		parAge.set(a, (parAge.get(a) ?? 0) + w);
	});
	console.log(
		`${annee} : ${Math.round(t.n / 1000)} milliers de départs, âge moyen ${(t.age / t.n).toFixed(2)}`,
	);
	console.log(
		`  carrière longue ${pct(t.longue / t.n)}, inaptitude ${pct(t.inaptitude / t.n)}, décote ${pct(t.decote / t.n)} (${(t.trimestresDecote / Math.max(1, t.decote)).toFixed(1)} trim.), surcote ${pct(t.surcote / t.n)} (${(t.trimestresSurcote / Math.max(1, t.surcote)).toFixed(1)} trim.), 67 ans et plus ${pct(t.tard / t.n)}`,
	);
	console.log(
		`  par âge : ${[...parAge.entries()]
			.sort(([x], [y]) => x - y)
			.map(([a, w]) => `${a}: ${pct(w / t.n)}`)
			.join(", ")}`,
	);
}
