# SPDD Analysis: Koordineringsprogram på væggen til Aarhus Osteopati (Odense)

Denne analyse bygger videre på `GGQPA-XXX-202611301439-[Analysis]-wall-touch-coordination-test.md` (kunde, risici og kameradelen). Kravet er nu præciseret med use cases og acceptkriterier. To ting fra den tidligere analyse gælder ikke længere: reaktionstid måles ikke, og resultater gemmes ikke.

Analysen er lavet mod `origin/feature/camera-tracking` (6 commits, øverst `99c96bc`) og `main` (`e51faef`, version 1.0.46). Branchen er lavet direkte fra `main`'s nuværende commit, og `main` har ikke fået nye commits siden. Branchen kan derfor merges uden konflikter i dag. Det retter den tidligere analyse, som skrev, at main var gået videre.

## Original Business Requirement

Ordret som givet, uden kommandolinjen:

> # Krav: Koordineringsprogram på væggen (Aarhus Osteopati, Odense)
>
> ## Baggrund
> Prism skal have et koordineringsprogram, som en osteopatklinik kan bruge med sine
> kunder. Programmet viser felter på en væg med projektoren, og kunden rører felterne
> med hænder eller fødder. Et kamera i loftet, der peger mod væggen, registrerer,
> hvor kunden rører. Programmet giver lyd og viser en score.
>
> Læs også den tidligere analyse som baggrund (kunde, risici, kameradelen):
> @spdd/analysis/GGQPA-XXX-202611301439-[Analysis]-wall-touch-coordination-test.md
>
> Kamera, kalibrering og bevægelsesdetektion findes allerede på branchen
> `origin/feature/camera-tracking`, som ikke er merget til main. Analysen skal tage
> udgangspunkt i den branch og ikke i main alene.
>
> PO er den person på klinikken, der betjener programmet. Kunden er den, der
> gennemfører programmet.
>
> ## Use cases (ordret)
>
> Use case 1: Opsæt og start koordineringsprogrammet
> Aktør: PO
> Forudsætning: Programmet er installeret, projektoren viser på én væg, kameraet er
> kalibreret, og kunden står højst 3 m fra væggen.
> 1. PO starter programmet og vælger koordineringsprogrammet.
> 2. PO vælger, om kunden skal bruge hænder, fødder eller begge. (mit forslag)
> 3. PO vælger sværhedsgrad: let (store felter), normal (felter på håndstørrelse) eller svær (små felter).
> 4. PO vælger hastighed.
> 5. PO slår dual task til eller fra.
> 6. PO trykker start.
> 7. Programmet afspiller en startlyd og starter timeren.
> Resultat: Koordineringsprogrammet kører med de valgte indstillinger.
>
> Use case 2: Gennemfør koordineringsprogrammet
> Aktør: Kunden
> Forudsætning: PO har startet koordineringsprogrammet (use case 1).
> 1. Programmet viser et punkt midt på væggen.
> 2. Kunden kigger på punktet.
> 3. Programmet viser et felt ude i siden: højt for hænder, lavt for fødder.
> 4. Kunden rører feltet uden at flytte blikket fra midten.
> 5. Programmet afspiller en lyd for rigtigt, når feltet rammes, eller en lyd for forkert, når tiden løber ud.
> 6. Trin 3-5 gentages, til tiden er gået.
> 7. Programmet afspiller en slutlyd og viser resultatet.
> Udvidelse: dual task er slået til
> 1a. Programmet viser et dyr i midten i stedet for punktet.
> 1b. Kunden siger dyrets navn højt.
> 1c. PO markerer på sin computer, om svaret var rigtigt. (mit forslag; ellers noterer PO selv)
> 1d. Derefter fortsættes fra trin 3.
> Resultat: Kunden har gennemført programmet, og resultatet vises.
>
> Use case 3: Aflæs resultat og luk programmet
> Aktør: PO
> Forudsætning: Kunden har gennemført programmet, eller PO har stoppet det før tid.
> 1. Programmet viser resultatet: ramte felter for hænder og for fødder og, ved dual task, antal rigtige dyrenavne.
> 2. PO noterer resultatet i sit eget system.
> 3. PO lukker programmet.
> Alternativt forløb: PO stopper programmet før tid. Programmet viser resultatet indtil
> da, og forløbet fortsætter fra trin 1.
> Resultat: Programmet er lukket. Intet er gemt, og kamerabilledet er hverken optaget eller gemt.
>
> Eksempelscenarie: Let sværhedsgrad, hænder og fødder, dual task slået til.
> Resultat: hænder 5/5, fødder 2/5, dyr 4/5.
>
> ## Allerede besluttet
> - Én væg, én projektor og ét kamera i loftet, der peger mod væggen.
> - Kun én kunde i billedet ad gangen.
> - Intet gemmes: ingen resultater, ingen kundedata og ingen kamerabilleder. PO noterer selv resultatet.
> - Ingen data må forlade computeren, så ingen Supabase, remote eller netværk til dette program.
> - Programmet giver lyd ved start, ved rigtigt, ved forkert og ved slut.
> - Eksisterende Prism-funktioner (shows, tidslinje, rumlyd) skal virke som før.
>
> ## Forslag, der skal bekræftes (markeret "mit forslag")
> - Valg af hænder, fødder eller begge (use case 1, trin 2).
> - PO markerer dyrenavne som rigtige eller forkerte på sin computer (use case 2, trin 1c).
> Behandl dem som forslag og list dem som åbne punkter, ikke som faste krav.
>
> ## Acceptkriterier
> 1. Givet at PO har valgt indstillinger, når PO trykker start, så afspilles en startlyd,
>    og timeren starter.
> 2. Givet at programmet kører, når et felt vises, så ligger det højt ved hænder og lavt ved fødder,
>    ude i siden af væggen, og størrelsen følger sværhedsgraden.
> 3. Givet at et felt vises, når kunden rører det, inden tiden for feltet er gået, så tælles det som
>    ramt, og lyden for rigtigt afspilles.
> 4. Givet at et felt vises, når tiden for feltet løber ud uden berøring, så tælles det som ikke ramt,
>    og lyden for forkert afspilles.
> 5. Givet at dual task er slået til, så vises et dyr i midten i stedet for punktet, og resultatet
>    indeholder antal rigtige dyrenavne.
> 6. Givet at den samlede tid er gået, så afspilles en slutlyd, og resultatet vises som ramt/vist
>    for hænder og for fødder (fx "hænder 5/5, fødder 2/5, dyr 4/5").
> 7. Givet at programmet kører, når PO stopper før tid, så vises resultatet indtil da.
> 8. Når PO lukker programmet, er intet gemt, og kamerabilledet er ikke optaget.
> 9. En hånd eller fod, der bliver på et felt, tæller kun som én berøring.
>
> ## Åbne spørgsmål, som analysen skal belyse (ikke gætte)
> - Hvad betyder "hastighed": hvor længe hvert felt vises, hvor hurtigt de kommer efter hinanden, eller begge dele?
> - Hvor lang er den samlede tid, og hvem vælger den?
> - Hvor store er felterne i cm ved let, normal og svær, og hvor højt/lavt er "højt" og "lavt"?
> - Kan et kamera i loftet registrere berøringer med fødder nederst på væggen, og kan det skelne
>   berøring fra en hånd tæt på væggen? Se den tidligere analyse.
> - Programmet kan ikke se, om kunden flytter blikket. Er det PO, der holder øje med det?
> - Hvor kommer dyrebillederne og lydene fra, hvor mange skal der være, og må de bruges (licens)?
> - Hvad sker der, hvis kunden rører et sted, hvor der ikke er et felt?
>
> ## Arbejdsregler for dette trin
> - Lav kun analysen. Skriv ingen kode.
> - Gem analysen i spdd/analysis/ efter kommandoens navngivning, og stop derefter, så vi kan
>   gennemgå den, før der laves REASONS-canvas.
> - Commit, push eller merge ikke noget, og ændr ikke main.

