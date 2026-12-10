# Squat-program, lydtest og hurtig opsætning pr. kunde

## Requirements

Udvid koordinationsprogrammet i Prism med to nye programmer og en hurtig opsætning pr. kunde, så Annika (PO) kan vælge et program, indtaste kundens højde og starte:

1. **Squat** (funktionstest): ét blåt felt nede ved fødderne, som kunden rammer med hænderne i en squat. Ingen tidsgrænse og ingen reaktionstid. Resultatet er, hvor mange af et antal gentagelser kunden nåede.
2. **Lydtest** (hjernerystelse): en kort lyd fra venstre, midt eller højre. Kunden peger mod lyden, og kameraet ser armen (opgave 12; først var det PO, der registrerede retningen). Ved dual task står der samtidig et tal på væggen, som kunden siger højt. Resultatet er rigtige ud af spillede, i alt og pr. retning.
3. **Hurtig opsætning pr. kunde**: kundens højde styrer personfiguren og hånd-felterne. Behandleren kan justere, hvor hånd- og fodfelter og squat-feltet må komme. Intet om kunden gemmes.

**Afgrænsning:**

- Bygges på `feature/coordination-program` oven på canvasset `GGQPA-XXX-202612011257-[Feat]-wall-coordination-program.md` (synkroniseret 9. december 2026). `main` ændres ikke.
- Det eksisterende program hedder i koden `"reach"` og på skærmen "Coordination". Det virker som før med de samme standardværdier.
- Én væg, én projektor, ét kamera og én kunde, som før. Lydtesten bruger kameraet til at se armen (opgave 12).

**Valgt i canvasset ud fra analysen, skal bekræftes af Annika** (analysen `GGQPA-XXX-202612092039-[Analysis]-squat-sound-test-customer-setup.md`, Åbne punkter):

- "Det blå felt" er hånd-feltets farve (cyan, `#22d3ee`).
- Squat-feltet står som standard 30 cm fra midten, skiftevis venstre og højre (første til venstre), med midten 20 cm over gulvet. 0 cm er mellem fødderne. Feltet bliver, til det rammes, og PO kan springe over. Standard 10 gentagelser og 3 s til at rejse sig. PO kan vælge, at felterne også kommer i skulderhøjde, blandet tilfældigt med felterne ved fødderne (opgave 11, standard: kun ved fødderne).
- Lydtesten afspiller stereo (to højttalere eller hovedtelefoner) på computerens standardudgang. PO vælger venstre/højre eller venstre/midt/højre. Kameraet ser, hvor kunden peger, og PO's knapper er en reserve (opgave 12). Ingen lyd ved rigtigt og forkert. Standard 10 lyde og 1,5 s pause efter svar.
- Kundens højde gemmes ikke. Showets personfigur bliver "standardperson". Højden styrer figurens højde (bredden skaleres med) og håndbåndet. Fodbåndet og squat-feltet følger ikke højden.

**Acceptkriterier** (foreslået i analysen, tabel "Acceptance Criteria Coverage"): S1-S4, L1-L5 og K1-K4. L2 og L5 er ændret, og L6 er tilføjet i analysens "Tilføjelse 9. december 2026". Hvert kriterium er sporet til en opgave i Operations og en test.

## Entities

```mermaid
classDiagram
direction TB

class ProgramRules {
    <<interface>>
    +string label
    +boolean needsCamera
    +create(settings, placement, now, rng) Step
    +tick(state, setup, now, rng) Step
    +validate(setup, settings, surfaces, camera, placement) string[]
    +examples(setup, settings, placement) FrameField[]
    +bands(settings, placement) Band[]
    +progress(state, now) string
    +result(state) string
}

class ReachRules
class SquatRules
class SoundRules

ProgramRules <|.. ReachRules
ProgramRules <|.. SquatRules
ProgramRules <|.. SoundRules

class RunSettings {
    +Program program
    +CustomerProfile customer
    +SquatSettings squat
    +SoundSettings sound
    +Limbs limbs
    +Difficulty difficulty
    +boolean dualTask
}

class CustomerProfile {
    +number|null heightCm
    +Range|null handCm
    +Range|null footCm
}

class Placement {
    +number heightCm
    +number widthCm
    +Range handCm
    +Range footCm
}

class SquatSettings {
    +number reps
    +number heightCm
    +number sideCm
    +number restMs
}

class SoundSettings {
    +number count
    +DirectionSet directions
}

class RunState {
    +Program program
    +RunPhase phase
    +Range handCm
    +Range footCm
    +number targetCount
    +number squatHeightCm
    +number squatSideCm
    +Cue|null cue
    +Direction[] directions
    +Direction[] recentDirections
    +Field|null field
    +Tally tally
}

class Cue {
    +number id
    +Direction direction
    +number playedAt
}

class Tally {
    +number handsHit
    +number handsShown
    +number feetHit
    +number feetShown
    +number digitsShown
    +Record~Direction, Answers~ answers
}

class CoordinationSetup {
    +number personWidthCm
    +number personHeightCm
}

RunSettings "1" *-- "1" CustomerProfile
RunSettings "1" *-- "1" SquatSettings
RunSettings "1" *-- "1" SoundSettings
CustomerProfile --> Placement : resolvePlacement (med CoordinationSetup)
ProgramRules --> RunState : create / tick
RunState "1" *-- "0..1" Cue : aktuel lyd
RunState "1" *-- "1" Tally
```

**Typer** (`src/lib/coordination.ts`, medmindre andet står):

- `Program = "reach" | "squat" | "sound"`
- `Direction = "left" | "middle" | "right"`. `DirectionSet = "two" | "three"` (venstre/højre eller alle tre).
- `RunEvent = "start" | "hit" | "miss" | "end" | "cue"`. `"cue"` betyder: spil lydtestens lyd fra `state.cue.direction`.
- `Range = { min: number; max: number }` (eksisterer som intern type og eksporteres).
- `Band = { limb: Limb; min: number; max: number }`: et højdebånd til tegningerne.
- `Answers = { right: number; played: number }`.
- `CustomerProfile`: `null` betyder "følg standarden": højden fra showets standardperson, håndbåndet fra højden, fodbåndet fra `FOOT_BAND_CM`.
- `Placement`: den opløste kundeprofil, som kørslen og tegningerne bruger.

**Konservativt:** `CoordinationSetup`, `CameraConfig`, `Surface`, `CoordinationFrame` og `SyncMessage` ændres ikke. Showets `personWidthCm`/`personHeightCm` får betydningen "standardperson". Kørslens tilstand får nye felter, der ikke bruges af `"reach"`.

