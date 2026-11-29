/**
 * Ce que la page Modèle affiche de la validation : le modèle face aux chiffres publiés (calage,
 * recoupements) et face au passé rejoué (backtest), plus la liste de ses limites. Les mesures sont
 * lues dans les fichiers écrits par les scripts `calage`, `backtest`, `build-population` et
 * `compare-projection` ; rien n'est recalculé ici.
 */
import backtest from "../backtest.json";
import calage from "../calage.json";
import { decimal, entier, euros } from "../format";
import recoupement from "../recoupement.json";
import recoupementDemographie from "../recoupement-demographie.json";
import recoupementProjection from "../recoupement-projection.json";

/** Part des retraités d'un régime de fonctionnaires qui touchent aussi une pension du régime général, lue dans le backtest. */
const poly = (regime: string, quoi: "modele" | "observe") =>
	Math.round(
		backtest.find(
			(l) => l.groupe.includes("touchent aussi") && l.nom === regime,
		)?.[quoi] ?? 0,
	);
export const LIMITES = [
	"Sont simulés : les salariés du privé, salariés agricoles compris, les artisans et commerçants passés par le salariat, les fonctionnaires (État, collectivités, hôpitaux) et les militaires. Ne le sont pas : professions libérales, exploitants agricoles, régimes spéciaux, contractuels du public.",
	"Les fonctionnaires sont simulés plus simplement que les salariés du privé : pour une partie d'entre eux quelques années de salarié, puis un emploi continu de l'entrée au départ, sans sortie vers le privé. Le temps partiel se prend entre 30 et 50 ans, à la part et à la quotité publiées pour 2019, supposées valables à toutes les époques. Leur traitement suit l'âge, l'ancienneté et un rang ; les primes sont une part du traitement propre à chacun, constante dans le temps. Ces carrières sont réglées à la main sur les statistiques des deux régimes, pas par un calage automatique.",
	"La part de chaque génération qui devient fonctionnaire est réglée sur les cotisants et les retraités de 2012 à 2025. Pour les générations nées après 2000 elle reste celle des dernières observées : si l'État et les collectivités recrutent davantage de contractuels, il y aura moins de fonctionnaires que dans le modèle.",
	"Une part des fonctionnaires est mise à la retraite pour invalidité avant l'âge légal, avec une pension sans décote : 4,5 % à l'État, 15 % dans les collectivités et les hôpitaux, parts réglées sur les départs de 2024.",
	"Pour les militaires, seuls ceux qui quittent l'armée avec une pension sont simulés, après 17 ans de services au moins. Les règles sont simplifiées : pas de décote, une bonification d'un cinquième des services et des bonifications de campagne tirées au sort. Les leviers d'âge ne les touchent pas. Les femmes militaires sont trop peu nombreuses dans la population simulée pour être vérifiées.",
	"Jusqu'en 2026 les traitements suivent la valeur du point d'indice, plus 0,4 % par an pour le relèvement des grilles. Ensuite ils sont supposés suivre les salaires du privé.",
	"Compter les primes dans la pension des fonctionnaires garde le taux de 75 % et les cotisations d'aujourd'hui : c'est une borne haute de ce que coûterait la mesure, pas une réforme équilibrée. La retraite additionnelle sur les primes est calculée pour chacun mais reste hors du solde, comme dans les comptes du COR.",
	"Les cotisations des fonctionnaires restent dans le bloc des autres régimes : le nombre de postes ne dépend pas de l'âge de départ.",
	`Un fonctionnaire qui a d'abord été salarié du privé est une seule personne dans le modèle : à sa pension de fonctionnaire s'ajoutent celles du régime général et de l'Agirc-Arrco pour ses années de salarié. C'est le cas de ${poly("État", "modele")} % des retraités de l'État et de ${poly("CNRACL", "modele")} % de ceux des collectivités et des hôpitaux, contre ${poly("État", "observe")} % et ${poly("CNRACL", "observe")} % observés en 2020. Pour ne compter personne deux fois, les salariés du privé de même âge et de même durée au régime général pèsent d'autant moins dans la population.`,
	`Pendant ces années de salarié, le fonctionnaire reçoit le salaire moyen de son âge et de son rang, sans chômage ni interruption. Les années de contractuel du public ne sont pas simulées, ni la seconde carrière des militaires après l'armée : ${poly("Militaires", "modele")} % d'entre eux touchent une pension du régime général dans le modèle, contre ${poly("Militaires", "observe")} % observés.`,
	"Celui qui quitte la fonction publique avant l'âge légal du privé (militaire, catégorie active, invalidité) attend cet âge pour toucher sa pension du privé. Les trimestres pour enfants sont alors accordés par le régime de la fonction publique, pas par le régime général.",
	"Les effectifs par âge de fin 2024 sont appliqués à 2026. Les plus de 96 ans sont absents.",
	"À âge égal, les pensions élevées vivent plus longtemps : le modèle reprend les tables de mortalité de l'Insee par niveau de vie, en réduisant l'écart de 40 % parce qu'une pension n'est pas un niveau de vie. Le classement se fait sur la pension de chacun, pas sur les revenus du ménage.",
	"Une partie des salariés du privé passe des années dans un régime que le modèle ne simule pas (profession libérale, exploitant agricole, contractuel du public). Ces années comptent pour leur durée, mais leur pension n'est pas calculée : elle est dans le bloc des autres régimes.",
	"Les points de retraite complémentaire d'avant 2019 sont attribués au taux de cotisation moyen de chaque année, pas au taux de chaque entreprise.",
	"Le temps partiel suit la part de salariés à temps partiel publiée chaque année pour les femmes et pour les hommes. Les mères de jeunes enfants y sont supposées une fois et demie plus exposées que les autres femmes : c'est une hypothèse.",
	"Les salaires d'autrefois suivent le salaire moyen de l'économie, pas le plafond de la Sécurité sociale, qui a monté plus vite depuis 1980.",
	"Le minimum contributif des départs passés est celui de leur année. Pour ceux qui ont aussi cotisé ailleurs, son plafond tous régimes utilise une estimation de leur autre pension.",
	"L'emploi après 55 ans suit la hausse observée depuis 2010 (62 % des 55-59 ans en emploi en 2010, 79 % en 2025) et reste ensuite à ce niveau. Si la hausse continue, un relèvement de l'âge rapporte davantage que ce que le modèle affiche.",
	"Avant leur premier emploi, une partie des jeunes passent par l'apprentissage ou l'alternance : près d'un sur deux à 21 ans aujourd'hui, bien moins autrefois, selon le nombre d'apprentis de chaque année. Ils sont payés selon la grille légale d'aujourd'hui, appliquée à toutes les époques. Avant 2014 un apprenti ne validait pas toute son année : le modèle retient un trimestre par an, une hypothèse réglée sur la part des départs pour carrière longue (20 % dans le modèle en 2023, 18 % observés). Les emplois d'été et les petits contrats ne sont pas simulés.",
	"Les pensions des retraités les plus âgés sont recalculées avec les barèmes d'aujourd'hui, pas avec ceux de l'année de leur départ.",
	"Pas de pensions de réversion.",
	"La population suit les projections de l'Insee de 2026. Natalité et solde migratoire se règlent entre ses variantes basse et haute, par interpolation ; leurs effets sont supposés s'additionner. Les arrivants reçoivent la carrière des personnes de leur âge. Les salaires suivent l'hypothèse du COR : +0,7 % par an au-dessus des prix.",
	"Dans la projection, la part des retraités qui relève du privé suit la génération : les futurs retraités gardent la part des jeunes retraités d'aujourd'hui. C'est encore trop peu, voir la comparaison avec le COR plus haut.",
	"Le système entier n'est pas simulé : le modèle prend les totaux projetés par le COR, et ce qui n'est ni le privé ni les fonctionnaires forme un bloc. Dans un scénario, les règles communes à tous (âge, durée, décote, droits familiaux, revalorisation) s'appliquent à ce bloc comme au privé. Les règles propres au régime général (meilleures années, taux plein, minimum contributif, cotisation) ne s'appliquent qu'aux régimes qui lui sont alignés, pas à la fonction publique ni aux régimes spéciaux. Les autres ressources, dont les versements de l'État, et le PIB sont supposés suivre la masse des salaires du privé. Avec cette hypothèse, l'effet de la natalité et des migrations sur le solde retombe près des variantes du COR en 2070, un peu en dessous en 2050.",
	"Un nouvel âge légal ou une nouvelle durée s'appliquent par étapes de trois mois par génération, à partir de celle qui atteint son âge légal en 2028. C'est le rythme de la réforme de 2023 ; il se règle.",
	"Les départs pour carrière longue suivent les règles de la Cnav de septembre 2026. Dans un scénario, ils gardent leur avance sur l'âge légal : c'est une hypothèse, aucune loi ne le dit.",
	"Qui part quand il a le choix ? Le modèle tire au sort : 45 % de ceux qui n'ont ni emploi ni durée suffisante à l'âge légal partent pour inaptitude ou invalidité, un cinquième des autres accepte une décote, et six sur dix de ceux qui ont le taux plein en emploi continuent un peu. Ces parts sont réglées sur les départs de 2021 à 2023 au régime général, et ne changent pas quand les règles changent.",
	"Pas de départs pour pénibilité ni pour handicap. Les réglages de la décote et de la surcote ne sont pas encore proposés.",
	"Le chômage est toujours indemnisé, donc toujours validé. Les fins de droits n'existent pas.",
	"Les années de parent au foyer sont validées sans condition de ressources, sur une règle simplifiée.",
	"Le réglage porte sur une seule génération, née en 1953. Les générations suivantes sont supposées lui ressembler, à l'âge d'entrée et aux arrêts pour enfant près.",
	"Une année se découpe en mois d'emploi, de chômage, de maladie ou d'inactivité, avec au plus une période hors emploi qui commence par an.",
	"Chacun est né un 1er janvier. Les générations coupées en cours d'année (1961, 1965) prennent la règle de leur plus longue période.",
	"Avant 1999, tout le monde est supposé cotiser à la caisse UNIRS, aux taux minimaux.",
	"Montants bruts. Ni CSG, ni impôt.",
];