**Fra den tidligere analyse (baggrund, læst i sin helhed):** Aarhus Osteopati (Osteonordic) er ifølge en websøgning Nordens største osteopatikæde. Søgningen kunne ikke bekræfte en klinik i Odense. Den tidligere analyse udpegede berøring kontra svæv fra et loftkamera som den største tekniske risiko, anbefalede en udskiftelig detektor og en afprøvning i det rigtige lokale, og pegede på reglerne for medicinsk udstyr og GDPR. De punkter gælder stadig og er ført videre nedenfor.

## Domain Concept Identification

### Existing Concepts (from codebase)

**På `main`, genbruges:**

- **Projektor (OutputScreen) og projektorvindue**: hver projektor viser et udsnit (`region`) af et fælles lærred. Editoren sender et øjebliksbillede af det, der skal vises, til projektorvinduerne over en `BroadcastChannel`. Kanalen er lokal på computeren og bruger ikke netværk. Felter, punkt og dyr skal vises i projektorvinduet.
- **Fladen (Surface) og det fælles lærred**: flader placeres med fire hjørner på lærredet i koordinater fra 0 til 1. **Lærredet har ingen fysiske enheder**: Prism ved ikke, hvor mange centimeter billedet fylder på væggen.
- **Testbilleder**: det nummererede testbillede bruges allerede til kamerakalibrering.
- **Show (Project) i IndexedDB med upgrade-funktioner**: nye felter er valgfrie, så gamle shows åbner uændret.
- **Rumlyd (SpatialEngine)**: ambisonisk lyd til flere højttalere, som kan sendes til et bestemt lydkort. Den er bygget til shows, ikke til korte signallyde.
- **Fjernbetjening (remote) via Supabase**: forbinder kun, når der er lavet en parringskode. Den må ikke bruges af koordineringsprogrammet.
- **Windows-appen (Electron)**: tjekker for opdateringer over netværket, når den starter.

