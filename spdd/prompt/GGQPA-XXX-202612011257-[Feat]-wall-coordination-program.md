# Koordineringsprogram på væggen (Aarhus Osteopati, Odense)

## Requirements

Byg et koordineringsprogram i Prism, som PO på en osteopatklinik kan sætte op og starte for en kunde. Programmet viser et fikseringspunkt i midten og ét felt ad gangen ude i siden af væggen. Kunden rammer feltet med hånd eller fod. Kameraet i loftet registrerer ramt, programmet giver lyd og viser bagefter resultatet som ramt/vist for hænder og fødder. Intet om kunden gemmes, og intet forlader computeren.

**Afgrænsning:**

- Bygges oven på `origin/feature/camera-tracking` på en ny branch `feature/coordination-program` fra den branch. `main` ændres ikke.
- Én væg, én projektor, ét kamera i loftet og én kunde i billedet.
- "Ramt" betyder i denne version, at kameraet registrerer bevægelse i feltets område, mens feltet vises (se analysen). Registreringen er udskiftelig.
- Shows, tidslinje og rumlyd virker som før. Programmet ændrer ikke showets flader, tidslinje eller lyd.

**Beslutninger taget 1. december 2026 (efter analysen):**

- PO vælger hænder, fødder eller begge.
- "Hastighed" er ét valg, der styrer både, hvor længe et felt vises, og pausen før næste felt. PO vælger den med en slider fra langsom til hurtig (tid pr. felt 5,0-1,0 s; pausen er 40 % af den tid).
- PO vælger den samlede tid med en slider (30 s til 10 min i trin på 30 s).
- Hastighed og samlet tid blev ændret fra faste valg til slidere 1. december 2026 efter ønske fra kravstilleren, så testen er mere fleksibel.
- Samme dag tilføjet: felterne vises på kamerabilledet, en vægflade kan tilføjes fra Setup, og "New coordination show" laver et færdigt show (opgave 14-16). Programmet bruger stadig én flade som vægområde ad gangen.
- Opsætning (vægområde og mål i cm) gemmes i showet, som kamerakalibreringen gør. Kundedata gemmes ikke.
- **Synkroniseret 9. december 2026 med commit `e1cc888`** (lavet uden canvas først): en kørsel begynder med en personfigur i fuld størrelse midt på væggen, som viser kunden, hvor de skal stå. Kameraet melder, når kunden står på den, og PO trykker Start. Figurens bredde og højde gemmes i showet. "Afstand til siden" er en slider med to håndtag. Et nyt felt tæller først, når kameraet har set feltets eget lys falde til ro. Tallet ved dual task står øverst på væggen. Se opgave 17.
- Dyr er kun et forslag til dual task, og PO markerer ikke svar i programmet (kravstillerens svar).
- **Valgt i canvaset ud fra det svar, skal bekræftes**: første version bruger et **tal fra 1 til 9** i midten, som kunden siger højt. Det kræver ingen billeder og ingen licens. Resultatet viser, hvor mange tal der blev vist, og PO noterer selv, hvor mange der blev sagt rigtigt. Det afviger fra AC 5 og AC 6 ("dyr 4/5").

**Standardværdier, som klinikken skal bekræfte** (samlet ét sted i koden, så de er lette at ændre): feltstørrelser, højder, afstand ud til siden, tider pr. hastighed og pause efter et felt vises (se Safeguards 5).

## Entities

```mermaid
classDiagram
direction TB

class Project {
    +CameraConfig camera
    +CoordinationSetup coordination
}

class CoordinationSetup {
    +string|null wallSurfaceId
    +number widthCm
    +number heightCm
    +number bottomAboveFloorCm
    +number personWidthCm
    +number personHeightCm
}

class CameraConfig {
    +string outputId
    +Pt[]|null corners
    +number sensitivity
}

class Surface {
    +string id
    +string outputId
    +Pt[] corners
}

class RunSettings {
    +Limbs limbs
    +Difficulty difficulty
    +number fieldMs
    +boolean dualTask
    +number durationS
    +number sideMinCm
    +number sideMaxCm
}

class RunState {
    +RunPhase phase
    +Limbs limbs
    +boolean dualTask
    +number radiusCm
    +number sideMinCm
    +number sideMaxCm
    +number durationMs
    +boolean personInPlace
    +number visibleMs
    +number pauseMs
    +number fieldCount
    +number startedAt
    +number endsAt
    +Field|null field
    +number nextFieldAt
    +number|null digit
    +Limb[] recentLimbs
    +Tally tally
}

class Field {
    +number id
    +Limb limb
    +Side side
    +number xCm
    +number yCm
    +number radiusCm
    +number shownAt
    +number expiresAt
}

class Tally {
    +number handsHit
    +number handsShown
    +number feetHit
    +number feetShown
    +number digitsShown
}

class RunEvent {
    <<union>>
    start
    hit
    miss
    end
}

class CoordinationFrame {
    +string outputId
    +Pt[] wallCorners
    +number widthCm
    +number heightCm
    +number bottomAboveFloorCm
    +CenterMark center
    +FrameField|null field
}

class FieldMask {
    +Uint8Array cells
    +number size
}

Project "1" *-- "0..1" CoordinationSetup : opsætning
Project "1" *-- "0..1" CameraConfig : kalibrering
CoordinationSetup "1" --> "1" Surface : wallSurfaceId peger på vægområdet
RunSettings --> RunState : createRun
RunState "1" *-- "0..1" Field : aktuelt felt
RunState "1" *-- "1" Tally : optælling
RunState --> RunEvent : tick / registerHit / stopRun giver
RunState --> CoordinationFrame : toFrame
Field --> FieldMask : buildFieldMask (med CameraConfig og Surface)
```

**Typer** (`src/lib/coordination.ts`):

- `Limbs = "hands" | "feet" | "both"`, `Limb = "hand" | "foot"`, `Side = "left" | "right"`
- `Difficulty = "easy" | "normal" | "hard"`
- `RunSettings.fieldMs`: hvor længe et felt vises i ms (hastigheden). `RunSettings.durationS`: samlet tid i sekunder.
- `RunPhase = "positioning" | "running" | "finished"` (synkroniseret 9. december 2026)
- `CenterMark = { kind: "person"; widthCm: number; heightCm: number } | { kind: "digit"; value: number } | null` (synkroniseret 9. december 2026; var `{ kind: "dot" }`)
- `FrameField = { xCm: number; yCm: number; radiusCm: number; limb: Limb }`
- `RunEvent = "start" | "hit" | "miss" | "end"`
- `Step = { state: RunState; events: RunEvent[] }`

**Koordinater:** felter angives i cm i vægområdet. `xCm` måles fra vægområdets venstre kant, og `yCm` måles fra gulvet. Vægområdet er en eksisterende flade (Surface), som PO har lagt præcist over et rektangel på væggen. Dens fire hjørner giver omregningen mellem cm og lærred.

**Konservativt:** `CameraConfig`, `Surface`, `OutputSnapshot` og `MotionGrid` ændres ikke. `Project` får ét valgfrit felt (`coordination`), og `SyncMessage` får én ny variant.

