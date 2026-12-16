# SPDD Analysis: Squat-program, lydtest og hurtig opsætning pr. kunde

Analysen bygger videre på `GGQPA-XXX-202612011220-[Analysis]-wall-coordination-program.md` og canvasset `GGQPA-XXX-202612011257-[Feat]-wall-coordination-program.md`. Canvasset blev synkroniseret med koden 9. december 2026 (opgave 17), før analysen blev lavet, så den bygger på det, koden faktisk gør.

Analysen er lavet mod `feature/coordination-program` (øverst `968d3b2`, 88 tests grønne). `main` er version 1.0.47 og har ikke koordineringsprogrammet endnu.

## Original Business Requirement

Ordret som givet:

> Der er nogle ekstra "spil" som skal laves og gøres klar så Annika (PO) bare kan starte. Nu har vi et program og vi vil gerne have flere.
> Der kommer også nogle tilføjelser til det der er.
> Igen følg Spdd og rapporter, så vi kan bruge det til eksamen.
>
> Opgave 1: Squat-program (funktionstest)
>
> Nyt program, hvor det blå felt vises nede ved fødderne
> Personen skal gå ned i squat og ramme feltet med hænderne
> Formålet er at teste funktionalitet/bevægelse, ikke reaktionstid
>
> Opgave 2: Lydtest (hjernerystelse)
>
> Nyt program, hvor der afspilles en lyd, og personen skal pege på, hvor lyden kommer fra
> Dual task-variant: der vises samtidig et tal på væggen, som personen skal sige højt, mens de peger mod lyden
>
> Opgave 3: Hurtig opsætning pr. kunde
>
> Det skal være nemt og hurtigt at indstille kundens højde og lignende inden en test
> Behandleren skal selv kunne justere, hvor felterne må placeres

**Fortolkning af roller:** Annika er PO og den, der betjener programmet på klinikken, som "PO" i de tidligere analyser. "Behandleren" i opgave 3 er den samme rolle. "Kunden" er den, der gennemfører testen. "Det blå felt" forstås som feltet til hænder, som i dag er cyan (`#22d3ee`) på væggen.

**Arbejdsgang:** kravstilleren bad om, at opgaverne udføres ("Udfør det her"). Analysen stopper derfor ikke for gennemgang, som den gjorde 1. december. De anbefalede valg nedenfor bruges i canvasset og er markeret som valg, Annika skal bekræfte.

## Domain Concept Identification

### Existing Concepts (from codebase)

- **Koordineringsprogrammet (kørsel)**: en tilstandsmaskine i `src/lib/coordination.ts` med faserne *positioning* (personfiguren viser, hvor kunden skal stå), *running* og *finished*. Rene funktioner, hvor tid og tilfældighed gives som argumenter. Det er det første og eneste "spil" i dag.
- **Felt**: én cirkel ad gangen med lem (hånd/fod), side, position i cm og radius efter sværhedsgrad. Afgøres som ramt eller ikke ramt.
- **Registrering via kameraet**: bevægelsesgitteret (64 × 48) og en maske pr. felt. Et nyt felt tæller først, når dets eget lys er faldet til ro (armering). Ramt kræver mindst 2 bevægelige celler i masken.
- **Personfiguren**: en figur i cm på væggen, som viser, hvor kunden skal stå. Kameraet melder, når kunden står på den. Bredde og højde gemmes i showet (`CoordinationSetup.personWidthCm/personHeightCm`).
- **Opsætning (CoordinationSetup)**: vægområdet (en flade) og dets mål i cm, gemt i showet. Indeholder intet om kunden.
- **Indstillinger for en kørsel (RunSettings)**: lemmer, sværhedsgrad, hastighed, dual task, samlet tid og afstand til siden. De findes kun i hukommelsen.
- **Hånd- og fodbånd**: faste konstanter (`HAND_BAND_CM` 120-170 cm, `FOOT_BAND_CM` 10-35 cm), som klinikken skulle bekræfte. Behandleren kan ikke ændre dem i dag.
- **Dual task-tal**: et tal 1-9 øverst på væggen, nyt for hvert felt.
- **Signallyde (CueSounds)**: fire lyde dannet med oscillatorer i sin egen `AudioContext` på standardudgangen, uden om showets rumlyd.
- **Rumlyden (SpatialEngine) og højttalere**: ambisonisk lyd til et lydkort med højttalere på positioner i rummet (`RoomConfig.speakers`). Den er bygget til shows.
- **Projektorramme (CoordinationFrame)**: det, projektorvinduet tegner over showet: midtermærke (figur eller tal) og felt. Sendes over den lokale `BroadcastChannel`.
- **PO's skærm (CoordinationScreen)**: fanebladene Setup, Settings og Run med en tegning af væggen i målestok og kamerabilledet med felterne.
- **"New coordination show"**: laver et færdigt show med vægflade og opsætning og beholder kamerakalibreringen.

