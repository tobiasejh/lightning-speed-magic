# SPDD Analysis: Lydtest – siddende kunde, afstand fra kroppen, svarlyd og mere præcis registrering

Analysen bygger videre på `GGQPA-XXX-202612092039-[Analysis]-squat-sound-test-customer-setup.md` og canvasset `GGQPA-XXX-202612092042-[Feat]-squat-sound-test-customer-setup.md` (opgave 12 og 13). Den er skrevet 10. december 2026 mod `feature/coordination-program` (øverst `0cde00e`), **efter** at ændringerne var lavet i en arbejdssession med Claude Code. Analysen dokumenterer derfor beslutningerne bag det, koden nu gør, så de kan synkroniseres ind i canvasset (opgave 14) og bruges i eksamensrapporten. 147 tests er grønne.

## Original Business Requirement

Ordret som givet i sessionen, i den rækkefølge ønskerne kom:

> Lav så der er en slider så man kan justere felterne ift hvor personen står inden man starter

(Afklaret med et spørgsmål: slideren skal styre **afstanden fra kroppen**: Left og Right længere ud eller tættere på, Up højere eller lavere. Felterne beholder deres størrelse.)

> Vi laver det om så personen sidder ned så vi kan få toppen med. Vi skal have firkanter med tracking bedre med så rækkeviden er bedre i forhold til at man sidder ned nu

> Når ens arm bliver registreret i lyd testen skal der komme en lyd som siger at man har ramt, så man ved at man kan tage armen ned igen

> Der er lidt problemer med at den ikke altid registrere når vi prøver at ramme midter feltet i "Sound direction" med left, middle og right tilstanden. Kan du forbedre trackingen så den registrere det bedre?

> Kan man få den til at registrer mere præcist ?
> Hvordan kan man sætte så det bliver mere præcist, du kan se på billedet at den mærkeblå registrering er lidt væk fra hvor lyset er på væggen

> sådan, det er svært at få den præcist til at prikkerne er der hvor den registerer på grund af kameraet...

**Fortolkning af roller:** "man" og "vi" er PO/behandleren (Annika og gruppen under afprøvning). "Personen" er kunden. "Felterne" og "firkanterne med tracking" i lydtesten er pegeområderne Left, Middle (Up) og Right, som kameraet holder øje med. "Prikkerne" i sidste ønske er felternes omrids i "What the camera sees" sammenholdt med lyset på væggen.

## Domain Concept Identification

### Existing Concepts (from codebase)

- **Lydtesten (Sound direction)**: et program i `ProgramRules`-tabellen (`src/lib/programs.ts`) med reglerne i `src/lib/sound-test.ts`. En lyd spilles fra en retning, kunden peger, kameraet afgør svaret, og der tælles rigtigt pr. retning.
- **Pegeområder (Area)**: tre rektangler i væggens cm omkring personfiguren (`src/lib/pointing.ts`), afledt af figurens bredde og højde med faste andele (`ARM_REACH_SHARE`, `SIDE_LOW_SHARE`, `SIDE_HIGH_SHARE`, `UP_REACH_SHARE`, `BODY_GAP_CM`). De oversættes til masker i kameraets 64 × 48 bevægelsesgitter.
- **Svarafgørelse (PointWatch / readPointFrame)**: for hvert kamerabillede regnes andelen af bevægelige celler i hvert område. Det område, der fører tydeligt i 200 ms, er svaret.
- **Personfiguren og placeringen (Placement)**: kundens højde og figurens bredde. Placeringen kan ændres, mens figuren er oppe (positioning), og pegeområderne bygges igen ved Start.
- **Indstillinger for en kørsel (RunSettings.sound)**: antal lyde og retninger (to eller tre). Findes kun i hukommelsen.
- **Signallyde (CueSounds)**: lyde dannet med oscillatorer: start, hit, miss, end og lydtestens støjstød fra en retning.
- **Kamerakalibrering**: fire hjørner i kamerabilledet, som PO trækker hen på projektorbilledets hjørner, mens projektoren viser et nummereret testmønster (`src/components/sensing/CameraCalibration.tsx`). Alle felter og områder placeres i kamerabilledet gennem denne afbildning (homografi).