## Approach

1. **Tilstand i Prism med egen skærm**
   - En ny visning `"coordination"` i værktøjslinjen (ved siden af Stage, Room, Editor, Timeline, Effects) viser PO's skærm: opsætning, indstillinger, start/stop, status og resultat.
   - Al logik ligger i nye filer under `src/lib/` og `src/components/coordination/`. `index.tsx` får kun den nødvendige ledningsføring (state, ét hook-kald, én visning, én knap).
   - Begrundelse: genbruger projektorvinduer, kalibrering og kamera uden at gøre editoren større end nødvendigt (analysen, Key Design Decisions).

2. **Ren logik som tilstandsmaskine**
   - `src/lib/coordination.ts` er rene funktioner uden React, DOM eller kamera: `createRun`, `tick`, `registerHit`, `stopRun`, `toFrame`, `validateSetup`, `formatResult`. Tid (`now`) og tilfældighed (`rng`) gives som argumenter, så alt kan testes med vitest.
   - Hver funktion returnerer `{ state, events }`. Hændelserne (`start`, `hit`, `miss`, `end`) er det eneste, der udløser lyd.

3. **Visning kun i projektorvinduet**
   - Editoren sender en `CoordinationFrame` over den eksisterende lokale `BroadcastChannel` som en ny besked `{ type: "coordination", frame }`. Showets `OutputSnapshot` røres ikke.
   - Projektorvinduet lægger et sort lag over showet og tegner punkt/tal og felt i et element, der er warpet med `quadMatrix` til vægområdets hjørner. Felterne er derfor runde og har den rigtige størrelse i cm på væggen, også hvis projektoren står skævt.
   - Samme mønster som kalibreringslaget på kamerabranchen: midlertidigt indhold, der kun findes i det, projektoren får.

4. **Registrering af ramt**
   - For hvert nyt felt bygges en maske over kameragitteret (64 × 48): celler, hvis midtpunkt via `cameraToCanvas` og vægområdets hjørner lander inden for feltets radius plus en margen.
   - `useCameraTracking` får en `subscribe`, så programmet får gitteret efter hver analyse uden at tage kameraet fra resten af Prism, og en `rebase`, der gør det aktuelle billede til ny baggrund.
   - Feltets eget lys: 200 ms efter et felt vises, nulstilles baggrunden (`rebase`), og registreringer før 300 ms efter visning ignoreres. Det er nødvendigt, fordi baggrunden kun følger bevægelige celler langsomt (2 % pr. analyse), så et nyt felt ellers ville tælle som bevægelse i flere sekunder.
   - Ramt kræver mindst 2 bevægelige celler i masken (samme grænse som `MIN_CELLS` på branchen). Første registrering afgør feltet (AC 9).
   - Registreringen ligger bag ét kald (`registerHit(state, now)`), så den kan skiftes ud med anden hardware senere.

5. **Lyd uden om rumlyden**
   - `src/lib/coordination-sounds.ts` danner fire korte lyde med Web Audio (oscillatorer, ingen filer) i sin egen `AudioContext` på computerens standardlydudgang. `SpatialEngine` røres ikke.

6. **Opsætning i showet, kundedata kun i hukommelsen**
   - `CoordinationSetup` gemmes i `Project.coordination` og læses med `upgradeCoordination`, så gamle shows åbner uændret.
   - `RunSettings` og `RunState` findes kun i React-state og refs. De gemmes aldrig i showet, i fortrydelseshistorikken, i `localStorage` eller i loggen.

7. **Validering og fejl**
   - Prism har ingen global fejlhåndtering til dette. Programmet viser i stedet tydelige grunde på PO's skærm og deaktiverer Start, så længe der er problemer (`validateSetup`). Kamerafejl vises med de eksisterende tekster fra `useCameraTracking`.
   - Startbetingelser: kameraet er kalibreret, vægområdet er valgt og ligger på kameraets projektor, målene er gyldige, vægområdet dækker hånd- og fodhøjderne for de valgte lemmer, og remote er ikke forbundet.

8. **Arbejdsgang for en kørsel**
   - Start: lyden `start` spilles, og timeren starter. Projektoren viser punktet (eller et tal ved dual task). Efter en pause vises første felt.
   - Ramt: lyden `hit` spilles, feltet forsvinder, og næste felt kommer efter pausen.
   - Feltets tid går ud: lyden `miss` spilles, og feltet forsvinder.
   - Den samlede tid går: lyden `end` spilles, og resultatet vises for PO. Projektoren bliver sort.
   - PO stopper: resultatet indtil da vises. Projektoren bliver sort. Ingen slutlyd.
   - Et felt, der stadig vises ved slut eller stop, tæller hverken som vist eller ramt. Et felt startes ikke, hvis det ikke kan nå at udløbe før sluttiden.
   - "Ny kunde" nulstiller resultatet. Indstillingerne bliver stående, men gemmes ikke.

## Structure

### Inheritance Relationships

1. Ingen klassehierarkier. Projektet bruger typer, rene funktioner og React-hooks.
2. `SyncMessage` (union) får varianten `{ type: "coordination"; frame: CoordinationFrame | null }`.
3. `StageView` (union) får værdien `"coordination"`.
4. `Project` får det valgfrie felt `coordination?: CoordinationSetup`.

### Dependencies

1. `src/routes/index.tsx` (Studio) kalder `useCoordinationRun` og viser `CoordinationScreen`, når `view === "coordination"`.
2. `useCoordinationRun` afhænger af `src/lib/coordination.ts`, `src/lib/coordination-camera.ts`, `src/lib/coordination-sounds.ts`, af `CameraTracking` (`subscribe`, `rebase`, `on`, `start`) fra `useCameraTracking` og af editorens `BroadcastChannel`.
3. `src/lib/coordination-camera.ts` afhænger af `cameraToCanvas` og `GRID_W`/`GRID_H` fra `src/lib/motion.ts` og af `quadToUnit` og `uvToStage` fra `src/lib/warp.ts`.
4. `src/routes/output.tsx` afhænger af `CoordinationOverlay`, som afhænger af `quadMatrix` fra `src/lib/warp.ts` og typerne fra `src/lib/coordination.ts`.
5. `src/lib/coordination.ts` afhænger kun af `Surface` og `Pt` (typer).
6. Ingen ny fil importerer `@/integrations/supabase` eller noget andet, der bruger netværk.

### Layered Architecture

1. Domænelogik (`src/lib/coordination.ts`): regler for kørslen, felter, optælling, validering og resultat. Rene funktioner.
2. Kamera-tilpasning (`src/lib/coordination-camera.ts`): omregning fra felt i cm til maske over kameragitteret og optælling af bevægelse i masken. Rene funktioner.
3. Lyd (`src/lib/coordination-sounds.ts`): fire signallyde.
4. Styring (`src/components/coordination/useCoordinationRun.ts`): kører uret, forbinder kamera, logik, lyd og projektorbeskeder og giver PO's skærm en tilstand.
5. Visning for PO (`src/components/coordination/CoordinationScreen.tsx`): opsætning, indstillinger, start/stop, status og resultat.
6. Visning på væggen (`src/components/coordination/CoordinationOverlay.tsx` i `src/routes/output.tsx`): sort lag, punkt/tal og felt.
7. Data (`src/lib/types.ts`, `src/lib/sync.ts`): `CoordinationSetup` i showet og beskeden til projektorvinduet.

