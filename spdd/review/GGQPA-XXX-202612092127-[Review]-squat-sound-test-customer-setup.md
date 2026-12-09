# SPDD Code Review: Squat-program, lydtest og hurtig opsætning pr. kunde

## Review Context

- **Prompt**: `spdd/prompt/GGQPA-XXX-202612092042-[Feat]-squat-sound-test-customer-setup.md` (hele canvasset, inkl. opgave 10, 11 og 12. Opgave 12 erstatter delene af opgave 3 om, at PO registrerer retningen, og at kameraet ikke kræves)
- **Analyse**: `spdd/analysis/GGQPA-XXX-202612092039-[Analysis]-squat-sound-test-customer-setup.md` (inkl. "Tilføjelse 9. december 2026")
- **Code Scope**: `git diff b3ffb26..HEAD -- src` (21 filer, +3303/−589): `src/lib/coordination.ts`, `squat.ts`, `sound-test.ts`, `pointing.ts`, `programs.ts`, `coordination-sounds.ts`, `coordination-camera.ts` og deres `*.test.ts`, samt `src/components/coordination/*` (`useCoordinationRun.ts`, `CoordinationScreen.tsx`, `ProgramBar.tsx`, `PersonSettings.tsx`, `ProgramSettings.tsx`, `parts.tsx`, `format.ts`, `WallDiagram.tsx`, `CameraFieldView.tsx`). Desuden læst til kontrol: `src/routes/index.tsx` (ledningsføring), `src/lib/motion.ts` (baggrund og `rebase`), `src/components/sensing/useCameraTracking.ts` (tidsbase for kamerabilleder).
- **Review Date**: 9. december 2026, 21:27
- **Kørt**: `npx vitest run`: 142 tests grønne (8 filer). `npx tsc --noEmit`: exit 0. `npx eslint` på de ændrede filer: ingen fejl. Grep fra Safeguard 4 (`supabase\|fetch(`) og efter `console.`/`localStorage` i de samme filer (inkl. `pointing.ts`): tomt.

## Review Summary (Start Here)

| Dimension      | Status | Findings | Priority |
| -------------- | ------ | -------- | -------- |
| Requirements   | ⚠️     | 1 issue  | High     |
| Entities       | ✅     | 0 issues | -        |
| Approach       | ✅     | 1 issue  | Low      |
| Structure      | ⚠️     | 2 issues | Low      |
| Operations     | ⚠️     | 6 issues | High     |
| Norms          | ⚠️     | 3 issues | Low      |
| Safeguards     | ⚠️     | 2 issues | Medium   |
| Intent Drift   | ⚠️     | 9 issues | High     |
| Scope Boundary | ⚠️     | 2 issues | Low      |

**Overall Assessment**: ⚠️ Needs Attention. Den rene logik i `src/lib` følger canvasset tæt og er godt testet. Der er én bekræftet fejl i hooket, som rammer netop den arbejdsgang, canvasset tillader: at rette kundens højde, mens figuren er oppe. Den bør rettes før afprøvningen i lokalet (opgave 9).

## 🔴 Must Review (Critical)

- **R1. Kørslen bruger den gamle højde, hvis højde eller bredde ændres, mens figuren er oppe (bekræftet fejl).** Canvasset tillader udtrykkeligt at ændre højde og bredde, mens figuren er oppe (opgave 7.3, sidste punkt), og `PersonSettings.tsx:29` slår felterne til i `positioning`. Men kørslens tilstand og pegeområdernes masker laves kun én gang, i `beginRun` (`useCoordinationRun.ts:296-310`), når PO trykker "Show where to stand":
  - `createRun` kopierer `placement.handCm`, `footCm` og `shoulderCm` ind i `RunState` (`coordination.ts:540-546`). `nextField` bruger båndene fra state (`coordination.ts:506`), og `tickSquat` bruger `state.shoulderCm` (`squat.ts:132`). Hånd-felter og squat-felter i skulderhøjde kommer derfor i båndet for den gamle højde, mens skærmen viser det nye.
  - Lydtestens masker (`pointMasksRef`) bygges ud fra figurens størrelse ved `beginRun`. Effekten, der reagerer på en ny figurstørrelse (`useCoordinationRun.ts:402-411`), bygger kun personmasken om, ikke pegemaskerne. Kameraet leder så efter armen omkring den gamle figur, mens figuren på væggen og områderne på tegningen og kamerabilledet (`CoordinationScreen.tsx:125`, `:427`) viser den nye.
  - `problems` regnes om med den nye højde, men vises kun, når der ikke køres (`CoordinationScreen.tsx:383`), og `startNow` (`useCoordinationRun.ts:420-426`) tjekker ikke `problems`. En højde, der gør opsætningen ugyldig (fx ingen plads til "op" over hovedet), opdages derfor ikke.
  - Det bryder K1 ("hånd-felterne følger højden") og L2 (kameraet ser armen) i den mest sandsynlige arbejdsgang: PO viser figuren, ser at den ikke passer til kunden og retter højden.
  - **Forslag**: lav kørslens tilstand og pegemaskerne om, når `placement` eller `runSetup` ændres under `positioning` (eller først ved `startNow`), og bloker Start under `positioning`, når `problems` ikke er tom. Alternativt: lås højde og bredde, når figuren er oppe, og ret opgave 7.3 i canvasset.

