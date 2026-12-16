# SPDD Analysis: Prism følger en person med kamera

> **Erstattet** af `GGQPA-XXX-202611301439-[Analysis]-wall-touch-coordination-test.md` (30. november 2026). Kravet er ændret til en koordinationstest med berøring på væggen. Denne fil bevares som historik.

## Original Business Requirement

Prism skal kunne følge en person med kamera

## Domain Concept Identification

Analysen er lavet mod `main` (commit `e51faef`, version 1.0.46). Branchen `origin/feature/camera-tracking` (6 commits, 12. november 2026, ikke merget) indeholder allerede en del af grundlaget. Den er medtaget som grænsekontekst og er markeret nedenfor.

### Existing Concepts (from codebase)

- **Surface (flade)**: en projiceret flade med fire hjørner i det fælles show-lærred (0..1), et indhold (visual, medie eller blank) og en tildelt projektor. Det er det, der kan flytte sig på projektionen, hvis et billede skal følge en person.
- **Fælles show-lærred og OutputScreen (projektor)**: alle flader ligger i ét fælles lærred, og hver projektor viser sit udsnit af det med kantblending. En position, der skal vises på projektionen, skal udtrykkes i dette lærred.
- **SoundItem (lyd) og RoomConfig (rum)**: lyde har en position i rummet set ovenfra (-1..1 på x/y, z er højde). Rummet har bredde og længde i meter, en lytterposition og højttalere. Lydmotoren kan allerede få en ny position for en lyd mens den spiller, og den beregner retning og afstand ud fra lytteren.
- **SoundPath og movement-klip**: en tegnet bevægelsessti, som et movement-klip på tidslinjen afspiller. Tidslinjen sætter lydens position løbende ud fra stien. Det er i dag den eneste måde, en position ændrer sig af sig selv på, og den vil konkurrere med en position fra kameraet.
- **Show/Project**: alt gemmes i et projekt i IndexedDB. Ældre projekter løftes op til ny struktur med upgrade-funktioner, når de åbnes. Nye felter tilføjes som valgfrie.
- **Synkronisering til projektorvinduer**: editoren sender tilstand og show-ur til projektorvinduerne over en BroadcastChannel. Projektorvinduerne er separate vinduer, så en position, der ændrer sig mange gange i sekundet, skal derud uden at sende hele tilstanden hver gang.
- **Live-input fra enheder (mikrofon)**: mikrofonen åbnes med browserens enhedsadgang og kan startes og stoppes. Det er det eneste live-input på main og mønstret for, hvordan en enhed tages i brug.
- **Show mode og ydelseskrav**: en bærbar skal kunne køre showet. Editorens forhåndsvisning kan slås fra, og tunge opdateringer er sat ned til få gange i sekundet uden for de visninger, der har brug for dem.

**Findes kun på `feature/camera-tracking` (ikke på main):**

- **CameraConfig (kamera)**: hvilket kamera, hvilken projektor det ser på, de fire hjørner af projektorbilledet i kamerabilledet (kalibrering), følsomhed og automatisk start. Gemmes som et valgfrit felt i projektet med en upgrade-funktion.
- **Bevægelsesgitter (MotionGrid/MotionSensor)**: kamerabilledet nedskaleres til 64×48 celler og sammenlignes med en langsomt opdateret baggrund. Resultatet er hvilke celler, der har bevægelse lige nu.
- **Kamera til lærred**: kalibreringen omregner et punkt i kamerabilledet til det fælles show-lærred, og en zonekort-funktion fortæller, hvilken flade kameraet ser i hver celle.
- **Bevægelsesmarkering**: flader med bevægelse foran sig bliver markeret i editoren. Branchen ændrer bevidst ikke selve showet endnu.
- **Testopsætning**: vitest til ren logik i `src/lib`.

### New Concepts Required

