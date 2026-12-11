# Tafel – die Team-Tafel fürs iPhone

Gemeinsame To-do-Liste, Wochen-Stempelkarte und Kalender für ein kleines Team.
Alles synchronisiert **live**: Trägt jemand etwas ein, bearbeitet oder hakt es ab, sehen es alle anderen sofort.

Design: eine Bahnhofs-Abfahrtstafel (Fallblatt-Uhr, Laufschrift, Gleise) trifft eine alte Stempelkarte aus Papier.

## Funktionen

| Tab | Was |
| --- | --- |
| **Abfahrt** | Aufgaben: schnell eintragen, abhaken (mit Rückgängig), bearbeiten, zuteilen („Gleis“), Fälligkeit, „eilig“. Filter Offen / Meine / Eilig / Erledigt. Verspätete Aufgaben werden rot. |
| **Woche** | Stempelkarte: Wochenpflichten, die *jede Person* erledigen muss (auch mehrmals pro Woche, z. B. „Küchendienst 2×“). Antippen = stempeln. Team-Übersicht mit Fortschritt und was noch fehlt. Wochen vor/zurück. |
| **Fahrplan** | Monatskalender mit Terminen (Balken) und fälligen Aufgaben (Punkte), Tagesansicht, nächste Termine. Tag zweimal antippen = neuer Termin. |
| **Pot** | Jede Person wirft pro Woche 5 Bilder in den Pot. Rangliste pro Woche und gesamt: 1 Punkt pro Bild (max. 5), +3 für eine volle Woche, +2 👑 für die erste Person, die voll ist. Bilder liken (❤️-Knopf oder Doppeltippen, eigene Bilder nicht), kommentieren, als 📱 Story-, 🖼️ Post- oder 👤 Profilbild-Kandidat markieren und aufs Handy sichern (⬇️, auf dem iPhone über „Bild sichern“). **Best of:** alle gelikten Bilder eines Monats nach Likes sortiert (laufender Monat = Zwischenstand, vergangene = Endstand). **Meiste Likes:** Rangliste der erhaltenen Likes pro Monat und gesamt. **Kandidaten:** alle markierten Bilder nach Kategorie. |
| **Crew** | Eigenes Profil (Name, Farbe), eigene Zahlen, Team-Liste, Einladen-Link, Verlauf („Durchsagen“: wer hat wann was gemacht). |

Kurzbefehle im Eingabefeld: `Offerte senden ! @Lia morgen` → eilig, Lia zugeteilt, fällig morgen.

Weitere Details: funktioniert kurz offline (Änderungen werden nachgeschickt), läuft als Vollbild-App vom
Home-Bildschirm, Badge am Tab für eigene fällige Aufgaben und (ab Donnerstag) offene Wochenpflichten.

## Online stellen (Render, kostenlos)

Der Dienst `tafel` steht in der `render.yaml` im Hauptordner.

1. Render → **Blueprints** → dieses Repository → **Sync** (bzw. neu **New → Blueprint**).
2. Bei `DATABASE_URL` die PostgreSQL-Adresse eintragen (z. B. dieselbe Neon-Datenbank wie Luma Party).
   **Ohne Datenbank verliert die Tafel ihre Daten bei jedem Neustart** (der kostenlose Render-Tarif hat keine feste Festplatte).
3. `TAFEL_ACCOUNTS` setzen: `Name:Passwort,Name2:Passwort2,…` (nur im Dashboard, nie ins Repo).
   Die Personen auf der Tafel sind genau diese Accounts. Account dazu/weg = Variable ändern, der Dienst startet neu.
   Ein Passwort ändern meldet alle neu ab (Anmeldung bleibt sonst gespeichert).
4. Adresse `https://tafel-xxxx.onrender.com` an die Kolleg:innen schicken.

Hinweis: Im kostenlosen Tarif schläft der Server nach 15 Minuten ohne Besuch ein; das erste Öffnen danach dauert ~30–50 Sekunden.

## Bilder (Pot) – Speicherplatz

Bilder werden auf dem Handy verkleinert (max. 1600 px, ca. 150–300 KB, plus Vorschaubild ~20 KB)
und in PostgreSQL gespeichert (Tabelle `tafel_images`). Faustregel: **8 Personen × 5 Bilder × 52 Wochen ≈ 2000 Bilder ≈ 0,4–0,6 GB pro Jahr.**
Der Speicher steckt in `server.mjs` (`putImage`/`getImage`/`delImage`) und lässt sich gegen einen Objektspeicher
(z. B. Cloudflare R2) austauschen, ohne die App zu ändern.

## Aufs iPhone

Adresse in **Safari** öffnen → **Teilen** → **Zum Home-Bildschirm**. Mit Benutzername und Passwort anmelden, fertig. Die Farbe lässt sich unter *Crew* ändern.

## Lokal starten

```bash
cd tafel
npm install
TAFEL_ACCOUNTS='Test:test' npm start   # http://localhost:3100  (speichert in tafel/data/)
```

Umgebungsvariablen: `PORT`, `DATABASE_URL`, `TAFEL_ACCOUNTS`, `TAFEL_SECRET` (optional, Schlüssel für Anmelde-Tokens), `TAFEL_DATA_DIR`, `TAFEL_BOARD` (mehrere Tafeln in einer Datenbank).

## Aufbau

- `server.mjs` – Node-Server: statische Dateien, WebSocket `/ws`, Speicherung (Postgres oder JSON-Datei)
- `public/model.js` – gemeinsame Datenlogik, läuft identisch auf Server und Handy (sofortige Anzeige, Server entscheidet)
- `public/app.js`, `public/style.css`, `public/index.html` – die App (ohne Build-Schritt)