## 🟡 Should Review (Important)

- **Y1. En arm, der tages ned, kan tælle som svar på næste lyd (risiko, ikke bekræftet i lokalet).** Ved hver ny lyd tages en ny baggrund (`useCoordinationRun.ts:253-255`, `MotionGrid.reset` i `motion.ts:47-50`). Holder kunden stadig armen ude, når næste lyd kommer (svar efter 200 ms hold + 1,5 s pause), bliver armen en del af baggrunden, og bevægelsen, når den tages ned, ligger i det gamle område. `readPointFrame` (`pointing.ts:181-222`) ser ikke forskel på en arm, der går ud, og en arm, der går ind. Varer det over `POINT_SETTLE_MS` + `POINT_HOLD_MS` (350 ms), tæller det som et svar i den forrige retning. Analysen nævner risikoen og afbødningen ("pausen ... og en ny baggrund ved hver lyd"), men den nye baggrund kan gøre det værre, når armen stadig er ude. Bør afprøves i opgave 9. Mulig afbødning: vent med lyden, til pegeområderne er stille, eller se bort fra det forrige svars område i et kort stykke tid.
- **Y2. Lydtestens lyd er dobbelt så høj som canvasset siger.** Opgave 5 siger "en `GainNode` (samme `VOLUME`)", men `coordination-sounds.ts:110` ramper op til `VOLUME * 2` (0,6). Båndpasfilteret tager noget af energien, så det kan være bevidst, men det er ikke beskrevet, og analysen advarer om, at kunder med hjernerystelse kan være lydfølsomme. Opdatér canvasset med begrundelsen, eller brug `VOLUME`.
- **Y3. Safeguard 3 og opgave 12 er uenige om `coordination-camera.ts`.** Safeguard 3 siger, at `coordination-camera.ts` ikke ændres, og Structure kalder den "uændret". Opgave 12.2 beder om, at `buildWallMask` eksporteres, og koden omdøber den til `buildAreaMask` (`coordination-camera.ts:80`, `:113`, `:138`). Ændringen er lille og uden ny adfærd, men canvasset siger to ting. Ret Safeguard 3 og Structure med `/spdd-prompt-update`.
- **Y4. "Test the speakers" virker under en kørsel.** Knapperne i `ProgramSettings.tsx:414-425` har ingen `disabled={locked}` (alle andre indstillinger har). Settings-fanen kan vælges under kørslen, så PO kan afspille en lyd fra en retning midt i testen. Det forstyrrer kunden og kan få kameraet til at se kunden pege mod en lyd, der ikke var en del af testen. Canvasset siger intet om det. Desuden vises kun knapper for de valgte retninger, hvor opgave 7.4 siger "tre knapper".

## 🟢 Informational (Low Risk)