**På `origin/feature/camera-tracking`, genbruges:**

- **Kamerakonfiguration (CameraConfig)**: valgt kamera, hvilken projektor det ser, fire kalibreringshjørner, følsomhed og automatisk start. **Den gemmes i showet** (`Project.camera`), dvs. kalibreringen hører til et bestemt show.
- **Omregning fra kamera til lærred**: et punkt i kamerabilledet omregnes til lærredet, og punkter uden for projektorens billede afvises.
- **Bevægelsesgitter (MotionGrid, 64 × 48)**: sammenligner hvert kamerabillede med en baggrund, der langsomt opdateres. Enkeltstående celler regnes som støj og fjernes. Ændrer over 60 % af billedet sig på én gang, tages det nye billede som baggrund. En person, der står stille, glider ind i baggrunden efter nogle sekunder.
- **Zonekort og bevægelse pr. flade**: for hver celle i gitteret ved programmet, hvilken flade kameraet ser der. En flade tæller som "aktiv", når mindst 2 celler bevæger sig, og forbliver aktiv i 400 ms.
- **Kalibreringslaget**: under kalibrering lægges et testbillede **kun i det, projektorerne får**, og showet røres ikke. Det er præcis det mønster, koordineringsprogrammet kan bruge til at vise felter uden at ændre showet.
- **Kamerabilledet gemmes ikke**: billedet skaleres ned til 64 × 48 i hukommelsen og analyseres der. Kameraets visning i editoren er en direkte visning og ikke en optagelse.
- **vitest** til ren logik i `src/lib`.

### New Concepts Required

- **Koordineringsprogram (tilstand)**: en tilstand i Prism, hvor PO ser et enkelt kontrolpanel, og projektoren viser programmets felter i stedet for showet. Showet og dets afspilning er sat på pause, mens programmet kører.
- **Indstillinger for en kørsel**: lemmer (hænder, fødder eller begge, *forslag*), sværhedsgrad, hastighed, dual task og samlet tid (mangler i use case 1, se Requirement Ambiguities).
- **Kørsel (forløb)**: én gennemførelse fra start til slut eller stop. Den har en timer og findes kun i hukommelsen.
- **Fikseringspunkt**: punktet midt på væggen, som kunden kigger på.
- **Felt**: et område ude i siden af væggen med side (venstre/højre), højde (højt for hænder, lavt for fødder), størrelse efter sværhedsgrad og en tid for, hvor længe det vises. Det ender som enten *ramt* eller *ikke ramt*.
- **Registrering i et felt**: det, kameraet kan levere, dvs. at noget bevæger sig foran feltet set fra kameraet. Det er ikke det samme som en berøring (se Technical Risks), og analysen bruger derfor bevidst ordet "registrering".
- **Fysisk mål for projektionen**: hvor mange centimeter projektorbilledet fylder på væggen, og hvor højt over gulvet det sidder. Det er nødvendigt, for at felter kan have en størrelse i cm og ligge "højt" og "lavt" i forhold til en person.
- **Dyr (dual task)**: et billede af et dyr, som vises i midten i stedet for punktet, og PO's markering af svaret som rigtigt eller forkert (*forslag*).
- **Resultat**: ramt/vist for hænder, ramt/vist for fødder og ved dual task rigtige/viste dyr. Det vises på skærmen og glemmes, når programmet lukkes.
- **Signallyde**: fire lyde (start, rigtigt, forkert, slut).

### Key Business Rules

- **Intet gemmes om kunden**: resultater, svar og kamerabilleder findes kun i hukommelsen under kørslen og forsvinder, når programmet lukkes. Gælder kørsel, resultat og kamera.
- **Opsætning er ikke kundedata (implicit, skal bekræftes)**: kamerakalibrering, projektorens placering og de fysiske mål skal gemmes, ellers skal PO kalibrere før hver kunde. Kravet "intet gemmes" forstås som kundedata, ikke opsætning. Gælder kamerakonfiguration og fysisk mål.
- **Ingen data forlader computeren**: programmet bruger hverken remote, Supabase eller andet netværk. Billeder af dyr og lyde skal ligge i programmet. Gælder hele programmet.
- **Ét felt ad gangen (implicit)**: use case 2 viser ét felt, venter på ramt eller timeout og viser så det næste. Gælder felt og kørsel.
- **Et felt kan kun rammes én gang**: når et felt er ramt, er det afgjort. En hånd eller fod, der bliver på feltet, giver ikke flere point (AC 9). Gælder felt og registrering.
- **Ramt kræver registrering, mens feltet vises**: registrering før feltet vises eller efter dets tid er gået, tæller ikke. Gælder felt og registrering.
- **Feltets eget lys er ikke en registrering (implicit)**: når et felt dukker op, ændrer kamerabilledet sig netop der. Det må ikke tælle som ramt. Gælder felt og registrering.
- **Vist tælles kun for afgjorte felter (implicit, skal bekræftes)**: et felt, der stadig vises, når tiden går, eller når PO stopper, tælles hverken som vist eller ramt. Ellers kan kunden få et forkert-point uden at have haft tid. Gælder resultat.
- **Kun én kunde i billedet**: programmet skelner ikke mellem personer. PO skal stå uden for kameraets billede af væggen. Gælder registrering.
- **Blikket måles ikke**: programmet kan ikke se, hvor kunden kigger. Det er PO's opgave at holde øje. Gælder kørsel.
- **Shows virker som før**: programmet ændrer ikke showets flader, tidslinje eller lyd og gemmer intet i showet ud over opsætning. Gælder Project og projektorvinduet.

