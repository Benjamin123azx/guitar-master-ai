# Arkitektur

## Översikt

```mermaid
flowchart LR
  Mic[Mikrofon] -->|getUserMedia| WA[Web Audio: Analyser + AudioWorklet]
  WA -->|live, 60 ggr/s| Live[Stämmare, gitarrhals]
  WA -->|inspelade samplingar| W[Web Worker: analys]
  W -->|toner, tekniker| Eval[evaluate + coach + betyg]
  Eval --> UI[React-moduler]
  UI --> Store[lokal lagring]
  Store -->|om inloggad| API[Fastify API]
  API --> DB[(PostgreSQL)]
  API -.valfritt.-> LLM[Claude API]
  UI --> Synth[Ljudmotor: Karplus-Strong + förstärkare]
  Synth --> Out[Högtalare]
```

Tre paket i ett npm-workspace:

| Paket | Ansvar | Körs i |
|---|---|---|
| `packages/core` | Ren TypeScript utan beroenden: teori, ackordgrepp, skalpositioner, tonhöjd, analys, coachregler, betyg, MIDI- och tab-läsare, XP | webbläsare, worker och server |
| `apps/web` | React-gränssnittet, ljudmotor, mikrofon, schemaläggning, lokal lagring | webbläsare |
| `apps/server` | Konton, pass, mätvärden, mål, prestationer, låtar, topplista, valfri LLM-feedback | Node.js |

Kärnan delas av allt, så att samma XP-regler och betyg gäller i webbläsaren och på servern.

## Projektstruktur

```
guitar-master-ai/
├─ packages/core/src/
│  ├─ theory.ts          tonnamn, frekvenser, 27 skalor (data.json, porterad från Gura)
│  ├─ tunings.ts         stämningar + validering av egna
│  ├─ fretboard.ts       toner på halsen, skalpositioner (2 eller 3 toner per sträng), sekvenser
│  ├─ chords.ts          24 ackordtyper i 9 kategorier, greppgenerator, fingersättning, teori
│  ├─ dsp/pitch.ts       YIN + DTFT-förfining, stämningsföljare som väntar ut anslaget
│  ├─ dsp/fft.ts         radix-2 FFT
│  ├─ dsp/analysis.ts    tonsegmentering, hammer/pull/slide/bend/vibrato, timing, dynamik, dämpning, exakt anslag
│  ├─ coach.ts           regler som ger råd ("Du spelar före beatet" ...)
│  ├─ score.ts           Mayer Accuracy Score, DP-matchning mot referens
│  ├─ midi.ts, tab.ts    import av MIDI och text-tab
│  ├─ transcribe.ts      toner → sträng/band med minsta handrörelse (Viterbi)
│  ├─ practice.ts        hastighetssteg, automatisk BPM-progression, loopar
│  ├─ backing.ts         ackordföljder, trummönster och bas per genre
│  ├─ technique.ts       övningar per teknik, Mayer-fokus
│  └─ gamification.ts    XP, nivåer, titlar, prestationer, statistik
├─ apps/web/src/
│  ├─ audio/engine.ts    strängsyntes, 4 gitarrmodeller, tekniker, ackordspel, trummor, klick
│  ├─ audio/scheduler.ts exakt schemaläggning med framförhållning (loop, fart)
│  ├─ lib/mic.ts         mikrofon, inspelning via AudioWorklet, latenskompensation
│  ├─ lib/analysis.worker.ts  tung analys i egen tråd
│  ├─ lib/evaluate.ts    analys → betyg 0–100 per område + råd
│  ├─ lib/takes.ts       inräkning + inspelning + analys
│  ├─ lib/importers.ts   MIDI, tab, Guitar Pro (alphaTab), ljudfil
│  ├─ lib/store.ts       lokal lagring, XP, mål, inställningar, synk
│  ├─ components/        Fretboard, ChordDiagram, Metronome, TabView, Charts, Feedback, ui
│  └─ modules/           en fil per modul (se tabellen nedan)
└─ apps/server/
   ├─ migrations/001_init.sql
   └─ src/ app.ts, config.ts, db.ts, migrate.ts, password.ts, routes/{auth,practice,progress,songs,coach}.ts
```

## Modulerna

| # | Modul | Fil | Bygger på |
|---|---|---|---|
| 1 | Gitarrstämmare | `modules/Tuner.tsx` | `dsp/pitch.ts`, `tunings.ts` |
| 2 | Ackordbibliotek | `modules/Chords.tsx` | `chords.ts`, `engine.playChord` |
| 3 | Skalbibliotek | `modules/Scales.tsx` | `fretboard.ts`, `scheduler.ts` |
| 4 | Teknikträning | `modules/Technique.tsx` | `technique.ts`, `takes.ts`, `evaluate.ts` |
| 5 | AI Coach | `modules/Coach.tsx` | `analysis.ts`, `coach.ts`, `/api/coach` |
| 6 | Solo Trainer | `modules/SoloTrainer.tsx` | `importers.ts`, `practice.ts`, `score.ts` |
| 7 | John Mayer Master Mode | `modules/Mayer.tsx` | Solo Trainer i Mayer-läge |
| 8 | Interaktiv gitarrhals | `modules/FretboardPage.tsx` | `Fretboard.tsx`, live-tonhöjd |
| 9 | Ljudmotor | `modules/SoundLab.tsx` | `audio/engine.ts` |
| 10 | Backing tracks | `modules/Backing.tsx` | `backing.ts` |
| 11 | Statistik | `modules/Stats.tsx` | `store.ts`, `/api/stats` |
| 12 | Gamification | `modules/Progress.tsx` | `gamification.ts`, `/api/leaderboard` |
| 13 | Mayer Accuracy Score | `score.ts`, `SoloTrainer.ScoreCard` | |
| 4b | Gehörsträning | `modules/Ear.tsx` | `ear.ts`, ljudmotorn |