- **G1. Forældede kommentarer efter opgave 12.** `sound-test.ts:16-18` ("The camera cannot see where someone points, so the PO says ..."), `sound-test.ts:130` ("The PO says where the customer pointed"), `coordination.ts:226` (`Cue`: "waiting for the PO to say ...") og `useCoordinationRun.ts:381` ("the sound test does not need the camera"). Grenen `!rules.needsCamera` i `useCoordinationRun.ts:382` kan ikke længere nås, fordi alle tre programmer har `needsCamera: true`. Norm 1 siger, at kommentarer forklarer hvorfor, så forkerte kommentarer vildleder.
- **G2. Programtekst valgt med `if` på skærmen.** `CoordinationScreen.tsx:409-413` vælger hjælpeteksten i Run med `settings.program === "sound" ? ... : settings.program === "squat" ? ...`. Norm 2 tillader det kun for knapper, der kun findes i ét program. Teksten kunne ligge i `ProgramRules` (som `hint`).
- **G3. `ProgramRules.hint` og `PROGRAM_ORDER` står ikke i canvasset** (`programs.ts:49`, `:136`). Harmløse tilføjelser, der følger Polymorphism. Bør med i Entities ved næste sync.
- **G4. `validateSound` har ikke parameteren `placement`**, som opgave 12.3 nævner (`sound-test.ts:159-167`). Funktionelt ligegyldigt, fordi hooket giver `runSetup`, der allerede har kundens figurstørrelse. `programs.ts:125` dropper argumentet.
- **G5. Pegeområderne på kamerabilledet har ingen navne.** Opgave 12.7 siger "tegnes stiplet med navn ... på tegningen i Settings og på kamerabilledet". `CameraFieldView.tsx` tegner dem uden navn. `WallDiagram.tsx` har navnene.
- **G6. Teksten ved "Test the speakers" mangler "or headphones"** (opgave 7.4). `ProgramSettings.tsx:412` har i stedet sat opgave 12.7's tekst sammen med højttalerteksten.
- **G7. JSDoc'en for `WallDiagram` står nu over `AREA_LABELS`** (`WallDiagram.tsx:37-41`), så komponenten har mistet sin kommentar.
- **G8. Squat-feltets øverste kant tjekkes ikke ved "Field height".** Et felt over vægområdet flyttes stille ned af `squatPosition` (`squat.ts:84`). Valgt bevidst i opgave 10.3. Nævnes kun, fordi PO ikke får at vide, at feltet ikke står i den valgte højde.
- **G9. Antal gentagelser, pause og antal lyde begrænses uden trin** (`squat.ts:61`, `:108`, `sound-test.ts:62-64`). Sliderne giver kun hele trin, så det har ingen betydning i praksis.

## Detailed Analysis

### Requirements Alignment

**Status**: ⚠️ Partial Drift

**Alignment**: Alle tre krav er bygget. Squat: ét cyan felt ved fødderne uden tidsgrænse, "Skip", antal gentagelser og resultatet "Squats reached x/y" uden tider. Opgave 11 tilføjer felter i skulderhøjde. Lydtest: én lyd ad gangen fra en tilfældig retning blandt de valgte, kameraet svarer (opgave 12), PO's knapper og piletaster er reserve, ingen lyd ved rigtigt/forkert, resultat i alt og pr. retning, "No answer" efter 5 s (L6). Kundeopsætning: højden styrer figur, håndbånd og skulderhøjde, behandleren kan justere hånd-, fod- og skulderhøjde med "Reset", og intet gemmes (K3: `reset` ved "New customer" og ved skift af show, `index.tsx:663-664`).
**Scope Expansion**: Ingen ud over de små tilføjelser under Intent Drift.
**Scope Contraction**: K1 holder ikke, når højden ændres, mens figuren er oppe (R1).

### Entities Alignment

**Status**: ✅ Aligned

**Matched Entities**: `Program`, `Direction`, `DirectionSet`, `RunEvent` med `"cue"`, `Range`, `Band`, `Answers`, `CustomerProfile` (+ `shoulderCm`, opgave 11), `Placement` (+ `shoulderCm`), `SquatSettings` (+ `levels`), `SoundSettings`, `RunState` (felterne fra Entities + `squatLevels`, `shoulderCm`, `recentLevels`), `Cue`, `Tally` (+ `noAnswer`, `levels`), `Field.level?`, `SquatLevel`/`SquatLevels`, `ProgramRules` (+ `zones`, `pointing`, `areas`), `Area`, `PointWatch` (`coordination.ts:113-273`, `programs.ts:46-78`, `pointing.ts:46`, `:158-167`).
**Entity Drift**:
- `ProgramRules`: har desuden `hint` (G3).
**Unauthorized Entities**: Ingen.
**Conservative Constraint Violations**: Ingen. `CoordinationSetup`, `CameraConfig`, `Surface`, `CoordinationFrame` og `SyncMessage` er uændrede (`git diff` på `types.ts` og `sync.ts` er tom).

### Approach Alignment

**Status**: ✅ Aligned