const mesure = (nom: string) => {
	const m = calage.find((x) => x.nom === nom);
	return m ?? { nom, modele: 0, cible: 0, cale: false };
};
const somme = (...noms: string[]) =>
	noms
		.map(mesure)
		.reduce(
			(t, m) => ({ modele: t.modele + m.modele, cible: t.cible + m.cible }),
			{ modele: 0, cible: 0 },
		);

interface Ligne {
	nom: string;
	modele: number;
	cible: number;
}
export interface Comparaison {
	titre: string;
	texte: string;
	source: string;
	/** Écrit une valeur ; l'écart est donné en pourcentage, ou en points pour les parts. */
	format: (x: number) => string;
	enPoints?: boolean;
	lignes: Ligne[];
}

const sexes = [
	["femmes", "Femmes"],
	["hommes", "Hommes"],
] as const;

const deuxDecimales = (x: number) =>
	x.toLocaleString("fr-FR", {
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});
const JAUNE =
	"Direction du budget, rapport sur les pensions de retraite de la fonction publique annexé au projet de loi de finances pour 2027.";
const EACR =
	"Drees, enquête annuelle auprès des caisses de retraite, données ouvertes de mai 2026.";

/** Le passé rejoué par le modèle : rien ici ne sert à le régler. */
const BACKTEST: Record<
	string,
	{
		texte: string;
		source: string;
		format: (x: number) => string;
		enPoints?: boolean;
	}
