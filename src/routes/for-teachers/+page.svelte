<!--
  Teacher Guide - Námsbókasafn
  Information page for teachers using the textbooks in the pilot
-->
<script lang="ts">
  import { settings } from '$lib/stores/settings';
  import Icon from '$lib/components/Icon.svelte';
</script>

<svelte:head>
  <title>Leiðbeiningar fyrir kennara - Námsbókasafn</title>
  <meta name="description" content="Handbók um notkun íslenskra kennslubóka frá Námsbókasafni fyrir kennara og nemendur." />
  <meta property="og:title" content="Leiðbeiningar fyrir kennara - Námsbókasafn" />
  <meta property="og:description" content="Handbók um notkun íslenskra kennslubóka frá Námsbókasafni fyrir kennara og nemendur." />
  <meta property="og:type" content="website" />
  <link rel="canonical" href="https://namsbokasafn.is/for-teachers/" />
  <meta property="og:url" content="https://namsbokasafn.is/for-teachers/" />
</svelte:head>

<div class="guide-page">
  <!-- Header -->
  <header class="guide-header">
    <div class="container">
      <a href="/" class="back-link">
        <Icon name="arrow-left" size="sm" />
        Til baka
      </a>
      <h1>Leiðbeiningar fyrir kennara</h1>
      <p class="subtitle">Handbók um notkun íslenskra kennslubóka frá Námsbókasafni</p>
    </div>
  </header>

  <main class="guide-content">
    <div class="container">
      <!-- Table of Contents -->
      <nav class="toc">
        <h2>Efnisyfirlit</h2>
        <ul>
          <li><a href="#access">Aðgangur að efni</a></li>
          <li><a href="#teaching">Kennsla með Námsbókasafni</a></li>
          <li><a href="#content-status">Staða efnis</a></li>
          <li><a href="#known-issues">Þekkt vandamál</a></li>
          <li><a href="#quality">Gæði þýðinga</a></li>
          <li><a href="#feedback">Tilkynna villur</a></li>
          <li><a href="#support">Stuðningur</a></li>
        </ul>
      </nav>

      <!-- Section: Access -->
      <section class="section" id="access">
        <h2>
          <Icon name="book" size="md" class="text-[var(--accent-strong)]" />
          Aðgangur að efni
        </h2>

        <p>Námsbókasafn býður upp á opnar kennslubækur á íslensku. Efnið er aðgengilegt öllum án innskráningar.</p>

        <a href="/efnafraedi-2e/" class="book-link group">
          <div class="book-icon chemistry">
            <Icon name="flask-conical" size="lg" class="text-[var(--on-accent)]" />
          </div>
          <!-- All 21 chapters are published. No chapter titles on this page, because they may
               still change ([USER], 2026-12-13, chemistry sync decision 21). -->
          <div class="book-info">
            <strong>Efnafræði</strong>
            <span>Kaflar 1–21 tiltækir</span>
          </div>
          <Icon name="chevron-right" size="md" class="text-[var(--text-secondary)] group-hover:text-[var(--accent-strong)]" />
        </a>

        <div class="highlight-box">
          <p><strong>Fyrir nemendur:</strong> Þeir geta opnað efnið beint í vafra sínum. Engin innskráning eða niðurhal nauðsynleg.</p>
          <p><strong>Offline aðgangur:</strong> Síðan virkar sem PWA (Progressive Web App) og hægt er að bæta henni við heimaskjá síma.</p>
        </div>

        <h3>Beintenglar á kafla</h3>
        <p>Þú getur deilt beintengla á sérstaka kafla með nemendum:</p>
        <!-- Chapter numbers only: the titles may still change ([USER], 2026-12-13, chemistry sync
             decision 21), and those of chapters 1, 3 and 4 already differed from the synced
             toc.json (efni d966748d0). The addresses use two digits, as the book's own links do;
             the one-digit /kafli/1 opens chapter 1 too (checked on namsbokasafn.is, 2026-12-13). -->
        <ul class="link-list">
          <li><code>/efnafraedi-2e/kafli/01</code> - Kafli 1</li>
          <li><code>/efnafraedi-2e/kafli/02</code> - Kafli 2</li>
          <li><code>/efnafraedi-2e/kafli/03</code> - Kafli 3</li>
          <li><code>/efnafraedi-2e/kafli/04</code> - Kafli 4</li>
        </ul>
      </section>

      <!-- Section: Content Status -->
      <!-- Section: Teaching (plan step S5.4; PED-39's routines, PED-25's 'why' for teachers).
           Recall only for now: predict-first comes to main with M4 (S4.5).
           Checked by [USER] as D20 batch 5 (2026-11-01). -->
      <section class="section" id="teaching">
        <h2>
          <Icon name="square-pen" size="md" class="text-[var(--accent-strong)]" />
          Kennsla með Námsbókasafni
        </h2>

        <p>Í lok hvers kafla biður Námsbókasafn nemandann að rifja upp 2–3 meginatriði kaflans með eigin orðum, án þess að fletta til baka. Upprifjun úr minni styrkir námið meira en endurlestur. Nemandinn getur alltaf sleppt henni.</p>

        <h3>Þrjár leiðir til að nota upprifjunina í kennslu</h3>
        <ol>
          <li>Settu nemendum fyrir kafla og biddu þá að ljúka upprifjuninni í lok hans.</li>
          <li>Byrjaðu næstu kennslustund á því að spyrja aftur um meginatriði kaflans, til dæmis á töflunni.</li>
          <li>Láttu nemendur bera upprifjun sína saman í pörum og við námsmarkmið kaflans.</li>
        </ol>

        <p>Upprifjunin er geymd í vafra nemandans og fer ekki af tækinu, svo þú sérð hana aðeins ef nemandinn sýnir þér hana. Nemandinn sér hana aftur í lok kaflans og getur eytt henni. Á Námsgreiningu sér nemandinn hve oft hann hefur vistað eða sleppt upprifjun. Með „Flytja út“ getur hann sótt þær tölur í skrá, eftir að hafa séð hvað í henni er, og sent þér hana ef hann vill; textinn sjálfur fer aldrei í skrána. Nánar á síðunni <a href="/personuvernd/">Gögnin þín og persónuvernd</a>.</p>
      </section>

      <section class="section" id="content-status">
        <h2>
          <Icon name="clipboard-check" size="md" class="text-[var(--accent-strong)]" />
          Staða efnis
        </h2>

        <!-- No chapter's review status is written here: the reader marks every part that has not been
             reviewed ('Vélþýtt efni'). The table that stood here marked chapter 1 'Yfirfarið', a review
             that has not happened ([USER], 2026-12-08). The first sentence is [USER]'s wording.
             Checked by [USER] on 2026-12-13 (chemistry sync decision 22). -->
        <p>Texti efnafræðibókarinnar er vélþýðing yfirfarin af gervigreind. Hver kaflahluti sem hefur ekki farið í gegnum yfirlestur ber merkið „Vélþýtt efni“.</p>

        <!-- The reader's 'Vélþýtt efni' notice, word for word, with its warning to check facts
             (PreviewBanner.svelte; [USER], 2026-12-13, chemistry sync decision 19). It replaces
             'Athugið: Kaflar merktir sem "Vélþýtt" …'. 'Tilkynna villu' opens the feedback form. -->
        <div class="highlight-box warning">
          <p><strong>Vélþýtt efni.</strong> Þessi eining hefur ekki enn verið yfirlesin og kann að innihalda þýðingarvillur og staðreyndavillur. Sannreyndu mikilvægar upplýsingar, til dæmis með samanburði við ensku útgáfuna, áður en þú treystir á þær. <a href="/feedback/">Tilkynna villu</a></p>
        </div>
      </section>

      <!-- Section: Known Issues -->
      <section class="section" id="known-issues">
        <h2>
          <Icon name="triangle-alert" size="md" class="text-[var(--accent-strong)]" />
          Þekkt vandamál
        </h2>

        <p>Hér eru helstu takmörkunum sem nemendur og kennarar gætu rekist á meðan á tilraunaverkefninu stendur:</p>

        <h3>Myndir og skýringarmyndir</h3>
        <!-- True of the chemistry efni 15e2d9865 publishes ([USER], 2026-12-08): 710 of its 1,147 images are
             translated copies. The other 437 were not examined for text; 7 of them are retired copies,
             known to leave English text in place, so 7 is a floor, not a count. It replaces three items
             saying most figures, and all text inside figures, were still in English. No count here, so
             it does not go stale with the next figure run. Checked by [USER] on 2026-12-13
             (chemistry sync decision 22). -->
        <ul>
          <li><strong>Texti í myndum:</strong> Texti í flestum myndum bókarinnar hefur verið þýddur, en í sumum myndum er hann enn á ensku.</li>
        </ul>

        <h3>Stærðfræðijöfnur</h3>
        <ul>
          <li><strong>Birtingarvandamál:</strong> Sumar jöfnur geta birst rangt í eldri vöfrum. Mælt er með nýlegum Chrome, Firefox eða Safari.</li>
          <li><strong>Stærð jafna:</strong> Á smáskjám geta sumar jöfnur verið erfiðar að lesa. Snúið tækinu í lárétt.</li>
        </ul>

        <h3>Tenglar og tilvísanir</h3>
        <ul>
          <li><strong>Ytri tenglar:</strong> Tenglar á ytri síður (t.d. Wikipedia) vísa á enskar síður.</li>
        </ul>

        <!-- 'Efni sem vantar' stood here and went ([USER], 2026-12-08): its two items were out of date,
             and with nothing missing it is not a known problem. Efni 15e2d9865 publishes all 21
             chapters, each with its introduction, exercises, answer key, summary and key terms, the
             preface and the 13 appendices. The 'Innri tenglar' item above went because its stated
             cause is gone (no part of the book is left untranslated); links themselves were not
             checked. A removal, so no string here for the D20 check. -->

        <div class="highlight-box">
          <p><strong>Ef þú finnur vandamál:</strong> Vinsamlegast <a href="/feedback/">sendu okkur línu</a> svo við getum lagfært það. Allar ábendingar eru vel þegnar!</p>
        </div>
      </section>

      <!-- Section: Quality -->
      <section class="section" id="quality">
        <h2>
          <Icon name="star" size="md" class="text-[var(--accent-strong)]" />
          Gæði þýðinga
        </h2>

        <!-- [USER]'s wording (2026-12-08) in place of 'Yfirfarið efni', which listed a review by an
             Icelandic expert that has not happened. The heading is the ruled phrase; the paragraph is
             new. Checked by [USER] on 2026-12-13 (chemistry sync decision 22), as one text whose
             first sentence is this heading. -->
        <h3>Vélþýðing yfirfarin af gervigreind</h3>
        <p>Í efnafræðibókinni fór gervigreind yfir vélþýðinguna frá Erlendi (Miðeind) áður en textinn var birtur. Sú yfirferð er ekki yfirlestur kennara og kaflahlutar sem hafa ekki farið í gegnum yfirlestur bera áfram merkið „Vélþýtt efni“.</p>

        <h3>Vélþýtt efni</h3>
        <p>Kaflar merktir sem "Vélþýtt" nota háþróaða vélþýðingu en hafa ekki verið yfirfarnir af mönnum. Þetta þýðir:</p>
        <ul>
          <li>Efnið er lesanlegt og nothæft til náms</li>
          <li>Hugsanlegar villur í fagheitum eða orðalagi</li>
          <li>Sumar setningar geta verið óljósar</li>
          <li>Mælt er með því að nota enska útgáfu sem viðmið ef vafi leikur á</li>
        </ul>

        <div class="highlight-box">
          <p><strong>Enska upprunaútgáfan</strong> er alltaf tiltæk á <a href="https://openstax.org/details/books/chemistry-2e" target="_blank" rel="noopener noreferrer">OpenStax.org</a> ef þörf er á að staðfesta efni.</p>
        </div>
      </section>

      <!-- Section: Feedback -->
      <section class="section" id="feedback">
        <h2>
          <Icon name="message-square" size="md" class="text-[var(--accent-strong)]" />
          Tilkynna villur
        </h2>

        <p>Ef þú finnur villu í þýðingu eða tæknilegt vandamál, vinsamlegast láttu okkur vita:</p>

        <a href="/feedback/" class="feedback-link">
          <Icon name="square-pen" size="md" />
          Senda endurgjöf
        </a>

        <h3>Hvað á að tilkynna</h3>
        <ul>
          <li><strong>Þýðingarvillur:</strong> Rangur texti, óljóst orðalag, röng fagheiti</li>
          <li><strong>Tæknilegar villur:</strong> Síða hleðst ekki, myndir birtast ekki, tenglar virka ekki</li>
          <li><strong>Tillögur:</strong> Hugmyndir að bætingum á efni eða framsetningu</li>
        </ul>

        <p>Þegar þú tilkynnir villu, vinsamlegast tilgreindu:</p>
        <ol>
          <li>Hvaða kafla/hluta vandamálið er í</li>
          <li>Hvað er rangt (t.d. "orðið X ætti að vera Y")</li>
          <li>Annað netfang ef þú vilt svar þangað (valfrjálst)</li>
        </ol>

        <!-- S3.3 (PED-14) -->
        <p>Formið opnar tölvupóstforritið þitt, og við sjáum netfangið sem pósturinn er sendur frá. Hvað vefurinn geymir og hvað fer af tækinu stendur á síðunni <a href="/personuvernd/">Gögnin þín og persónuvernd</a>.</p>
      </section>

      <!-- Section: Support -->
      <section class="section" id="support">
        <h2>
          <Icon name="circle-help" size="md" class="text-[var(--accent-strong)]" />
          Stuðningur
        </h2>

        <p>Við erum til staðar til að hjálpa meðan á tilraunaverkefninu stendur.</p>

        <div class="contact-grid">
          <div class="contact-card">
            <Icon name="mail" size="lg" class="text-[var(--accent-strong)] mb-2" />
            <h4>Tölvupóstur</h4>
            <a href="mailto:namsbokasafn@gmail.com">namsbokasafn@gmail.com</a>
          </div>
          <div class="contact-card">
            <Icon name="square-pen" size="lg" class="text-[var(--accent-strong)] mb-2" />
            <h4>Endurgjöf</h4>
            <a href="/feedback/">Opna eyðublað</a>
          </div>
        </div>

        <h3>Svartími</h3>
        <ul>
          <li><strong>Alvarlegar villur</strong> (síða virkar ekki): Innan 4 klukkustunda á virkum dögum</li>
          <li><strong>Þýðingarvillur:</strong> Staðfesting innan 24 klukkustunda, lagfæring innan viku</li>
          <li><strong>Tillögur:</strong> Skoðað og bætt við verkefnalista</li>
        </ul>

        <div class="highlight-box">
          <p><strong>Um verkefnið:</strong> Námsbókasafn er samstarfsverkefni til að þýða opnar kennslubækur á íslensku. Upprunalegt efni kemur frá OpenStax, sem býður upp á ókeypis ritrýndar háskólabækur undir Creative Commons leyfi.</p>
        </div>
      </section>
    </div>
  </main>

  <!-- Footer -->
  <footer class="guide-footer">
    <div class="container">
      <p>Námsbókasafn - Opnar kennslubækur á íslensku</p>
      <p>Upprunalegt efni frá <a href="https://openstax.org" target="_blank" rel="noopener noreferrer">OpenStax</a> — undir Creative Commons leyfum (mismunandi eftir bók)</p>
    </div>
  </footer>