## Approach

1. **Fælles skelet, regler pr. program (GRASP Polymorphism og Protected Variations, Larman kap. 25)**
   - Faserne (`positioning` → `running` → `finished`), personfiguren, armering af felter, `registerHit`, `stopRun`, projektorrammen og PO's skærm er fælles.
   - Det, der varierer med programmet (lav tilstand, tag et skridt, validér, eksempelfelter, bånd, fremskridt og resultat), ligger i ét objekt pr. program, der opfylder `ProgramRules`. `src/lib/programs.ts` har tabellen `PROGRAMS: Record<Program, ProgramRules>`. Hook og skærm kalder `PROGRAMS[program].…` og tester ikke selv på programmet, bortset fra programmets egne knapper i Run (spring over, retningsknapper).
   - Et nyt program kræver én ny fil med regler, én linje i tabellen og dets egne indstillinger på skærmen.

2. **Squat (`src/lib/squat.ts`)**
   - Genbruger feltet og ramt-registreringen. Et squat-felt er et hånd-felt med `expiresAt = Infinity`, så det aldrig løber ud.
   - Kørslen har ingen samlet tid (`durationMs = endsAt = Infinity`). Den slutter, når `targetCount` gentagelser er afgjort, og pausen efter den sidste er gået.
   - `skipField` (fælles) afgør feltet som ikke nået og giver `miss`.

3. **Lydtest (`src/lib/sound-test.ts`)**
   - Ingen felter. (Kameraet bruges til at se armen, se opgave 12.) `tick` laver én `Cue` ad gangen med en tilfældig retning blandt de valgte, højst to ens i træk, og giver `"cue"`.
   - `answerCue(state, direction, now)` afgør lyden og starter pausen. Ingen events, altså ingen lyd ved rigtigt/forkert.
   - Ved dual task vises et nyt tal ved hver lyd efter den første (som felterne i koordinationsprogrammet).

4. **Lyd fra en retning (`src/lib/coordination-sounds.ts`)**
   - `CueSounds.playFrom(direction)`: tre korte støjstød (bredbåndet, lettere at retningsbestemme end en tone) gennem en `StereoPannerNode` (venstre −1, midt 0, højre 1) i programmets egen `AudioContext`. `SpatialEngine` røres ikke.

5. **Kundeprofil og placering**
   - `RunSettings.customer` findes kun i hukommelsen. `resolvePlacement(customer, setup)` giver figurens størrelse og båndene. `withPlacement(setup, placement)` giver en opsætning, hvor figuren har kundens størrelse. Den bruges i stedet for showets opsætning til figur, maske og tegninger, så resten af koden er uændret.
   - Når højden ændres, følger håndbåndet med, medmindre behandleren har justeret det. Knappen "Reset" ved et bånd sætter det til `null` igen.
   - `reset()` (New customer) nulstiller også kundeprofilen.

6. **Skærmen**
   - Øverst et panel, der er synligt i alle faneblade: programvalg (Coordination, Squat, Sound direction) og "New customer". Kundens højde og figurens bredde står samlet nederst i Setup (opgave 7.3).
   - Settings viser kun det valgte programs indstillinger. Run viser programmets knapper og fremskridt.
   - Skærmen åbner på Run, når Start er mulig, ellers på Setup.
   - Lydtesten har piletasterne ← ↓ → som genvej til svarknapperne.

## Structure

### Inheritance Relationships

1. `ProgramRules` er en type (interface). `reachRules` (i `src/lib/programs.ts`, bygget af de eksisterende funktioner), `squatRules` (`src/lib/squat.ts`) og `soundRules` (`src/lib/sound-test.ts`) er objekter, der opfylder den.
2. Ingen klassehierarkier. Projektet bruger typer, rene funktioner og React-hooks.

### Dependencies

1. `src/lib/squat.ts` og `src/lib/sound-test.ts` afhænger af `src/lib/coordination.ts`. `coordination.ts` afhænger ikke af dem.
2. `src/lib/programs.ts` afhænger af `coordination.ts`, `squat.ts` og `sound-test.ts`.
3. `useCoordinationRun` afhænger af `programs.ts`, `coordination.ts`, `coordination-camera.ts` og `coordination-sounds.ts`.
4. `CoordinationScreen` afhænger af `programs.ts` og `coordination.ts`. `WallDiagram` og `CameraFieldView` får båndene som `Band[]` og importerer ikke længere `HAND_BAND_CM`/`FOOT_BAND_CM`.
5. Ingen ny fil importerer Supabase eller laver netværkskald.

### Layered Architecture

1. Domænelogik: `coordination.ts` (fælles regler, kundeprofil, koordination), `squat.ts`, `sound-test.ts`, `programs.ts`. Rene funktioner med vitest.
2. Kamera-tilpasning: `coordination-camera.ts` (kun `buildAreaMask` eksporteret, opgave 13.4) og `pointing.ts` (opgave 12).
3. Lyd: `coordination-sounds.ts`.
4. Styring: `useCoordinationRun.ts`.
5. Visning for PO: `CoordinationScreen.tsx`, `ProgramBar.tsx`, `PersonSettings.tsx`, `ProgramSettings.tsx`, `parts.tsx` (fælles små komponenter), `format.ts`, `WallDiagram.tsx`, `CameraFieldView.tsx` (synkroniseret efter generering, se opgave 10).
6. Visning på væggen: `CoordinationOverlay.tsx` (uændret).

## Operations

Rækkefølgen følger afhængighederne. Hver opgave er færdig, når dens kriterium er opfyldt, og `npm run test`, `npm run lint` og `npx tsc --noEmit` er grønne.

### 1. Update Module - fælles typer, kundeprofil og bånd i `src/lib/coordination.ts`

1. Responsibility: typerne fra Entities og omregningen fra kundeprofil til placering.
2. Constants (standardværdier, som klinikken skal bekræfte):
   - `CUSTOMER_HEIGHT_CM = { min: 90, max: 220, step: 1 }`
   - `HAND_LIMITS_CM = { min: 50, max: 230, step: 5 }`, `FOOT_LIMITS_CM = { min: 5, max: 100, step: 5 }` (sliderens yderpunkter)
   - `HAND_BAND_CM` og `FOOT_BAND_CM` beholdes som standard for en person på `PERSON_HEIGHT_CM` (175 cm).