## Operations

Rækkefølgen følger afhængighederne. Hver opgave er færdig, når dens kriterium er opfyldt, og `npm run test`, `npm run lint` og `npx tsc --noEmit` er grønne.

### 1. Opret branch

1. Responsibility: arbejdet foregår uden at ændre `main`.
2. Logic:
   - `git fetch origin` og `git switch -c feature/coordination-program origin/feature/camera-tracking`.
   - Kør `npm install` og `npm run test` og tjek, at branchens egne tests er grønne, før noget ændres.
3. Completion: branchen findes lokalt, og testene er grønne. Intet pushes uden aftale.

### 2. Update Type - `CoordinationSetup` i `src/lib/types.ts`

1. Responsibility: opsætningen af vægområdet, gemt i showet.
2. Attributes:
   - `wallSurfaceId: string | null` - fladen, der dækker det rektangel på væggen, der måles på
   - `widthCm: number` - vægområdets bredde i cm
   - `heightCm: number` - vægområdets højde i cm
   - `bottomAboveFloorCm: number` - afstand fra gulvet til vægområdets nederste kant i cm
3. Methods:
   - `defaultCoordination(): CoordinationSetup` giver `{ wallSurfaceId: null, widthCm: 300, heightCm: 200, bottomAboveFloorCm: 0 }`.
   - `upgradeCoordination(setup?: Partial<CoordinationSetup>): CoordinationSetup`
     - Logic: start fra `defaultCoordination()`. `wallSurfaceId` beholdes kun, hvis det er en streng. `widthCm` og `heightCm` begrænses til 50-1000, og `bottomAboveFloorCm` til 0-300. Ugyldige tal (ikke endelige) erstattes af standardværdien.
4. Constraints: `Project` får `coordination?: CoordinationSetup`. `version` i `buildProject` ændres ikke (samme som `camera` på branchen).
5. Completion: et show uden `coordination` åbner og får standardværdierne. Test i `src/lib/coordination.test.ts`.

### 3. Create Module - `src/lib/coordination.ts`

1. Responsibility: alle regler for en kørsel som rene funktioner.
2. Constants (ét sted, med en kommentar om, at klinikken skal bekræfte dem):
   - `SIZES_CM: Record<Difficulty, number>` (diameter) = `{ easy: 30, normal: 18, hard: 10 }`
   - `FIELD_MS = { min: 1000, max: 5000, step: 100 }` (tid pr. felt; kortere er hurtigere), standard 2500
   - `PAUSE_SHARE = 0.4` (pausen før næste felt er 40 % af tiden pr. felt)
   - `DURATION_S = { min: 30, max: 600, step: 30 }`, standard 120
   - `pauseFor(fieldMs: number): number` giver `Math.round(fieldMs * PAUSE_SHARE)`.
   - `clampFieldMs(ms: number): number` og `clampDurationS(s: number): number` begrænser til intervallerne og runder til nærmeste trin.
   - `HAND_BAND_CM = { min: 120, max: 170 }` (feltets midte over gulvet)
   - `FOOT_BAND_CM = { min: 10, max: 35 }` (feltets midte over gulvet, mindst radius + 3 cm)
   - `SIDE_OFFSET_CM = { min: 40, max: 110 }` (feltets midte fra vægområdets midte, vandret)
   - `EDGE_MARGIN_CM = 3`
   - `SETTLE_MS = 300`, `REBASE_DELAY_MS = 200`
   - `MAX_SAME_LIMB_IN_ROW = 2`
3. Types: som i Entities.
4. Methods:
   - `defaultSettings(): RunSettings` giver `{ limbs: "both", difficulty: "normal", fieldMs: 2500, dualTask: false, durationS: 120 }`.
   - `createRun(settings: RunSettings, now: number, rng: () => number): Step`
     - Logic: kopiér `limbs`, `dualTask`, `radiusCm = SIZES_CM[difficulty] / 2` og `visibleMs = clampFieldMs(fieldMs)`, `pauseMs = pauseFor(visibleMs)` ind i state, så de øvrige funktioner ikke behøver `settings`. `phase = "running"`, `fieldCount = 0`, `startedAt = now`, `endsAt = now + clampDurationS(durationS) * 1000`, `field = null`, `nextFieldAt = now + pauseMs`, tom `tally`. Ved dual task vælges første tal med `nextDigit(null, rng)`, og `digitsShown = 1`. Ellers `digit = null`.
     - Events: `["start"]`.
   - `tick(state: RunState, setup: CoordinationSetup, now: number, rng: () => number): Step`
     - Logic, i denne rækkefølge:
       1. `phase === "finished"`: returnér uændret uden events.
       2. `now >= endsAt`: `phase = "finished"`, `field = null` (et aktivt felt tælles ikke). Events `["end"]`.
       3. Aktivt felt og `now >= field.expiresAt`: tæl feltet som vist (`handsShown` eller `feetShown` +1), `field = null`, `nextFieldAt = now + pauseMs`. Events `["miss"]`.
       4. Intet felt, `now >= nextFieldAt` og `now + visibleMs <= endsAt`: lav et felt med `nextField(...)`, `shownAt = now`, `expiresAt = now + visibleMs`, og `fieldCount` +1. Ved dual task og `fieldCount > 1` vælges et nyt tal med `nextDigit(state.digit, rng)`, og `digitsShown` +1. Det første felt bruger tallet fra start, så antal viste tal er lig med antal viste felter.
       5. Ellers uændret.
   - `registerHit(state: RunState, now: number): Step`
     - Logic: kun hvis `phase === "running"`, der er et felt, `now >= field.shownAt + SETTLE_MS` og `now < field.expiresAt`. Så tælles feltet som vist og ramt for sit lem, `field = null`, `nextFieldAt = now + pauseMs`. Events `["hit"]`. Ellers uændret uden events. Fordi feltet fjernes ved første registrering, kan en hånd, der bliver på stedet, ikke give flere point (AC 9).
     - `pauseMs` læses fra state (kopieret ved `createRun`).
   - `stopRun(state: RunState): Step`
     - Logic: `phase = "finished"`, `field = null`. Et aktivt felt tælles ikke. Ingen events (ingen slutlyd ved stop).
   - `nextLimb(limbs: Limbs, recent: Limb[], rng): Limb`
     - Logic: `"hands"` giver altid `"hand"`, og `"feet"` giver altid `"foot"`. Ved `"both"` vælges tilfældigt, men hvis de sidste `MAX_SAME_LIMB_IN_ROW` var ens, vælges det andet.
   - `nextField(state, setup, rng, id): Field`
     - Logic: vælg lem med `nextLimb(state.limbs, state.recentLimbs, rng)`, side tilfældigt (venstre/højre). Radius = `state.radiusCm`. Lemmet føjes til `recentLimbs` (de sidste `MAX_SAME_LIMB_IN_ROW` gemmes). Vandret afstand fra midten trækkes jævnt i `[SIDE_OFFSET_CM.min, min(SIDE_OFFSET_CM.max, widthCm / 2 - radius - EDGE_MARGIN_CM)]`. `xCm = widthCm / 2 ± afstand`. Højden trækkes jævnt i lemmets bånd, begrænset til vægområdet: fra `max(bånd.min, bottomAboveFloorCm + radius + EDGE_MARGIN_CM)` til `min(bånd.max, bottomAboveFloorCm + heightCm - radius - EDGE_MARGIN_CM)`. Ved fødder er nedre grænse desuden mindst `radius + EDGE_MARGIN_CM`.
   - `nextDigit(previous: number | null, rng): number`: et heltal 1-9, aldrig det samme som `previous`.
   - `heightRange(limb: Limb, setup, radiusCm): { min: number; max: number } | null` og `sideRange(setup, radiusCm): { min: number; max: number } | null`: de tilladte højder og vandrette afstande efter begrænsning til vægområdet, eller `null` når der ikke er plads. Bruges af `nextField`, `validateSetup` og prøvefeltet i `useCoordinationRun`.
   - `validateSetup(setup, settings, surfaces: Surface[], camera: CameraConfig): string[]`
     - Returnerer tekster til PO, tom liste når alt er i orden:
       - `"Choose the surface that covers the measured wall area."` når `wallSurfaceId` mangler eller ikke findes.
       - `"The wall area must be on the projector the camera watches."` når fladens `outputId` (standard `"out1"`) er forskellig fra `camera.outputId`.
       - `"Calibrate the camera first."` når `camera.corners` er `null`.
       - `"The wall area does not reach hand height (120-170 cm)."` når hænder er valgt, og båndet efter begrænsning til vægområdet er tomt.
       - `"The wall area does not reach the floor for foot fields."` tilsvarende for fødder.
       - `"The wall area is too narrow for fields out to the side."` når den største vandrette afstand er mindre end `SIDE_OFFSET_CM.min`.
   - `toFrame(state: RunState, setup: CoordinationSetup, wall: Surface): CoordinationFrame`
     - Logic: `outputId = wall.outputId || "out1"`, `wallCorners = wall.corners`, mål fra `setup`. `center = { kind: "digit", value }` ved dual task, ellers `{ kind: "dot" }`, og `null` når `phase === "finished"`. `field` er det aktive felt uden tider.
   - `formatResult(tally: Tally, state: RunState): string`
     - Logic: dele med `" · "`: `"Hands h/hs"` når lemmer omfatter hænder, `"Feet f/fs"` når lemmer omfatter fødder, `"Numbers shown n"` ved dual task. Fx `"Hands 5/5 · Feet 2/5 · Numbers shown 10"`.