### New Concepts Required

- **Program**: hvilket spil der køres: koordination (det eksisterende), squat eller lydtest. Alle bruger den samme opsætning, personfigur, projektorramme og PO-skærm, men har hver sine regler.
- **Squat-felt**: et felt til hænderne nede ved fødderne. Det har ingen tidsgrænse, fordi testen ikke måler reaktionstid.
- **Squat-gentagelse**: én squat fra feltet vises, til det rammes eller springes over. Kørslen består af et fast antal gentagelser med en pause imellem, så kunden kan rejse sig.
- **Lydsignal (lydtest)**: en kort lyd, der afspilles fra en retning (venstre, midt eller højre).
- **Svar (lydtest)**: den retning, kunden peger mod, sammenholdt med lydens retning. Rigtigt eller forkert, og optalt pr. retning.
- **Kundeprofil**: kundens højde og behandlerens justeringer af, hvor felterne må komme, for den aktuelle kunde. Findes kun i hukommelsen og nulstilles ved "New customer".
- **Placeringsbånd**: de højder og afstande fra midten, hvor felter må komme. Afledt af kundens højde og justerbar af behandleren.

### Key Business Rules

- **Intet om kunden gemmes** (fra de tidligere analyser): kundens højde er en oplysning om kunden og gemmes ikke i showet, i `localStorage` eller i logs. Den nulstilles ved "New customer", når et andet show åbnes, og når programmet lukkes. Gælder kundeprofil og placeringsbånd.
- **Opsætning er ikke kundedata**: vægområde, mål, kamerakalibrering og en standardperson må gemmes i showet. Gælder CoordinationSetup.
- **Squat måler ikke reaktionstid**: et squat-felt bliver stående, til det rammes. Resultatet er antal nåede gentagelser, ikke tider. Gælder squat-felt og -gentagelse.
- **Et felt afgøres én gang** (fra koordinationsprogrammet): også ved squat. En hånd, der bliver på feltet, giver ét point.
- **Lydtesten kræver ikke kameraet**: svaret er en retning, som kameraet ikke kan se (se Technical Risks). Gælder lydsignal og svar.
- **Ét lydsignal ad gangen**: næste lyd kommer først, når svaret på den forrige er registreret. Gælder lydsignal og svar.
- **Retningen er tilfældig men ikke forudsigelig** (implicit): den samme retning må ikke komme mange gange i træk, ellers kan kunden gætte. Gælder lydsignal.
- **Dual task er det samme i alle programmer** (implicit): et tal øverst på væggen, som kunden siger højt. PO noterer selv, om det blev sagt rigtigt (kravstillerens svar 1. december).
- **Ingen data forlader computeren** (fra de tidligere analyser): lyde dannes i programmet, ingen filer hentes, og remote skal være afbrudt.
- **Shows virker som før**: de nye programmer ændrer ikke showets flader, tidslinje eller rumlyd. Gamle shows åbner uændret.

## Strategic Approach

### Solution Direction