3. Methods:
   - `emptyCustomer(): CustomerProfile` giver `{ heightCm: null, handCm: null, footCm: null }`.
   - `handBandFor(heightCm: number): Range`: `HAND_BAND_CM` skaleret med `heightCm / PERSON_HEIGHT_CM` og rundet til nærmeste 5 cm. 175 cm giver 120-170.
   - `resolvePlacement(customer: CustomerProfile, setup: CoordinationSetup): Placement`
     - `heightCm = customer.heightCm ?? setup.personHeightCm`
     - `widthCm = round(setup.personWidthCm * heightCm / setup.personHeightCm)`, begrænset til `PERSON_SIZE_CM.width`
     - `handCm = customer.handCm ?? handBandFor(heightCm)`, `footCm = customer.footCm ?? FOOT_BAND_CM`
   - `DEFAULT_PLACEMENT: Placement` = `{ heightCm: 175, widthCm: 56, handCm: HAND_BAND_CM, footCm: FOOT_BAND_CM }`.
   - `withPlacement(setup, placement): CoordinationSetup` giver setup med `personWidthCm = placement.widthCm` og `personHeightCm = placement.heightCm`.
   - `heightRange(limb, setup, radiusCm, placement = DEFAULT_PLACEMENT)`: som før, men båndet kommer fra `placement.handCm`/`footCm`.
   - `validateSetup(setup, settings, surfaces, camera, placement = DEFAULT_PLACEMENT)`: som før med båndene fra `placement`. Teksten for hænder bruger båndets tal: `"The wall area does not reach hand height (${min}-${max} cm)."`. Delen om vægområde, projektor og kalibrering flyttes til `validateWallAndCamera(setup, surfaces, camera): string[]`, som squat også bruger.
4. Fælles regler:
   - `RunSettings` får `program` (standard `"reach"`), `customer` (`emptyCustomer()`), `squat` (`defaultSquat()` fra opgave 2, defineret her for at undgå en cirkulær import: `{ reps: 10, heightCm: 20, sideCm: 30, restMs: 3000 }`) og `sound` (`{ count: 10, directions: "two" }`).
   - `RunState` får felterne fra Entities. `createRun(settings, now, rng, placement = DEFAULT_PLACEMENT)` kopierer `program`, `handCm`, `footCm` og sætter `targetCount = 0`, `squatHeightCm`, `squatSideCm`, `cue = null`, `directions = directionsOf(settings.sound.directions)`, `recentDirections = []`.
   - `emptyTally()` får `answers` med `{ right: 0, played: 0 }` for hver retning.
   - `nextField` bruger `heightRange(limb, setup, radius, state)` med båndene fra state.
   - `skipField(state, now): Step`: kun under `running` med et felt. Tæller feltet som vist og ikke ramt, `field = null`, `nextFieldAt = now + pauseMs`. Events `["miss"]`.
   - `directionsOf(set: DirectionSet): Direction[]`: `"two"` giver `["left", "right"]`, `"three"` giver `["left", "middle", "right"]`.
   - `formatClock(ms: number): string`: `m:ss`, aldrig negativ (flyttet fra skærmen).
   - `reachExamples(setup, settings, placement): FrameField[]`: ét eksempelfelt pr. lem i den valgte størrelse (hånd til venstre, fod til højre, mindste afstand fra midten), flyttet fra skærmen.
5. Completion: eksisterende tests grønne uden ændring af forventede værdier. Nye tests for `handBandFor`, `resolvePlacement`, `withPlacement`, `heightRange` med et justeret bånd, `validateSetup` med et justeret håndbånd, `skipField` og `directionsOf`.

### 2. Create Module - `src/lib/squat.ts`

1. Responsibility: reglerne for squat-programmet.
2. Constants: `SQUAT_REPS = { min: 1, max: 30, step: 1 }`, `SQUAT_HEIGHT_CM = { min: 10, max: 120, step: 5 }`, `SQUAT_SIDE_CM = { min: 0, max: 100, step: 5 }`, `SQUAT_REST_MS = { min: 1000, max: 10000, step: 500 }`.
3. Methods:
   - `squatPosition(setup, squat: { heightCm: number; sideCm: number }, radiusCm, id: number): { xCm: number; yCm: number; side: Side }`
     - Ulige `id` til venstre, lige til højre. `sideCm = 0` giver midten.
     - `yCm` = `squat.heightCm`, begrænset til `[max(bottom + radius + margen, radius + margen), bottom + heightCm − radius − margen]`.
   - `createSquat(settings, placement, now, rng): Step`: `createRun(...)` med `program = "squat"`, `durationMs = endsAt = Infinity`, `visibleMs = Infinity`, `pauseMs = restMs` (begrænset til `SQUAT_REST_MS`), `targetCount = reps` (begrænset), `limbs = "hands"`, `squatHeightCm`, `squatSideCm`. Fase `positioning`, ingen events.
   - `tickSquat(state, setup, now, rng): Step`
     1. Ikke `running`: uændret.
     2. Et felt er oppe: uændret (ingen tidsgrænse).
     3. `now < nextFieldAt`: uændret.
     4. `fieldCount >= targetCount`: `phase = "finished"`, events `["end"]`.
     5. Ellers nyt felt (`limb = "hand"`, `shownAt = now`, `expiresAt = Infinity`) fra `squatPosition`, `fieldCount + 1`, og ved dual task et nyt tal fra felt nummer 2. Ingen events.
   - `validateSquat(setup, settings, surfaces, camera): string[]`: `validateWallAndCamera`, plus
     - `"The wall area does not reach down to the squat field."` når `squat.heightCm − radius − margen < bottomAboveFloorCm`, eller feltet ikke kan ligge inden for vægområdets højde.
     - `"The wall area is too narrow for the squat field this far from the middle."` når `sideCm + radius + margen > widthCm / 2`.
   - `squatExamples(setup, settings): FrameField[]`: venstre og højre felt (ét felt ved `sideCm = 0`).
   - `formatSquatResult(state): string`: `"Squats reached h/s"` og ved dual task `" · Numbers shown n"`.
   - `squatProgress(state): string`: `"Squat n of N"` (n er det aktuelle eller sidst viste felt, mindst 1 under kørsel).
4. Completion: tests i `src/lib/squat.test.ts`: første felt efter pausen ved fødderne og skiftevis side (S1), feltet løber ikke ud selv efter lang tid (S2), ramt og spring over tæller rigtigt, og slutlyd efter sidste gentagelse og pause (S3), resultatet har ingen tider (S4), validering af højde og bredde.