## Strategic Approach

### Solution Direction

- Koordineringsprogrammet bygges oven på `feature/camera-tracking` på en ny feature-branch fra den branch, ikke på `main`.
- Programmet er en **tilstand i Prism med sin egen, enkle skærm til PO** (indstillinger, start/stop, dyremarkering, resultat). Programlogikken ligger i egne filer og ikke i `index.tsx`, som allerede er 3.398 linjer og bliver større med kamerabranchen.
- **Dataflow**: PO's indstillinger → kørslen vælger næste felt → felt, punkt eller dyr lægges kun i det, projektoren får (samme mønster som kalibreringslaget) → kameraets bevægelsesgitter → registrering i feltets område via omregningen fra kamera til lærred → felt afgjort som ramt eller ikke ramt → signallyd → resultatet tælles op i hukommelsen → resultatet vises for PO ved slut eller stop.
- **Ren logik adskilt fra kamera og skærm**: reglerne for kørslen (timer, næste felt, ramt/ikke ramt, én gang pr. felt, optælling) holdes som ren logik i `src/lib`, så de kan testes med vitest uden kamera og projektor. Det er samme opdeling som `MotionGrid` på branchen.
- **Registreringen skjules bag ét begreb** ("noget er registreret i feltet på tidspunkt T"), så detektionen kan skiftes ud, hvis bevægelsesgitteret ikke er godt nok (se Key Design Decisions).

### Key Design Decisions

- **Hvordan afgøres "ramt"?** Det er den vigtigste beslutning.
  - *Genbrug bevægelsesgitteret med feltet som zone*: findes og er testet. Men det registrerer bevægelse på sigtelinjen fra kameraet til feltet, ikke berøring. En hånd tæt på feltet eller på vej forbi det tæller også.
  - *Billedgenkendelse af hænder og fødder (fx en kropsmodel, der kører lokalt)*: kan sige, om det var en hånd eller en fod, men løser ikke berøring kontra svæv. Modellen skal ligge i programmet, fordi intet netværk er tilladt, og den koster CPU på en bærbar.
  - *Dybdekamera eller laserscanner langs væggen*: kan skelne berøring fra svæv, men er ny hardware og strider mod den besluttede opstilling med ét kamera i loftet.
  - **Anbefaling**: første version genbruger bevægelsesgitteret med feltet som zone. Programmet ignorerer de første øjeblikke efter, at et felt er dukket op, så feltets eget lys ikke tæller. Før REASONS-canvas skal gruppen afprøve opstillingen i et rum, der ligner klinikkens, med hånd og fod, små felter og en hånd, der svæver 10-20 cm fra væggen. Gruppen og klinikken skal acceptere, at "ramt" i første version betyder "bevægelse foran feltet". Kan det ikke accepteres, skal hardware eller kameraplacering genovervejes, før der bygges.
- **Hvordan vises felterne?**
  - *Som flader i showet*: ændrer showet og gemmes, hvilket strider mod "intet gemmes" og "shows virker som før".
  - *Kun i det, projektoren får*: showet røres ikke, og intet gemmes. Kamerabranchen gør allerede det samme med kalibreringslaget.
  - **Anbefaling**: kun i det, projektoren får.
- **Hvor bor opsætningen (kalibrering og fysiske mål)?**
  - *I showet, som kamerakonfigurationen gør på branchen*: genbruger det, der findes. PO åbner et fast "klinik"-show, hvor projektor, kamera og mål er sat op én gang.
  - *Global opsætning uden for shows*: uafhængig af shows, men der skal laves et nyt lager, og kamerakonfigurationen skal flyttes eller kopieres.
  - **Anbefaling**: brug et fast klinik-show til opsætningen. Programmet starter fra det åbne show. Det kræver, at "intet gemmes" bekræftes til kun at gælde kundedata.
- **Hvordan får felterne en størrelse i cm og en højde?**
  - *Relativt til projektorbilledet* (fx 10 % af bredden): ingen opsætning, men størrelsen i cm afhænger af projektorens afstand, og "håndstørrelse" passer kun i ét lokale.
  - *Fysisk mål indtastet ved opsætningen* (projektionens bredde, højde og afstand fra gulvet): størrelser og højder kan angives i cm og er de samme fra lokale til lokale.
  - **Anbefaling**: fysisk mål indtastet ved opsætningen, gemt sammen med kalibreringen.