- Arbejdet sker på `feature/coordination-program` oven på det eksisterende program. `main` ændres ikke.
- **Ét fælles skelet med udskiftelige regler**: forløbet er det samme i alle tre programmer (opsætning → figur → start → et antal opgaver → resultat), men reglerne for, hvad en opgave er, hvornår den er afgjort, og hvordan resultatet læses, er forskellige. Hvert program får derfor sine egne regler i sin egen fil, og et lille fælles lag vælger reglerne ud fra programmet. Det er Larmans GRASP-princip **Polymorphism** (kap. 25.1): når adfærd varierer med typen, gives ansvaret til den type, adfærden varierer med, i stedet for if/switch mange steder. Det fælles lag er et **stabilt interface omkring et punkt med forudsigelig variation** (Protected Variations, Larman kap. 25.4): flere programmer er allerede på vej ("vi vil gerne have flere").
- **Dataflow (squat)**: PO's indstillinger og kundeprofil → figur → start → squat-felt ved fødderne i projektorvinduet → kameraets gitter → ramt eller "spring over" → pause → næste gentagelse → resultat.
- **Dataflow (lydtest)**: PO's indstillinger → figur → start → lydsignal fra en tilfældig retning (og et tal på væggen ved dual task) → PO registrerer den retning, kunden peger mod → rigtigt/forkert optælles → pause → næste lyd → resultat pr. retning.
- **Dataflow (kundeprofil)**: kundens højde → figurens højde, håndbåndet og standardplaceringerne → behandleren justerer båndene → kørslen bruger dem. Tegningen af væggen og kamerabilledet viser ændringen med det samme.
- **Ren logik adskilt fra kamera, lyd og skærm**: som i dag. Reglerne for squat og lydtest og omregningen fra højde til bånd laves som rene funktioner med vitest.

### Key Design Decisions

- **Hvordan bygges flere programmer?**
  - *Udvide den eksisterende tilstandsmaskine med if/switch på programmet i hver funktion*: hurtigt, men hver ny funktion og hvert nyt program skal røre alle steder. Strider mod Polymorphism.
  - *Separate kopier af hook, skærm og projektorlogik pr. program*: uafhængigt, men kamera, figur, projektor og lyd skal kopieres tre gange.
  - *Fælles skelet (tilstand, figur, ramme, hook, skærm) og regler pr. program i egne moduler, valgt gennem én tabel*: ét sted at tilføje et nyt program.
  - **Anbefaling**: fælles skelet og regler pr. program.
- **Hvor ligger squat-feltet "nede ved fødderne"?**
  - *Mellem fødderne*: præcis "ved fødderne", men kroppen og benene er i feltet under hele squatten. Kameraet ser bevægelse foran feltet (se Technical Risks), så knæ og lår kan give ramt, før hænderne når ned.
  - *Lige ved siden af fødderne, skiftevis venstre og højre*: kroppen dækker mindre af feltet, og testen får både højre og venstre side med.
  - **Anbefaling**: én indstilling, "afstand fra midten", hvor 0 cm er mellem fødderne. Standard er ved siden af fødderne, skiftevis venstre og højre. Behandleren kan ændre det.
- **Hvornår slutter en squat-gentagelse, når der ikke er en tidsgrænse?**
  - *Feltet bliver, til det rammes*: kunden kan ikke fejle på tid, men en kunde, der ikke kan nå ned, eller et kamera, der ikke ser det, låser kørslen.
  - *En lang tidsgrænse*: kørslen går videre, men det bliver alligevel en tidsgrænse.
  - *PO kan springe en gentagelse over*: gentagelsen tæller som ikke nået, og kørslen går videre.
  - **Anbefaling**: feltet bliver, til det rammes, og PO har en knap til at springe over.
- **Hvordan slutter en squat-kørsel?** Med et fast antal gentagelser, som PO vælger, i stedet for en samlet tid, fordi tid ikke er det, der testes. Resultatet er "nået x af y".
- **Hvordan afspilles lyden fra en retning?**
  - *Stereo i programmets egen lyd (venstre, midt, højre)*: virker med to højttalere eller hovedtelefoner på computerens standardudgang og rører ikke rumlyden. "Midt" er en fantomkilde mellem højttalerne og er sværere at placere.
  - *Gennem rumlyden til klinikkens højttalere*: kan give flere retninger (også bagfra), men kræver et flerkanalslydkort og en opsat rumlyd, blander show og test og ændrer et modul, som shows afhænger af.
  - **Anbefaling**: stereo i programmets egen lyd. Behandleren vælger "venstre og højre" eller "venstre, midt og højre". Flere retninger kan komme senere bag det samme interface.