**Followed Strategies**: Fælles skelet med regler pr. program gennem `PROGRAMS` (`programs.ts:133`). Hook og skærm kalder `PROGRAMS[program]` (`useCoordinationRun.ts:149`, `:309`, `:318`; `CoordinationScreen.tsx:113`, `:122-125`). Panelerne i Settings vælges med samme mønster (`ProgramSettings.tsx:433`). Squat genbruger feltet med `expiresAt = Infinity`, og `skipField` er fælles. Lydtesten har sin egen `Cue` og `answerCue` uden events. Lyd fra en retning i programmets egen `AudioContext` med `StereoPannerNode`, `SpatialEngine` er ikke rørt. Kundeprofilen ligger kun i React-state, og `withPlacement` giver den opsætning, figur, masker og tegninger bruger.
**Approach Drift**: Ingen.
**Unauthorized Decisions**: Programmets hjælpetekst i Run vælges med `if` (G2, se Norms).

### Structure Alignment

**Status**: ⚠️ Partial Drift

**Matched Structure**: `squat.ts` og `sound-test.ts` afhænger af `coordination.ts`, ikke omvendt. `programs.ts` afhænger af de tre. Hooket afhænger af `programs.ts`, `coordination.ts`, `coordination-camera.ts`, `coordination-sounds.ts` og `pointing.ts`. `WallDiagram` og `CameraFieldView` får `Band[]` og importerer ikke længere `HAND_BAND_CM`/`FOOT_BAND_CM`. Ingen klassehierarkier. Skærmen delt i `ProgramBar`, `PersonSettings`, `ProgramSettings`, `parts`, `format` som i opgave 7.3 og 10.4.
**Structure Drift**:
- `coordination-camera.ts`: Structure siger "uændret" → `buildWallMask` eksporteret som `buildAreaMask` (opgave 12 tillader det, Y3).
- `sound-test.ts` → `pointing.ts` → `coordination-camera.ts`: nye afhængigheder fra opgave 12, som ikke står i Structure > Dependencies. Den rene domænelogik i `sound-test.ts` importerer nu indirekte kameraets maskeberegning. Det er stadig ren matematik uden DOM, så det er ikke et lagbrud.
**Layer Violations**: Ingen.

### Operations Alignment

**Status**: ⚠️ Partial Drift

**Operation 1: fælles typer, kundeprofil og bånd (`coordination.ts`)**
- **Signature**: ✅ `emptyCustomer`, `handBandFor`, `resolvePlacement`, `DEFAULT_PLACEMENT`, `withPlacement`, `heightRange(..., placement)`, `validateSetup(..., placement)`, `validateWallAndCamera`, `skipField`, `directionsOf`, `formatClock`, `reachExamples`.
- **Logic Steps**: ✅ `handBandFor(175)` giver 120-170. Bredden skaleres og begrænses til `PERSON_SIZE_CM.width` (`:328-341`). `createRun` kopierer de nye felter (`:526-571`).
- **Validation**: ✅ Teksten `"The wall area does not reach hand height (${min}-${max} cm)."` ordret (`:728`).
- **Error Handling**: ✅
- **Extra Logic**: `withPlacement` giver samme objekt tilbage, når størrelsen ikke ændres (`:344-347`), så `useMemo` ikke laver unødige nye opsætninger.
- **Missing Logic**: Ingen.

**Operation 2: `squat.ts`**
- **Signature**: ✅ (`validateSquat` og `squatExamples` har desuden `placement` fra opgave 11).
- **Logic Steps**: ✅ 5/5 i `tickSquat` (`:115-161`) i den rækkefølge, canvasset angiver.
- **Validation**: ✅ Begge tekster ordret (`:177`, `:180`). Den øverste kant tjekkes ikke (opgave 10.3, G8).
- **Error Handling**: ✅
- **Extra Logic**: Ingen.
- **Missing Logic**: Ingen.

**Operation 3 (som ændret af opgave 12): `sound-test.ts`**
- **Signature**: ⚠️ `validateSound(setup, settings, surfaces, camera)` uden `placement` (G4).
- **Logic Steps**: ✅ `nextDirection`, `createSound`, `tickSound` med tidsgrænsen `SOUND_ANSWER_MS` (L6), `answerCue` uden events.
- **Validation**: ✅ `validateWallAndCamera` + `validatePointing` (L5 ændret).
- **Error Handling**: ✅
- **Extra Logic**: Ingen.
- **Missing Logic**: Ingen. Kommentarerne beskriver stadig den gamle løsning (G1).

