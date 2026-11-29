import {
	type ProjectionCapitalisation,
	RENDEMENTS_CAPITALISATION,
} from "@nos-retraites/engine";
import { Link } from "@tanstack/react-router";
import { decimal, entier, euros } from "../format";
import { Info } from "./Info";

/** Années de naissance montrées : de ceux qui partent bientôt à ceux qui verseront toute leur carrière. */
const GENERATIONS = [1970, 1980, 1990, 2000];
/** Hauteur, en pixels, de la plus haute rente du dessin. */
const HAUT = 150;

/** Moyenne glissante sur cinq générations : chacune ne compte que quelques centaines de personnes simulées. */
function lisser<T>(toutes: T[], i: number, f: (x: T) => number): number {
	const voisines = toutes.slice(Math.max(0, i - 2), i + 3);
	return voisines.reduce((t, x) => t + f(x), 0) / voisines.length;
}

const dizaine = (x: number) => euros(Math.round(x / 10) * 10);

/**
 * L'étage par capitalisation d'un scénario, vu par ceux qui le paient : pour quelques générations,
 * ce que chacun verse par mois et pendant combien d'années, face à la rente qu'il touche ensuite,
 * avec ce qu'elle deviendrait si le fonds rapportait moins ou plus. Puis ce que la transition
 * déplace d'ici la fin de la projection.
 */
export function EtageCapitalisation({
	projection,
	taux,
	rendement,
	partDetournee,
}: {
	projection: ProjectionCapitalisation;
	taux: number;
	rendement: number;
	partDetournee: number;
}) {
	const generations = GENERATIONS.flatMap((generation) => {
		const i = projection.generations.findIndex(
			(g) => g.generation === generation,
		);
		if (i < 0) return [];
		const m = (
			f: (g: ProjectionCapitalisation["generations"][number]) => number,
		) => lisser(projection.generations, i, f);
		return [
			{
				generation,
				versement: m((g) => g.versementMoyen),
				annees: m((g) => g.anneesDeVersement),
				rente: m((g) => g.renteMoyenne),
				basse: m((g) => g.renteBasse),
				haute: m((g) => g.renteHaute),
			},
		];
	});
	const echelle =
		HAUT / Math.max(1, ...generations.map((g) => Math.max(g.haute, g.rente)));
	const px = (x: number) => `${Math.max(x > 0 ? 2 : 0, x * echelle)}px`;

	const debut = projection.annees.find((a) => a.versements > 0)?.annee;
	const fin = projection.annees.at(-1)?.annee;
	const verses = projection.annees.reduce((t, a) => t + a.versements, 0) / 1e9;
	const payes = projection.annees.reduce((t, a) => t + a.rentes, 0) / 1e9;
	const pct = (r: number) => `${decimal(r * 100)} %`;

	return (
		<>
			<div className="titre-info">
				<h3>L'étage par capitalisation</h3>
				<Info label="Les hypothèses de ce calcul">
					{pct(taux)} du salaire brut des salariés du privé placé à partir de{" "}
					{debut}. La rente au trait plein suppose que le fonds rapporte{" "}
					{pct(rendement)} par an au-dessus des prix ; la zone claire va de{" "}
					{pct(RENDEMENTS_CAPITALISATION.bas.valeur)} à{" "}
					{pct(RENDEMENTS_CAPITALISATION.haut.valeur)}. Moyennes par année de
					naissance, ceux qui n'ont rien versé compris, en euros de 2026.
				</Info>
			</div>
			<div className="courbes deux">
				<figure className="courbe verse-touche">
					<figcaption>
						<strong>Ce que chacun verse, ce qu'il touche ensuite</strong>
						<small>
							Par mois, selon l'année de naissance. La rente s'ajoute à la
							pension ; elle dépend de ce que le fonds rapporte.
						</small>
					</figcaption>
					<div className="colonnes num">
						{generations.map((g) => (
							<div key={g.generation} className="colonne">
								<div className="touche" style={{ height: HAUT + 44 }}>
									<small>
										{dizaine(g.basse)} à {dizaine(g.haute)}
									</small>
									<strong>+{dizaine(g.rente)}</strong>
									<div className="barres">
										<i className="fourchette" style={{ height: px(g.haute) }} />
										<i className="rente" style={{ height: px(g.rente) }} />
									</div>
								</div>
								<div className="ne">Nés en {g.generation}</div>
								<div className="verse">
									<i style={{ height: px(g.versement) }} />
									<strong>−{dizaine(g.versement)}</strong>
									<small>pendant {entier(g.annees)} ans</small>
								</div>
							</div>
						))}
					</div>
					<p className="legende-courbe">
						<span>
							<i style={{ background: "var(--retraites)" }} />
							Rente touchée chaque mois, à vie
						</span>
						<span>
							<i
								style={{
									background:
										"color-mix(in srgb, var(--retraites) 28%, transparent)",
								}}
							/>
							Selon que le fonds rapporte peu ou beaucoup
						</span>
						<span>
							<i style={{ background: "var(--cotisants)" }} />
							Versement de chaque mois travaillé
						</span>
					</p>
				</figure>
				<div className="cumul transition">
					<small>
						La transition, de {debut} à {fin}
					</small>
					<div className="cumul-chiffres">
						<div>
							<small>Versé au fonds</small>
							<strong className="num">{entier(verses)} Md€</strong>
						</div>
						<div>
							<small>Rentes payées</small>
							<strong className="num">{entier(payes)} Md€</strong>
						</div>
					</div>
					<p>
						{partDetournee > 0
							? `${entier(verses * partDetournee)} Md€ sont pris sur les cotisations : ils manquent pour payer les pensions de ces années-là, et creusent le solde plus haut.`
							: "Ces versements s'ajoutent aux cotisations : salaire net plus bas ou travail plus cher, ce que le modèle ne chiffre pas."}{" "}
						Le reste est encore dans le fonds en {fin}.{" "}
						<Link to="/ressources" search={(s) => s}>
							Le détail du fonds
						</Link>
					</p>
				</div>
			</div>
		</>
	);
}