- **Hvordan registreres, hvor kunden peger?**
  - *Kameraet*: kameraet i loftet ser væggen bagfra over kunden. Det kan ikke se en arm, der peger ud i rummet mod en højttaler, og kan slet ikke se, hvilken retning den peger.
  - *Kunden rører et felt på væggen i lydens side*: kameraet kan registrere det, men så er det ikke længere "at pege", og testen bliver en anden.
  - *PO registrerer retningen med tre knapper (eller piletasterne)*: PO ser, hvor kunden peger, og trykker. Programmet afgør selv, om det er rigtigt, og tæller op pr. retning.
  - **Anbefaling**: PO registrerer retningen. Det afviger fra 1. december, hvor kravstilleren fravalgte, at PO markerer svar for dual task-tal. Her er retningen selve testen, og uden den er der intet resultat. Skal bekræftes.
- **Hvilken lyd?** En kort, bredbåndet lyd (fx tre korte "bank" af støj) er lettere at retningsbestemme end en ren tone. Den dannes i programmet, så der er ingen filer og ingen licens.
- **Feedback ved rigtigt og forkert i lydtesten?** En lyd for rigtigt/forkert ville være en ny lyd fra en retning og kan forstyrre testen. **Anbefaling**: ingen lyd ved svar. Kun lyd ved start og slut.
- **Hvor gemmes kundens højde, og hvad følger den?**
  - *I showet (som personfiguren i dag)*: hurtigt for den næste kunde med samme højde, men det er en oplysning om kunden og strider mod "intet gemmes".
  - *Kun i hukommelsen, nulstillet ved "New customer"*: følger reglen. Behandleren skal indtaste højden for hver kunde.
  - **Anbefaling**: kun i hukommelsen. Showets personfigur bliver "standardperson" (bruges, når der ikke er indtastet en højde). Højden styrer figurens højde (bredden skaleres med) og håndbåndet. Fodbåndet og squat-feltet ligger ved gulvet og følger ikke højden.
- **Hvordan justerer behandleren, hvor felterne må komme?**
  - *Træk felter eller bånd direkte på tegningen af væggen*: intuitivt, men nyt og svært at gøre præcist og tilgængeligt.
  - *Sliders med to håndtag (fra-til i cm) som den eksisterende "afstand til siden"*: genbruger det, der findes, og tegningen viser resultatet med det samme.
  - **Anbefaling**: sliders med to håndtag for hånd- og fodhøjde og en "nulstil til kundens højde"-knap. Squat har slidere for feltets højde og afstand fra midten.
- **Hvordan bliver det "nemt og hurtigt"?** Et lille kundepanel øverst på PO's skærm (højde, valg af program, "New customer"), som er synligt i alle faneblade. Skærmen åbner på Run, når alt er klar, så Annika kan trykke "Show where to stand" med det samme.

### Alternatives Considered

- **Squat med tidsgrænse og reaktionstid**: forkastet af kravet ("ikke reaktionstid").
- **Lydtest gennem rumlyden med fire eller flere højttalere**: udskudt. Kræver et flerkanalslydkort på klinikken og ændringer i et modul, shows afhænger af.
- **Automatisk registrering af, hvor kunden peger, med en kropsmodel i kamerabilledet**: forkastet i denne omgang. Kameraet hænger det forkerte sted til at se en arm, der peger ud i rummet, og en model skal ligge lokalt (intet netværk).
- **Gemme kundeprofiler med navn til næste besøg**: forkastet af reglen om, at intet om kunden gemmes.
- **Tre separate menupunkter i værktøjslinjen (et pr. program)**: forkastet. Programmerne deler opsætning, figur, kamera og resultatvisning, og Annika skal kun ét sted hen.

## Risk & Gap Analysis

### Requirement Ambiguities

