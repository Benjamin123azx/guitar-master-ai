# Utvecklingsplan

Appen byggs i etapper. Varje etapp ger en version som går att använda och testa. Kryss = klart i den här versionen.

## Etapp 1: Grund och alla 13 moduler (version 0.1, klar)

- [x] Monorepo: `packages/core`, `apps/web`, `apps/server`, CI, Docker
- [x] **1 Stämmare**: YIN + FFT/DTFT, väntar ut anslaget, automatisk sträng, ton/Hz/cent/nål, Standard, Drop D, Drop C, Eb Standard, D Standard, Open G, Open D, DADGAD + egna stämningar, A4-val. Mätt i test: under 1 cent.
- [x] **2 Ackord**: 24 typer i kategorierna dur, moll, dominant, maj7, m7, sus, add9, jazz, special, alla tonarter, alla stämningar; grepp räknas fram, fingersättning med barré och delbarré, alternativa voicings, teori; uppspelning nedslag/uppslag/arpeggio/fingerstyle
- [x] **3 Skalor**: 27 skalor (de tio kraven + 17 till), alla positioner över halsen, tempo, upp/ner/sekvenser/tersar, loop
- [x] **4 Teknik**: 12 tekniker, 14 exakta övningar, analys av precision, renhet, timing, dynamik, teknikutförande, vibrato, bend, dämpning; automatisk BPM-progression
- [x] **5 AI-coach**: råd var 1,5 s (före/efter beatet, vibrato för snabbt/långsamt, bends, dämpning, rena toner, stabil timing); valfri LLM-text via servern
- [x] **6 Solotränare**: import av text-tab, MIDI, Guitar Pro 3–7 (alphaTab) och ljudfil (enstämmig transkribering); loop av takter, 25/50/75/90/100 %, automatisk progression, inspelning med betyg
- [x] **7 Mayer Mode**: sju fokusområden med övningar, Belief-sida med 14-dagarsplan, betyg mot egen importerad förlaga
- [x] **8 Gitarrhals**: alla toner, skalor, ackord, positioner, hitta-ton, live-läge från mikrofonen, 3D-vinkel
- [x] **9 Ljudmotor**: fysisk strängmodell, akustisk/Strat/Tele/Les Paul, vibrato, slides, bends, palm mute, flageolett, dead notes, pinch harmonics
- [x] **10 Backing tracks**: blues, rock, pop, funk, jazz, fusion; ackordföljd, tonart, tempo; trummor, bas, komp
- [x] **11 Statistik**: övningstid, BPM-utveckling, dags/vecko/månadsmål, diagram för precision, timing, teknik, bending, vibrato
- [x] **12 Gamification**: XP, nivåer med titlar, 11 prestationer/märken, topplista (server)
- [x] **13 Mayer Accuracy Score**: viktning 30/25/15/15/10/5, nivåerna Beginner till Mayer Master
- [x] Personlig dagsplan efter svagaste mätvärden
- [x] Server: konton, pass, mått, mål, prestationer, låtar, framföranden, topplista; 7 integrationstester mot PostgreSQL
- [x] Mörkt och ljust tema, mobil och dator, svenska med förklarade termer

## Etapp 2: Mer innehåll och synk (klar utom två punkter)

