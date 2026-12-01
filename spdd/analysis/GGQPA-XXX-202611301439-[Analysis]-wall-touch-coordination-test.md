# SPDD Analysis: Koordinationstest på væggen til Aarhus Osteopati

Denne analyse erstatter `GGQPA-XXX-202611301430-[Analysis]-camera-person-following.md`. Kravet er ændret fra "følg en person" til en berøringsbaseret koordinationstest.

## Original Business Requirement

Første krav (30. november 2026):

> Prism skal kunne følge en person med kamera

Afklaring og nyt krav (30. november 2026), ordret:

> Hvad skal følge? Den skal følge en person, og se hvor personen trykker på væggen.
> Hvor står kameraet? Den er i loftet og peger henmod væggen.
> Flere personer: Kun en person på billedet
> Når personen forsvinder: programmet skal bare køre til man selv stopper det.
>
> Den nye idé er at vi skal bruge det til aarhus osterpati i odense, hvor de skal bruge vores program til fx at lave kordinerings test. Hvor vi viser noget op på væggen og kunden skal trykke på det punkter der bliver vist.
> Søg selv på hvad aarhus osterparti er, så du ved hvem vi skal lave det til i stedet for.. Så meget af det vi har lavet bliver lavet om.

**Om kunden (fra websøgning, ikke bekræftet af kunden):** Aarhus Osteopati, der internationalt hedder Osteonordic, beskrives som Nordens største osteopatikæde. Den har over 120 osteopater og mere end 10.000 behandlinger om måneden, og den har klinikker flere steder i Danmark. Søgningen kunne ikke bekræfte en klinik i Odense. "Kunden" i kravet forstås her som klinikkens patient, og brugeren af programmet er osteopaten.

## Domain Concept Identification

Analysen er lavet mod `main` (commit `e51faef`, version 1.0.46). Branchen `origin/feature/camera-tracking` (6 commits, 12. november 2026, ikke merget) er medtaget, fordi den løser en stor del af kamerasiden.

### Existing Concepts (from codebase)

**Genbruges direkte:**

- **Surface, fælles show-lærred og projektor (OutputScreen)**: Prism kan allerede placere og forvrænge billeder præcist på en væg med én eller flere projektorer og kantblending. Mål på væggen er flader eller tegnes ovenpå dem.
- **Testbilleder**: et nummereret testbillede bruges allerede til kalibrering.
- **Projektorvinduer og synkronisering**: editoren styrer, og projektorvinduerne viser. Testens mål skal vises i projektorvinduet og styres fra editoren.
- **Show/Project og upgrade-funktioner**: lagring i IndexedDB med valgfrie felter, så gamle shows åbner uændret.
- **Fjernbetjening via parringskode (remote)**: en tablet eller telefon kan forbindes til Prism over Supabase. Det kan blive vejen til, at osteopaten styrer testen fra en tablet, men det betyder også, at data forlader computeren.

**Findes kun på `feature/camera-tracking`:**

- **CameraConfig**: valgt kamera, hvilken projektor det ser, fire kalibreringshjørner, følsomhed og automatisk start.
- **Kalibrering fra kamera til lærred**: et punkt i kamerabilledet omregnes til show-lærredet, og punkter uden for projektionen afvises. Det er præcis den omregning, der skal til for at sige, *hvor på det viste billede* personen rørte.
- **Bevægelsesgitter (64×48) med baggrund**: finder, hvor kamerabilledet ændrer sig.
- **Zonekort**: hvilken flade kameraet ser i hver celle. Det er grundlaget for at afgøre, om et mål blev ramt.
- **vitest** til ren logik.

**Bruges ikke til testen** (de bliver i Prism, men testen har ikke brug for dem): ambisonisk rumlyd, bevægelsesstier, tidslinjens visual-, lyd- og movement-spor, rumklang og mediebiblioteket ud over simple billeder.

### New Concepts Required

- **Berøring (touch)**: det øjeblik og den position, hvor personens hånd rører væggen. Det er noget andet end bevægelse: en hånd, der bevæger sig *foran* væggen, er ikke en berøring.
- **Mål (target)**: et punkt eller område, der vises på væggen og skal rammes. Det har position, størrelse og et tidspunkt for, hvornår det blev vist.
- **Testprotokol**: reglerne for en test: hvor mange mål, i hvilken rækkefølge eller tilfældigt, hvor længe hvert mål vises, og hvad der sker ved et ramt eller forbiramt mål.
- **Testforløb (session)**: én kørsel af en protokol med én patient, fra start til osteopaten stopper den.
- **Måling (resultat pr. mål)**: om målet blev ramt, reaktionstid fra visning til berøring og afstand fra målets midte til berøringen.
- **Resultatoversigt**: opsummering af et forløb, som osteopaten kan bruge, fx gennemsnitlig reaktionstid, træfprocent og forskel mellem venstre og højre side af væggen.
- **Testtilstand**: en tilstand i Prism, hvor showets tidslinje og lyd ikke kører, og hvor skærmen viser osteopatens kontrolpanel.