- **"Det blå felt"**: i dag er hånd-felter cyan og fod-felter orange. Analysen går ud fra, at "det blå" er hånd-feltet. Er det en anden, mørkere blå, er det en farve i én konstant.
- **"Nede ved fødderne"**: mellem fødderne eller ved siden af? Hvor højt (feltets midte i cm over gulvet)? Analysen foreslår ved siden af og 20 cm over gulvet som standard, justerbart.
- **Antal squats og pause**: kravet nævner ingen. Foreslået: 10 gentagelser (1-30) og 3 sekunder til at rejse sig (1-10 s).
- **Hvordan måles "funktionalitet"?** Kun nået/ikke nået pr. gentagelse, eller også hvor dybt kunden kom (fx flere felter i forskellige højder)? Analysen foreslår nået/ikke nået med en højde, behandleren vælger. Dybde kan testes ved at sænke feltet.
- **Lydtest: hvor mange retninger og hvilke højttalere?** Kravet siger "hvor lyden kommer fra". Klinikkens højttalere kendes ikke. Foreslået: to højttalere til venstre og højre for kunden, eller hovedtelefoner.
- **Lydtest: hvem registrerer svaret?** Se Key Design Decisions. Kravet siger ikke, hvordan resultatet opgøres.
- **Lydtest: antal lyde og tempo**: foreslået 10 lyde (3-30), og næste lyd 1,5 s efter PO's svar.
- **Dual task i lydtesten**: nyt tal ved hver lyd (som ved hvert felt i koordinationsprogrammet)?
- **"Kundens højde og lignende"**: hvad er "lignende"? Analysen tager højde, og hvor hånd- og fodfelter må komme. Armlængde, side (venstre/højre-dominans) eller skånehensyn kan være "lignende" og er ikke med.
- **Skal placeringen gemmes som klinikkens standard?** Behandlerens justeringer gælder den aktuelle kunde. Skal en justering også kunne gemmes som ny standard for klinikken (det er ikke kundedata)?

### Edge Cases

- **Squat-feltet dukker op, mens kunden står ved det**: feltets eget lys venter armeringen ud. Står kunden helt stille, armeres feltet efter højst 900 ms. Små bevægelser i benene derefter kan give ramt.
- **Kunden kan ikke nå ned**: feltet bliver stående. PO springer over, og det tæller som ikke nået.
- **Squat-feltet er lavere end vægområdet**: vægområdet når ikke ned til feltets højde. Start skal blokeres med en forklaring.
- **Lyd mens rumlyden spiller et show**: showet sættes på pause ved start (som i dag), så lyden ikke blandes.
- **Hovedtelefoner eller højttalere byttet om**: venstre lyd kommer fra højre. Behandleren skal kunne afprøve hver retning, før kunden kommer.
- **PO trykker forkert retning**: svaret er registreret. En fortrydelse er ikke med i første version. PO kan notere det.
- **PO trykker, før der er spillet en lyd, eller to gange**: kun det første svar på en spillet lyd tæller.
- **Kundens højde ændres under en kørsel**: låst under kørslen, men tilladt mens figuren er oppe (som figurens størrelse i dag).
- **Behandleren lægger båndene uden for vægområdet**: som i dag blokeres Start, og grunden vises.
- **Meget lav eller høj kunde**: håndbåndet kan komme over vægområdets top eller ned i fodbåndet. Grænserne begrænses til vægområdet, og Start blokeres, hvis der ikke er plads.
- **Kameraet slukker under en squat-kørsel**: stoppes som i dag. Under lydtesten betyder kameraet ikke noget.

### Technical Risks

