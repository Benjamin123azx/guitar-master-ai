# UI-design

## Principer

1. **Förklara allt.** Varje fackterm har en förklaring på plats (BPM, cent, positioner, tekniker). Prickade understrykningar visar förklaringen vid tryck.
2. **Aldrig hitta på själv.** Varje övning säger exakt vad, hur länge, vilket tempo och när du är klar.
3. **Spela först, läs sedan.** Verktyget överst, instruktionerna under.
4. **Mät, säg det rakt.** Råd i klartext ("Du spelar före beatet, i snitt 40 ms") och färg: grönt bra, gult tips, rött åtgärda.
5. **Ärlig.** Där något inte går (mikrofon nekad, ingen AI-nyckel, ackord i ljud-till-tab) står det tydligt varför.

## Tema

Två teman via CSS-variabler i [`theme.css`](../apps/web/src/styles/theme.css), växlas i toppraden och sparas.

| Token | Mörkt (scen och trä) | Ljust (papper) | Används till |
|---|---|---|---|
| `--bg` | `#140e0b` | `#f7f1e6` | bakgrund |
| `--card` | `#231912` | `#fffaf2` | kort |
| `--ink` | `#efe6d6` | `#1f1612` | text |
| `--acc` | `#e5432f` | `#c8371f` | grundtoner, primärknappar, nål |
| `--blue` | `#35b3c4` | `#16808f` | blå toner, hitta-ton |
| `--green` | `#8fc46a` | `#4b8a2a` | rätt, stämt, bra |
| `--gold` | `#e8a33d` | `#b5761b` | tips |
| `--wood` | `#3a2118` | `#c9a27c` | greppbräda, valda knappar |

Typsnitt: **Barlow Condensed** (rubriker, stora siffror) och **Barlow** (text), självhostade via Fontsource. Kontrast följer WCAG AA i båda temana.

## Layout

- **Dator**: sidomeny till vänster med alla 13 moduler, innehåll max 1200 px brett.
- **Mobil (< 860 px)**: menyn blir en rullbar bottenmeny med ikon + namn, tumvänliga knappar (minst 40 px).
- **Greppbrädan** rullar i sidled på små skärmar och har riktiga bandavstånd (12:e roten ur 2).

## Skärmar

| Modul | Överst | Mitten | Under |
|---|---|---|---|
| Start | dagens pass (5 steg, 30 min) | nivå, XP, mål | alla verktyg |
| Stämmare | stämningsval, A4, mikrofon | stor ton, Hz, cent, nål med grön zon, strängknappar (spela/lås) | egen stämning, så funkar det |
| Ackord | grundton, kategori, typ | alla grepp som diagram med fingersiffror, klicka = spela | teori: toner, intervall, känsla, skalor |
| Skalor | skala, tonart, position | greppbräda med stegsiffror | uppspelning: tempo, mönster, loop |
| Teknik | 12 tekniker som flikar | övningskort | tab, steg, metronom, analysera, resultat |
| AI-coach | fokus, metronom | "just nu"-ton, coachens råd | mätstaplar, fråga AI-läraren |
| Solotränare | import | låtbibliotek | fart, loop, tab-vy, inspelning, betyg |
| Mayer | sju fokusområden | Belief-fakta och 14-dagarsplan | solotränare i Mayer-läge |
| Gitarrhals | läge (toner/skalor/ackord/hitta) | greppbräda med 3D-vinkel, live | tips |
| Ljudmotor | gitarrval, ton | nio tekniker att lyssna på | ärlig kvalitetsnivå |
| Backing | genre, följd, tonart, tempo | ackord just nu | skalor att spela, övning |
| Statistik | nyckeltal | mål med staplar | tid per dag, mått per dag, BPM per övning |
| XP | nivå och titel | märken | titlar, topplista |

## Tillgänglighet

Alla knappar har text eller `aria-label`, diagram har `role="img"` och beskrivning, resultat läses upp via `aria-live`, fokusring syns, och vänsterhänt läge speglar diagram och hals.
