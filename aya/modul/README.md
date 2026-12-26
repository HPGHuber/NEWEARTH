# AYA tokenisiert: Modul für aya.interiorsphere.com

Entwurf einer neuen Ansicht `#token` auf Deutsch und Englisch, erreichbar über „Beteiligen“. Das Modul verkauft nichts, verbindet keine Wallet und erhebt keine Daten.

## Einbauen

    node aya/modul/build.mjs        # erzeugt aya/dist/index.html und en.html

Beide Dateien ersetzen die gleichnamigen auf dem Server. Bilder und Videos bleiben unverändert. Vorher das Backup prüfen. Wurde die Live-Seite seit dem 19.12.2026 geändert, zuerst neu sichern und den Quellordner angeben.

## Kernentscheidungen

| Thema | Vorschlag | Grund |
|---|---|---|
| Beteiligung und Stimme | getrennt | DLT.GREEN macht es ebenso: DLTG ist wirtschaftliche Beteiligung und gibt allein keine Stimme in der Governance |
| Netzwerk | IOTA EVM, wenn alle Anbieter es unterstützen | tokenforge arbeitet mit ERC-Standards. IOTA steht nicht in seiner Dokumentation |
| Ersatzweg | Token in einem anderen EVM-Netz, IOTA für Nachweise und Identität | DLTG selbst liegt auf Ethereum, nicht auf IOTA |
| DAO | Verein als Träger, Liechtenstein oder Schweiz | Mitglieder weltweit, eigene Rechtsperson |
| Abstimmung | über 50 % oder ab 75 %, Enthaltung zählt als Nein | Schwellen nach DLT.GREEN. Neu ist: ein Mensch, eine Stimme |
| Gemeinwohl | NECO und AYA OCEAN sind keine Anlage | so beschreibt es die bestehende Seite |

Rechtsfragen (Wertpapierform, Prospekt, Register, Vereinssitz, Steuern) gehören vor jeder Werbung zu einer Kanzlei.

## DAO in der AYA Registry

`dao-did.mjs` erzeugt die AYA°DID und den signierten Eintrag `aya://dao`. Das soll erst der gegründete Träger tun, auf einem eigenen Rechner:

    node aya/modul/dao-did.mjs create /pfad/ausserhalb/dao.key.json ./dao
    node aya/modul/dao-did.mjs verify ./dao

Danach kommt der Inhalt von `dao/dao.registry.json` in `public/aya-registry.json` im Repository `HPGHuber/aya`.

Vor dem echten Einsatz in `HPGHuber/aya` beheben (Stand e4b42c4):

- Alle 9 vorhandenen Einträge tragen `verified: true`, aber keine Signatur. Ihre DIDs passen nicht zum eigenen Schema `aya-did-1.0`.
- `aya-sdk.js` erzeugt keine Post-Quanten-Schlüssel. Es trägt nur einen Teil einer Prüfsumme als `mldsa87:` und `mlkem1024:` ein und signiert mit ECDSA P-384.
- Das SDK legt den privaten Schlüssel lesbar im Browser-Speicher ab. Für die DAO ist das ungeeignet.

Das Werkzeug hier nutzt nur ECDSA P-384 und behauptet auch nichts anderes. Für eine DAO mit mehreren Verantwortlichen ist `did:iota` als zweite Identität sinnvoll, weil sie mehrere Schlüssel mit Mindestzustimmung unterstützt.
