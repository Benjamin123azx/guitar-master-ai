# Guitar Master AI

En träningsapp som tar dig från nybörjare till avancerad gitarrist: stämmare, ackord- och skalbibliotek,
teknikträning med ljudanalys, AI-coach i realtid, solotränare, John Mayer Master Mode med Mayer Accuracy Score,
interaktiv gitarrhals, ljudmotor, backing tracks, statistik och XP.

Byggd med React + TypeScript (webb), Node.js + Fastify (server), PostgreSQL (databas) och Web Audio API.
Allt gränssnitt är på svenska och förklarar musiktermer i klartext.

## Kom igång (5 minuter)

Du behöver [Node.js 20 eller nyare](https://nodejs.org). Databasen behövs bara för konto, synk och topplista.

```bash
npm install
npm run dev            # öppna http://localhost:5173
```

Appen fungerar direkt utan server: allt sparas i webbläsaren. För konto, synk mellan enheter och topplista:

```bash
docker compose up db                     # startar PostgreSQL (kräver Docker)
cp apps/server/.env.example apps/server/.env   # fyll i JWT_SECRET
npm run db:migrate
npm run dev:server     # API på http://localhost:3001 (webben proxar /api dit)
```

Mikrofonen kräver `localhost` eller `https`. Använd Chrome, Edge, Firefox eller Safari.

## Driftsättning

En container innehåller både server och webbapp:

```bash
JWT_SECRET=$(openssl rand -hex 32) docker compose up --build    # http://localhost:3001
```

Fungerar på alla tjänster som kör Docker (Railway, Render, Fly.io, en egen VPS). Sätt `DATABASE_URL`,
`JWT_SECRET` och eventuellt `ANTHROPIC_API_KEY`. Migreringar körs automatiskt vid start.

## Struktur

```
packages/core   Musikteori, ackord- och skalberäkning, ljudanalys (DSP), coach, betyg, MIDI/tab-import
apps/server     Fastify-API, PostgreSQL-schema och migreringar
apps/web        React-appen: 13 moduler, ljudmotor, mikrofon, diagram
docs/           Arkitektur, databas, UI-design och utvecklingsplan
```

Läs mer: [Arkitektur](docs/ARKITEKTUR.md) · [Databas](docs/DATABAS.md) · [UI-design](docs/UI-DESIGN.md) · [Utvecklingsplan](docs/UTVECKLINGSPLAN.md)

## Tester

```bash
npm test                                  # kärnan (44 tester) + server (hoppas över utan databas)
TEST_DATABASE_URL=postgres://gma:gma@localhost:5432/gma_test npm test   # servern mot riktig PostgreSQL
npm run typecheck
```

## Ärliga begränsningar

- **Inga upphovsrättsskyddade noter medföljer.** Belief och andra låtar importerar du själv (MIDI, Guitar Pro eller text-tab du har rätt att använda). Filerna stannar hos dig.
- **"AI-analys" är riktig signalbehandling**: tonhöjd (YIN + FFT), anslag, vibrato, bends, timing, dynamik och dämpning mäts från ljudet. Personliga textråd från en språkmodell är valfria och kräver en egen `ANTHROPIC_API_KEY` på servern.
- **Ljud-till-tab** fungerar för en ton i taget (solon, melodier), inte för ackord eller färdigmixade låtar.
- **Ljudmotorn** är fysisk modellering (Karplus-Strong): exakt tonhöjd och tydliga skillnader mellan gitarrerna, men inte studiokvalitet. Samplingar är planerade.
- **Topplistan** kräver konto och fler användare på samma server.
- **Fördröjningskalibreringen** är testad mot syntetiska inspelningar (under 1 ms fel). Den automatiska mätningen kräver högtalare; med hörlurar används knackning, som är mindre exakt.
- **Ackord-, rytm- och gehörsövningar** analyseras inte automatiskt (mikrofonanalysen är enstämmig). Du följer stegen, tar tid och bockar av.
- **3D-halsen** är i version 1 en lutningsbar perspektivvy; en riktig WebGL-hals är planerad.
