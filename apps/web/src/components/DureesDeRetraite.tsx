import type { DureesDeVie } from "@nos-retraites/engine";
import { type ReactNode, useEffect, useState } from "react";
import { decimal, entier, euros } from "../format";
import { useScenario } from "../scenario";
import { Info } from "./Info";

const NIVEAUX = ["Très basses", "Basses", "Moyennes", "Hautes", "Très hautes"];
const SEXES = [
	{ id: "tous", label: "Tous" },
	{ id: "femmes", label: "Femmes" },
	{ id: "hommes", label: "Hommes" },
] as const;
/** Longueur d'une barre pleine, en années : la même pour tous les réglages, pour que les barres bougent. */
const ECHELLE = 32;

type Groupe = DureesDeVie["tous"][number];

/**
 * Cent personnes en cent carrés : celles qui meurent avant leur départ, celles que le scénario
 * ajoute ou retire à ce nombre, et les autres.
 */
function Cent({ scenario, loi }: { scenario: number; loi: number }) {
	const s = Math.round(100 * scenario);
	const l = Math.round(100 * loi);
	const commun = Math.min(s, l);
	const carres = Array.from({ length: 100 }, (_, i) =>
		i < commun ? "avant" : i < s ? "plus" : i < l ? "moins" : "",
	);
	return (
		<div className="cent">
			<div
				className="cent-carres"
				role="img"
				aria-label={`${s} personnes sur 100 meurent avant leur départ`}
			>
				{carres.map((c, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: cent carrés identiques, jamais réordonnés
					<i key={i} className={c} />
				))}
			</div>
			<small className="num">
				<strong>{s} sur 100</strong> meurent avant leur départ
				{s !== l && ` (${l} avec la loi actuelle)`}
			</small>
		</div>
	);
}

/** Un morceau de barre, ou son total : au survol, au clavier ou au toucher, une bulle d'une ligne. */
function Morceau({
	classe,
	largeur,
	detail,
	children,
}: {
	classe: string;
	largeur?: string;
	detail: string;
	children?: ReactNode;
}) {
	const [ouverte, setOuverte] = useState(false);
	return (
		<button
			type="button"
			className={classe}
			style={largeur ? { width: largeur } : undefined}
			onPointerEnter={(e) => e.pointerType === "mouse" && setOuverte(true)}
			onPointerLeave={(e) => e.pointerType === "mouse" && setOuverte(false)}
			onClick={() => setOuverte(!ouverte)}
			onBlur={() => setOuverte(false)}
			aria-label={detail}
		>
			{children}
			{ouverte && <span className="bulle num duree-bulle">{detail}</span>}
		</button>
	);
}

/** Une barre : années en autonomie, années après la perte d'autonomie, puis le total. */
function Barre({ g, nom, classe }: { g: Groupe; nom: string; classe: string }) {
	// La place du chiffre est réservée au bout de la piste : la barre ne se tasse jamais.
	const pct = (annees: number) =>
		`calc((100% - 76px) * ${Math.min(1, Math.max(0, annees) / ECHELLE)})`;
	return (
		<div className={`duree-barre ${classe}`}>
			<small>{nom}</small>
			<div className="duree-piste">
				<Morceau
					classe="autonome"
					largeur={pct(g.autonome)}
					detail={`${decimal(g.autonome)} ans en autonomie`}
				/>
				<Morceau
					classe="dependant"
					largeur={pct(g.retraite - g.autonome)}
					detail={`${decimal(g.retraite - g.autonome)} ans après la perte d'autonomie`}
				/>
				<Morceau
					classe="total num"
					detail={`Départ à ${decimal(g.ageDeDepart)} ans, ${entier(100 * g.atteignentLeDepart)} sur 100 y arrivent`}
				>
					{decimal(g.retraite)} ans
				</Morceau>
			</div>
		</div>
	);
}

/**
 * Combien d'années de retraite, et combien en autonomie, selon le niveau de pension : la loi
 * actuelle et le scénario côte à côte. Les vies sont les mêmes dans les deux cas ; seul l'âge de
 * départ change.
 */