5. Constraints: ingen import af React, DOM, kamera eller netværk. `rng` returnerer et tal i [0, 1).
6. Completion: testene i opgave 4 er grønne.

### 4. Create Test - `src/lib/coordination.test.ts`

1. Responsibility: dække reglerne med en fast `rng` (fx en simpel LCG med fast frø) og faste tider.
2. Cases:
   - `createRun` giver `start` og sætter `endsAt`. Ved dual task er `digitsShown = 1`.
   - `tick` laver første felt først efter `pauseMs`.
   - Hånd-felter ligger i `HAND_BAND_CM`, fod-felter i `FOOT_BAND_CM`, og alle ligger inden for vægområdet med margen og mindst `SIDE_OFFSET_CM.min` fra midten (AC 2).
   - Radius følger sværhedsgraden (AC 2).
   - `registerHit` før `shownAt + SETTLE_MS` ignoreres. Mellem settle og `expiresAt` giver det `hit` og tæller ramt og vist (AC 3).
   - Et andet `registerHit` lige efter et ramt giver intet (AC 9).
   - Udløbet felt giver `miss` og tæller kun vist (AC 4).
   - Når `endsAt` nås, giver `tick` `end`, og et aktivt felt tælles ikke (AC 6).
   - Et felt startes ikke, hvis det ikke kan udløbe før `endsAt`.
   - `stopRun` giver ingen events og bevarer optællingen (AC 7).
   - `nextLimb` med `"both"` giver aldrig tre ens i træk. `"hands"` og `"feet"` giver kun det ene lem.
   - `nextDigit` giver aldrig samme tal to gange i træk og kun 1-9.
   - `validateSetup` giver hver af de seks tekster i sin situation og en tom liste for en gyldig opsætning.
   - `formatResult` for eksemplet fra kravet (let, begge, dual task) giver `"Hands 5/5 · Feet 2/5 · Numbers shown 10"` (AC 5 og AC 6 med afvigelsen for dyr).
   - `upgradeCoordination` med `undefined`, ugyldige tal og grænseværdier.
3. Completion: alle tests grønne.

### 5. Create Module - `src/lib/coordination-camera.ts`

1. Responsibility: fra felt i cm til celler i kameragitteret.
2. Methods:
   - `wallCmToCanvas(setup, wallCorners: Pt[]): ((xCm: number, yCm: number) => Pt)` og den omvendte `canvasToWallCm(setup, wallCorners): ((p: Pt) => { xCm: number; yCm: number } | null)`
     - Logic: `u = xCm / widthCm`, `v = 1 - (yCm - bottomAboveFloorCm) / heightCm`, omregnet med `uvToStage` fra `src/lib/warp.ts` (som eksporteres til det). Den omvendte bruger `quadToUnit(wallCorners)` og returnerer `null` uden for [0, 1].
   - `buildFieldMask(camera: CameraConfig, outputs: OutputScreen[], setup: CoordinationSetup, wallCorners: Pt[], field: { xCm: number; yCm: number; radiusCm: number }): Uint8Array | null`
     - Logic: `null`, hvis `cameraToCanvas` eller `quadToUnit` ikke kan laves. For hver celle (`GRID_W × GRID_H`): cellens midte i kamerabilledet → lærred → cm. Cellen markeres med 1, når afstanden til feltets midte er højst `radiusCm + HIT_MARGIN_CM` (`HIT_MARGIN_CM = 3`).
   - `countInMask(cells: Uint8Array, mask: Uint8Array): number` tæller celler, hvor begge er 1.
   - `maskSize(mask: Uint8Array): number`.
3. Constants: `HIT_MIN_CELLS = 2`, `HIT_MARGIN_CM = 3`.
4. Completion: tests i `src/lib/coordination-camera.test.ts` med en kalibrering, hvor kameraet ser hele projektoren lige på (`corners` = enhedskvadratet), og et vægområde, der fylder hele lærredet: et felt i midten giver en maske omkring de forventede celler. Et felt uden for vægområdet giver en tom maske. `countInMask` tæller kun overlap.

### 6. Update Camera - `MotionSensor` og `useCameraTracking` (branch-kode)