### 3. Create Module - `src/lib/sound-test.ts`

1. Responsibility: reglerne for lydtesten.
2. Constants: `SOUND_COUNT = { min: 3, max: 30, step: 1 }`, `SOUND_PAUSE_MS = 1500`, `MAX_SAME_DIRECTION_IN_ROW = 2`.
3. Methods:
   - `nextDirection(directions: Direction[], recent: Direction[], rng): Direction`: tilfældig blandt `directions`. Var de sidste `MAX_SAME_DIRECTION_IN_ROW` ens, vælges blandt de andre.
   - `createSound(settings, placement, now, rng): Step`: `createRun(...)` med `program = "sound"`, `durationMs = endsAt = Infinity`, `pauseMs = SOUND_PAUSE_MS`, `targetCount = count` (begrænset). Fase `positioning`.
   - `tickSound(state, setup, now, rng): Step`
     1. Ikke `running`, en lyd venter på svar, eller `now < nextFieldAt`: uændret.
     2. `fieldCount >= targetCount`: `finished`, events `["end"]`.
     3. Ellers en ny `Cue` med `nextDirection`, `fieldCount + 1`, `recentDirections` opdateret, og ved dual task et nyt tal fra lyd nummer 2. Events `["cue"]`.
   - `answerCue(state, direction, now): Step`: kun under `running` med en lyd. `answers[cue.direction].played + 1` og `right + 1`, når `direction === cue.direction`. `cue = null`, `nextFieldAt = now + pauseMs`. Ingen events.
   - `validateSound(setup, surfaces): string[]`: kun `"Choose the surface that covers the measured wall area."`, når vægområdet mangler (figur og tal vises der). Kameraet kræves ikke (L5).
   - `formatSoundResult(state): string`: `"Correct r/p (Left a/b · Right c/d)"` med de valgte retninger i rækkefølgen venstre, midt, højre, og ved dual task `" · Numbers shown n"`.
   - `soundProgress(state): string`: `"Sound n of N"`.
4. Completion: tests i `src/lib/sound-test.ts`'s `sound-test.test.ts`: første lyd efter pausen med `"cue"` (L1), aldrig tre ens i træk og kun valgte retninger (L1), næste lyd først efter svar og pause (L2), svar tælles rigtigt/forkert pr. retning, et svar uden lyd ignoreres, nyt tal ved hver lyd ved dual task (L3), resultatteksten (L4), validering (L5, ændret i opgave 12), slut efter sidste lyd.

### 4. Create Module - `src/lib/programs.ts`

1. Responsibility: ét stabilt interface til programmerne.
2. `ProgramRules` som i Entities, plus `zones(setup, settings): SideZone[] | undefined`.
3. `PROGRAMS: Record<Program, ProgramRules>`:
   - `reach`: label "Coordination", `needsCamera: true`, `create = createRun`, `tick`, `validate = validateSetup`, `examples = reachExamples`, bånd for de valgte lemmer fra `placement`, zoner fra `sideZones`, fremskridt `"${formatClock(endsAt − now)} left"`, resultat `formatResult`.
   - `squat`: label "Squat", `needsCamera: true`, funktionerne fra opgave 2, ingen bånd og zoner.
   - `sound`: label "Sound direction", `needsCamera: true` og `pointing: true` (ændret i opgave 12), funktionerne fra opgave 3, ingen eksempler, bånd og zoner.
4. Completion: test i `src/lib/programs.test.ts`: hvert program kan oprettes, startes med `confirmPosition` og stoppes med `stopRun`, og `result` giver en tekst. `reach` giver samme tilstand som `createRun`.

### 5. Update Module - `src/lib/coordination-sounds.ts`

1. Responsibility: lyden fra en retning.
2. Methods:
   - `play(event)` tager `Exclude<RunEvent, "cue">`.
   - `playFrom(direction: Direction): void`: tre støjstød på 60 ms med 90 ms mellemrum, båndbegrænset med et båndpasfilter (2 kHz, Q 0,7), gennem en `StereoPannerNode` med `pan` −1, 0 eller 1 og en `GainNode` (samme `VOLUME`). Støjen laves én gang pr. `AudioContext` som en buffer på 0,1 s.
3. Completion: manuel afprøvning med knapperne "Test left/middle/right" (opgave 7).

### 6. Update Hook - `src/components/coordination/useCoordinationRun.ts`

1. Responsibility: køre det valgte program.
2. Ændringer:
   - `placement = resolvePlacement(settings.customer, setup)` og `runSetup = withPlacement(setup, placement)`. `runSetup` bruges overalt, hvor hooket i dag bruger `setup` (ramme, figur, masker). Effekten for figurens størrelse lytter på `runSetup.personWidthCm/personHeightCm`.
   - `rules = PROGRAMS[settings.program]`. `problems` = `rules.validate(...)` + remote + "for små felter" (kun når `rules.needsCamera`, med `rules.examples`).
   - `start`: uden `rules.needsCamera` begynder kørslen straks uden at tænde kameraet.
   - `beginRun`: `rules.create(settings, placement, now, Math.random)`. Uret kalder `PROGRAMS[state.program].tick`.
   - `apply`: `"cue"` spilles med `sounds.playFrom(next.cue.direction)`. Andre events som før.
   - Effekten "kameraet stoppede" gælder kun programmer med `needsCamera`.
   - Nyt i `CoordinationRun`: `rules`, `placement`, `runSetup`, `skip()`, `answer(direction)`, `testSound(direction)` (låser lyden op og spiller retningen) og `setCustomer(patch)`.
   - `reset()` sætter også `settings.customer = emptyCustomer()`.
3. Completion: typetjek og manuel afprøvning af alle tre programmer.

### 7. Update Component - `CoordinationScreen.tsx`, `WallDiagram.tsx`, `CameraFieldView.tsx`

1. Responsibility: Annikas skærm for alle tre programmer.
2. Panel øverst (`ProgramBar`), synligt i alle faneblade:
   - "Program": `Choice` med Coordination, Squat og Sound direction. Låst under kørsel.
   - "New customer" (`run.reset`).