**Operation 4: `programs.ts`**
- **Signature**: ✅ `ProgramRules` som i Entities + `zones`, `pointing`, `areas`, og desuden `hint`.
- **Logic Steps**: ✅ `reach` giver samme tilstand som `createRun` (testet i `programs.test.ts:39-46`).
- **Extra Logic**: `hint`, `PROGRAM_ORDER` (G3).

**Operation 5: `coordination-sounds.ts`**
- **Signature**: ✅ `play(event: Exclude<RunEvent, "cue">)`, `playFrom(direction)`.
- **Logic Steps**: ⚠️ Tre støjstød på 60 ms med 90 ms mellemrum, båndpas 2 kHz Q 0,7, `StereoPannerNode` −1/0/1, støjbuffer på 0,1 s pr. `AudioContext`. Men styrken er `VOLUME * 2`, ikke `VOLUME` (Y2, `:110`).

**Operation 6 (+ 12.6): `useCoordinationRun.ts`**
- **Signature**: ✅ `rules`, `placement`, `runSetup`, `skip`, `answer`, `testSound`, `setCustomer`. `reset` nulstiller kundeprofilen (`:462-469`).
- **Logic Steps**: ⚠️ `placement`/`runSetup` bruges overalt (`:139-147`). Uret kalder `PROGRAMS[state.program].tick` (`:318`). `"cue"` spilles med `playFrom` (`:226-227`). Pegemasker ved start, `rebase` + `watchPointing` ved hver lyd, `readPointFrame` → `answerCue` (`:296-306`, `:252-258`, `:344-351`). "For lille til kameraet" gælder også pegeområderne (`:163-176`). **Men** tilstand og pegemasker følger ikke en ændret højde under `positioning` (R1).
- **Error Handling**: ✅ "Kameraet stoppede" kun for `needsCamera` (`:453-459`).
- **Extra Logic**: Grenen uden kamera (`:382`) kan ikke længere nås (G1).

**Operation 7 (+ 7.3, 11.4, 12.7): skærmen**
- **Logic Steps**: ⚠️ `ProgramBar` på alle faneblade, låst under kørsel. `PersonSettings` nederst i Setup med teksterne fra opgave 7.3 ordret (`PersonSettings.tsx:44`). Settings pr. program, "Hand height"/"Foot height"/"Shoulder height" med "Reset". "Skip" for squat. Lydtestens tekster fra opgave 12.7 og små reserveknapper med piletaster. Fremskridt og resultat fra `rules`. Skærmen åbner på Run, når `problems` er tom (`CoordinationScreen.tsx:115`). Afvigelser: "Test the speakers" er ikke låst under kørsel og har kun de valgte retninger (Y4), teksten mangler "or headphones" (G6), og pegeområderne har ingen navne på kamerabilledet (G5).

**Operation 8: `index.tsx`**: ✅ Uændret, som opgave 10.5 beskriver. `reset` ved skift af show (`index.tsx:663-664`).

**Operation 11: squat i skulderhøjde**: ✅ `SHOULDER_LIMITS_CM`, `shoulderFor` (82 %, 175 → 145), `nextLevel` med højst to ens i træk, `settleField` pr. niveau, validering og resultattekst som angivet (`squat.ts:43-54`, `:182-189`, `:217-227`). Den gamle skulderhøjde ved en ændret højde under `positioning` er en del af R1.

**Operation 12: `pointing.ts`**: ✅ Konstanter, `pointAreas`, `inArea`, `buildPointMasks` (tallets felt trækkes fra her, som sync i 12.8 siger), `watchPointing`, `readPointFrame` (150 ms settle, 3 celler, 12 %, 1,5 gange, 200 ms hold og gap) og `validatePointing` med teksterne ordret. Mekanismen har risikoen i Y1.

### Norms Alignment

**Status**: ⚠️ Partial Drift

**Followed Norms**: TypeScript strict uden `any` (tsc grønt). Engelsk UI-tekst. Ren logik i `src/lib` med tid og `rng` som argumenter, og hvert nyt modul har en `*.test.ts` (`squat`, `sound-test`, `pointing`, `programs`). Konstanter øverst med kommentar. Ingen logning. Lint uden fejl.
**Norm Violations**:
- Polymorphism frem for if/switch: programtekst valgt med `settings.program ===` → `CoordinationScreen.tsx:409-413` (G2).
- Kommentarer forklarer hvorfor: forældede kommentarer → `sound-test.ts:16-18`, `:130`, `coordination.ts:226`, `useCoordinationRun.ts:381` (G1).
- JSDoc ved komponenten: flyttet væk fra `WallDiagram` → `WallDiagram.tsx:37-41` (G7).