- **Fulgt person (tracking-mål)**: én position, der flytter sig over tid og repræsenterer personen. Den bygger på bevægelsesgitteret, men er noget andet: gitteret siger *hvor der er bevægelse*, målet siger *hvor personen er*. Målet har en tilstand: fundet, tabt eller ingen.
- **Følger-binding**: forbindelsen mellem målet og det, der skal følge det (en flade, en lyd eller lytteren), med de indstillinger, der hører til, fx hvor tæt og hvor hurtigt den følger.
- **Udglatning**: rå målinger springer. Målet skal glattes, så det, der følger, bevæger sig roligt, men uden mærkbar forsinkelse.
- **Rumkalibrering** (kun hvis lyd skal følge): omregning fra kamerabilledet til rummets gulvkoordinater set ovenfra. Den eksisterende kalibrering på branchen ender i projektionens lærred og ikke i rummet.
- **Live-positionsbesked**: en let besked til projektorvinduerne med målets position, adskilt fra den fulde tilstand.

### Key Business Rules

- **Kameraet er slået fra som standard**: et show bruger kun kameraet, når det er valgt, og eksisterende shows åbner uændret. Gælder CameraConfig og Project.
- **Gamle shows må ikke ændre sig**: shows gemt uden kamera eller følger-binding skal se ud og lyde præcis som før. Gælder Project og upgrade-funktionerne.
- **Følg kun inden for det kalibrerede område**: en person uden for det, kameraet er kalibreret til, giver ingen position. Det, der følger, må ikke hoppe til kanten. Gælder tracking-mål og kalibrering.
- **Hvad sker der, når personen forsvinder (implicit)**: kravet siger ikke, om det, der følger, skal blive stående, vende hjem eller forsvinde. Det skal afgøres. Gælder tracking-mål og følger-binding.
- **Hvilken person (implicit)**: kravet siger "en person". Med flere personer i billedet skal det afgøres, hvem der følges. Gælder tracking-mål.
- **Kameraet vinder ikke stille over tidslinjen (implicit)**: hvis en lyd både har et movement-klip og skal følge personen, skal det være klart, hvad der bestemmer positionen. Gælder SoundPath, movement-klip og følger-binding.
- **Kamerabilleder forlader ikke computeren (implicit)**: billeder af publikum behandles lokalt og gemmes ikke. Gælder kameraet.
- **Showet skal kunne køre på en bærbar**: tracking må ikke tage så meget CPU, at projektorerne falder under 60 FPS. Gælder bevægelsesgitter og tracking-mål.
- **Main skal altid virke**: hvert push til `main` bygger og udgiver en ny version, så halvfærdig tracking må ikke ende på main. Gælder udviklingsforløbet.

## Strategic Approach

### Solution Direction

- Byg videre på `feature/camera-tracking` i stedet for at starte forfra på main. Kamera, kalibrering, bevægelsesgitter, lagring og test findes allerede. Det, der mangler, er trinnet fra "bevægelse her og der" til "personen er her", og at noget i showet følger det.
- Dataflow: kamera → bevægelsesgitter (findes) → tracking-mål med udglatning (nyt) → omregning til lærred eller rum (findes for lærred) → følger-binding (nyt) → flade eller lyd opdateres i editoren → let positionsbesked til projektorvinduerne (nyt).
- Tracking kører i editorvinduet ligesom bevægelsessensoren på branchen, uden om React-tilstanden, og React får kun besked få gange i sekundet. Det følger mønstret fra ydelsesarbejdet på main.
- Ny lagret tilstand (følger-binding) kommer ind som valgfrie felter med upgrade-funktion, ligesom CameraConfig.

### Key Design Decisions