3. Setup: som før, plus ét afsnit "Person" nederst (`PersonSettings`). **Ændret 9. december 2026 efter ønske fra kravstilleren**: højden skulle kun indstilles ét sted, ikke både øverst og i "Standard person".
   - "Height": kundens højde (tal i cm med `CmField` og en slider i `CUSTOMER_HEIGHT_CM`). Den ændrer `RunSettings.customer.heightCm` og gemmes ikke. Hjælpetekst: `"Figure ${h} cm · Hands ${min}-${max} cm · Feet ${min}-${max} cm · this customer, not saved"`, eller `"… · the standard person"`, når der ikke er indtastet en højde.
   - "Save as standard": gemmer den aktuelle højde og bredde som showets standardperson (`personHeightCm`/`personWidthCm`) og nulstiller kundens højde. Kun aktiv, når en kundehøjde er indtastet. Det er PO's eget valg af klinikkens standard, ikke en gemt kunde.
   - "Width": figurens bredde. Værdien er figurens aktuelle bredde. Ændringen gemmes i showets standardperson, omregnet til standardhøjden (`personWidthCm = v * personHeightCm / heightCm`), så figuren får præcis den valgte bredde.
   - Højde og bredde kan ændres, mens figuren er oppe, men ikke under selve kørslen.
4. Settings, kun for det valgte program:
   - Coordination: som før, plus "Hand height" og "Foot height" (slidere med to håndtag i `HAND_LIMITS_CM`/`FOOT_LIMITS_CM`, kun for de valgte lemmer) med en "Reset"-knap, der sætter båndet tilbage til kundens højde.
   - Squat: Field size (sværhedsgraderne), "Squats" (`SQUAT_REPS`), "Field height" (`SQUAT_HEIGHT_CM`, teksten "middle of the field above the floor"), "Distance from the middle" (`SQUAT_SIDE_CM`, 0 = "between the feet"), "Time to stand up" (`SQUAT_REST_MS`).
   - Sound direction: "Directions" (`Choice`: "Left and right", "Left, middle and right"), "Sounds" (`SOUND_COUNT`), "Test the speakers" med tre knapper og teksten "Use two speakers to the left and right of the customer, or headphones."
   - Dual task for alle tre.
   - Tegningen viser programmets eksempelfelter og bånd.
5. Run:
   - Squat under kørsel: knappen "Skip" ("The customer could not reach it: counts as not reached").
   - Lydtest under kørsel: tre store knapper Left, Middle (kun ved tre retninger), Right, aktive når en lyd venter på svar, med teksten "Where did the customer point?" og "Keys: ← ↓ →". Mellem lydene: "Listen…".
   - Fremskridt fra `rules.progress` i stedet for uret alene. Resultat fra `rules.result`.
   - "What the camera sees" vises kun for programmer med `needsCamera`.
6. Skærmen åbner på Run, når `problems` er tom, ellers på Setup.
7. `WallDiagram` og `CameraFieldView`: `bands?: Band[]` i stedet for `Limb[]`.
8. Constraints: eksisterende UI-komponenter, engelsk tekst, ingen nye pakker.
9. Completion: alle indstillinger kan vælges, og tegningen følger kundens højde og båndene (K1, K2).

### 8. Update Editor - `src/routes/index.tsx`

1. Kun ledningsføring: `CoordinationScreen` får `run.runSetup` til tegninger og figur, hvor den før fik `coordination`. Ingen andre ændringer. `reset` ved skift af show dækker K3.

### 9. Afprøvning i lokalet (tilføjes til opgave 13 i det tidligere canvas)

1. Squat: om ben og krop giver ramt, før hænderne når feltet, ved 0 cm og 30 cm fra midten og ved 20 og 40 cm højde.
2. Lydtest: om kunder kan skelne venstre, midt og højre med klinikkens højttalere, og om lydstyrken er behagelig.
3. Resultatet skrives i `spdd/analysis/` og bruges med `/spdd-prompt-update`.

### 10. Sync efter generering (9. december 2026)

Skrevet tilbage i canvas efter koden (`/spdd-sync`). Afvigelserne er små, og ingen ændrer adfærd i forhold til Requirements.

1. **Opgave 1**: `formatResult` tager `Omit<Tally, "answers">`, fordi den kun læser hænder, fødder og tal. Så kunne de eksisterende tests bruges uændret. `settle` og `limbsUsed` eksporteres, så squat og programtabellen kan bruge dem.
2. **Opgave 1, følge**: håndbåndet følger nu standardpersonens højde. Et show, hvor standardpersonen er sat til andet end 175 cm, får et skaleret håndbånd (fx 160 cm giver 110-155 cm). Med standardværdien 175 cm er alt som før. Skal nævnes for Tobias, der indførte personfigurens højde.
3. **Opgave 2**: `validateSquat` tjekker kun feltets nederste kant, regnet med at et felt aldrig kan ligge under gulvet. Et tjek af den øverste kant blev droppet, fordi `squatPosition` alligevel holder feltet inde på væggen, og teksten ville være forkert.
4. **Opgave 7**: skærmen blev delt i flere filer for at holde `CoordinationScreen.tsx` overskuelig, og fordi lint-reglen `react-refresh/only-export-components` kræver, at hjælpefunktioner ligger uden for komponentfiler:
   - `CustomerBar.tsx`: programvalg, kundens højde og "New customer". (Senere delt i `ProgramBar.tsx` og `PersonSettings.tsx`, se opgave 7.3.)
   - `ProgramSettings.tsx`: ét panel pr. program, valgt gennem en tabel `PANELS: Record<Program, …>` (samme Polymorphism som `PROGRAMS`).
   - `parts.tsx`: `Section`, `Row`, `Choice`, `CmField`, `DiagramPanel`, flyttet fra `CoordinationScreen.tsx`.
   - `format.ts`: `seconds` og `clampTo`.
   - "New customer" i panellet er låst under en kørsel (også mens figuren er oppe), så et klik ikke afbryder en kunde ved en fejl.
5. **Opgave 8**: `index.tsx` behøvede ingen ændring. Skærmen henter `run.runSetup` selv, og `setup` er stadig showets gemte opsætning, som standardpersonen redigeres i.
6. **Verifikation**: 126 tests grønne (88 før), `tsc --noEmit` grønt, lint uden fejl i de ændrede filer, `vite build` grønt. Alle tre programmer er klikket igennem i en browser (headless Edge). Squat er kun afprøvet med unit-tests, fordi det kræver kamera. Safeguards 4 (netværk) og 5 (logning) er tjekket med grep: tomme.

### 11. Update Squat - felter ved fødderne eller også i skulderhøjde

Tilføjet 9. december 2026 efter ønske fra kravstilleren: PO skal kunne vælge, om felterne kun kommer ved fødderne, eller både ved fødderne og oppe i skulderhøjde, så øvelsen varierer.

