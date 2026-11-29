/// <reference lib="webworker" />
/**
 * Le moteur dans un Web Worker : une requête, une réponse (voir `worker/protocole.ts`).
 * Ce fichier ne fait qu'aiguiller ; les calculs sont dans `worker/`.
 */
import { compareScenarios, photographier } from "@nos-retraites/engine";
import { ANNEE_EFFET } from "./leviers";
import { moi } from "./worker/moi";
import { exemples, portraits } from "./worker/portraits";
import type { Reponse, Requete } from "./worker/protocole";
import { GENERATIONS_VIES, leger, vies } from "./worker/resultats";
import {
	capitalisation,
	DROIT,
	detail,
	reinitialiser,
	scene,
	systemeDe,
	trajectoires,
} from "./worker/scenes";

const envoyer = (r: Reponse) => self.postMessage(r);

self.onmessage = (e: MessageEvent<Requete>) => {
	const m = e.data;
	switch (m.type) {
		case "init":
			reinitialiser(m.taille);
			envoyer({ type: "ready" });
			break;
		case "run": {
			const sc = scene(m.scenario);
			const reference = photographier(scene(DROIT).preparation, m.annee);
			const courant = photographier(sc.preparation, m.annee);
			envoyer({
				type: "result",
				id: m.id,
				reference: leger(reference, DROIT),
				courant: leger(courant, m.scenario),
				ecarts: compareScenarios(
					reference.pensionParIndividu,
					courant.pensionParIndividu,
					reference.poidsParIndividu,
				),
			});
			break;
		}
		case "decisions":
			envoyer({
				type: "decisions",
				id: m.id,
				reference: leger(
					photographier(scene(DROIT).preparation, m.annee),
					DROIT,
				),
				resultats: m.scenarios.map((s) =>
					leger(photographier(scene(s).preparation, m.annee), s),
				),
			});
			break;
		case "portraits":
			envoyer({
				type: "portraits",
				id: m.id,
				...portraits(m.scenario, m.filtre, m.nombre),
			});
			break;
		case "projection":
			envoyer({
				type: "projection",
				id: m.id,
				reference: trajectoires(scene(DROIT)),
				courant: trajectoires(scene(m.scenario)),
				systeme: {
					reference: systemeDe(DROIT),
					courant: systemeDe(m.scenario),
				},
				capitalisation: capitalisation(m.scenario),
				anneeEffet: ANNEE_EFFET,
			});
			break;
		case "vies":
			envoyer({
				type: "vies",
				id: m.id,
				generations: GENERATIONS_VIES,
				reference: vies(DROIT),
				courant: vies(m.scenario),
			});
			break;
		case "exemples":
			envoyer({ type: "exemples", id: m.id, exemples: exemples(m.scenario) });
			break;
		case "moi":
			envoyer({ type: "moi", id: m.id, resultat: moi(m.scenario, m.profil) });
			break;
		case "portrait":
			envoyer({
				type: "portrait",
				id: m.id,
				detail: {
					id: m.individu,
					champ: m.champ ?? "prive",
					reference: detail(scene(DROIT), m.individu, m.champ),
					scenario: detail(scene(m.scenario), m.individu, m.champ),
				},
			});
			break;
	}
};