> = {
	"Âge moyen de départ au régime général, en années": {
		texte:
			"Le modèle applique à chaque génération la loi qui a été la sienne, réforme de 2010 comprise, et on regarde l'âge moyen de départ année après année.",
		source: EACR,
		format: (x) => decimal(x),
	},
	"Pension moyenne des retraités, euros de 2026 par mois": {
		texte:
			"Par régime, pour tous les retraités en fin d'année, hors majorations pour enfants. C'est le plus gros écart du modèle : la pension de base des femmes est trop haute, la complémentaire des hommes trop basse.",
		source: EACR,
		format: (x) => euros(x),
	},
	"Pension complémentaire par régime, fin 2018, en euros de 2018 par an": {
		texte:
			"Jusqu'en 2018 la complémentaire avait deux étages : l'Arrco pour tous, l'Agirc en plus pour les cadres. Le modèle est trop bas d'environ 10 % sur l'Arrco, pour les femmes comme pour les hommes, et nettement plus sur l'Agirc des hommes. À l'inverse, il donne trop de points Agirc aux femmes cadres : il les prend parmi les mieux payées, alors que beaucoup de femmes qui ont des droits Agirc gagnaient à peine plus que le plafond. La cause du manque sur l'Arrco n'est pas trouvée.",
		source:
			"Agirc-Arrco, Chiffr'Agirc-Arrco 2018, pensions de droit direct par régime.",
		format: (x) => euros(x),
	},
	"Pension moyenne des nouveaux retraités, euros de 2026 par mois": {
		texte: "Par régime, pour ceux qui partent dans l'année.",
		source: EACR,
		format: (x) => euros(x),
	},
	"Coefficient de proratisation au régime général, génération 1953": {
		texte:
			"Part d'une carrière complète validée au régime général. Elle est loin de 1 parce que beaucoup de retraités ont aussi travaillé dans la fonction publique ou comme indépendants. Le modèle est réglé sur ce chiffre.",
		source:
			"Drees, Les retraités et les retraites, édition 2026, fiche 11, échantillon interrégimes de retraités 2020.",
		format: deuxDecimales,
	},
	"Part des nouveaux retraités au minimum contributif, en % (régime général)": {
		texte:
			"Part de ceux dont la pension de base est relevée jusqu'au minimum prévu pour une carrière complète à petits salaires.",
		source: EACR,
		format: (x) => entier(x),
		enPoints: true,
	},
	"Départs à la retraite par an à l'Agirc-Arrco, en milliers": {
		texte:
			"Le modèle est rejoué depuis 2012 avec la population réelle de chaque année.",
		source: EACR,
		format: (x) => entier(x),
	},
	"Cotisants de l'Agirc-Arrco, en millions": {
		texte: "Même exercice, pour ceux qui cotisent.",
		source: "Agirc-Arrco, cotisants présents en fin d'année.",
		format: deuxDecimales,
	},
	"Retraités de droit direct de l'Agirc-Arrco, en millions": {
		texte:
			"Même exercice, pour ceux qui perçoivent une pension. Avant 2018 la comparaison n'a pas de sens : le modèle n'a pas les générations nées avant 1930.",
		source: EACR,
		format: deuxDecimales,
	},
	"Fonction publique : pension moyenne des retraités, en euros par mois": {
		texte:
			"Fonctionnaires civils de l'État et agents des collectivités et des hôpitaux (CNRACL), pour tous les retraités en fin d'année, hors majorations pour enfants, en euros de l'année. Les effectifs sont réglés, les pensions ne le sont qu'à la main, par le niveau des traitements.",
		source: EACR,
		format: (x) => euros(x),
	},
	"Fonction publique : pension moyenne des nouveaux retraités, en euros par mois":
		{
			texte:
				"Pour ceux qui partent dans l'année, trois années groupées : la population simulée de fonctionnaires est petite.",
			source: EACR,
			format: (x) => euros(x),
		},
	"Fonction publique : durées des nouveaux retraités, en trimestres": {
		texte:
			"Durée de services dans la fonction publique, et durée d'assurance tous régimes, qui fixe la décote. Les agents des collectivités et des hôpitaux entrent tard : ils n'y font que 25 ans en moyenne.",
		source: JAUNE,
		format: (x) => entier(x),
	},
	"Fonction publique : indice moyen des nouveaux retraités, en points": {
		texte:
			"L'indice de fin de carrière fixe le traitement qui sert de base à la pension. Le modèle est trop haut à la CNRACL : il y compense des pensions qui resteraient sinon trop basses.",
		source: JAUNE,
		format: (x) => entier(x),
	},
	"Fonction publique : âge moyen de départ, en années": {
		texte:
			"Sédentaires d'un côté, catégories actives de l'autre (policiers, aides-soignants, pompiers). En 2014 les sédentaires de l'État partaient plus tôt que dans le modèle.",
		source: JAUNE,
		format: (x) => decimal(x),
	},
	"Fonction publique : conditions de départ, en % des départs de 2022 à 2024": {
		texte:
			"Part des nouveaux retraités avec une décote, avec une surcote, ou dont la pension est relevée au minimum garanti.",
		source: `${JAUNE} ${EACR}`,
		format: (x) => entier(x),
		enPoints: true,
	},
	"Fonction publique : rémunération des agents en poste en 2024, en euros par mois":
		{
			texte:
				"Traitement et primes des fonctionnaires en équivalent temps plein. Ces chiffres servent au réglage.",
			source:
				"Insee Première n° 2100 à 2102, salaires dans la fonction publique en 2024.",
			format: (x) => euros(x),
		},
	"Fonction publique : pensions de droit direct versées en 2024, en milliards d'euros":
		{
			texte:
				"Nombre de retraités multiplié par leur pension moyenne. Le modèle est en dessous, surtout à la CNRACL.",
			source: EACR,
			format: (x) => decimal(x),
		},
	"Fonction publique : dépenses en 2040, 2055 et 2070, base 100 en 2026": {
		texte:
			"Pensions des fonctionnaires en part de la richesse du pays, rapportées à leur niveau de 2026. Le COR compte aussi les réversions et les ouvriers de l'État : les niveaux ne se comparent pas (2,8 % du PIB ici contre 3,1 %), les pentes oui, et le modèle n'est pas réglé dessus.",
		source:
			"Conseil d'orientation des retraites, rapport de juin 2026, figure 2.6, groupes État et CNRACL.",
		format: (x) => entier(x),
	},
	"Fonction publique : agents à temps partiel, en %": {
		texte:
			"Part des fonctionnaires en poste qui travaillent à temps partiel. Dans le modèle il se prend entre 30 et 50 ans, à la quotité moyenne publiée. Il réduit la durée de services, pas la durée d'assurance.",
		source:
			"DGAFP, rapport annuel sur l'état de la fonction publique, fiche 2.7, fonctionnaires au 31 décembre 2019.",
		format: (x) => entier(x),
		enPoints: true,
	},
	"Fonction publique : militaires qui partent avec une pension": {
		texte:
			"Départs pour ancienneté : âge à la sortie de l'armée, durée de services avec les bonifications, indice de fin de carrière. Ces chiffres servent au réglage.",
		source: JAUNE,
		format: (x) => decimal(x),
	},
	"Situation avant la retraite en 2023, en % de la classe d'âge": {
		texte:
			"Ce que font les gens juste avant l'âge légal décide de ce que rapporte son relèvement. L'emploi après 55 ans a beaucoup monté depuis 2010 : le modèle suit cette hausse et la suppose acquise ensuite. L'enquête couvre toute la population, le modèle les seuls salariés du privé.",
		source: "Insee, enquête Emploi 2023.",
		format: (x) => entier(x),
		enPoints: true,
	},
	"Réforme de 2010 : situation à 60 ans de ceux qui ne peuvent plus partir, en %":
		{
			texte:
				"Quand l'âge légal est passé de 60 à 62 ans, que sont devenus à 60 ans ceux qui seraient partis ? Le modèle n'est pas réglé sur cette évaluation. Il retrouve la part restée en emploi, mais classe sans activité une partie de ceux qu'elle trouve au chômage.",
			source:
				"Rabaté et Rochut, évaluation sur un échantillon de la Cnav, présentée au Conseil d'orientation des retraites en 2016.",
			format: (x) => entier(x),
			enPoints: true,
		},
};