1. Responsibility: squat-programmet kan blande lave felter (ved fødderne) og høje felter (i skulderhøjde).
2. Typer i `src/lib/coordination.ts`:
   - `SquatLevel = "feet" | "shoulders"`, `SquatLevels = "feet" | "both"`.
   - `SquatSettings.levels: SquatLevels` (standard `"feet"`, som før).
   - `Field.level?: SquatLevel` (kun squat-felter).
   - `CustomerProfile.shoulderCm: number | null` og `Placement.shoulderCm: number`. `shoulderFor(heightCm)` = 82 % af højden, rundet til nærmeste 5 cm (175 cm giver 145 cm). `null` følger højden.
   - `Tally.levels: Record<SquatLevel, { hit: number; shown: number }>`.
   - `RunState` får `squatLevels`, `shoulderCm` og `recentLevels`.
   - `settleField(tally, field, hit)` tæller som `settle` og desuden pr. niveau, når feltet har et. `registerHit`, `skipField` og `tick` bruger den.
3. `src/lib/squat.ts`:
   - `SHOULDER_LIMITS_CM = { min: 80, max: 200, step: 5 }` (slideren).
   - `nextLevel(levels, recent, rng)`: `"feet"` giver altid `"feet"`. Ved `"both"` tilfældigt, men højst to ens i træk (`MAX_SAME_LIMB_IN_ROW`).
   - `tickSquat`: hvert nyt felt får et niveau. Højden er `squatHeightCm` for `"feet"` og `shoulderCm` for `"shoulders"`. Side og afstand fra midten er de samme.
   - `validateSquat`: ved `"both"` desuden `"The wall area does not reach up to shoulder height (${cm} cm)."`, når feltets øverste kant er over vægområdet.
   - `squatExamples`: ved `"both"` også felterne i skulderhøjde.
   - `formatSquatResult`: ved `"both"` `"Squats reached 8/10 (Feet 5/6 · Shoulders 3/4)"`. Ved `"feet"` som før.
4. Skærmen: i Settings for Squat en `Choice` "Fields" med "By the feet" og "Feet and shoulders". Ved det sidste vises "Shoulder height" (slider med "Reset" til kundens højde, som hånd- og fodbåndet). Ellers ingen ændring.
5. Completion: tests for `shoulderFor`, `nextLevel`, at begge niveauer kommer og tælles hver for sig, valideringen i skulderhøjde og resultatteksten. Med `"feet"` er alle eksisterende squat-tests uændrede.

### 12. Update Sound test - kameraet ser, hvor kunden peger

Tilføjet 9. december 2026 efter ønske fra kravstilleren (analysen, "Tilføjelse 9. december 2026"). Erstatter, at PO registrerer retningen. L2 og L5 er ændret, og L6 er ny. Det, opgave 3 skriver om "PO registrerer" og "kameraet kræves ikke", gælder ikke længere.

1. Responsibility: kameraet registrerer, at kunden strækker armen til venstre, til højre eller op (midt), og svarer for kunden. PO skal ikke røre computeren.
2. Ny modul `src/lib/pointing.ts` (rene funktioner, vitest):
   - `Area = { left: number; right: number; bottom: number; top: number }` i væggens cm.
   - Konstanter (standardværdier, skal afprøves i lokalet): `ARM_REACH_SHARE = 0.45` (armens længde som andel af højden), `SIDE_LOW_SHARE = 0.5`, `SIDE_HIGH_SHARE = 1.05` (sideområdets højde som andel af højden), `UP_REACH_SHARE = 0.45` (hvor højt over hovedet), `BODY_GAP_CM = 5`, `UP_EXTRA_CM = 10` (op-området er så meget bredere end figuren til hver side), `DIGIT_CLEAR_CM = 15` (halv bredde af tallets område, der holdes fri).
   - `pointAreas(setup, directions, dualTask): Partial<Record<Direction, Area>>`: ud fra figuren (`personWidthCm`, `personHeightCm`) midt på vægområdet. Venstre: x fra midten − W/2 − `ARM_REACH_SHARE`·H til midten − W/2 − `BODY_GAP_CM`, y fra `SIDE_LOW_SHARE`·H til `SIDE_HIGH_SHARE`·H. Højre spejlet. Op: x midten ± (W/2 + `UP_EXTRA_CM`), y fra H + `BODY_GAP_CM` til H + `UP_REACH_SHARE`·H. Alle begrænset til vægområdet. Et område under 10 cm i bredde eller højde udelades.
   - `inArea(area, xCm, yCm, digitClear)`: ved dual task er tallets felt (midten ± `DIGIT_CLEAR_CM`, fra toppen og `DIGIT_TOP_MARGIN_CM + DIGIT_CM + 3` cm ned) ikke en del af noget område.
   - `buildPointMasks(camera, outputs, setup, wallCorners, directions, dualTask): Partial<Record<Direction, Uint8Array>> | null` med `buildAreaMask` (den hidtil private `buildWallMask` i `coordination-camera.ts`, nu eksporteret).
   - `PointWatch = { cueId: number; startedAt: number; leader: Direction | null; since: number; lastAt: number }`, `watchPointing(cueId, now)`.
   - `readPointFrame(watch, masks, cells, now): { watch: PointWatch; direction: Direction | null }`
     - Ignorér billeder før `startedAt + POINT_SETTLE_MS` (150 ms).
     - For hvert område: bevægelige celler og andel af områdets celler. Kandidaten er området med størst andel, når det har mindst `POINT_MIN_CELLS` (3) celler, en andel på mindst `POINT_MIN_SHARE` (0,12) og mindst `POINT_LEAD` (1,5) gange det næststørste områdes andel.
     - Samme kandidat inden for `POINT_GAP_MS` (200 ms) fortsætter. Ellers starter en ny. Har en kandidat holdt i `POINT_HOLD_MS` (200 ms), er det svaret.
   - `validatePointing(setup, directions, dualTask): string[]`: `"The wall area does not reach above the customer's head, so the camera cannot see Middle. Use left and right, or a taller wall area."` når op-området mangler. `"The wall area is too narrow to see the arms out to the side."` når venstre eller højre mangler.
