/**
 * FAQ items for the landing page.
 * All text in Icelandic (UI language). Code comments in English.
 * Answers use HTML strings for inline links — safe because data is static/developer-controlled.
 */

export interface FaqItem {
	id: string;
	question: string;
	answer: string;
}

export const faqItems: FaqItem[] = [
	{
		id: 'hvad-er',
		question: 'Hvað er Námsbókasafn?',
		answer:
			'Námsbókasafn er safn íslenskra þýðinga á opnum kennslubókum frá OpenStax, Rice University. Verkefnið miðar að því að gera hágæða námsefni aðgengilegt öllum íslenskum nemendum og kennurum, gjaldfrjálst og á íslensku.'
	},
	{
		id: 'okeypis',
		question: 'Er þetta ókeypis?',
		answer:
			'Já, allt efni er gjaldfrjálst. Bækurnar eru gefnar út undir opnum Creative Commons leyfum — flestar undir <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>, en ein (Eðlisfræði) undir <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-NC-SA 4.0</a>. Þú mátt nota, afrita og aðlaga efnið svo framarlega sem þú tilgreinir hvaðan það kemur. Fyrir CC BY-NC-SA bókina er þó óheimilt að nota efnið í ágóðaskyni og afleitt efni skal bera sama leyfi. Sjá leyfissíðu hverrar bókar.'
	},
	{
		id: 'kennsla',
		question: 'Má ég nota þetta í kennslunni minni?',
		answer:
			'Auðvitað! Þú getur notað efnið beint í kennslu, aðlagað það að þínum þörfum, búið til verkefni út frá því, eða notað það sem viðbótarefni. Opnu Creative Commons leyfin tryggja að kennarar hafi víðtækan rétt til að nota og aðlaga efnið. Athugaðu að ein bók (Eðlisfræði) er undir CC BY-NC-SA 4.0, sem heimilar ekki notkun í ágóðaskyni og krefst sama leyfis á afleiddu efni — sjá leyfissíðu hverrar bókar.'
	},
	{
		id: 'thyding',
		question: 'Hvernig er efnið þýtt?',
		// The method only, and no review claims ([USER], 2026-12-08): the answer said experts review
		// the MT and that teachers hand-translated some content, and neither is true of any published
		// book. Chemistry's text is [USER]'s wording, "vélþýðing yfirfarin af gervigreind"; the paused
		// books publish Erlendur's MT with no AI pass. Checked by [USER] on 2026-12-13 (chemistry
		// sync decision 22), who changed the engine's name to 'þýðingarvél'.
		answer:
			'Efnið er vélþýtt með Erlendi, þýðingarvél Miðeindar. Í efnafræðibókinni er textinn vélþýðing yfirfarin af gervigreind; í hinum bókunum birtist vélþýðingin án þeirrar yfirferðar.'
	},
	{
		id: 'forskodun',
		// Both marks: 'Vélþýtt efni' on a section and 'Forskoðun' on the front page's sample books.
		// The old answer spoke of chapters marked „forskoðun“, which implied the rest were
		// reviewed. [USER]'s words (2026-12-13, chemistry sync decision 21).
		question: 'Hvað þýða merkin „Vélþýtt efni“ og „Forskoðun“?',
		answer:
			'Kaflahlutar með merkinu „Vélþýtt efni“ og bækur merktar „Forskoðun“ hafa verið vélþýdd en hafa ekki farið í gegnum yfirlestur. Gæðin eru því misjöfn, en textinn gefur góða hugmynd um efnið. Ef þú hefur áhuga á að taka þátt í að lesa yfir efni, hafðu samband!'
	},
	{
		id: 'gervigreind',
		question: 'Get ég notað efnið með gervigreind eins og NotebookLM?',
		answer:
			'Já! Efnið hentar vel til notkunar með gervigreindarverkfærum. Þú getur til dæmis hlaðið efninu inn í Google NotebookLM og fengið íslenskan gervigreindaraðstoðarkennara í efnafræði sem byggir á námsefninu.'
	},
	{
		id: 'studningur',
		question: 'Hvernig get ég stutt verkefnið?',
		answer:
			'Besta leiðin er að nota efnið og deila því! Ef þú ert kennari, segðu samstarfsfólki frá. Ef þú hefur áhuga á að aðstoða við þýðingar eða yfirlestur, sendu póst á <a href="mailto:sigurdur@namsbokasafn.is">sigurdur@namsbokasafn.is</a>. Við erum alltaf að leita að fólki sem vill leggja sitt af mörkum.'
	},
	{
		id: 'hvers-vegna-openstax',
		question: 'Hvers vegna OpenStax?',
		answer:
			'OpenStax gefur út ritrýndar námsbækur fyrir framhalds- og háskóla, sem eru opnar og ókeypis. Þær eru notaðar af milljónum nemenda um allan heim. Opin Creative Commons leyfi gera okkur kleift að þýða og aðlaga efnið löglega og án kostnaðar. Þetta er sama leið og OpenStax Polska hefur farið með góðum árangri.'
	},
	{
		id: 'tengt-openstax',
		question: 'Er Námsbókasafn tengt OpenStax?',
		answer:
			'Námsbókasafn er sjálfstætt verkefni og ekki formlega tengt OpenStax eða Rice University. Við byggjum á opnu efni þeirra samkvæmt opnum Creative Commons leyfum og höfum verið í samskiptum við OpenStax sem hefur lýst yfir stuðningi við verkefnið.'
	}
];