### New Concepts Required

- **Afstand fra kroppen (gap)**: hvor langt pegeområderne ligger fra figuren. Den hidtidige faste afstand (5 cm) bliver et valg for PO. Områderne flytter sig og beholder deres størrelse.
- **Kropsstilling (stående/siddende)**: om kunden sidder på en stol på figuren. Siddende ligger hovedet og skuldrene lavere. Det flytter sideområderne ned og op-området ned til lige over det siddende hoved. Armenes rækkevidde ud til siden er den samme.
- **Kropshøjder**: hovedets top og sideområdernes nederste og øverste kant, afledt af højden og stillingen. Fælles grundlag for alle tre områder.
- **Svarlyd ("answered")**: en neutral bekræftelse på, at kameraet har set armen. Den er ens for rigtigt og forkert.
- **Udglattet bevægelse (evidence)**: hvert områdes bevægelse vægtet over en kort periode i stedet for billede for billede.
- **Præcisionsværktøjer i kalibreringen**: forstørrelsesglas, håndtag med sigtekorn og finjustering med piletasterne.

### Key Business Rules

- **Lydtesten må ikke afsløre svaret**: svarlyden er den samme for rigtigt og forkert, og den lyder ens fra begge højttalere. Ellers ville den give kunden information og selv være en lyd fra en retning (Safeguard 1 i canvasset).
- **Svarlyden spilles kun ved det første svar på en lyd**, ligesom kun det første svar tæller (L2). En arm, der bliver ved med at bevæge sig, giver ikke flere bekræftelser.
- **Felterne følger kunden, ikke væggen**: afstand og stilling ændrer områderne i forhold til figuren. De kan ændres, mens kunden er på plads før Start, og låses under kørslen, så alle lyde i en kørsel bedømmes ens.
- **Områderne beholder deres størrelse**, når afstanden ændres. Ellers ville en større afstand gøre armen til en mindre andel af området og svar sværere at give.
- **Start blokeres med en forståelig grund**, når et område ikke længere kan ligge på vægområdet. Ved større afstand end standard foreslås at rykke felterne tættere på.
- **Siddende er standard**, fordi klinikken har valgt, at kunden sidder ("Vi laver det om så personen sidder ned").
- **Implicit**: stolens højde og den siddende hovedhøjde er gennemsnitsværdier (45 cm sæde, 0,52 × højden over sædet). De skal bekræftes med klinikkens stol.
- **Implicit**: registreringen er aldrig mere præcis end kalibreringen. En skæv kalibrering flytter alle områder og felter ens.

## Strategic Approach

### Solution Direction

- Al logik bliver i de rene moduler i `src/lib` (`pointing.ts`, `sound-test.ts`, `coordination.ts`, `coordination-sounds.ts`) med vitest-tests, som Norm 3 kræver. Hook og skærm sender kun indstillingerne videre.
- Afstand og stilling samles i lydtestens indstillinger og gives som én "pose" til områdeberegningen, til maskerne og til valideringen. Så kan de tre aldrig være uenige.
- Svarlyden er en ny hændelse fra reglerne. Hooket spiller allerede hændelser som lyde, så der skal ikke ændres noget i hooket.
- Registreringen forbedres i to lag: geometri (op-området skal passe til armens rækkevidde) og tid (udglatning af bevægelsen pr. område). Tærsklerne for andel, føring og hold er uændrede.
- Kalibreringen forbedres i brugerfladen, ikke i matematikken. Fire hjørner og en homografi bevares, men PO får værktøjer til at placere hjørnerne præcist.

### Key Design Decisions