### Key Business Rules

- **Kun én person**: kravet siger, at der kun er én person i billedet. Systemet behøver ikke at skelne mellem personer, men skal håndtere, at osteopaten kan gå gennem billedet (se Edge Cases). Gælder berøring.
- **Kører til den stoppes**: et forløb slutter kun, når osteopaten stopper det, og ikke fordi personen forsvinder fra billedet. Gælder testforløb.
- **En berøring tæller én gang**: én berøring må ikke registreres som flere, fordi hånden bliver på væggen. Gælder berøring og måling.
- **Ramt betyder inden for målet**: en berøring tæller som ramt, når den er inden for målets område på det projicerede billede. Det kræver, at kalibreringen er korrekt. Gælder mål, kalibrering og måling.
- **Reaktionstid måles fra visning**: tiden måles fra det øjeblik, målet faktisk vises på væggen, og ikke fra det øjeblik, programmet beslutter at vise det (implicit). Gælder mål og måling.
- **Helbredsdata (implicit)**: koordinationsresultater knyttet til en navngiven patient er helbredsoplysninger. De må ikke forlade computeren eller gemmes med navn, før det er aftalt med klinikken. Gælder testforløb og resultatoversigt.
- **Kamerabilleder gemmes ikke (implicit)**: kameraet filmer patienter. Billederne behandles kun i hukommelsen. Gælder kameraet.
- **Eksisterende shows er urørte**: Prism skal stadig kunne køre shows som før. Testtilstanden er en tilføjelse. Gælder Project og upgrade-funktioner.
- **Main skal altid virke**: hvert push til `main` udgives automatisk. Gælder udviklingsforløbet.

## Strategic Approach

### Solution Direction

- Testen bygges som en ny **testtilstand i Prism** oven på projektionsdelen og kameradelen fra `feature/camera-tracking`. Show-delen (tidslinje, rumlyd, bevægelsesstier) bruges ikke af testen, men fjernes heller ikke.
- Dataflow: kamera → berøringsdetektion (ny) → kalibrering til show-lærred (findes på branchen) → sammenlign med det aktuelle mål (nyt) → måling gemmes i forløbet (nyt) → næste mål vises i projektorvinduet (findes) → resultatoversigt for osteopaten (ny).
- Testlogikken (protokol, mål, træf og tider) holdes som ren logik i `src/lib`, adskilt fra kamera og skærm, så den kan testes med vitest uden kamera. Det er samme opdeling, som branchen bruger for bevægelsesgitteret.
- Berøringsdetektionen skjules bag ét begreb ("en berøring på position X til tidspunkt T"), så detektoren kan skiftes ud, hvis det nuværende kamera ikke er præcist nok. Se den næste beslutning.

### Key Design Decisions

- **Hvordan registreres en berøring?** Det er den vigtigste beslutning.
  - *Almindeligt kamera i loftet, der peger mod væggen (som beskrevet)*: kameraet kan se, *hvor* hånden er på væggen, men ikke sikkert *om* den rører. En hånd 10-20 cm fra væggen ligner en berøring. Det kan delvist løses ved, at hånden skal stå stille et øjeblik ("dwell"), men så bliver reaktionstiden mindre præcis.
  - *Kamera tæt ved væggen, der ser ned langs den*: kun det, der er tæt på væggen, kommer ind i et smalt bånd af billedet. Det er en kendt teknik til interaktive vægge og giver en bedre berøringsgrænse med samme slags kamera. Det kræver, at kameraet monteres tæt på væggen.
  - *Dybdekamera* (fx Intel RealSense, Orbbec eller Azure Kinect): måler afstanden til væggen og kan skelne berøring fra svæven. Det kræver ny hardware og en driver eller SDK, som skal virke i Electron-appen.
  - *Laserscanner (2D LiDAR) langs væggen*: industristandard for berøringsvægge, præcis og uafhængig af projiceret lys. Det kræver ny hardware og en ny måde at tale med den på (USB/seriel). Ingen af dem findes i Prism i dag.
  - **Anbefaling**: lav første version med det kamera, der allerede er understøttet. Placér det helst tæt på væggen og kig ned langs den, og brug en kort dwell-tid. Mål præcisionen i det rigtige lokale, før der købes hardware. Hold detektoren udskiftelig. Beslutningen skal tages med gruppen og helst med klinikken, fordi den afgør, hvor præcis reaktionstiden kan blive.