## Ljudanalysens kedja

1. **Inspelning**: AudioWorklet samlar varje sampling (ingen förlust som med AnalyserNode). Webbläsarens eko-, brus- och nivåreglering stängs av.
2. **Rutor**: var 10:e ms analyseras 2048 samplingar i en Web Worker: YIN ger perioden, en fönstrad DTFT förfinar frekvensen, resultatet godtas bara när båda är överens (oktavfel filtreras).
3. **Toner**: energisprång och tystnad delar upp i anslag. Inom ett anslag: snabbt steg (≤ 60 ms) till ny halvton = hammer-on/pull-off, snabb glidning över flera halvtoner = slide, långsam stigning = bend.
4. **Exakt anslagstid**: startpunkten finjusteras i råljudet (± 3 ms i test).
5. **Latens**: klickets utgångsfördröjning och mikrofonens ingångsfördröjning läggs på rutnätet innan timing mäts.
6. **Mått**: vibrato (svängningar per sekund och bredd i cent efter borttagen trend), bend (nådd höjd mot mål), timing (medel och spridning mot rutnätet), dynamik (spridning i dB), dämpning (energi i pauserna).
7. **Råd**: `coach.ts` gör om måtten till meningar med svårighetsgrad (bra, tips, åtgärda).
8. **Betyg**: mot en referens matchas toner med dynamisk programmering (tål missade och extra toner), sedan viktas delbetygen enligt Mayer Accuracy Score.

Precisionen är testad i `packages/core/test`: tonhöjd under 1 cent på alla sex strängar, vibratots hastighet rätt inom 0,5 Hz, bend-höjd, hammer-on, anslag inom 3 ms. Ljudmotorns tonhöjd kontrolleras med `apps/web/src/audio/ks-check.ts` (största fel 0,4 cent).

## Backend

- **Fastify 5** med `@fastify/jwt` (JWT i `Authorization: Bearer`), `@fastify/cors`, valfritt `@fastify/static` som serverar webbappen.
- **Validering** med Zod på varje endpoint; felmeddelanden på svenska.
- **Lösenord** hashas med scrypt (Node crypto), jämförs i konstant tid.
- **Isolering**: varje fråga filtrerar på `user_id` från token; test bekräftar att en annan användare får 404.
- **Migreringar**: SQL-filer i ordning, en transaktion per fil, körs vid start.

| Metod | Sökväg | Vad |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | konto, ger token |
| GET/PATCH | `/api/auth/me` | profil, inställningar, synlig på topplistan |
| POST/GET | `/api/sessions` | spara pass (räknar XP och prestationer) / lista |
| GET/PUT | `/api/exercises/progress`, `/api/exercises/:id/progress` | tempo per övning |
| GET/POST/DELETE | `/api/tunings` | egna stämningar |
| GET | `/api/stats/summary` | tid, XP, nivå, dagar i följd, minuter per dag, BPM-historik |
| GET | `/api/stats/metrics` | precision, timing, teknik, bending, vibrato per dag |
| GET/POST/DELETE | `/api/goals` | dags-, vecko- och månadsmål med aktuell status |
| GET | `/api/achievements`, `/api/leaderboard` | märken, topplista 7 dagar |
| CRUD | `/api/songs`, `/api/songs/:id/performances` | importerade låtar och betyg |
| POST | `/api/coach/feedback` | valfri LLM-text från mätvärden (501 utan nyckel) |
| POST | `/api/sync` | synk åt båda hållen: skickar ändringar, får allt efter `cursor` (sidor om 200, senaste vinner per id) |

## Webbens tillstånd

Lokal först: `lib/store.ts` sparar pass, mål, tempo per övning, avbockade övningar och inställningar i `localStorage`, och låtar i IndexedDB (`lib/idb.ts`, rymmer stora filer). Appen fungerar offline och utan konto, och kan installeras som app (PWA: `public/manifest.webmanifest`, `public/sw.js`).

**Synk (etapp 2).** Varje lokal ändring markeras i `lib/dirty.ts` (typ:id → tid). `lib/sync.ts` skickar det markerade till `POST /api/sync` strax efter ändringen, när fliken får fokus, när nätet kommer tillbaka och varje minut. Servern ger varje ändring ett stigande nummer (`sync_seq`), och enheten hämtar allt efter sitt senaste nummer. Konflikter: senaste `updatedAt` vinner per pass-id och per post. Borttagningar skickas som gravstenar. Servern låser per användare under skrivningen så att numren följer commit-ordningen. Fördröjningskalibreringen synkas inte, den gäller bara en dator.

**Fördröjning.** `core/latency.ts` hittar klicken i en inspelning (`findResponses`) och räknar ut medianen utan avvikare (`latencyFrom`). `lib/mic.ts:latency()` använder kalibreringen om den finns, annars webbläsarens uppskattning. React läser lagret via `useSyncExternalStore`. Moduler laddas lata (`React.lazy`), och alphaTab (1,3 MB) laddas först när någon importerar en Guitar Pro-fil.