1. Responsibility: lade programmet læse gitteret og nulstille baggrunden uden at ændre adfærden for shows.
2. Methods:
   - `MotionSensor.rebase(): void` kalder `this.grid.reset()`. Næste analyserede billede bliver baggrund.
   - `CameraTracking.subscribe(listener: (cells: Uint8Array, now: number) => void): () => void`
     - Logic: lyttere gemmes i en `useRef<Set<...>>`. I `tick` kaldes hver lytter efter en vellykket `sample`, før zoneoptællingen. Returværdien fjerner lytteren.
   - `CameraTracking.rebase(): void` kalder `sensor.current?.rebase()`.
3. Constraints: eksisterende felter og adfærd i `CameraTracking` ændres ikke. Uden lyttere er der ingen ekstra arbejde.
4. Completion: en test i `src/lib/motion.test.ts` viser, at `MotionGrid` efter `reset` tager næste billede som baggrund og ikke markerer det som bevægelse. De eksisterende tests er stadig grønne.

### 7. Create Module - `src/lib/coordination-sounds.ts`

1. Responsibility: fire korte signallyde uden filer.
2. Attributes: `ctx: AudioContext | null`.
3. Methods:
   - `class CueSounds`
     - `unlock(): void` laver eller genoptager `AudioContext` (kaldes fra klik på Start, så browseren tillader lyd).
     - `play(event: RunEvent): void`
       - `start`: to stigende toner (660 Hz og 880 Hz, 120 ms hver).
       - `hit`: én lys tone (1046 Hz, 150 ms, hurtig udtoning).
       - `miss`: én dyb, ru tone (180 Hz savtak, 300 ms).
       - `end`: tre faldende toner (880, 660, 523 Hz, 160 ms hver).
       - Lyden går gennem en `GainNode` (0,3) til `ctx.destination`. Uden `ctx` gør `play` ingenting.
     - `close(): void` lukker `AudioContext`.
4. Constraints: bruger ikke `SpatialEngine`. Ingen lydfiler.
5. Completion: lydene kan høres ved manuel afprøvning (opgave 12).

### 8. Update Sync - `src/lib/sync.ts`

1. Responsibility: beskeden til projektorvinduet.
2. Logic: tilføj `| { type: "coordination"; frame: CoordinationFrame | null }` til `SyncMessage`. Importér typen fra `src/lib/coordination.ts`.
3. Completion: typetjek grønt.

### 9. Create Hook - `src/components/coordination/useCoordinationRun.ts`

1. Responsibility: kører kørslen og forbinder kamera, logik, lyd og projektor.
2. Signature: `useCoordinationRun(args: { setup: CoordinationSetup; surfaces: Surface[]; outputs: OutputScreen[]; camera: CameraConfig; tracking: CameraTracking; channel: RefObject<BroadcastChannel | null>; paired: boolean; onBeforeStart: () => void }): CoordinationRun`
3. Returns (`CoordinationRun`):
   - `settings: RunSettings`, `setSettings(patch: Partial<RunSettings>): void`
   - `state: RunState | null` (til visning, opdateres højst 10 gange i sekundet og ved hændelser)
   - `problems: string[]`: `validateSetup`, plus `"Disconnect the remote first."` når `paired`, plus `"Fields at this difficulty are too small for the camera in this setup."` når et prøvefelt (sværhedsgradens radius, midt i hånd- eller fodbåndet, mindst afstand fra midten) giver en maske på færre end `HIT_MIN_CELLS` celler med `buildFieldMask`.
   - `running: boolean`
   - `starting: boolean` (venter på, at kameraet tænder, før kørslen begynder)
   - `notice: string | null` (fx "The camera stopped. The result so far is shown.")
   - `start(): Promise<void>`, `stop(): void`, `reset(): void` (`reset` stopper først en kørsel, der er i gang)
4. Logic:
   - `start`: afbryd, hvis `problems` ikke er tom. `sounds.unlock()` (mens klikket stadig gælder). Kald `onBeforeStart()` (sætter showet på pause og lukker kalibrering). Er kameraet tændt, begynder kørslen straks. Ellers sættes `starting`, `tracking.start()` kaldes, og kørslen begynder, når kameraets billede er der. Kommer kameraet ikke op, ryddes `starting`, og kameraets fejl vises. Kørslen begynder med `createRun(settings, performance.now(), Math.random)`, spiller hændelserne og sender rammen.
   - Ur: `setInterval` hver 50 ms, mens der køres. Kalder `tick`, spiller hændelser og sender en ny ramme til projektoren, når feltet, tallet eller fasen ændrer sig.
   - Nyt felt: byg masken med `buildFieldMask`. Planlæg `tracking.rebase()` `REBASE_DELAY_MS` efter `shownAt`.
   - Kamera: `tracking.subscribe` mens der køres. For hvert gitter: hvis der er et felt og en maske, og `countInMask(cells, mask) >= HIT_MIN_CELLS`, kaldes `registerHit(state, now)`. Hændelser spilles, og rammen sendes.
   - Slut (`end`) eller `stop`: send `{ type: "coordination", frame: null }`, stop uret og lytteren. Resultatet bliver i `state`, til `reset` eller næste start.
   - Kameraet stopper under en kørsel (`tracking.on` bliver falsk): kør `stop` og vis "The camera stopped. The result so far is shown."
   - Projektorvinduer, der åbnes undervejs: lyt med `channel.current.addEventListener("message", ...)` efter `hello` og send den aktuelle ramme igen. Editorens eksisterende `onmessage` ændres ikke.
   - Afmontering (fx nyt show åbnes): stop kørslen, send `frame: null` og luk lydene.
5. Constraints: tilstanden ligger i refs, så uret ikke afhænger af React-gengivelser. Intet gemmes. `Math.random` er kun her, ikke i `src/lib`.
6. Completion: en kørsel kan startes, stoppes og nulstilles ved manuel afprøvning.

### 10. Create Component - `src/components/coordination/CoordinationScreen.tsx`

1. Responsibility: PO's skærm.
2. Props: `setup`, `onSetup(patch: Partial<CoordinationSetup>)`, `surfaces`, `run: CoordinationRun`, `cameraOn: boolean`, `cameraCalibrated: boolean`, `onCalibrate(): void`.
3. Layout (efter skitse fra kravstilleren 1. december 2026):
   - Øverst tre store faneblade med ikon: **Setup** (`Box`), **Settings** (`Settings`), **Run** (`Play`). Det valgte faneblad har appens `primary`-farve (rød-orange) som kant, svag farvet baggrund og et svagt lysskær. Bruger den eksisterende `Tabs`-komponent.
   - Hvert faneblad har to kolonner: til venstre et panel med ikon og overskrift og fanebladets indhold, til højre en tegning af væggen (`WallDiagram`). Under `lg` ligger de under hinanden.
   - Når en kørsel starter eller slutter, skiftes der automatisk til **Run**.
   - Fanebladet **Run** viser en lille advarselsprik, når Start ikke er mulig.