- **Afstand som én slider for alle tre områder** frem for en slider pr. område: enklere at betjene under afprøvningen, og kunden rækker lige langt til alle sider. Til gengæld kan Up ikke justeres for sig. → Én slider (afklaret med kravstilleren).
- **Områdets størrelse fast, når afstanden ændres** frem for at strække området ud til kanten: en arm er lige tyk uanset afstand, så andelen af bevægelige celler skal være sammenlignelig. → Fast størrelse.
- **Afstand og stilling i RunSettings (hukommelsen)** frem for i showet: de afhænger af kunden og dagens opstilling, ligesom de andre indstillinger på Settings-fanen. Ulempen er, at de nulstilles ved genindlæsning. → I hukommelsen. Siddende er standard.
- **Siddende kropshøjder afledt af højden** frem for en separat indtastning af siddehøjde: hurtigere for PO, men mindre præcist for meget lange eller korte overkroppe. Afstands-slideren kan delvis kompensere. → Afledt, med konstanterne øverst i modulet.
- **Personfiguren og den grønne boks forbliver i stående højde**: de bruges kun til "er kunden på plads", og den registrering virker også, når kunden sidder. At tegne en siddende figur er udskudt. → Uændret.
- **Neutral svarlyd frem for ingen lyd**: den tidligere regel "ingen lyd ved rigtigt/forkert" blev skrevet for ikke at afsløre svaret. En neutral, ens lyd bevarer det formål og giver kunden besked om at tage armen ned. Den er en ren tone (ikke støj) og ligger midt i stereobilledet, så den ikke forveksles med en retning. → Ny lyd, to korte stigende toner.
- **Op-området tilpasset armen (0,3 × højden over hovedet i stedet for 0,45)**: en løftet arm når ca. 0,26 × højden over hovedet, både stående og siddende. Det høje område var mest tom væg, så armen sjældent nåede andelen på 12 %. → 0,3.
- **Udglatning over ca. 120 ms** frem for at sænke tærsklerne: lavere tærskler ville give flere falske svar fra kroppens bevægelse. Udglatning fjerner kun de korte udsving, hvor skulderen et øjeblik fører i sideområdet, mens armen løftes. → Udglatning, tærskler uændrede.
- **Præcis manuel kalibrering frem for automatisk eller flere punkter**: forstørrelsesglas og piletaster løser den konkrete fejl (store håndtag dækkede hjørnet) med lille risiko. → Manuel, se Risici om linseforvrængning.

### Alternatives Considered

- **Separate sliders for side og op**: afvist for nu. Kravstilleren valgte "afstand fra kroppen" som én indstilling.
- **En "lavere"-slider (højde på sidefelterne)**: tilbudt som alternativ, ikke valgt. Den siddende stilling dækker behovet.
- **Bruge den eksisterende "hit"-lyd som svarlyd**: afvist, fordi "hit" i koordinationsprogrammet betyder ramt. En egen hændelse holder betydningerne adskilt.
- **Normalisere hvert områdes andel efter forventet armdækning**: overvejet til midterfeltet. Afvist, fordi tilpasningen af op-området gav samme effekt med mindre kompleksitet.
- **Automatisk justering ud fra feltets eget lys** (kameraet ser lyset, når et felt vises, og kunne rette forskydningen): afvist for nu. Det er skrøbeligt, når en person bevæger sig foran væggen, og gitteret er groft (ca. 5 cm pr. celle).
- **Kalibrering med flere punkter (fx 3 × 3) for at rette linseforvrængning**: udskudt. Det kræver en ny afbildning i stedet for homografien og et nyt testmønster.

## Risk & Gap Analysis

### Requirement Ambiguities

- **"Rækkeviden er bedre"**: tolket som, at områderne skal ligge der, hvor en siddende arm faktisk når. Om sideområderne også skal være bredere for siddende kunder, er ikke afklaret.
- **Stolens højde**: 45 cm er antaget. Klinikkens stol kan være anderledes. Afstands-slideren rykker kun områderne vandret for siderne, ikke lodret.
- **"En lyd som siger at man har ramt"**: tolket som en neutral bekræftelse, ikke "rigtigt". Hvis klinikken ønsker feedback om rigtigt/forkert, strider det mod testens formål og skal besluttes af PO.
- **"Mere præcist"**: tolket som kalibreringen, fordi skærmbilledet viste en ens forskydning mellem omrids og lys. Kravstilleren bekræftede bagefter, at det stadig er svært "på grund af kameraet".