- **Squat: kroppen udløser feltet**: kameraet ser bevægelse på sigtelinjen, ikke hænder. Feltet ligger netop der, hvor ben og krop bevæger sig i en squat. Det er den største risiko for opgave 1. Afbødes med feltet ved siden af fødderne og en knap til at springe over, og afgøres ved afprøvning i lokalet.
- **Lydtest: retningshøring med to højttalere**: venstre og højre er lette at skelne. "Midt" mellem to højttalere er en fantomkilde og kan opleves forskelligt, især hvis kunden ikke står midt imellem. Personfiguren hjælper kunden til at stå i midten.
- **Lydtest: lydstyrke**: en kunde med hjernerystelse kan være lydfølsom. Lyden skal være kort og ikke for høj. Volumen styres i Windows. Klinikken skal sige, om programmet skal have sin egen lydstyrke.
- **Medicinsk udstyr**: lydtesten hedder "hjernerystelse". Bruges resultatet til at vurdere en hjernerystelse, er programmet tættere på at være medicinsk udstyr end en træningsøvelse (fra de tidligere analyser). Programmet bør beskrives som et værktøj til øvelser og observation, ikke til diagnose. Klinikken skal tage stilling.
- **Ændring af en kollegas design**: personfigurens højde blev 9. december gemt i showet. At lade kundens højde styre figuren ændrer den betydning. Det skal aftales med Tobias.
- **Kompleksitet i PO's skærm**: tre programmer i én skærm kan blive uoverskueligt. Afbødes med et programvalg øverst og indstillinger, der kun vises for det valgte program.
- **`index.tsx` vokser**: som i den tidligere analyse. De nye programmer skal ikke ændre `index.tsx` ud over ledningsføringen.

### Acceptance Criteria Coverage

Kravet har ingen acceptkriterier. Analysen foreslår disse ud fra opgaveteksten. De bruges i canvasset og skal bekræftes:

| AC# | Description (foreslået) | Addressable? | Gaps/Notes |
|-----|-------------|--------------|------------|
| S1 | Når squat-programmet kører, vises ét blåt felt ved fødderne, i den højde og afstand fra midten, behandleren har valgt. | Yes | Afhænger af, at vægområdet når ned til feltet. |
| S2 | Et squat-felt har ingen tidsgrænse. Det bliver stående, til kameraet registrerer ramt, eller PO springer over. | Yes | Kroppen kan udløse ramt (Technical Risks). |
| S3 | Efter ramt eller spring over kommer næste felt efter pausen. Efter det valgte antal gentagelser spilles slutlyden, og resultatet vises som "Squats reached x/y". | Yes | Ren logik. |
| S4 | Resultatet indeholder ingen tider. | Yes | |
| L1 | Når lydtesten kører, spilles én lyd ad gangen fra en tilfældig retning blandt de valgte. Samme retning kommer højst to gange i træk. | Yes | Stereo: venstre, midt, højre. |
| L2 | PO registrerer den retning, kunden peger mod. Programmet tæller rigtigt eller forkert. Næste lyd kommer først efter svaret. | Partial | Afhænger af bekræftelse af, at PO registrerer. |
| L3 | Med dual task vises et nyt tal øverst på væggen ved hver lyd. | Yes | Genbruger koordinationsprogrammets tal. |
| L4 | Resultatet vises som rigtige/spillede i alt og pr. retning, fx "Right 8/10 (Left 4/5 · Right 4/5)". | Yes | |
| L5 | Lydtesten kan startes uden kamera og uden kalibrering. | Yes | |
| K1 | Behandleren kan indtaste kundens højde før en test. Figuren på væggen og hånd-felterne følger højden. | Yes | |
| K2 | Behandleren kan justere, hvor hånd- og fodfelter må komme (højde fra-til) og hvor squat-feltet kommer. Tegningen viser det med det samme. | Yes | |
| K3 | Kundens højde og justeringer gemmes ikke og nulstilles ved "New customer" og ved åbning af et andet show. | Yes | |
| K4 | Et show gemt før ændringen åbner, og koordinationsprogrammet virker som før. | Yes | |

### Åbne punkter, samlet

1. "Det blå felt" er hånd-feltets farve (cyan).
2. Squat-feltets standardplacering: ved siden af fødderne, skiftevis venstre og højre, 30 cm fra midten og 20 cm over gulvet.
3. Squat: antal gentagelser (standard 10) og pause (standard 3 s).
4. Squat: feltet har ingen tidsgrænse, og PO kan springe over.
5. Lydtest: stereo med to højttalere eller hovedtelefoner. Retninger: venstre/højre eller venstre/midt/højre.
6. Lydtest: PO registrerer, hvor kunden peger (afviger fra 1. december for dual task).
7. Lydtest: ingen lyd ved rigtigt og forkert.
8. Lydtest: antal lyde (standard 10) og pause efter svar (1,5 s).
9. Kundens højde gemmes ikke. Showets figur er "standardperson".
10. Hvad "og lignende" dækker ud over højde og placering.
11. Om behandlerens justeringer også skal kunne gemmes som klinikkens standard.
12. Medicinsk udstyr: hvad lydtestens resultat bruges til.
13. Squat og kroppen i feltet: afgøres ved afprøvning i lokalet.