</div>

<style>
  .guide-page {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    background: var(--bg-primary);
  }

  .container {
    max-width: 48rem;
    margin: 0 auto;
    padding: 0 1rem;
  }

  /* Header */
  .guide-header {
    background: var(--accent-color);
    color: var(--on-accent);
    padding: 2rem 0;
  }

  .back-link {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    color: var(--on-accent);
    text-decoration: none;
    font-size: 0.875rem;
    margin-bottom: 1rem;
  }

  /* Full ink at rest, so the hover cue is the underline, not a colour change. */
  .back-link:hover {
    text-decoration: underline;
  }

  .guide-header h1 {
    font-size: 1.75rem;
    font-weight: 700;
    margin: 0 0 0.5rem;
  }

  .subtitle {
    font-size: 1rem;
    font-weight: 400;
    margin: 0;
  }

  /* Content */
  .guide-content {
    flex: 1;
    padding: 2rem 0;
  }

  /* TOC */
  .toc {
    background: var(--bg-secondary);
    border: 1px solid var(--border-color);
    border-radius: 0.5rem;
    padding: 1.25rem;
    margin-bottom: 2rem;
  }

  .toc h2 {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--text-secondary);
    text-transform: uppercase;
    letter-spacing: 0.05em;
    margin: 0 0 0.75rem;
  }

  .toc ul {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.5rem;
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .toc a {
    color: var(--accent-strong);
    text-decoration: none;
    font-size: 0.875rem;
  }

  .toc a:hover {
    text-decoration: underline;
  }

  /* Sections */
  .section {
    background: var(--bg-secondary);
    border: 1px solid var(--border-color);
    border-radius: 0.5rem;
    padding: 1.5rem;
    margin-bottom: 1.5rem;
  }

  .section h2 {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 1.25rem;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0 0 1rem;
  }

  .section h3 {
    font-size: 1rem;
    font-weight: 600;
    color: var(--text-primary);
    margin: 1.5rem 0 0.5rem;
  }

  .section p {
    color: var(--text-secondary);
    line-height: 1.7;
    margin: 0 0 1rem;
  }

  .section ul {
    margin: 0 0 1rem;
    padding-left: 1.5rem;
    color: var(--text-secondary);
    line-height: 1.7;
    list-style-type: disc;
  }

  .section ol {
    margin: 0 0 1rem;
    padding-left: 1.5rem;
    color: var(--text-secondary);
    line-height: 1.7;
    list-style-type: decimal;
  }

  .section li {
    margin-bottom: 0.5rem;
  }

  /*
   * Prose links only. A bare `.section a` out-specified `.feedback-link` and
   * `.book-link` (Svelte scopes it to (0,2,1) against their (0,2,0)), so the
   * "Senda endurgjöf" button's text took the accent colour on its own accent fill.
   * Underlined at rest: bronze is only 2.6:1 against the body text beside it,
   * short of the 3:1 a colour-only link needs.
   */
  .section p a {
    color: var(--accent-strong);
    text-decoration: underline;
  }

  .section p a:hover {
    text-decoration-thickness: 2px;
  }

  /* Book link */
  .book-link {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 1rem;
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    border-radius: 0.5rem;
    text-decoration: none;
    color: inherit;
    transition: border-color 0.2s, box-shadow 0.2s;
    margin-bottom: 1rem;
  }

  .book-link:hover {
    border-color: var(--accent-color);
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
  }

  .book-icon {
    width: 3rem;
    height: 3rem;
    border-radius: 0.5rem;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .book-icon.chemistry {
    /* Both ends carry the ink icon: 6.45 -> 5.12:1 in light, 10.33 -> 8.66:1 in dark. From
       --accent-light the dark end started near black, under the ink icon. */
    background: linear-gradient(135deg, var(--accent-fill-hover), var(--accent-color));
  }

  .book-info {
    flex: 1;
  }

  .book-info strong {
    display: block;
    color: var(--text-primary);
  }

  .book-info span {
    font-size: 0.875rem;
    color: var(--text-secondary);
  }

  /* Highlight boxes */
  .highlight-box {
    background: var(--accent-light, rgba(199, 140, 32, 0.1));
    border-left: 4px solid var(--accent-color);
    padding: 1rem 1.25rem;
    border-radius: 0 0.375rem 0.375rem 0;
    margin: 1rem 0;
  }

  .highlight-box.warning {
    background: #fef3c7;
    border-left-color: #d97706;
  }

  :global(.dark) .highlight-box.warning {
    background: rgba(217, 119, 6, 0.15);
  }

  .highlight-box p {
    margin: 0;
    color: var(--text-primary);
  }

  .highlight-box p + p {
    margin-top: 0.5rem;
  }

  /* Link list */
  .link-list {
    list-style: none;
    padding: 0;
  }

  .link-list li {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--border-color);
  }

  .link-list li:last-child {
    border-bottom: none;
  }

  .link-list code {
    background: var(--bg-primary);
    padding: 0.125rem 0.375rem;
    border-radius: 0.25rem;
    font-size: 0.875rem;
    color: var(--accent-strong);
  }

  /* Feedback link */
  .feedback-link {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 1.5rem;
    background: var(--accent-color);
    color: var(--on-accent);
    border-radius: 0.5rem;
    text-decoration: none;
    font-weight: 500;
    transition: background-color 0.2s;
    margin: 1rem 0;
  }

  .feedback-link:hover {
    background: var(--accent-fill-hover);
  }

  /* Contact grid */
  .contact-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 1rem;
    margin: 1rem 0;
  }

  .contact-card {
    background: var(--bg-primary);
    border: 1px solid var(--border-color);
    padding: 1rem;
    border-radius: 0.5rem;
    text-align: center;
  }

  .contact-card h4 {
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--text-primary);
    margin: 0 0 0.25rem;
  }

  .contact-card a {
    font-size: 0.875rem;
    color: var(--accent-strong);
    text-decoration: none;
  }

  .contact-card a:hover {
    text-decoration: underline;
  }

  /* Footer */
  .guide-footer {
    background: var(--bg-secondary);
    border-top: 1px solid var(--border-color);
    padding: 1.5rem 0;
    text-align: center;
  }

  .guide-footer p {
    font-size: 0.8rem;
    color: var(--text-secondary);
    margin: 0 0 0.25rem;
  }

  /* Underlined at rest: bronze is 1.04:1 against the footer's grey text, so colour alone cannot mark the link. */
  .guide-footer a {
    color: var(--accent-strong);
    text-decoration: underline;
  }

  .guide-footer a:hover {
    text-decoration-thickness: 2px;
  }

  /* Responsive */
  @media (max-width: 640px) {
    .guide-header h1 {
      font-size: 1.5rem;
    }

    .section {
      padding: 1rem;
    }

    .toc ul {
      flex-direction: column;
      gap: 0.5rem;
    }
  }
</style>