4. Sections:
   - **Setup**: vælg vægområde blandt fladerne, bredde, højde og afstand fra gulvet i cm (tages først over, når feltet forlades, og begrænses til de tilladte værdier), kamerastatus (on/off, calibrated/not calibrated) og en knap "Calibrate camera", der bruger den eksisterende kalibrering. Knappen kræver, at kameraet er tændt, som i kamerasektionen. Låst, mens der køres.
   - **Settings**: Limbs (Hands, Feet, Both), Difficulty (Easy, Normal, Hard, med diameter i cm), Speed (slider fra langsom til venstre til hurtig til højre, med teksten fx "2.5 s per field · 1.0 s pause"), Dual task (switch, "Shows a number in the middle that the customer says out loud"), Duration (slider 30 s-10 min, med teksten fx "2:00"). Sliderne bruger den eksisterende `Slider`-komponent som i kamerasektionen, og farven fyldes fra venstre på begge (Speed spejler værdien i stedet for at vende slideren om). Låst, mens der køres.
   - **Run**: Start (deaktiveret med listen af `problems` under knappen), Stop under kørsel, resterende tid, aktuel optælling, og teksten "Watch that the customer keeps looking at the middle."
   - **Result** (i fanebladet Run): `formatResult` med stor skrift, når kørslen er slut eller stoppet, en linje om at resultatet ikke gemmes, og knappen "New customer" (`reset`).
5. `WallDiagram` (`src/components/coordination/WallDiagram.tsx`): en SVG-tegning i målestok af vægområdet.
   - Props: `setup: CoordinationSetup`, `fields: { xCm: number; yCm: number; radiusCm: number; limb: Limb }[]`, `center: CenterMark`, `bands?: Limb[]`.
   - Tegner gulv med perspektivgitter, vægområdet som rektangel med `primary`-kant og lysskær, mål med pile ("300 cm" over, "200 cm" til højre, og afstanden fra gulvet, når den er over 0), og en person på 175 cm, der står på gulvet midt for, i samme målestok.
   - **Setup**: kun væggen og personen.
   - **Settings**: hånd- og fodbåndet som stiplede bånd for de valgte lemmer og et eksempelfelt for hvert lem i den valgte størrelse (hånd til venstre, fod til højre, mindste afstand fra midten).
   - **Run**: det aktuelle felt og punkt eller tal, som projektoren viser lige nu.
   - Farver: hånd-felter cyan og fod-felter orange som i `CoordinationOverlay`.
6. Constraints: bruger de eksisterende UI-komponenter (`Button`, `Select`, `Switch`, `Input`, `Slider`, `Tabs`, `LabeledRow`), appens farvetokens og samme engelske sprog som resten af editoren. Ingen nye pakker.
7. Completion: alle indstillinger kan vælges, Start er kun mulig uden problemer, og tegningen følger målene i Setup.

### 11. Create Component - `src/components/coordination/CoordinationOverlay.tsx` og Update `src/routes/output.tsx`

1. Responsibility: tegne programmet på væggen.
2. Props: `frame: CoordinationFrame`, `canvas: { w: number; h: number }`.
3. Logic:
   - Et element på `widthCm × PX_PER_CM` gange `heightCm × PX_PER_CM` (`PX_PER_CM = 4`), placeret i lærredets koordinater og transformeret med `quadMatrix(w, h, wallCorners skaleret med canvas.w og canvas.h)`, `transformOrigin: "0 0"`.
   - Midtermærke i vægområdets midte: punkt som hvid cirkel med diameter 4 cm. Tal som hvidt tal med 25 cm højde.
   - Felt: fyldt cirkel ved `(xCm, heightCm - (yCm - bottomAboveFloorCm))` i elementets cm-koordinater med `radiusCm`. Hånd-felter er cyan (`#22d3ee`), og fod-felter er orange (`#fb923c`).
   - I `output.tsx`: hold `coordination` i state fra beskeden `"coordination"`. Når rammen ikke er `null` og `frame.outputId === outputId`, vises et sort lag over showets flader og `CoordinationOverlay` ovenpå, begge før blend-masken, så kantblending stadig gælder.
4. Constraints: showets flader og videoer i projektorvinduet ændres ikke. Når rammen er `null`, ser vinduet ud som før.
5. Completion: et felt i let sværhedsgrad måler ca. 30 cm på væggen ved manuel afprøvning.

### 12. Update Editor - `src/routes/index.tsx` og `src/components/stage/MappingToolbar.tsx`

1. Responsibility: ledningsføring.
2. Logic:
   - `MappingToolbar`: `StageView` får `"coordination"`. Ny knap "Coordination" med ikonet `Target` fra `lucide-react` og hjælpeteksten "Set up and run the coordination program for a customer."
   - `Studio`: `const [coordination, setCoordination] = useState<CoordinationSetup>(defaultCoordination)`. `applyProject` kalder `setCoordination(upgradeCoordination(project.coordination))`. `buildProject` tager `coordination` med (og i afhængighedslisten).
   - Kald `useCoordinationRun` med `tracking`, `channelRef`, `paired = pairCode !== null` (en åben parringskode holder allerede en Supabase-kanal åben, også før en fjernbetjening er forbundet) og `onBeforeStart = () => { if (showPlaying) pauseShow(); setCalibrating(false); }`.
   - Når `projectId` skifter (et andet show åbnes), kaldes `reset`, så den forrige kundes resultat forsvinder.
   - Når `view === "coordination" && !fullscreen`: vis `CoordinationScreen` i hovedområdet med samme ramme som `effects`-visningen. `onCalibrate` skifter til `"stage"` og starter kalibreringen som i kamerasektionen.
3. Constraints: ingen andre ændringer i `index.tsx`. Kørslen fortsætter, hvis PO skifter visning, og kan stoppes igen fra koordineringsvisningen.
4. Completion: manuel afprøvning:
   - Start giver lyd og timer (AC 1).
   - Felter vises højt/lavt ude i siden i rigtig størrelse (AC 2).
   - En hånd i feltet giver "rigtigt" (AC 3). Intet giver "forkert" (AC 4).
   - Dual task viser tal (AC 5).
   - Tiden går ud med slutlyd og resultat (AC 6). Stop viser resultat (AC 7).
   - Efter lukning findes der intet resultat i IndexedDB, `localStorage` eller loggen (AC 8).
   - En hånd, der bliver i feltet, giver ét point (AC 9).
   - Et show gemt før ændringen åbner og afspiller som før.

### 13. Afprøvning i et rum, der ligner klinikkens