3. `src/lib/sound-test.ts`:
   - `SOUND_ANSWER_MS = 5000`. `tickSound`: venter en lyd længere end det, tælles den som spillet uden rigtigt svar, `tally.noAnswer + 1`, og næste lyd kommer efter pausen (L6).
   - `validateSound(setup, settings, surfaces, camera, placement)`: `validateWallAndCamera` plus `validatePointing` (L5).
   - `formatSoundResult`: `" · No answer n"`, når n > 0.
4. `src/lib/coordination.ts`: `Tally.noAnswer: number`. `formatResult` tager kun de fem felter, den læser.
5. `src/lib/programs.ts`: `sound.needsCamera = true` og `ProgramRules.pointing: boolean` (sand for lydtesten), så hooket ved, at programmet svarer ved at pege, uden at teste på programmets navn. `ProgramRules.areas(setup, settings)` giver pegeområderne til tegningerne (tom for de andre).
6. `useCoordinationRun`: når `rules.pointing`, bygges masker for pegeområderne ved start. Ved hver ny lyd laves en ny baggrund (`tracking.rebase()`) og `watchPointing`. Hvert kamerabillede læses med `readPointFrame`, og et svar kaldes med `answerCue`. "For lille til kameraet" gælder også pegeområderne (færre end `POINT_MIN_CELLS` celler).
7. Skærmen:
   - Run for lydtesten: "Listening for where the customer points…" og "The camera answers when the customer points left, right or up." Knapperne bliver mindre under overskriften "If the camera misses it".
   - Pegeområderne tegnes stiplet med navn på tegningen i Settings og på kamerabilledet.
   - Settings: teksten "The camera sees the arm: out to the left, out to the right, or up for the middle."
8. **Sync efter generering**: `pointAreas(setup, directions)` og `validatePointing(setup, directions)` tager ikke `dualTask`. Tallets felt trækkes fra i `buildPointMasks`, så tegningerne viser hele området. Konstanten `MIN_AREA_CM = 10` er tilføjet for "et område under 10 cm udelades". PO's knapper er små og står under "If the camera misses it". Piletasterne virker stadig. 142 tests grønne.
9. Completion: tests for `pointAreas` (størrelse og spejling, op-området udelades ved lav væg, tallets felt holdes fri), `readPointFrame` (svar efter hold, ingen svar ved bevægelse i flere områder, ignorerer de første 150 ms, glemmer en kandidat efter en pause), `tickSound` med tidsgrænsen og `validateSound` med kamera. Manuel afprøvning i lokalet (opgave 9) afgør konstanterne.

### 13. Rettelser efter `/spdd-code-review` (9. december 2026)

Fra reviewet `spdd/review/GGQPA-XXX-202612092127-[Review]-squat-sound-test-customer-setup.md`.

1. **Kundens størrelse ændret, mens figuren er oppe** (bekræftet fejl, bryder K1 og L2): `startNow` lægger den aktuelle placering (`handCm`, `footCm`, `shoulderCm`) ind i kørslen og bygger pegeområderne igen, før `confirmPosition`. Start er ikke mulig, så længe `problems` ikke er tom, heller ikke mens figuren er oppe, og problemerne vises på skærmen i den fase.
2. **Lydstyrke**: lydtestens støjstød bruger `VOLUME`, som opgave 5 siger (koden brugte det dobbelte). Kunder med hjernerystelse kan være lydfølsomme. Lydstyrken skrues op i Windows.
3. **"Test the speakers"** er låst under en kørsel. Knapperne viser de valgte retninger (opgave 7.4 rettes til det).
4. **`coordination-camera.ts`**: Safeguard 3 og Structure tillader nu én ændring: `buildWallMask` er eksporteret som `buildAreaMask` til pegeområderne (opgave 12).
5. **Polymorphism i skærmen** (Norm 2): hjælpeteksten i Run kommer fra `ProgramRules.runHint` i stedet for en `if` på programmet. `ProgramRules.hint` (teksten under programvalget) og `PROGRAM_ORDER` (rækkefølgen på skærmen) tilføjes til opgave 4.
6. Forældede kommentarer fra før opgave 12 rettes, og grenen uden kamera i `start` fjernes, fordi alle programmer nu kræver kameraet.
7. Teksten ved højttalertesten nævner igen hovedtelefoner.
8. **Ikke rettet, bevidst**: `validateSound` tager ikke `placement`, fordi hooket giver den opsætning, der allerede har kundens figur. Pegeområderne har ingen navne på kamerabilledet, fordi SVG'en er strakt (`preserveAspectRatio="none"`), og tekst ville blive forvrænget. Tegningen i Settings har navnene. En arm, der tages ned efter et svar, kan muligvis tælle som svar på næste lyd. Det afgøres ved afprøvningen i lokalet (opgave 9).

### 14. Update Sound test - siddende kunde, afstand fra kroppen, svarlyd og præcision (10. december 2026)

Synkroniseret fra koden efter en arbejdssession. Analysen er `spdd/analysis/GGQPA-XXX-202612101155-[Analysis]-sound-test-precision-seated-pointing.md`. Ændrer opgave 12 og Safeguard 1 og 5. 147 tests grønne.

1. **Afstand fra kroppen**: `SoundSettings.gapCm` (standard 5 = `BODY_GAP_CM`, `SOUND_GAP_CM = { min: 0, max: 80, step: 5 }` i `pointing.ts`). Venstre: x fra midten − W/2 − gap − (`ARM_REACH_SHARE`·H − `BODY_GAP_CM`) til midten − W/2 − gap. Højre spejlet. Op: y fra hoved + gap til hoved + gap + (`UP_REACH_SHARE`·H − `BODY_GAP_CM`). Områderne beholder deres størrelse ved enhver afstand. Ved gap > `BODY_GAP_CM` siger `validatePointing` `"The wall area is too narrow to see the arms out to the side. Bring the fields closer to the body."`
2. **Siddende kunde**: `SoundSettings.sitting` (standard `true`). `PointPose = { gapCm, sitting }`, `STANDING` som standard, og `bodyHeights(h, sitting)` giver `head`, `sideLow`, `sideHigh`. Stående: H, `SIDE_LOW_SHARE`·H, `SIDE_HIGH_SHARE`·H. Siddende: `SEAT_CM` (45) + `SEATED_HEAD_SHARE` (0,52)·H, `SEAT_CM` + `SEATED_SIDE_LOW_SHARE` (0,15)·H og hoved + `SEATED_ABOVE_HEAD_SHARE` (0,05)·H. `pointAreas`, `buildPointMasks` og `validatePointing` tager `PointPose` i stedet for kun retningerne, og `programs.ts`, `sound-test.ts` og hooket giver `settings.sound`.
3. **Svarlyd**: `RunEvent` får `"answered"`. `answerCue` giver `events: ["answered"]` ved det første svar på en lyd, ens for rigtigt og forkert. `CueSounds` spiller to korte sinustoner (784 Hz 90 ms, 1175 Hz 140 ms), midt i stereobilledet og med `VOLUME`. Hooket spiller den som alle andre hændelser.
4. **Bedre registrering af midten**:
   - `UP_REACH_SHARE` 0,45 → 0,3, fordi en løftet arm når ca. 0,26·H over hovedet.
   - `PointWatch` får `evidence` (udglattet andel og antal celler pr. område) og `at` (sidste billede). `readPointFrame` vægter hvert billede med `exp(−Δt / POINT_SMOOTH_MS)`, `POINT_SMOOTH_MS = 120`, og afgør kandidat, føring og hold på de udglattede værdier. Tærsklerne `POINT_MIN_CELLS`, `POINT_MIN_SHARE`, `POINT_LEAD`, `POINT_HOLD_MS` og `POINT_GAP_MS` er uændrede.