- **Hvad er en "koordinationstest"?**
  - Prism kan ikke selv afgøre, hvilke tests der giver klinisk mening. Det skal osteopaten bestemme.
  - **Anbefaling**: start med én enkel protokol (ét mål ad gangen, tilfældig placering, næste mål efter berøring) og gør antal, størrelse og tid til indstillinger. Flere protokoltyper kan komme senere, når klinikken har prøvet den første.
- **En del af Prism eller et separat program?**
  - *En tilstand i Prism*: genbruger projektion, kalibrering, projektorvinduer, kamera og Windows-appens opdateringer. Til gengæld vokser `index.tsx` (3.398 linjer) yderligere, og en osteopat skal ikke se lyd- og tidslinjeværktøjerne.
  - *Separat program*: renere for klinikken, men projektions- og kameradelen skal kopieres eller trækkes ud i et fælles modul.
  - **Anbefaling**: en tilstand i Prism med sin egen, enkle skærm. Testlogikken lægges i egne filer, ikke i `index.tsx`. Det er den mindste ændring, og et separat program kan komme senere.
- **Hvor gemmes resultaterne?**
  - *Kun lokalt, uden navn* (forløbs-id og dato): ingen databehandling uden for klinikkens computer, men resultater kan ikke uden videre sammenlignes over tid for én patient.
  - *Lokalt med patientnavn eller -id*: resultater kan sammenlignes over tid, men det er helbredsoplysninger. Det kræver en aftale om databehandling, sletning og adgang.
  - *I skyen (Supabase findes allerede til remote)*: kan deles mellem klinikker, men det er den mest krævende løsning juridisk.
  - **Anbefaling**: lokalt og uden navn i første version, med mulighed for at eksportere resultatet, så osteopaten selv lægger det i journalen. Afklar med klinikken, før der gemmes navne.

### Alternatives Considered

- **Byg videre på "følg en person" fra den første analyse**: forkastet. Kravet er nu berøring på væggen og ikke et billede, der følger en person.
- **Brug tidslinjen til at styre testen**: forkastet som hovedvej. Tidslinjen afspiller et fast forløb, men testen skal reagere på berøringer. Næste mål afhænger af, hvad patienten gør.
- **Start forfra på main uden kamerabranchen**: forkastet. Kalibreringen fra kamera til lærred og hit-testing mod flader er netop det, testen skal bruge.
- **ML-model til håndgenkendelse fra start**: forkastet som første skridt. Den finder hånden, men løser ikke spørgsmålet om berøring eller svæv fra et kamera i loftet. Den koster også CPU på en bærbar og skal virke offline.

## Risk & Gap Analysis

### Requirement Ambiguities

- **Hvilken test**: hvilke koordinationstests vil klinikken lave? Ét mål ad gangen, sekvenser, hukommelse, tidspres, højre eller venstre hånd? Det skal osteopaten beskrive.
- **Hvad skal måles**: reaktionstid, præcision, træfprocent, forskel mellem siderne, træthed over tid? Hvilken præcision har klinikken brug for (millisekunder, centimeter)?
- **Hvem er brugeren**: kravet siger "kunden". Analysen antager, at kunden er patienten og osteopaten styrer programmet. Det skal bekræftes.
- **Resultater**: skal de vises med det samme, gemmes, sammenlignes over tid eller eksporteres? Med eller uden patientnavn?
- **Hvor præcist skal "trykke" forstås**: skal hånden røre væggen fysisk, eller er det nok at pege tæt på?
- **Rummet**: hvor stor er væggen, hvor langt fra væggen står patienten, hvilken projektor og hvilket kamera har klinikken, og hvor i loftet kan kameraet sidde?
- **Hvad betyder "lavet om"**: skal Prism stadig kunne køre shows, eller bliver det et klinikprodukt? Analysen antager, at shows bliver.
- **Klinikken i Odense**: kunne ikke bekræftes ved søgning. Kontaktperson og adresse skal komme fra gruppen.

### Edge Cases