- **Hvad følger personen?**
  - *Billede (flade)*: kalibreringen på branchen ender allerede i show-lærredet, så positionen kan bruges direkte. Til gengæld skal en flytbar flade nå projektorvinduerne mange gange i sekundet, og det kræver en ny, let besked.
  - *Lyd*: lydmotoren kan allerede tage imod en ny position, men der findes ingen omregning fra kamera til rummets gulv. Det kræver en ekstra kalibrering og muligvis et kamera, der ser gulvet og ikke væggen.
  - *Lytteren*: samme problem som lyd. Desuden ændrer det hele lydbilledet og ikke kun én lyd.
  - **Anbefaling**: start med en flade, der følger personen, fordi den bygger på den kalibrering, der allerede findes. Hold tracking-målet uafhængigt af, hvad der følger, så lyd kan komme bagefter. Det er en beslutning, der skal tages med gruppen.
- **Hvordan findes personen?**
  - *Tyngdepunkt af bevægelse* i det eksisterende gitter: billigt og uden nye afhængigheder, men en person, der står stille, glider ind i baggrunden, og projiceret indhold, der skifter, kan ligne bevægelse.
  - *Kropsgenkendelse med en ML-model* (pose eller person-detektion): finder også en person, der står stille, og skelner person fra projiceret lys. Til gengæld kræver det en ny afhængighed og en model, der skal virke offline i Windows-appen, og det koster mere CPU/GPU på en bærbar.
  - **Anbefaling**: start med tyngdepunkt af bevægelse og en "hold sidste position"-regel. Lav målet, så detektoren kan skiftes ud med en model senere, hvis test i det rigtige lokale viser, at det er nødvendigt.
- **Hvordan slås det til?**
  - *Indstilling på fladen eller lyden* ("følg person"): enkelt og hurtigt at lave, men det kan ikke styres i tid.
  - *Ny type klip eller spor på tidslinjen*: passer til den måde, showet ellers styres på, og løser konflikten med movement-klip. Til gengæld kræver det mere arbejde med tidslinjen.
  - **Anbefaling**: start med en indstilling og lad den vige for et movement-klip, når de overlapper. Tidslinjestyring kan komme senere.
- **Hvor skal arbejdet ligge?**
  - **Anbefaling**: på en branch fra `feature/camera-tracking` (eller på den branch, efter aftale med dem, der har lavet den). Merges først til main, når det er testet med et rigtigt kamera.

### Alternatives Considered

- **Start forfra på main uden branchen**: forkastet, fordi kamera, kalibrering, lagring og test allerede er løst og testet på branchen. Det ville give to forskellige kameraløsninger.
- **Tracking i projektorvinduerne**: forkastet, fordi hvert vindue så skulle åbne kameraet og regne selv. Det giver dobbelt CPU-forbrug og risiko for, at vinduerne er uenige om, hvor personen er.
- **Fuld kropssporing (skelet, flere personer) fra start**: forkastet som første skridt, fordi kravet kun siger "en person". Ydelseskravet på en bærbar gør en stor model risikabel, før behovet er bevist.
- **Send hele tilstanden til projektorvinduerne ved hver ny position**: forkastet, fordi det er netop den slags unødvendige opdateringer, ydelsesarbejdet på main fjernede.

## Risk & Gap Analysis

### Requirement Ambiguities

- **Hvad skal følge personen**: et billede, en lyd, lytteren eller flere ting? Det er den vigtigste uafklarede beslutning, fordi den afgør kalibrering og kameraets placering.
- **Hvor står kameraet**: ser det på projektionen (som på branchen) eller ned på gulvet? Det afgør, om positionen kan bruges til lyd.
- **"En person"**: hvad skal der ske med flere personer: den største, den første, den nærmeste eller ingen?
- **Når personen forsvinder**: skal det, der følger, blive stående, glide hjem eller tone ud, og efter hvor lang tid?
- **Hvor tæt skal det følge**: præcis oven på personen eller med forskydning? Hvor meget forsinkelse er acceptabel?
- **Hvem bruger det**: en tekniker under et show eller en installation, der kører alene? Branchen tyder på det sidste ("installations run unattended").
- **Hvornår er det færdigt**: kravet har ingen Definition of Done og ingen acceptkriterier.

### Edge Cases