- **Hvordan laves de fire lyde?**
  - *Gennem rumlyden (SpatialEngine)*: kan ramme forkerte højttalere, når showet bruger et flerkanalslydkort, og blander showlyd og programlyd.
  - *Egen, enkel afspilning til computerens standardlydudgang*: uafhængig af show og rumlyd.
  - *Lydfiler eller lyde, der dannes i programmet*: lyde dannet med Web Audio kræver ingen filer og ingen licens. Lydfiler kræver kilde og licens.
  - **Anbefaling**: egen, enkel afspilning af lyde, der dannes i programmet. Rumlyden røres ikke.
- **Hvor kommer dyrene fra?**
  - *Egne tegninger eller billeder med CC0-licens*: ingen krav om kreditering. Skal samles og lægges i programmet.
  - *Billeder med CC BY eller CC BY-SA (fx åbne emoji-sæt)*: kræver kreditering i programmet og, ved BY-SA, at ændrede billeder deles på samme vilkår.
  - *Systemets emoji-skrift*: ingen filer, men udseendet afhænger af Windows-versionen og er lille og stiliseret på en væg.
  - *Billeder hentet fra nettet under kørslen*: strider mod "ingen data forlader computeren".
  - **Anbefaling**: egne tegninger eller CC0-billeder, lagt i programmet. Kilden og licensen for hvert billede noteres.
- **Hvordan registreres dyresvar?** (*forslag*)
  - *PO markerer rigtigt eller forkert på sin skærm*: resultatet kan vises samlet. Kræver to knapper og en regel for, hvad der sker, hvis PO ikke når at markere.
  - *PO noterer selv*: intet at bygge, men resultatet "dyr 4/5" kan så ikke vises af programmet, og AC 5 og AC 6 skal ændres.
  - **Anbefaling**: PO markerer på skærmen, hvor dyrets navn også står, så PO kan se, hvad svaret skal være. Afventer bekræftelse.
- **Netværk under kørslen**
  - Remote forbinder kun, når PO laver en parringskode. Koordineringsprogrammet skal ikke tilbyde det.
  - Windows-appen tjekker for opdateringer ved opstart. Det sender ingen kundedata, men det er netværk.
  - **Anbefaling**: koordineringsprogrammet viser ikke remote. Om opdateringstjekket er i orden, skal bekræftes (se Requirement Ambiguities).

### Alternatives Considered

- **Styre programmet med tidslinjen**: forkastet. Tidslinjen afspiller et fast forløb, men programmet skal reagere på ramt og timeout.
- **Et separat program**: forkastet i første omgang. Projektion, projektorvinduer, kamera og kalibrering skulle kopieres eller trækkes ud i et fælles modul. Kan komme senere, hvis klinikken ikke skal se show-delen.
- **Gemme resultater lokalt uden navn** (den tidligere analyses anbefaling): forkastet af kravet. PO noterer selv.
- **Måle reaktionstid** (fra den tidligere analyse): ikke en del af kravet. Det fjerner risikoen for forsinkelse fra kamera og projektor, fordi programmet kun skal afgøre ramt inden for feltets tid.
- **Byg på `main` uden kamerabranchen**: forkastet. Omregning fra kamera til lærred, bevægelsesgitter og zonekort er det, programmet skal bruge.

## Risk & Gap Analysis

### Belysning af de åbne spørgsmål

Hvert spørgsmål er belyst med mulighederne og deres følger. Svarene skal komme fra gruppen eller klinikken, før REASONS-canvas laves.

- **Hvad betyder "hastighed"?** AC 3 og AC 4 taler om "tiden for feltet", så hvert felt har under alle omstændigheder en visningstid. Mulighederne er:
  - *Visningstid pr. felt*: kortere tid gør det sværere at nå feltet.
  - *Pause mellem felter*: kortere pause gør tempoet højere, men ikke selve rækkevidden sværere.
  - *Begge, koblet i ét niveau* (fx langsom, middel, hurtig): enkelt for PO, men de to kan ikke indstilles hver for sig.
  - Næste felt kan også komme *straks efter ramt* eller i *fast takt*. Ved straks efter ramt får hurtige kunder flere felter, så "vist" er forskelligt fra kunde til kunde. Ved fast takt bliver "vist" ens, som i eksemplet (5/5 og 2/5).
  - Klinikken skal vælge, og der skal angives tal i sekunder for hvert niveau.