### Safeguards Alignment

**Status**: ⚠️ Partial Violations

**Respected Safeguards**:
- Squat-felter løber aldrig ud (`expiresAt = Infinity`, `squat.ts:152`). Kun ramt eller "Skip" afgør dem. Resultatet har ingen tider (`squat.ts:217-227`).
- Én lyd ad gangen. Næste lyd først efter svar eller tidsgrænse og pause (`sound-test.ts:107-108`). Kun det første svar tæller (`answerCue` sætter `cue = null`, `:141-155`). Højst to ens retninger i træk (`:41-52`). Ingen lyd ved rigtigt/forkert (`events: []`).
- Kundens data ligger kun i `RunSettings.customer` i React-state. Ingen `localStorage` eller logs (grep tomt). "New customer" og skift af show nulstiller dem.
- Showets `personWidthCm`/`personHeightCm` ændres kun fra "Width" og "Save as standard" (`PersonSettings.tsx:58-61`, `:92-98`).
- Koordinationsprogrammet med standardværdier som før: ingen forventninger i `coordination.test.ts` ændret (`git diff` viser kun tilføjede linjer). `CoordinationFrame`, `SyncMessage`, `CoordinationOverlay`, `upgradeCoordination` og `SpatialEngine` er uændrede.
- Ingen netværk (grep tomt). Start blokeret, mens remote er forbundet (`useCoordinationRun.ts:154`).
- Fejlteksterne fra opgave 1-3, 11 og 12 bruges ordret.
**Violations**:
- 🟡 Safeguard 3, "`coordination-camera.ts` ændres ikke" → `buildWallMask` er eksporteret og omdøbt → `coordination-camera.ts:80`. Tilladt af opgave 12, så det er canvasset, der skal rettes (Y3).
- 🟡 Safeguard 5/opgave 5, lydstyrke → `VOLUME * 2` → `coordination-sounds.ts:110` (Y2).

## Intent Drift Analysis

### Positive Drift (Unauthorized Additions)

| Finding | Severity | Location | Description |
|---------|----------|----------|-------------|
| P1 | 🟡 | `coordination-sounds.ts:110` | Lyden er `VOLUME * 2` i stedet for `VOLUME` |
| P2 | 🟢 | `programs.ts:49`, `:136` | `ProgramRules.hint` og `PROGRAM_ORDER` |
| P3 | 🟢 | `useCoordinationRun.ts:174` | Egen tekst "The camera sees too little of the pointing areas in this setup." (canvasset angiver ingen) |

### Negative Drift (Missing Implementations)

| Finding | Severity | Location | Description |
|---------|----------|----------|-------------|
| N1 | 🔴 | Opgave 7.3 + 6 + 12.6 | Ændret højde/bredde under `positioning` når ikke frem til kørslens bånd, skulderhøjde og pegemasker (R1) |
| N2 | 🟢 | Opgave 12.7 | Pegeområderne har ingen navne på kamerabilledet (G5) |
| N3 | 🟢 | Opgave 7.4 | "or headphones" mangler, og kun de valgte retningers testknapper vises (G6, Y4) |
| N4 | 🟢 | Opgave 12.3 | `validateSound` uden `placement` (G4) |

### Direction Drift (Divergent Approaches)

| Finding | Severity | Location | Description |
|---------|----------|----------|-------------|
| D1 | 🟡 | `useCoordinationRun.ts:253-255` | Forventet: armen, der tages ned, tæller ikke. Faktisk: en ny baggrund med armen ude kan gøre nedtagningen til et svar (Y1, ikke bekræftet) |
| D2 | 🟢 | `CoordinationScreen.tsx:409-413` | Forventet: tekst fra `PROGRAMS[program]`. Faktisk: `if` på programmet (G2) |

## Implicit Decisions (AI Judgment Points)

The following decisions were made by the AI without explicit guidance in the prompt.
These require human validation:

