/**
 * Point d'entrée de la chaîne de données : `bun run data` liste les étapes, `bun run data build`
 * reconstruit tout ce que lit le moteur, `bun run data validate` rejoue toute la validation.
 *
 * Ce fichier ne sait qu'une chose, que rien d'autre ne dit : l'ordre. Chaque script lit ce que les
 * précédents de sa liste ont écrit. Un script se lance aussi seul : `bun scripts/build/vie.ts`.
 */
const ETAPES: Record<string, { quoi: string; scripts: string[] }> = {
	sources: {
		quoi: "télécharge les fichiers publiés dans data/raw et en tire data/references",
		scripts: ["mortalite-projetee", "mortalite-par-age", "autonomie"],
	},
	build: {
		quoi: "écrit les données du moteur et du site depuis data/baremes et data/references",
		scripts: [
			"baremes",
			"historique",
			"fonction-publique",
			"independants",
			"mortalite",
			"vie",
			"population-publique",
			"population",
			"systeme",
			"reserves",
			"politiques",
			"accueil",
		],
	},
	validate: {
		quoi: "confronte le modèle à ce qui est publié ; les bornes sont dans packages/engine/test",
		scripts: [
			"backtest",
			"decompose-backtest",
			"backtest-public",
			"backtest-independants",
			"backtest-salaries-agricoles",
			"projection",
			"departs",
			"vies",
			"drees",
		],
	},
};

const etape = process.argv[2];
const choisie = etape ? ETAPES[etape] : undefined;
if (!choisie) {
	console.log("Usage : bun run data <étape>\n");
	for (const [nom, e] of Object.entries(ETAPES))
		console.log(
			`${nom.padEnd(9)} ${e.quoi}\n          ${e.scripts.join(", ")}\n`,
		);
	console.log(
		"Le calage (scripts/calibrate/calage.ts) se lance à part : il modifie les hypothèses.",
	);
	process.exit(etape ? 1 : 0);
}
for (const nom of choisie.scripts) {
	const chemin = `scripts/${etape}/${nom}.ts`;
	console.log(`\n── ${chemin}`);
	const { exitCode } = Bun.spawnSync(["bun", chemin], {
		stdio: ["inherit", "inherit", "inherit"],
	});
	if (exitCode !== 0) process.exit(exitCode);
}
// Les JSON du site sont relus dans les diffs : même mise en forme que le reste du dépôt.
if (etape === "build")
	Bun.spawnSync(["bunx", "biome", "format", "--write", "apps/web/src"], {
		stdio: ["inherit", "inherit", "inherit"],
	});
