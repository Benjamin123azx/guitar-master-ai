# Databasschema (PostgreSQL 16)

Källan är [`apps/server/migrations/001_init.sql`](../apps/server/migrations/001_init.sql). Nya ändringar läggs alltid som en ny fil (`002_...sql`), aldrig genom att ändra en gammal.

```mermaid
erDiagram
  users ||--o{ practice_sessions : övar
  users ||--o{ skill_metrics : mäts
  practice_sessions ||--o{ skill_metrics : har
  users ||--o{ exercise_progress : tempo
  users ||--o{ goals : mål
  users ||--o{ xp_events : XP
  practice_sessions ||--o{ xp_events : ger
  users ||--o{ achievements_unlocked : märken
  users ||--o{ custom_tunings : stämningar
  users ||--o{ songs : importerar
  songs ||--o{ performances : bedöms
  users ||--o{ performances : spelar
```

| Tabell | Innehåll | Viktiga kolumner |
|---|---|---|
| `users` | konto | `email` (unik, gemener), `password_hash` (scrypt), `settings` jsonb (tema, A4, vänsterhänt), `show_on_leaderboard` |
| `custom_tunings` | egna stämningar | `notes smallint[]` (4–8 MIDI-toner, tjockaste först) |
| `practice_sessions` | ett pass | `module`, `exercise_id`, `started_at`, `minutes`, `bpm`, `score`, `xp` |
| `skill_metrics` | mått 0–100 per pass | `metric` ∈ precision, timing, technique, bending, vibrato, dynamics, clean, muting |
| `exercise_progress` | tempo per övning | `current_bpm`, `best_bpm`, `clean_runs` (för automatisk progression) |
| `goals` | mål | `period` ∈ daily/weekly/monthly, `kind` ∈ minutes/sessions/bpm/score, `target` |
| `xp_events` | XP-logg | `amount`, `reason`, kopplad till pass om den kommer från ett |
| `achievements_unlocked` | upplåsta märken | `achievement_id` (definitionerna ligger i koden, `core/gamification.ts`) |
| `songs` | användarens importerade låtar | `source_type`, `bpm`, `tuning`, `notes` jsonb, `is_reference` |
| `performances` | betygsatta framföranden | `total`, `parts` jsonb (sex delbetyg), `level`, `speed`, takter |
| `weekly_leaderboard` (vy) | XP senaste 7 dagarna | bara användare som valt att synas |
| `sync_records` (002) | allt annat som synkas: låtar, spelningar, mål, tempon, avbockningar, inställningar, gehör | `(user_id, kind, id)`, `data` jsonb, `deleted` (gravsten), `updated_at`, `sync_seq` |

Migrering `002_sync.sql` lägger också till `metrics` jsonb, `updated_at` och `sync_seq` på `practice_sessions`, och sekvensen `sync_seq` som alla synkade rader delar.

## Designval

- **XP som händelselogg** (`xp_events`) i stället för en räknare: går att räkna om, granska och summera per period (topplistan).
- **Mätvärden i egen tabell** med index på `(user_id, metric, recorded_at)` så att diagrammen är snabba även med tusentals pass.
- **Prestationer definieras i kod** och bara upplåsningen sparas, så nya märken kräver ingen migrering.
- **Låtarnas toner som jsonb**: läses alltid hela, sällan delvis. Max 20 000 toner per låt valideras i API:t.
- **CHECK-villkor** på alla intervall (minuter 0–600, BPM 20–400, betyg 0–100) så att felaktig data stoppas även om API:t skulle missa.
- **ON DELETE CASCADE** från `users`: tar man bort ett konto försvinner all data (GDPR).

- **Synk med stigande nummer** i stället för tidsstämplar: en enhet frågar "allt efter nummer N" och kan inte missa något på grund av klockor som går fel. Tidsstämplarna används bara för att avgöra vilken ändring som vinner.

## Skala upp

Schemat klarar hundratusentals användare på en vanlig instans. Vid behov: partitionera `skill_metrics` och `xp_events` per månad, och materialisera topplistan med `REFRESH MATERIALIZED VIEW` var femte minut.