export const COMPARAISONS: Comparaison[] = [
	{
		titre: "Effectifs et masses en 2026",
		texte:
			"Chaque personne simulée représente les personnes réelles de son âge et de son sexe qui relèvent du privé. La part du privé à chaque âge est réglée sur les cotisants et les retraités de l'Agirc-Arrco : l'accord sur les effectifs est donc voulu. Les masses, elles, sont une vérification. La complémentaire est trop basse : voir plus bas le détail par régime. Pour la base, la comparaison n'est pas à champ égal : le régime général verse une pension à 14,7 millions de personnes, dont environ deux millions n'ont pas de complémentaire du privé (anciens indépendants, contractuels du public, carrières très courtes) et ne sont pas simulées.",
		source:
			"Insee, pyramide des âges au 1er janvier 2026 ; Agirc-Arrco et Drees pour les effectifs de fin 2024 ; comptes 2025 du régime général et de l'Agirc-Arrco. Les cotisations publiées incluent les indépendants ; les pensions publiées sont celles de fin 2024, ramenées en euros de 2026.",
		format: (x) => decimal(x),
		lignes: recoupement.map((l) => ({
			nom: `${l.nom}, en ${l.unite}`,
			modele: l.modele,
			cible: l.cible,
		})),
	},
	{
		titre: "La projection face au COR",
		texte:
			"Nombre de salariés du privé qui cotisent pour un retraité. Le modèle voit le rapport se dégrader moins vite que le COR : il lui manque des retraités futurs, ceux qui n'auront passé que quelques années dans le privé et les plus de 96 ans.",
		source:
			"Conseil d'orientation des retraites, rapport de juin 2026, figure 2.7, Agirc-Arrco.",
		format: (x) =>
			x.toLocaleString("fr-FR", {
				minimumFractionDigits: 2,
				maximumFractionDigits: 2,
			}),
		lignes: recoupementProjection,
	},
	{
		titre: "Natalité et migrations face au COR",
		texte:
			"Écart de solde de tous les régimes avec le scénario central, en points de PIB, quand la natalité ou le solde migratoire changent. Le modèle n'est pas réglé sur ces chiffres : c'est une vérification.",
		source:
			"Conseil d'orientation des retraites, rapport de juin 2026, figures 2.18 à 2.20 : variantes démographiques de l'Insee.",
		format: (x) =>
			`${x > 0 ? "+" : x < 0 ? "−" : ""}${Math.abs(x).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
		enPoints: true,
		lignes: recoupementDemographie,
	},
	{
		titre: "Salaires de 2025",
		texte:
			"Salaire à temps plein des personnes en emploi, en multiples du SMIC. Ces chiffres servent à régler le modèle : l'accord est voulu.",
		source:
			"Insee Première n° 2132, salaires nets du secteur privé en équivalent temps plein, 2025.",
		format: (x) => `${decimal(x)} SMIC`,
		lignes: sexes.flatMap(([cle, nom]) => [
			{ ...mesure(`${cle} salaire d1 (SMIC)`), nom: `${nom}, 1er décile` },
			{ ...mesure(`${cle} salaire d5Mediane (SMIC)`), nom: `${nom}, médiane` },
			{ ...mesure(`${cle} salaire d9 (SMIC)`), nom: `${nom}, 9e décile` },
		]),
	},
	{
		titre: "Durées de carrière, génération 1953",
		texte:
			"Années cotisées par le travail, années validées en comptant chômage, maladie et enfants. Ces chiffres servent aussi à régler le modèle.",
		source: "Drees, échantillon interrégimes de retraités 2020, tous régimes.",
		format: (x) => `${decimal(x)} ans`,
		lignes: sexes.flatMap(([cle, nom]) => [
			{
				...mesure(`${cle} durée cotisée moyenne (ans)`),
				nom: `${nom}, durée cotisée moyenne`,
			},
			{
				...mesure(`${cle} durée validée moyenne (ans)`),
				nom: `${nom}, durée validée moyenne`,
			},
		]),
	},
	{
		titre: "Carrières courtes et complètes, génération 1953",
		texte: "Part des retraités de chaque sexe. Sert au réglage.",
		source: "Drees, échantillon interrégimes de retraités 2020, tous régimes.",
		format: (x) => `${entier(x)} %`,
		enPoints: true,
		lignes: sexes.flatMap(([cle, nom]) => [
			{
				...somme(
					`${cle} durée cotisée moinsDe10ans (%)`,
					`${cle} durée cotisée de10a20ans (%)`,
				),
				nom: `${nom}, moins de 20 ans cotisés`,
			},
			{
				...mesure(`${cle} carrière complète (%)`),
				nom: `${nom}, carrière complète`,
			},
		]),
	},
	...Object.entries(BACKTEST).map(
		([groupe, b]): Comparaison => ({
			titre: groupe,
			texte: b.texte,
			source: b.source,
			format: b.format,
			enPoints: b.enPoints,
			lignes: backtest
				.filter((l) => l.groupe === groupe)
				.map((l) => ({ nom: l.nom, modele: l.modele, cible: l.observe })),
		}),
	),
];