## Tilføjelse 9. december 2026: kameraet ser, hvor kunden peger

Kravstilleren har afvist, at PO registrerer retningen på computeren:

> i denne skal kameraet se hvor personen peger og derfor registrere når man peger hvor lyden er.
> Så ligesom det med boldene, men nu skal den ikke se noget fra projekteren, men bare personens arm.
> Vi kan stadig bruge projekteren til at sætte kunden i centrum, så vi med programmet nemt kan håndtere hvornår kunden strækker armen til venstre eller højre, eller op (midten)
>
> Man skal ikke kigge på computeren og gøre det

**Ændret vurdering:** analysen skrev, at kameraet ikke kan se, hvor en arm peger. Det gælder retningen ud i rummet. Men kameraet ser kundens silhuet mod væggen, og når kunden står på personfiguren, ved programmet, hvor kroppen er. En arm, der strækkes til venstre, til højre eller op, giver bevægelse i et område ved siden af eller over kroppen. Det er samme bevægelsesgitter som ved felterne, bare med områder omkring figuren i stedet for felter fra projektoren.

**Nye begreber:**

- **Pegeområde**: et område på væggen i cm, regnet ud fra personfigurens størrelse: til venstre og højre for kroppen i armhøjde og over hovedet (midt). Det findes kun for de valgte retninger.
- **Pegning**: tydelig bevægelse i ét pegeområde, mere end i de andre, i et kort stykke tid efter lyden.
- **Intet svar**: kunden peger ikke, før en tidsgrænse er gået. Det tælles, så PO ikke skal røre computeren.

**Nye forretningsregler:**

- Lydtesten kræver nu kamera og kalibrering.
- Svaret er den retning, kameraet ser først. Det første svar på en lyd tæller (som før).
- Projektoren viser intet under kørslen ud over dual task-tallet, så kun kunden bevæger sig i billedet. Tallets eget lys må ikke tælle som pegning.
- PO's knapper bliver en reserve, hvis kameraet ikke ser armen. Kørslen kan gennemføres uden at røre computeren.

**Nye risici:**

- **Perspektiv**: kameraet i loftet bag kunden ser kroppen projiceret lavere på væggen, end den er, og en løftet arm kan ses højere. Områderne skal være rummelige og afprøves i lokalet.
- **"Op" over hovedet kræver plads**: vægområdet skal gå højere end kundens hoved, ellers kan "midt" ikke ses. Start skal blokeres med en forklaring.
- **Dual task-tallet står øverst, hvor "op" er**: tallets eget lys skal holdes uden for området for "op".
- **Hele kroppen bevæger sig**: kunden kan dreje kroppen mod lyden. Reglen skal kræve, at ét område bevæger sig klart mere end de andre.
- **Kunden sænker armen**: bevægelsen, når armen tages ned, må ikke tælle som svar på næste lyd. Pausen før næste lyd og en ny baggrund ved hver lyd afbøder det.

**Ændrede acceptkriterier:**

- L2 (ændret): kameraet registrerer den retning, kunden peger mod (venstre, højre eller op for midt). Programmet tæller rigtigt eller forkert. Næste lyd kommer først efter svaret eller tidsgrænsen.
- L5 (ændret): lydtesten kræver kamera og kalibrering. Projektoren bruges til figuren og dual task-tallet.
- L6 (ny): peger kunden ikke inden tidsgrænsen, tælles lyden som "intet svar", og testen fortsætter af sig selv.

**Åbne punkter:** 14. Tidsgrænsen for et svar (foreslået 5 s). 15. Pegeområdernes størrelse og placering, afgjort ved afprøvning i lokalet.