1. Responsibility: afgøre, om "ramt = bevægelse foran feltet" er godt nok (analysen, åbent punkt 6).
2. Logic: mål og noter for hånd og fod og for hver sværhedsgrad: andel rigtige ramt, falske ramt med en hånd 10-20 cm fra væggen, maskens størrelse i celler (vist i PO's skærm under udvikling), og om kroppen skjuler fodfelterne. Afprøv mindst to kameraplaceringer i loftet.
3. Completion: resultatet skrives i `spdd/analysis/` som en note og bruges med `/spdd-prompt-update`, før programmet vises for klinikken.

### 14. Create Component - `src/components/coordination/CameraFieldView.tsx` (felterne på kamerabilledet)

Tilføjet 1. december 2026 efter ønske fra kravstilleren: man skal kunne se, hvor på kamerabilledet felterne kommer frem, ikke kun kalibreringen.

1. Responsibility: vise det levende kamerabillede i fanebladet Run med vægområdet, hvor felterne kan komme, det aktuelle felt og de celler, kameraet lytter efter i feltet. Bruges, når opstillingen afprøves med kamera.
2. Ny ren funktion i `src/lib/coordination-camera.ts`:
   - `canvasToCamera(camera: CameraConfig, outputs: OutputScreen[]): ((p: Pt) => Pt) | null`: den omvendte af `cameraToCanvas`. Punktet omregnes til kamerets projektor (`region`) og derfra med `uvToStage(camera.corners, u, v)` til kamerabilledet (0..1). `null` uden kalibrering.
   - `wallCmToCamera(camera, outputs, setup, wallCorners): ((xCm: number, yCm: number) => Pt) | null`: `wallCmToCanvas` efterfulgt af `canvasToCamera`.
   - Test: `canvasToCamera` og `cameraToCanvas` er hinandens omvendte for en skæv kalibrering på en af to projektorer.
3. Props: `tracking: CameraTracking`, `camera: CameraConfig`, `outputs: OutputScreen[]`, `setup: CoordinationSetup`, `wall: Surface | null`, `bands: Limb[]`, `field: { xCm: number; yCm: number; radiusCm: number; limb: Limb } | null`.
4. Logic:
   - Bygger på `CameraView` fra kamerabranchen, som allerede viser bevægelse som blå celler.
   - Over billedet en SVG i billedets koordinater (0..1): vægområdets fire hjørner som omrids i `primary`-farve, hånd- og fodbåndet som svage, stiplede områder for de valgte lemmer, og det aktuelle felt som cirkel (36 punkter) i feltets farve.
   - Feltets maske (`buildFieldMask`) tegnes som svage firkanter i feltets farve, så man kan se, hvilke celler der skal bevæge sig.
   - Kameraet slukket: teksten "Turn the camera on to see where the fields are in its picture." og en knap "Turn camera on" (`tracking.start()`). Ingen kalibrering: "Calibrate the camera to see the wall area in its picture."
5. Placering: i fanebladet Run under panelet Run, med overskriften "What the camera sees".
6. Completion: med tændt og kalibreret kamera ses vægområdet og hvert nyt felt det rigtige sted i kamerabilledet.

### 15. Update Component - "Add wall surface" i fanebladet Setup

Tilføjet 1. december 2026 efter ønske fra kravstilleren: man skal kunne tilføje en flade fra Setup uden at gå over i Stage.

1. Ny ren funktion i `src/lib/coordination.ts`: `coordinationWallSurface(id: string, outputId: string, region: OutputRegion): Surface`. Laver en flade med navnet "Coordination wall", kilde `BLANK_SOURCE`, `fit: "stretch"`, `audioSource: "master"`, på projektoren `outputId` og med hjørner over hele dens billede (`region`). Test: hjørnerne følger `region`.
2. `CoordinationScreen` får prop'en `onAddWallSurface(): void` og en knap "Add wall surface" ved "Wall area" (låst under kørsel).
3. `index.tsx`: knappen laver en flade med `coordinationWallSurface` på kameraets projektor (`camera.outputId`, eller første projektor), føjer den til `surfaces` og vælger den som vægområde (`wallSurfaceId`).
4. Hjælpeteksten i Setup siger, at fladen dækker hele projektorbilledet, så bredde og højde er hele billedets mål på væggen. Fladens hjørner kan bagefter flyttes i Stage som enhver anden flade.

### 16. Update Editor - "New coordination show" (færdigt program)

Tilføjet 1. december 2026 efter ønske fra kravstilleren: et færdigt program, hvor fladen og det hele er sat op, så man bare kan trykke Start.

1. Knap "New coordination show" øverst i fanebladet Setup med teksten "A new show with the wall surface and setup ready. Keeps this show's camera calibration."
2. `index.tsx`, `newCoordinationShow()`:
   - Laver et nyt show som `newProject`, men med navnet "Coordination program", standardprojektorerne og én flade fra `coordinationWallSurface` over hele kameraets projektor.
   - `coordination` peger på den flade med standardmålene (300 × 200 cm fra gulvet).
   - `camera` tages med fra det åbne show (kamera, kalibrering og følsomhed), hvis kameraets projektor findes i det nye show. Ellers bruges standardkameraet. Kalibreringen afhænger af, hvor kameraet hænger, og skal kun laves igen, hvis kameraet eller projektoren er flyttet.
   - Showet åbnes med `applyProject`, gemmes med det samme (`persist`), så det ligger i listen over shows, og visningen skifter til Coordination.
3. Constraints: intet om kunder gemmes. Det åbne show bliver ikke ændret.
4. Completion: ét klik giver et show, hvor Start er mulig, når kameraet er kalibreret og målene passer til væggen.

### 17. Sync - personfigur, afstand til siden og roligere ramt (commit `e1cc888`, 9. december 2026)

Skrevet tilbage i canvas efter koden (`/spdd-sync`), fordi ændringen blev lavet uden at opdatere canvas først.

1. Responsibility: kunden står det rigtige sted, før tiden går. PO styrer, hvor langt ude felterne kommer. Feltets eget lys tæller ikke som ramt.
2. Ændringer i `src/lib/types.ts`: `CoordinationSetup` får `personWidthCm` og `personHeightCm` (standard 56 og 175, grænser i `PERSON_SIZE_CM`). `upgradeCoordination` begrænser dem.
3. Ændringer i `src/lib/coordination.ts`:
   - `RunPhase` får `"positioning"`. `createRun` starter i den fase uden events. `markInPlace(state)` sætter `personInPlace`. `confirmPosition(state, now)` skifter til `"running"`, starter uret fra `now` og giver `start`.
   - `RunSettings` og `RunState` får `sideMinCm` og `sideMaxCm`. `RunState` får `durationMs` og `personInPlace`. `sideRange(setup, radius, side)` bruger PO's valg. `sideZones` giver de to vandrette zoner til tegningerne.
   - `CenterMark` er `{ kind: "person" } | { kind: "digit" } | null`. Punktet i midten er erstattet af personfiguren før start og af intet under kørslen. Tallet står øverst (`DIGIT_CENTER_FROM_TOP_CM`).
   - `centerFor(state, setup)` giver midtermærket.
4. Ændringer i `src/lib/coordination-camera.ts`: `personBox`, `buildPersonMask`, `FieldWatch`/`watchField`/`readFieldFrame` (armering, se Safeguards 10) og `PersonWatch`/`watchPerson`/`readPersonFrame`.
5. `useCoordinationRun` får `positioning`, `inPlace` og `startNow()`. Knappen hedder "Show where to stand", og Start kommer, når figuren er oppe.
6. Completion: testene i `coordination.test.ts` og `coordination-camera.test.ts` dækker faserne, armeringen og figuren (88 tests grønne 9. december 2026).

## Norms

1. **Sprog og stil**: TypeScript strict som resten af projektet. Ingen `any`. Navne og UI-tekst på engelsk som resten af editoren. Kommentarer forklarer hvorfor, i samme stil som `motion.ts` (korte JSDoc-kommentarer over eksporterede funktioner og konstanter).
2. **Ren logik først**: regler i `src/lib` uden React, DOM, kamera eller lyd. Tid og tilfældighed gives som argumenter. Al logik i `src/lib/coordination*.ts` har vitest-tests ved siden af (`*.test.ts`).
3. **Hooks og tilstand**: højfrekvente data (gitter, ur) i refs. React-state kun til det, PO ser, og højst 10 opdateringer i sekundet, samme princip som `UI_MS` i `useCameraTracking`.
4. **Gamle shows**: nye felter i `Project` er valgfrie og læses gennem en `upgrade…`-funktion, som `upgradeCamera`.
5. **Fejl og validering**: ingen undtagelser til PO. Problemer vises som korte sætninger, og knapper, der ikke kan bruges, deaktiveres med grunden synlig. Kamerafejl genbruger teksterne fra `useCameraTracking`.
6. **Logning**: ingen logning af kørsler, resultater eller kamerabilleder, heller ikke med `electron-log` eller `console`.
7. **Konstanter**: alle tal, klinikken skal bekræfte, står samlet øverst i `src/lib/coordination.ts` med en kommentar om, at de er standardværdier.
8. **Git**: små commits i rækkefølgen fra Operations på `feature/coordination-program`. Ingen force push, rebase eller amend af pushede commits (Lovable). Intet merges til `main` uden aftale.

## Safeguards

1. **Funktionelle begrænsninger**
   - Kun ét felt ad gangen. Et felt afgøres én gang: ramt eller ikke ramt.
   - Registreringer før `shownAt + 300 ms` og efter `expiresAt` tæller ikke.
   - Et felt, der vises ved slut eller stop, tæller hverken som vist eller ramt.
   - Berøring uden for feltet ignoreres og indgår ikke i resultatet.
   - Programmet måler ikke blikket. PO holder øje.
   - Start er ikke mulig, så længe `problems` ikke er tom.
2. **Ydelse**
   - Programmet må ikke starte en ekstra kameraanalyse. Det læser branchens gitter via `subscribe`.
   - Masken bygges én gang pr. felt (3.072 celler), ikke pr. billede.
   - Rammen sendes kun til projektoren, når felt, tal eller fase ændrer sig.
3. **Sikkerhed og privatliv**
   - Ingen ny kode importerer Supabase eller laver netværkskald. Tjekkes med `grep -rn "supabase\|fetch(" src/lib/coordination* src/components/coordination`, som skal være tomt.
   - Start er blokeret, mens remote er forbundet.
   - Kamerabilledet behandles kun som det 64 × 48-gitter, branchen laver. Intet billede, gitter eller resultat skrives til IndexedDB, `localStorage`, filer eller logs.
   - Resultatet forsvinder ved "New customer", ved åbning af et andet show og når programmet lukkes.
4. **Integration**
   - `OutputSnapshot`, `Surface`, `CameraConfig`, `MotionGrid`-algoritmen, `SpatialEngine` og tidslinjen ændres ikke.
   - Når `coordination`-rammen er `null`, er projektorvinduet uændret.
   - Et show gemt før ændringen åbner og afspiller som før. Showets afspilning sættes kun på pause ved Start.
   - Editorens vindue skal være åbent under en kørsel (Electron har `backgroundThrottling: false`, men et minimeret vindue er ikke afprøvet).
5. **Forretningsregler og standardværdier, som klinikken skal bekræfte**
   - Diameter: let 30 cm, normal 18 cm, svær 10 cm.
   - Hastighed: tid pr. felt 1,0-5,0 s i trin på 0,1 s (standard 2,5 s), pause 40 % af den tid.
   - Samlet tid: 30 s til 10 min i trin på 30 s (standard 2 min).
   - Hånd-felter: midten 120-170 cm over gulvet. Fod-felter: midten 10-35 cm over gulvet.
   - Afstand fra midten: 40-110 cm til hver side.
   - Ved "begge": tilfældigt lem, højst to ens i træk. Side tilfældig.
   - Dual task: tal 1-9, nyt tal ved hvert felt, aldrig samme tal to gange i træk.
6. **Fejlhåndtering**
   - Fejl vises som korte sætninger til PO uden tekniske detaljer.
   - Hvis kameraet stopper under en kørsel (`tracking.on` bliver falsk), stoppes kørslen som ved Stop, og PO ser "The camera stopped. The result so far is shown."
7. **Tekniske begrænsninger**
   - Felter med en maske under `HIT_MIN_CELLS` (2 celler) kan ikke rammes. `CoordinationScreen` viser en advarsel ved Start, hvis et prøvefelt i den valgte sværhedsgrad giver en mindre maske ("Fields at this difficulty are too small for the camera in this setup."), og Start er så ikke mulig.
   - Vægområdet skal være lagt præcist over et rektangel på væggen med de indtastede mål. Ellers passer cm ikke.
   - "Ramt" er bevægelse i feltets område set fra kameraet. Opgave 13 afgør, om det er godt nok.
8. **Data**
   - `widthCm` og `heightCm` 50-1000, `bottomAboveFloorCm` 0-300.
   - `RunSettings` har kun de værdier, typerne tillader.
9. **Grænseflader**
   - `SyncMessage` `"coordination"` sender kun `CoordinationFrame | null`. Ingen kundedata, kun positioner, størrelser og et tal.
   - `CameraTracking.subscribe` og `rebase` er de eneste nye funktioner på kamera-hooket.

10. **Tilføjet ved sync 9. december 2026 (opgave 17)**
   - Et felt kan først rammes, når det er "armeret": tidligst 400 ms efter visning og efter 200 ms uden ændring i feltets celler, og senest 900 ms efter visning (`ARM_MIN_MS`, `ARM_QUIET_MS`, `ARM_MAX_MS`). Det erstatter den faste nulstilling efter 200 ms i Approach 4. `SETTLE_MS` i `registerHit` gælder stadig.
   - Afstand til siden: PO vælger 10-250 cm i trin på 5 cm (standard 40-110 cm). Den begrænses til vægområdet.
   - Personfiguren: 20-150 cm bred og 50-250 cm høj (standard 56 × 175 cm). Kunden regnes som på plads, når mindst 25 % af figurens celler bevæger sig i 500 ms.

**Afvigelser fra acceptkriterierne:**

- AC 5 og AC 6: dual task viser tal i stedet for dyr, og resultatet viser antal viste tal i stedet for antal rigtige dyrenavne. PO noterer selv, hvor mange der blev sagt rigtigt. Kravstilleren har sagt, at dyr kun er et forslag, og har fravalgt PO's markering. Valget af tal skal bekræftes, før koden laves.
