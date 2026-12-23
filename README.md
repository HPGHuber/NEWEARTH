# NEWEARTH: Feuerwehrplan für das Geldsystem

Offene Website zur Abstimmung im Krisenfall: wer was tut, wenn der Euro zusammenbricht oder gehackt wird, und wie der Übergang zu NECO aussieht. Deutsch und Englisch.

> Konzept und Simulation. Keine der genannten Institutionen hat das Projekt beauftragt oder bestätigt. NECO gibt es nicht zu kaufen.

*Open coordination site for a monetary emergency: who does what, and how a transition to NECO could work. An independent concept, not endorsed by any institution named.*

## Lokal starten

    python3 -m http.server 8000     # dann http://localhost:8000
    node scripts/validate.mjs       # Daten prüfen

Kein Build, keine Abhängigkeiten, keine Tracker. Nach dem ersten Besuch funktioniert die Seite offline; sie lässt sich auch drucken.

## Veröffentlichen

Einmalig unter **Settings → Pages → Source** „GitHub Actions“ wählen. Danach veröffentlicht jeder Push auf den Standard-Branch die Seite. Forks tragen ihr Repository in `index.html` bei `data-repo` ein.

## Daten

| Datei | Inhalt |
|---|---|
| `data/tasks.json` | Aufgaben, Zeitfenster (`from`/`to` = Zeitschritt 0–7), Akteure |
| `data/actors.json` | Akteure; `named: false` = fehlt im Ausgangsdokument |
| `data/commitments.json` | Bestätigte Zusagen |
| `data/evidence.json` | Öffentlich belegte Vorarbeiten Dritter |
| `data/gaps.json` | Offene Punkte |
| `data/status.json` | Lage. Alles außer `normal` braucht eine amtliche Quelle |

## So wird aus einer Meldung eine Zusage

1. Issue über „Aufgabe übernehmen“ anlegen. Offene Issues mit `[F-01]` am Titelanfang erscheinen sofort als „gemeldet, ungeprüft“; schließt man sie, verschwinden sie von der Tafel.
2. Pull Request mit einem Eintrag in `data/commitments.json`:

```json
{"task":"K-05","actor":"gd","who":"Name","state":"arbeit","evidence":"https://…","updated":"2026-12-23","reviewedBy":["github-name-1","github-name-2"]}
```

`state` ist `vorbereitung`, `arbeit` oder `bereit`. `actor` ist freiwillig und bestätigt die Teilnahme dieses Akteurs, daher nur mit offizieller Quelle des Akteurs setzen. Die automatische Prüfung lehnt Einträge ohne Beleg oder ohne zwei verschiedene Prüfende ab. Sie kontrolliert nicht, ob die Prüfenden wirklich zugestimmt haben: dafür im Branch-Schutz zwei Reviews verlangen.

Bitte [SECURITY.md](SECURITY.md) beachten. Lizenz: MIT, Schrift Barlow unter SIL OFL.