- **Hvor lang er den samlede tid, og hvem vælger den?** Use case 1 har ikke et trin for tiden, men use case 2 slutter, når "tiden er gået". Mulighederne er en fast tid i programmet, en tid PO vælger (nyt trin i use case 1), eller et fast antal felter i stedet for en tid. Eksemplet med 5 felter pr. lem passer bedst med et fast antal eller en fast takt. Klinikken skal vælge.
- **Hvor store er felterne i cm, og hvor højt og lavt er "højt" og "lavt"?** Kan ikke afgøres af programmet. Det kræver to ting:
  - *Et fysisk mål for projektionen*: uden det kan felter ikke angives i cm (se Key Design Decisions).
  - *Klinikkens valg af størrelser*: "normal = håndstørrelse" er et udgangspunkt, men let og svær skal angives. Felter til fødder skal måske være større end til hænder.
  - *En nedre grænse fra kameraet*: et felt skal dække mindst 2 sammenhængende celler i bevægelsesgitteret for at kunne registreres. Hvor mange cm en celle er, afhænger af, hvor stor en del af kamerabilledet projektionen fylder. Fylder en 2,5 m bred projektion hele kamerabilledet, er en celle ca. 4 cm. Fylder den halvdelen, er en celle ca. 8 cm. "Små felter" kan derfor være for små til kameraet og skal måles i opstillingen.
  - *Højde*: faste højder (fx i cm over gulvet) eller højder tilpasset kundens højde. Faste højder passer ikke til både børn og høje voksne. Klinikken skal sige, om kunderne er så forskellige, at PO skal kunne justere højden.
  - *Projektionen skal nå ned til gulvet*: felter til fødder kræver, at projektorens billede går helt ned. Det skal tjekkes i lokalet.
- **Kan et loftkamera se fødder nederst på væggen, og kan det skelne berøring fra en hånd tæt på væggen?** Belyst ud fra koden og geometrien, ikke afprøvet:
  - *Det kan ikke skelne berøring fra en hånd tæt på væggen.* Bevægelsesgitteret registrerer alt, der bevæger sig på sigtelinjen mellem kameraet og feltet, uanset afstanden til væggen. En hånd på vej mod feltet kan give "ramt", før den rører.
  - *Forskydningen er størst for fødder.* Et eksempel med antagne tal: kamera 2,7 m oppe og 3 m fra væggen. En hånd 15 cm fra væggen ud for et felt i 1,6 m højde ses ca. 6 cm forskudt, mens en fod 15 cm fra væggen ud for et felt i 0,2 m højde ses ca. 13 cm forskudt. Jo lavere feltet er i forhold til kameraet, jo større forskydning.
  - *Kroppen kan skjule fødderne.* Med kameraet bag kunden kan ben og krop dække de nederste felter. Felter ude i siden er mindre udsatte end felter midt for.
  - *Skygger tæller også.* Når hånden nærmer sig, falder dens skygge fra projektoren på feltet, og skyggen er en lysændring, som gitteret registrerer.
  - *Programmet ved ikke, om det var en hånd eller en fod.* En kunde, der bøjer sig og rører et fodfelt med hånden, får point for fod.
  - Det kan kun afgøres ved en afprøvning i et rum, der ligner klinikkens. Kameraet i loftet kan placeres forskelligt (langt fra væggen og ret på, eller tæt på væggen og skråt ned), og det skal også afprøves, om kalibreringen med fire hjørner stadig virker ved den placering.
- **Hvem holder øje med blikket?** Programmet kan ikke se, hvor kunden kigger. Med kameraet i loftet bag kunden kan øjnene ikke ses, og en øjensporing kræver andet udstyr. PO holder øje, og det er ikke en del af resultatet. Klinikken skal sige, om PO skal kunne registrere, at kunden kiggede væk, og i så fald hvordan det skal tælle.
- **Dyrebilleder og lyde: kilde, antal og licens.** Se Key Design Decisions om kilde og licens. Antallet afhænger af, hvor ofte dyret skifter, og hvor lang kørslen er, og det er ikke fastlagt. Dyrene skal have ét entydigt dansk navn (fx ikke både "hare" og "kanin"), og klinikken skal godkende listen. Skal programmet undgå at vise samme dyr to gange i træk eller i samme kørsel?
- **Hvad sker der, hvis kunden rører et sted uden felt?** Mulighederne er at ignorere det, tælle det som en fejl eller afslutte det aktuelle felt som ikke ramt. Programmet kan ikke skelne en berøring uden for feltet fra almindelig armbevægelse, så at tælle fejl uden for felter vil straffe kunder, der bare bevæger sig. Resultatet i kravet har heller ikke en plads til det. **Anbefaling**: ignorer det i første version. Det skal bekræftes.

### Requirement Ambiguities