### Edge Cases

- **Afstand så stor, at sideområderne falder uden for vægområdet**: Start blokeres med "Bring the fields closer to the body". Ved en smal væg kan selv standardafstanden være for meget.
- **Afstanden ændres under positioning**: områderne i "What the camera sees" følger med med det samme, og maskerne bygges igen ved Start, så kørslen bruger den sidste værdi.
- **Kunden sidder, men "Customer sits" er slået fra**: områderne ligger for højt, og svar bliver sjældne. Der er ingen automatisk kontrol af stillingen.
- **Armen holdes oppe efter svaret**: svarlyden spilles én gang. Armen kan stadig ses som bevægelse, når næste lyd kommer (kendt fra review 13.8). Svarlyden gør det mere sandsynligt, at armen tages ned i tide.
- **Svarlyd og næste lyd tæt på hinanden**: pausen efter svar (1,5 s) adskiller dem. Svarlyden varer ca. 0,25 s.
- **PO trykker selv svaret**: svarlyden spilles også, så kunden får samme besked.
- **Lav væg og siddende kunde**: op-området får plads, hvor det før manglede. Valideringen giver derfor færre fejl med siddende som standard.

### Technical Risks

- **Linseforvrængning**: en kalibrering med fire hjørner afbilder lige linjer til lige linjer. Vidvinkelkameraer bøjer billedet, så felter midt i billedet kan ligge et par centimeter forkert, selv med perfekte hjørner. Kravstilleren oplever det stadig. Mulige retninger: stille kameraet længere væk med mindre vinkel, eller en kalibrering med flere punkter.
- **Udglatning gør svaret lidt langsommere** (ca. 50-100 ms ekstra, før andelen når tærsklen). Det er uden betydning, fordi testen ikke måler reaktionstid.
- **Faste andele for kroppen** passer til gennemsnitlige proportioner. Ved meget lange eller korte kunder kan områderne ligge skævt. Afstands-slideren og kundens højde er de eneste justeringer.
- **Svarlyden i hjernerystelsesforløb**: kunder kan være lydfølsomme. Lyden bruger samme lave lydstyrke som de andre signaler (`VOLUME`, review 13.2).
- **Forstørrelsesglasset bruger en ekstra afspilning af kamerastrømmen**: kun mens kalibreringen er åben, uden betydning for kørslen.

### Acceptance Criteria Coverage

Kravene blev givet som ønsker, ikke som nummererede AC. Hvert ønske behandles som et kriterium.

| AC# | Description | Addressable? | Gaps/Notes |
|-----|-------------|--------------|------------|
| 1 | Slider, der justerer felterne i forhold til, hvor personen står, før start | Yes | "Distance from the body", 0-80 cm, på Settings og Run. Kan ændres under positioning, låst under kørslen. |
| 2 | Personen sidder, og felterne passer til en siddende person | Yes | "Customer sits", standard til. Stolens højde (45 cm) er antaget og skal bekræftes. Figuren tegnes stadig stående. |
| 3 | En lyd, når armen registreres, så kunden ved, at armen kan tages ned | Yes | Neutral svarlyd, ens for rigtigt og forkert. Canvas-reglen "ingen lyd ved rigtigt/forkert" præciseres. |
| 4 | Midterfeltet registreres bedre i tilstanden med tre retninger | Yes | Op-området tilpasset armen og udglattet bevægelse. Skal bekræftes ved afprøvning i lokalet (opgave 9). |
| 5 | Mere præcis registrering, så omridset ligger der, hvor lyset er | Partial | Kalibreringen kan nu placeres præcist. Linseforvrængning kan ikke rettes med fire hjørner, og kravstilleren oplever det stadig som svært. |