| Decision | Category | Location | AI's Choice | Risk |
|----------|----------|----------|-------------|------|
| Lydstyrke for lydtesten | Config | `coordination-sounds.ts:110` | Dobbelt `VOLUME` | Medium |
| Testknapper under kørsel | UI/State | `ProgramSettings.tsx:414-425` | Ikke låst, kun valgte retninger | Medium |
| Ny baggrund ved hver lyd, uanset om kunden står stille | Algorithm | `useCoordinationRun.ts:253-255` | `rebase()` straks ved lyden | Medium |
| Kørslens tilstand laves ved "Show where to stand", ikke ved Start | State | `useCoordinationRun.ts:308-310` | Uændret efter en ændring af højden | High (R1) |
| Alle pegemasker eller ingen | Algorithm | `pointing.ts:137` | `null`, hvis én maske ikke kan bygges | Low (Start blokeres) |
| Tidsgrænsen tælles fra lydens start | Algorithm | `sound-test.ts:89` | `cue.playedAt + 5000`, inkl. lydens ca. 0,4 s | Low |
| Tekst for for små pegeområder | Error message | `useCoordinationRun.ts:174` | Se P3 | Low |
| Begrænsning uden trin | Data | `squat.ts:61`, `:108`, `sound-test.ts:62-64` | `clamp` uden `step` | Low |
| Reserve-tilfældig retning | Algorithm | `sound-test.ts:51` | `?? "left"` ved tom liste | Low |
| Navn "Up" for midt på tegningen | UI | `WallDiagram.tsx:41` | "Up" i stedet for "Middle" | Low |
| Piletaster aktive mellem lydene | UI | `CoordinationScreen.tsx:141-153` | Lytter hele kørslen, `answerCue` ignorerer svar uden lyd | Low |

## Scope Boundary Check

**Status**: ⚠️ Minor Boundary Crossing

**In-Scope Components**: 21 filer under `src`, alle nævnt i Structure, Operations eller opgave 10/12.
**Boundary Crossings**:
- `src/lib/coordination-camera.ts`: Safeguard 3 siger uændret, opgave 12 siger eksportér. Kun en omdøbning og `export`, ingen ny adfærd. Lav risiko (Y3).
- Diff-intervallet `b3ffb26..HEAD` indeholder også `.claude/commands/*.md` (SPDD-kommandoerne) og SPDD-dokumenterne. Det er ikke kode og ikke en del af canvasset. Ingen risiko, men de hører til en anden opgave (`chore/openspdd-setup`).
- `index.tsx`, `types.ts`, `sync.ts`, `CoordinationOverlay.tsx` og `SpatialEngine` er ikke ændret.

## Recommended Actions

1. **Ret R1 i koden** (`useCoordinationRun.ts`): byg kørslens tilstand (`handCm`, `footCm`, `shoulderCm`) og `pointMasksRef` om, når `placement`/`runSetup` ændres under `positioning`, fx i effekten på `:402-411` eller i `startNow`. Bloker Start under `positioning`, når `problems` ikke er tom, og vis grunden. Tilføj en test, hvis logikken flyttes til en ren funktion (fx `replace(state, placement)` i `coordination.ts`).
2. **Ret Y4 i koden**: `disabled={locked}` på "Test the speakers" (`ProgramSettings.tsx:416-424`). Afgør, om alle tre retninger skal kunne testes, og ret koden eller opgave 7.4.
3. **Afgør Y2**: brug `VOLUME`, eller skriv i opgave 5 og Safeguard 5, at lydtestens lyd er `VOLUME * 2`, og hvorfor (båndpasfilteret).
4. **Afprøv Y1 i lokalet (opgave 9)**: lad kunden holde armen ude i 2 s og se, om nedtagningen giver et svar på næste lyd. Skriv resultatet i `spdd/analysis/` og ret om nødvendigt opgave 12 med `/spdd-prompt-update`.
5. **Ret canvasset med `/spdd-prompt-update` eller `/spdd-sync`**: Safeguard 3 og Structure om `coordination-camera.ts` (Y3), Structure > Dependencies med `pointing.ts`, `ProgramRules.hint`/`PROGRAM_ORDER` (G3), `validateSound` uden `placement` (G4).
6. **Små kodeoprydninger**: forældede kommentarer og den døde gren (G1), hjælpeteksten i Run gennem `ProgramRules` (G2), navne på pegeområderne i `CameraFieldView` (G5), "or headphones" (G6), JSDoc tilbage over `WallDiagram` (G7).