- [x] Fler övningar: 109 st. Minst 4 per teknik (48 teknikövningar, varav 34 nya) plus Guras sju programmoduler (barré, treklanger, Mayer- och Hendrixstil, färgackord, lead, rytm, gehör, 61 övningar) porterade som data (`core/program.json`) med 81 ackordgrepp
- [x] Guidade övningar (ackord, rytm, gehör): tidtagare, logga pass, bocka av "Klart när"
- [x] Gehörsträning: intervall, ackordtyper, skalsteg, progressioner, tre nivåer som låses upp (`core/ear.ts`, `/gehor`)
- [x] Synk åt båda hållen (`POST /api/sync`, migrering 002): pass, tempon, avbockningar, mål, låtar, spelningar, inställningar, gehör. Senaste vinner per id, gravstenar för borttaget
- [x] Latenskalibrering: automatisk (högtalare till mikrofon, 8 klick) eller knackning (12 klick), median utan avvikare (`core/latency.ts`)
- [x] Låtar i IndexedDB, flyttas automatiskt från localStorage
- [x] PWA: installera på mobilen, startar offline efter första besöket
- [ ] Rytmträning med analys av anslagsriktning (ned/upp) och jämnhet. Flyttad till etapp 4: kräver flerstämmig analys och tester med riktiga inspelningar
- [ ] Guitar Pro: tempoändringar, flera röster, notvisning med alphaTab. Flyttad till etapp 3
- **Klart när** (uppfyllt): 50+ övningar (109), synk mellan två webbläsare (testat i Playwright med två separata webbläsarprofiler mot riktig server och PostgreSQL), latens under 10 ms fel efter kalibrering (under 1 ms i test med syntetiska inspelningar)

## Etapp 3: Realistiskt ljud (ca 2–3 veckor)

- Samplingar: varje sträng var tredje band, tre anslagsstyrkor, fyra gitarrer (egen inspelning eller CC0/licensierat bibliotek), mellanliggande band via tonhöjdsförskjutning
- Impulssvar för gitarrkropp och högtalarlåda (`ConvolverNode`), förstärkarmodeller i AudioWorklet
- Strängmodellen flyttas till en AudioWorklet så bends och vibrato påverkar strängen i realtid
- **Klart när**: blindtest där tre lyssnare inte säkert skiljer en Strat-ton från en inspelning i en mix

## Etapp 4: Djupare AI (ca 3–4 veckor)

- Ackordigenkänning från mikrofonen (kroma + mallar, sedan liten modell): "du spelar G, men B-strängen surrar"
- Neural tonhöjd/anslag (t.ex. Basic Pitch eller CREPE via ONNX Runtime Web) för flerstämmig ljud-till-tab
- Klassificering av anslagsteknik (alternate vs economy, nedslag/uppslag) från anslagens klangfärg
- Veckoplan från språkmodell baserad på mätvärden, sparad som mål
- Mayer-analys mot egen referensinspelning (inte bara MIDI): DTW på tonhöjdskurvor för exakt bend- och vibratojämförelse
- **Klart när**: ackordigenkänning över 90 % på 24 testinspelningar, ljud-till-tab F1 över 0,8 på enstämmiga solon

## Etapp 5: 3D-hals och visning (ca 2 veckor)

- Riktig 3D-hals med react-three-fiber: rotera, zooma, fingrar som visar fingersättningen
- Fingerrörelser i realtid: handposition uppskattas från spelade toner, nästa ton visas som skugga
- Synkad markör i tab och noter i solotränaren
- **Klart när**: 60 bilder/s på en vanlig mobil

## Etapp 6: Produktion och socialt (ca 2 veckor)

- Lösenordsåterställning via e-post, kontoborttagning (GDPR), export av data
- `@fastify/rate-limit`, strukturerade loggar, felövervakning
- Topplistor per övning och vecka, vänner, utmaningar
- End-to-end-tester i CI med Playwright och fejkad mikrofon (som redan används manuellt)
- Driftsättningsguide för Railway/Render/Fly.io
- **Klart när**: 100 samtidiga testanvändare utan fel, svarstid under 100 ms

## Kända begränsningar i version 0.1

- Ingen upphovsrättsskyddad musik medföljer; Belief importeras av användaren.
- Ljud-till-tab klarar en ton i taget.
- Timing mäts mot metronomen; webbläsarens latens kompenseras med vad den själv rapporterar, utan kalibrering ännu.
- Synk går bara upp till servern, inte ner (etapp 2).
- Docker-filen är skriven men inte testkörd i den här miljön.