- **Valg af hænder, fødder eller begge** (*forslag*): hvis det afvises, viser programmet altid både hånd- og fodfelter. Ved "begge" er det uafklaret, om hånd og fod skiftes, eller om de vælges tilfældigt. Det samme gælder venstre og højre side. Det er et klinisk valg, fordi forudsigelighed ændrer øvelsen.
- **PO markerer dyrenavne** (*forslag*): hvis det afvises, kan programmet ikke vise "dyr 4/5", og AC 5 og AC 6 skal ændres.
- **Hvornår skifter dyret?** Eksemplet (10 felter og 5 dyr) tyder på, at dyret ikke skifter ved hvert felt. Det kan være hvert andet felt, efter en fast tid eller efter PO's markering. Use case 2 nævner kun dyret i trin 1. Vises et nyt dyr, før PO har markeret det forrige, eller venter programmet?
- **"Kunden står højst 3 m fra væggen"**: kunden skal kunne nå væggen med hænder og fødder, så 3 m er nok kameraets eller rummets grænse og ikke kundens position under øvelsen. Det skal præciseres.
- **"Intet gemmes" og opsætning**: gælder det kun kundedata, så kalibrering og fysiske mål må gemmes? Gælder det også PO's valg af indstillinger mellem to kunder?
- **"Ingen netværk" og opdateringer**: er det i orden, at Windows-appen tjekker for opdateringer ved opstart, når der ikke sendes kundedata? Ellers skal opdateringstjekket kunne slås fra på klinikkens computer.
- **Hvad viser projektoren mellem felterne og efter slut?** Punkt eller dyr hele tiden? Sort væg efter slut, eller resultatet også på væggen? Kravet siger kun, at resultatet vises (for PO).
- **Hvad viser rigtigt og forkert på væggen?** Kravet nævner kun lyd. Skal feltet også skifte farve eller forsvinde? En visuel ændring i feltet vil kameraet se som bevægelse (se Technical Risks).
- **Klinikken i Odense**: kunne stadig ikke bekræftes ved søgning (fra den tidligere analyse). Kontaktperson og lokale skal komme fra gruppen.

### Edge Cases

- **Feltet registreres, i samme øjeblik det dukker op**: feltets lys ændrer kamerabilledet netop i feltet. Uden en pause efter visning giver hvert felt "ramt" med det samme.
- **Hånden eller foden er allerede på stedet, hvor næste felt dukker op**: tilfældig placering kan lægge et nyt felt, hvor kunden stadig står eller rækker. Kunden får point uden at bevæge sig, eller kroppen dækker feltet.
- **Hånden bliver på feltet** (AC 9): feltet afgøres ved første registrering, så det giver ikke flere point. En hånd, der står stille, glider desuden ind i baggrunden efter nogle sekunder.
- **Tiden går, eller PO stopper, mens et felt vises**: skal feltet tælle som vist? Se Key Business Rules (foreslået: nej).
- **PO eller en anden person går ind i billedet**: giver falske registreringer. PO's plads skal være uden for kameraets billede af væggen, eller PO skal kunne sætte på pause.
- **Kunden bevæger armen mod et højt felt og passerer et andet område**: kun det aktuelle felt kan rammes, så andre områder er ligegyldige. Det understøtter reglen om ét felt ad gangen.
- **Lyset i rummet ændrer sig** (dør, gardin, kameraets automatiske eksponering): store ændringer nulstiller baggrunden, små ændringer kan give falske registreringer i et felt.
- **Kameraet mangler eller er ikke kalibreret**: forudsætningen i use case 1 er ikke opfyldt. Programmet må ikke kunne startes, og PO skal se hvorfor. Branchen kender allerede "kamera mangler".
- **Kameraet eller projektoren er flyttet siden kalibreringen**: alle felter registreres forkert, uden at nogen opdager det. En hurtig kontrol før første kunde bør overvejes.
- **Felter ved kanten**: felter "ude i siden" ligger hvor kalibreringen er mindst præcis og tæt på kanten af det, kameraet ser.
- **PO starter en ny kunde**: resultatet fra den forrige kunde skal være væk, før næste kørsel starter.

### Technical Risks

- **"Ramt" er bevægelse, ikke berøring**: den største risiko, som i den tidligere analyse. Påvirker AC 3, AC 4 og AC 9 og især fødder. Afbødes ved en tidlig afprøvning, en udskiftelig registrering og en klar aftale med klinikken om, hvad "ramt" betyder i første version.
- **Feltets eget lys og visuel feedback**: gitteret skelner ikke lys fra projektoren fra en person. Hver ændring i det projicerede billede inden for et felt kan registreres. Afbødes ved at se bort fra registreringer lige efter en ændring i projektionen.
- **Gitterets opløsning**: 64 × 48 celler og et krav om mindst 2 celler kan gøre små felter umulige at ramme pålideligt. Skal måles i opstillingen og sætte en nedre grænse for "svær".
- **Følsomhed og tærskler er indstillet til shows**: følsomheden, minimum 2 celler og 400 ms aktiv-tid er valgt til at markere bevægelse foran flader i et show. Det er ikke sikkert, at de passer til hurtige berøringer af små felter.
- **Merge af kamerabranchen**: den ændrer `index.tsx`, `types.ts`, `warp.ts` og `package.json`. Den kan i dag merges uden konflikter, men risikoen vokser, hvis `main` ændres, mens programmet bygges.
- **`index.tsx` vokser**: editoren er 3.398 linjer og får knap 100 linjer mere fra branchen. Programmet skal holdes i egne filer for ikke at gøre det værre.
- **Shows skal virke som før**: programmet må ikke ændre showets data eller rumlydens opsætning. En visning, der kun ligger i det, projektoren får, og en lydafspilning uden om rumlyden afbøder det.
- **Kamera i Windows-appen**: adgang til kameraet i den pakkede app og Windows' privatlivsindstillinger skal afprøves på klinikkens computer (fra den tidligere analyse).
- **Medicinsk udstyr**: hvis resultatet bruges til at vurdere eller behandle, kan programmet blive omfattet af reglerne for medicinsk udstyr. Programmet bør beskrives som et træningsværktøj, og klinikken skal sige, hvad resultatet bruges til (fra den tidligere analyse).
- **GDPR**: kameraet filmer kunder, selv om intet gemmes. Klinikken bør oplyse kunderne om kameraet. Risikoen er lav, fordi billedet kun behandles i hukommelsen og ikke forlader computeren.