5. **Skærmen**: `SoundBodyControls` i `ProgramSettings.tsx` med kontakten "Customer sits" og slideren "Distance from the body". Den vises i lydtestens Settings og på Run under "What the camera sees". Den er aktiv, når der ikke køres, og under positioning, og låst under kørslen. Pegeområderne på kamerabilledet følger med med det samme. Maskerne bygges igen ved Start (opgave 13.1).
6. **Kamerakalibrering** (`CameraCalibration.tsx`): håndtag med sigtekorn og nummeret ved siden af, et forstørrelsesglas (5×, 180 px) med kryds på det valgte hjørne i det modsatte hjørne af billedet og piletaster (0,1 % af billedet, med Shift 1 %). Afbildningen med fire hjørner er uændret.
7. Completion: tests for afstand (områderne flytter sig med samme størrelse, besked om at rykke tættere på), siddende kropshøjder, svarlyd ved rigtigt og forkert og ingen svarlyd uden ventende lyd, op-områdets nye højde og et svar på midten, selvom skulderen hvert tredje billede fører i sideområdet. Afprøvning i lokalet (opgave 9) skal bekræfte stolens højde, siddende andele og at midten registreres.
8. **Kendt begrænsning**: linseforvrængning kan ikke rettes med fire hjørner. Felter midt i billedet kan ligge et par centimeter forkert. Næste skridt, hvis det er nødvendigt: kalibrering med flere punkter.

## Norms

1. Som i det tidligere canvas: TypeScript strict, ingen `any`, engelsk UI-tekst, korte JSDoc-kommentarer, der forklarer hvorfor.
2. **Polymorphism frem for if/switch**: hook og skærm vælger adfærd gennem `PROGRAMS[program]`. Kun knapper, der kun findes i ét program, må teste på programmet.
3. **Ren logik først**: regler i `src/lib` uden React, DOM, kamera eller lyd. Tid og tilfældighed som argumenter. Hvert nyt modul har en `*.test.ts`.
4. **Konstanter**: standardværdier, klinikken skal bekræfte, står øverst i det modul, de hører til, med en kommentar.
5. **Ingen logning** af kørsler, svar, kundens højde eller resultater.
6. **Git**: små commits i rækkefølgen fra Operations på `feature/coordination-program`. Ingen force push, rebase eller amend (Lovable). Intet merges til `main` uden aftale.

## Safeguards

1. **Funktionelle begrænsninger**
   - Squat-felter løber aldrig ud. Kun ramt eller PO's spring over afgør dem. Resultatet indeholder ingen tider (S2, S4).
   - Lydtesten spiller én lyd ad gangen. Næste lyd kommer først efter svar og pause. Kun det første svar på en lyd tæller (L2).
   - Samme retning højst to gange i træk.
   - Lydtesten giver ingen lyd, der afslører rigtigt eller forkert. Svarlyden er ens for begge og spilles midt i stereobilledet (opgave 14.3).
2. **Kundedata**
   - Kundens højde og justeringer ligger kun i `RunSettings.customer` i React-state. De gemmes aldrig i showet, i fortrydelseshistorikken, i `localStorage` eller i logs. "New customer" og åbning af et andet show nulstiller dem (K3).
   - Showets `personWidthCm`/`personHeightCm` ændres kun fra "Width" og "Save as standard" i afsnittet "Person" i Setup, aldrig af sig selv, når kundens højde ændres.
3. **Integration**
   - Koordinationsprogrammet med standardværdier opfører sig som før. De eksisterende tests består uden ændrede forventninger (K4).
   - `CoordinationFrame`, `SyncMessage`, `CoordinationOverlay`, `SpatialEngine` og tidslinjen ændres ikke. `coordination-camera.ts` ændres kun ved, at `buildWallMask` eksporteres som `buildAreaMask` (opgave 12 og 13.4).
   - Gamle shows åbner uændret. `upgradeCoordination` ændres ikke.
4. **Sikkerhed og privatliv**: `grep -rn "supabase\|fetch(" src/lib/coordination* src/lib/squat* src/lib/sound-test* src/lib/programs* src/components/coordination` skal være tomt. Start er blokeret, mens remote er forbundet.
5. **Standardværdier, som klinikken skal bekræfte**
   - Kundens højde 90-220 cm. Håndbånd 120-170 cm ved 175 cm, skaleret med højden. Fodbånd 10-35 cm.
   - Squat: 10 gentagelser (1-30), feltets midte 20 cm over gulvet (10-120), 30 cm fra midten (0-100), 3 s til at rejse sig (1-10 s).
   - Lydtest: 10 lyde (3-30), venstre/højre som standard, 1,5 s pause efter svar, tre støjstød på 60 ms.
   - Lydtest (opgave 14): kunden sidder som standard, stol 45 cm, afstand fra kroppen 5 cm (0-80), op-området 0,3 × højden over hovedet.
6. **Fejlhåndtering**: problemer vises som korte sætninger, og Start er deaktiveret med grunden synlig. Teksterne i opgave 1-3 bruges ordret.
7. **Tekniske begrænsninger**
   - Squat-felter registreres som bevægelse foran feltet. Ben og krop kan give ramt (opgave 9).
   - "Midt" er en fantomkilde mellem to højttalere.
   - Lydtesten er et værktøj til øvelse og observation, ikke til diagnose (analysen, medicinsk udstyr).