export function DureesDeRetraite() {
	const { pret, demander, scenario, modifies } = useScenario();
	const [donnees, setDonnees] = useState<{
		generations: number[];
		reference: DureesDeVie[];
		courant: DureesDeVie[];
	} | null>(null);
	const [generation, setGeneration] = useState(1);
	const [sexe, setSexe] = useState<(typeof SEXES)[number]["id"]>("tous");

	useEffect(() => {
		if (!pret) return;
		let actif = true;
		const t = setTimeout(() => {
			demander({ type: "vies", scenario }).then((r) => {
				if (actif)
					setDonnees({
						generations: r.generations,
						reference: r.reference,
						courant: r.courant,
					});
			});
		}, 250);
		return () => {
			actif = false;
			clearTimeout(t);
		};
	}, [pret, demander, scenario]);

	if (!donnees)
		return <div className="histo attente" style={{ height: 420 }} />;
	const reference = donnees.reference[generation]?.[sexe] ?? [];
	const courant = donnees.courant[generation]?.[sexe] ?? [];
	const change =
		modifies > 0 &&
		courant.some(
			(g, i) =>
				Math.abs(g.retraite - (reference[i]?.retraite ?? g.retraite)) >= 0.05,
		);
	return (
		<div className="durees">
			<div className="durees-choix">
				<fieldset className="choix-annee">
					<legend>Nés vers</legend>
					{donnees.generations.map((g, i) => (
						<button
							key={g}
							type="button"
							className={i === generation ? "puce actif" : "puce"}
							aria-pressed={i === generation}
							onClick={() => setGeneration(i)}
						>
							{g}
						</button>
					))}
				</fieldset>
				<fieldset className="choix-annee">
					<legend>Qui</legend>
					{SEXES.map((s) => (
						<button
							key={s.id}
							type="button"
							className={s.id === sexe ? "puce actif" : "puce"}
							aria-pressed={s.id === sexe}
							onClick={() => setSexe(s.id)}
						>
							{s.label}
						</button>
					))}
				</fieldset>
				<Info label="Comment ces durées sont calculées">
					<ul>
						<li>
							Chaque personne simulée reçoit un âge de décès et, parfois, un âge
							de perte d'autonomie.
						</li>
						<li>
							Ils dépendent de son sexe, de sa génération et de son niveau de
							pension (Insee pour la mortalité, Drees pour l'autonomie).
						</li>
						<li>
							Ces vies sont les mêmes dans tous les scénarios : seul l'âge de
							départ change.
						</li>
						<li>
							Moyennes sur tous, y compris ceux qui meurent avant leur départ.
						</li>
						<li>
							Salariés du privé. Cinq groupes de même taille, classés par
							pension parmi les personnes du même sexe ; montant moyen avec la
							loi actuelle, en euros de 2026.
						</li>
					</ul>
				</Info>
			</div>
			<div className="durees-lignes">
				{courant.map((g, i) => {
					const r = reference[i] ?? g;
					return (
						<div key={NIVEAUX[i]} className="duree">
							<div className="duree-tete">
								<strong>{NIVEAUX[i]}</strong>
								<small className="num">
									{euros(Math.round(r.pensionMoyenne / 10) * 10)} par mois
								</small>
							</div>
							<Cent
								scenario={1 - g.atteignentLeDepart}
								loi={1 - r.atteignentLeDepart}
							/>
							{change && <Barre g={r} nom="Loi actuelle" classe="loi" />}
							<Barre
								g={g}
								nom={change ? "Scénario" : "Loi actuelle"}
								classe={change ? "scenario" : "loi seule"}
							/>
						</div>
					);
				})}
			</div>
			<p className="legende-courbe">
				<span>
					<i className="autonome" />
					Années de retraite en autonomie
				</span>
				<span>
					<i className="dependant" />
					Années après la perte d'autonomie
				</span>
				<span>
					<i className="avant" />
					Sur 100 personnes en vie aujourd'hui, celles qui meurent avant leur
					départ
				</span>
				{change && (
					<span>
						<i className="plus" />
						En plus avec le scénario
						<i className="moins" />
						En moins
					</span>
				)}
			</p>
		</div>
	);
}