### Acceptance Criteria Coverage

| AC# | Description | Addressable? | Gaps/Notes |
|-----|-------------|--------------|------------|
| 1 | Startlyd og timer ved tryk på start | Yes | Ny, enkel lydafspilning. Den samlede tid er ikke fastlagt, og use case 1 har intet trin for den. |
| 2 | Felt højt ved hænder, lavt ved fødder, ude i siden, størrelse efter sværhedsgrad | Partial | Kræver fysisk mål for projektionen, størrelser og højder i cm fra klinikken og en projektion, der når ned til gulvet. "Svær" kan være under kameraets mindste størrelse. |
| 3 | Berøring inden tiden giver ramt og lyd for rigtigt | Partial | Kameraet registrerer bevægelse foran feltet, ikke berøring. Kræver pause efter visning, så feltets eget lys ikke tæller. Fødder er mest usikre. Tiden for feltet afhænger af "hastighed". |
| 4 | Tiden løber ud uden berøring giver ikke ramt og lyd for forkert | Yes | Ren logik. Risikoen er falske registreringer (AC 3), som gør, at et felt tæller som ramt, selv om det ikke blev rørt. |
| 5 | Dual task: dyr i midten, resultatet har antal rigtige dyrenavne | Partial | Afhænger af forslaget om PO's markering. Uafklaret, hvornår dyret skifter. Billeder skal have en kilde og licens. |
| 6 | Slutlyd og resultat som ramt/vist for hænder og fødder (og dyr) | Yes | Ren logik. Reglen for et felt, der vises, når tiden går, skal bekræftes. |
| 7 | PO stopper før tid, og resultatet indtil da vises | Yes | Samme regel for et felt, der vises ved stop. |
| 8 | Intet gemt og kamerabilledet ikke optaget | Yes | Branchen gemmer ikke kamerabilledet. Resultatet findes kun i hukommelsen. Skal bekræftes, at opsætning (kalibrering, mål) må gemmes. |
| 9 | En hånd eller fod, der bliver på feltet, tæller kun én gang | Yes | Feltet afgøres ved første registrering. Næste felt må ikke dukke op, hvor kunden står. |

**Krav uden acceptkriterium:**

- "Ingen data forlader computeren" har intet AC. Det foreslås tilføjet: "Når programmet kører, bruges hverken remote, Supabase eller andet netværk."
- "Eksisterende Prism-funktioner virker som før" har intet AC. Det foreslås tilføjet: "Et show, der er gemt før koordineringsprogrammet, åbner og afspiller som før, og programmet ændrer ikke showet."
- Valg af hastighed og samlet tid har intet AC, fordi betydningen ikke er fastlagt.

### Åbne punkter, samlet

1. Forslag: valg af hænder, fødder eller begge (use case 1, trin 2).
2. Forslag: PO markerer dyrenavne som rigtige eller forkerte (use case 2, trin 1c).
3. Betydningen af "hastighed" og tal i sekunder for hvert niveau.
4. Samlet tid eller antal felter, og hvem der vælger det.
5. Feltstørrelser i cm og højder for "højt" og "lavt", og om højden skal tilpasses kunden.
6. Om "ramt = bevægelse foran feltet" er godt nok, afgjort ved en afprøvning i et rum, der ligner klinikkens.
7. Kameraets placering i loftet, og om projektionen når ned til gulvet.
8. Hvornår dyret skifter, hvor mange dyr der skal være, og hvem der godkender listen.
9. Kilde og licens for dyrebilleder (anbefalet: egne tegninger eller CC0) og lyde (anbefalet: dannet i programmet).
10. Om berøring uden for et felt ignoreres (anbefalet).
11. Om PO skal kunne registrere, at kunden kiggede væk.
12. Om et felt, der vises ved slut eller stop, tæller som vist (foreslået: nej).
13. Om "intet gemmes" tillader, at opsætning og PO's indstillinger gemmes.
14. Om Windows-appens opdateringstjek er i orden under "ingen netværk".
15. Hvad væggen viser ved ramt, forkert og slut.