- **Hånden bliver på væggen**: må ikke give flere berøringer.
- **Patienten rammer ved siden af**: skal det tælle som forbier, og vises det næste mål så alligevel?
- **Patienten rører ikke**: skal målet blive stående, til osteopaten stopper (som kravet antyder), eller er der en tidsgrænse?
- **Osteopaten går gennem billedet** eller peger på væggen for at forklare: det kan give falske berøringer. Det kan løses med en pause-knap.
- **Projicerede mål og skift ses af kameraet**: når et nyt mål dukker op, ændrer billedet sig, og det kan ligne bevægelse.
- **Patientens krop skygger** for projektionen eller for kameraet, så hånden ikke kan ses.
- **Mål i hjørner og kanter**: kalibreringen er mindst præcis der, og målene kan ligge uden for det, kameraet ser.
- **Kameraet eller projektoren er blevet flyttet** siden sidste kalibrering: alle træf bliver forkerte, uden at nogen opdager det. Der bør være en hurtig kalibreringskontrol før hvert forløb.

### Technical Risks

- **Berøring eller svæv fra et kamera i loftet**: det er den største risiko. Med kameraet midt i loftet kan programmet ikke skelne berøring fra en hånd tæt på væggen. Det påvirker både træf og reaktionstid. Kameraplacering, dwell-tid eller ny hardware skal afprøves tidligt.
- **Forsinkelse i reaktionstid**: kameraet leverer 25-30 billeder i sekundet (33-40 ms mellem billeder), analysen sker hvert 40. ms, og projektoren har sin egen forsinkelse. Den målte reaktionstid kan være flere titusinder millisekunder forkert og variere. Det skal enten måles og trækkes fra eller oplyses tydeligt til klinikken.
- **Gitterets opløsning**: 64×48 celler på en væg på 3 meter er cirka 5 cm pr. celle. Det er måske for groft til at måle præcision og skal forfines omkring hånden.
- **Merge af kamerabranchen**: den ændrer `index.tsx`, `types.ts`, `warp.ts` og `package.json`, og main er gået videre siden. Det skal merges, før testen bygges ovenpå.
- **Kamera i Windows-appen**: kameraadgang i den pakkede Electron-app og Windows' privatlivsindstillinger skal afprøves på klinikkens computer.
- **Medicinsk brug**: hvis resultaterne bruges til at stille diagnoser eller vurdere behandling, kan programmet blive omfattet af reglerne for medicinsk udstyr. Det skal afklares med klinikken, hvad resultaterne bruges til, og programmet bør indtil videre beskrives som et træningsværktøj og ikke et diagnoseværktøj.
- **GDPR**: kamerabilleder af patienter og resultater knyttet til personer er følsomme. Det kræver en aftale med klinikken, før der gemmes noget med navn eller sendes data ud af computeren, fx via remote-funktionen.

### Acceptance Criteria Coverage

Kravet har ingen formelle acceptkriterier. Tabellen er **foreslåede** kriterier, udledt af kravet. De skal godkendes, helst sammen med klinikken, før REASONS-canvas laves.

| AC# | Description | Addressable? | Gaps/Notes |
|-----|-------------|--------------|------------|
| 1 | Når osteopaten starter en test, vises et mål på væggen | Yes | Projektion, flader og projektorvinduer findes. Kræver testtilstand og mål. |
| 2 | Når patienten rører målet, registreres et træf, og det næste mål vises | Partial | Kalibrering og hit-test findes på branchen. Berøring (ikke bare bevægelse) er ny og afhænger af kameraplacering. |
| 3 | Når patienten rører ved siden af målet, registreres en forbier med afstand til målet | Partial | Samme som AC 2. Kræver fin nok opløsning. |
| 4 | Reaktionstiden fra visning til berøring måles for hvert mål | Partial | Kan måles, men kamera- og projektorforsinkelse skal måles og håndteres. |
| 5 | Testen kører, til osteopaten stopper den, også når patienten træder ud af billedet | Yes | Direkte fra kravet. Ingen automatisk stop. |
| 6 | Når testen stoppes, vises en resultatoversigt (fx træfprocent og gennemsnitlig reaktionstid) | Yes | Ny, men ren logik. Hvad oversigten skal indeholde, skal bekræftes af klinikken. |
| 7 | En hånd, der bliver på væggen, giver kun én berøring | Yes | Kræver regel for, hvornår en berøring slutter. |
| 8 | Kamerabilleder gemmes ikke, og resultater forlader ikke computeren uden aftale | Yes | Gøres som en Safeguard. |
| 9 | Eksisterende shows åbner og kører som før | Yes | Testtilstand som tilføjelse med valgfrie felter. |