- **Person står stille**: med baggrundsmetoden forsvinder personen langsomt ind i baggrunden (branchens test bekræfter det), så det, der følger, kan tabe personen.
- **Projiceret indhold i kamerabilledet**: video og visuals, der skifter, ligner bevægelse for kameraet og kan trække målet væk fra personen.
- **Lysskift**: blackout, fades og stroboskoplignende visuals ændrer hele billedet på én gang.
- **Personen går ud over kanten** af det kalibrerede område eller ind i overlappet mellem to projektorer.
- **Kameraet mangler eller giver ikke adgang** ved showstart: branchen holder kameraet slukket. Det, der følger, skal stadig opføre sig fornuftigt.
- **Kameraet flyttes efter kalibrering**: positionen bliver forkert, uden at nogen opdager det.
- **Flere personer krydser hinanden**: målet kan hoppe fra én person til en anden.

### Technical Risks

- **Falsk bevægelse fra projektionen**: det er den største risiko for kvaliteten. Mulige veje er et IR-følsomt kamera og IR-lys, et kamera der ser gulvet i stedet for lærredet, at udelukke flader der viser video fra analysen, eller en ML-model. Det skal afprøves i det rigtige lokale.
- **Forsinkelse**: kameraet leverer 25-30 billeder i sekundet, analysen sker hvert 40. ms, og udglatning lægger mere til. Det, der følger, vil halte lidt efter. Det skal måles og vurderes.
- **CPU på bærbar**: gitteret er billigt, men flytning af flader og opdatering af projektorvinduerne må ikke bringe dem under 60 FPS. Det skal måles som i ydelsesnotatet.
- **Kameraadgang i Windows-appen**: Electron-koden har ingen egen håndtering af tilladelser (mikrofonen virker med standardopsætningen). Kamera i den pakkede app og Windows' privatlivsindstilling for kamera skal afprøves.
- **Merge af branchen**: `feature/camera-tracking` ændrer `index.tsx` (3.398 linjer), `types.ts`, `warp.ts` og `package.json` (vitest). Main er gået videre siden 12. november, så der kan komme konflikter.
- **Privatliv**: et kamera, der filmer publikum, kan kræve skiltning eller samtykke afhængigt af, hvor showet vises. Billederne skal blive på computeren.

### Acceptance Criteria Coverage

Kravet har ingen acceptkriterier. Tabellen nedenfor er **foreslåede** kriterier, udledt af kravet og kodebasen. De skal godkendes, før REASONS-canvas laves.

| AC# | Description | Addressable? | Gaps/Notes |
|-----|-------------|--------------|------------|
| 1 | Når kameraet er kalibreret, og én person går foran projektionen, følger en valgt flade personen | Yes | Bygger på kalibrering til lærred fra branchen. Kræver tracking-mål og let positionsbesked. |
| 2 | Når personen står stille, bliver det, der følger, hvor personen er | Partial | Baggrundsmetoden glemmer en person, der står stille. Kræver en hold-regel eller en anden detektor. |
| 3 | Når personen forlader området, gør det, der følger, det aftalte (bliver, går hjem eller toner ud) | Partial | Opførslen er ikke afgjort, se Requirement Ambiguities. |
| 4 | En valgt lyd følger personen rundt i rummet | Partial | Kræver kalibrering fra kamera til rummets gulv og muligvis en anden kameraplacering. Ikke dækket af branchen. |
| 5 | Shows gemt uden kamera åbner og opfører sig præcis som før | Yes | Samme mønster som CameraConfig: valgfrie felter og upgrade-funktion. |
| 6 | Projektorvinduer holder 60 FPS på den bærbare, mens personen følges | Partial | Retningen er sat (tracking i editoren, let besked). Det skal måles på den rigtige bærbar. |
| 7 | Uden kamera tilsluttet åbner showet normalt og siger, at kameraet mangler | Yes | Findes allerede på branchen for selve kameraet. Det, der følger, skal stå stille. |
