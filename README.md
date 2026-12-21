# Luma Party

Ein Multi-Game-Party-Launcher im Apple-TV-Stil. Ein Fernseher, Beamer oder Laptop ist der **Hauptbildschirm**,
alle Mitspielenden nutzen ihr **Smartphone als Controller** – ohne App und ohne Anmeldung.

Erstes vollständig spielbares Spiel: **Montagsmaler** (Zeichnen & Raten) mit rund 1100 integrierten Wörtern in 14 Kategorien.

---

## Am einfachsten: als Programm (ohne Installation)

1. `LumaParty-Windows.zip` entpacken (Mac: `LumaParty-Mac-….zip`).
2. Doppelklick auf **LumaParty-Windows.exe** – der Spielbildschirm öffnet sich automatisch als App-Fenster.
3. Smartphones im **gleichen WLAN** scannen den QR-Code auf dem Bildschirm. Fertig.

Beim ersten Start unter Windows: SmartScreen → „Weitere Informationen“ → „Trotzdem ausführen“;
Firewall-Abfrage mit **„Zulassen“** bestätigen (sonst erreichen die Handys den PC nicht).
Zum Beenden das schwarze Konsolenfenster schließen. Details: `docs/ANLEITUNG.txt`.

Programme selbst bauen (Windows, macOS Intel/Apple Silicon, Linux – von jedem Betriebssystem aus):

```bash
npm install
npm run desktop          # alle Plattformen → release/
npm run desktop:windows  # nur Windows
```

Das Programm bettet Frontend und Laufzeitumgebung (Bun) ein; Wortlisten liegen unter
`%APPDATA%\LumaParty` (Windows), `~/Library/Application Support/LumaParty` (Mac) bzw. `~/.local/share/luma-party`.

### Müssen alle im gleichen WLAN sein?

Ja – PC und Smartphones müssen im selben Netzwerk sein, ein spezielles WLAN ist aber nicht nötig (normales Heim-WLAN).
Ohne WLAN: ein Handy als Hotspot einschalten und PC + alle anderen Handys damit verbinden.
Gäste-WLANs mit „Client-Isolation“ blockieren die Verbindung zwischen Geräten – dann ebenfalls den Hotspot nutzen.

## Online spielen (ohne gemeinsames WLAN)

Online braucht ihr kein gemeinsames WLAN: Jeder öffnet die Internetadresse, auch mit mobilen Daten oder von woanders.
Das Projekt ist für **Render** vorbereitet (kostenloser Tarif, Server in Frankfurt, `render.yaml`):

1. Code in ein GitHub-Repository legen.
2. Auf <https://render.com> mit GitHub anmelden → **New** → **Blueprint** → Repository wählen → **Apply**.
3. Nach ca. 3–5 Minuten ist die App unter `https://luma-party-xxxx.onrender.com` erreichbar.
   TV/PC öffnet `…/host`, Handys scannen den QR-Code.

Jeder Push auf GitHub aktualisiert die Online-Version automatisch.

**Online-Modus** (`LUMA_PUBLIC=1`, in `render.yaml` gesetzt):
- Eigene Wortlisten sind **pro Gerät privat** (zufällige Gerätekennung im Browser) – Fremde sehen sie nicht.
- Jedes Gerät sichert seine Listen zusätzlich im Browser. Kostenlose Server löschen bei jedem Neustart ihre Dateien;
  beim nächsten Öffnen werden die Listen automatisch wiederhergestellt.
- Missbrauchsschutz: Rate-Limits für API, neue Räume pro IP und Fehlversuche beim Raumcode; Obergrenze aktiver Räume.

**Hinweise zum kostenlosen Tarif:** Nach 15 Minuten ohne Besucher schläft der Server ein. Der erste Aufruf danach
dauert bis zu einer Minute. Laufende Spiele sind davon nicht betroffen (aktive Verbindungen halten ihn wach).

Andere Anbieter (Railway, Fly.io, eigener Server): Das `Dockerfile` baut einen fertigen Container
(Port über `PORT`, Online-Modus bereits aktiv).

## Entwicklung

Voraussetzung: Node.js ≥ 20.

```bash
npm install
npm run dev
```

- Hauptbildschirm: <http://localhost:5173/host>
- Smartphones (im selben WLAN): QR-Code auf dem Hauptbildschirm scannen oder `http://<LAN-IP>:5173/play` öffnen und den Raumcode eingeben.

Im Entwicklungsmodus laufen zwei Prozesse: Vite (Frontend, Port 5173) und der Spielserver (Port 3001). Vite leitet
`/api` und `/socket.io` an den Server weiter.

### Produktion (ein Port)

```bash
npm run build
npm start          # Port 3000, mit PORT=… änderbar (startet den gebündelten Server aus build/)
```

Der Server liefert dann das gebaute Frontend aus und gibt die LAN-Adressen für die Smartphones in der Konsole aus.

### Weitere Befehle

| Befehl | Zweck |
| --- | --- |
| `npm test` | Unit- und Multiplayer-Integrationstests (Vitest, echte Socket.IO-Clients) |
| `npm run typecheck` | Strikte TypeScript-Prüfung für Client und Server |
| `npm run desktop` | Desktop-Programme für Windows/Mac/Linux bauen (`release/`) |

---

## So wird gespielt

1. `/host` auf dem TV öffnen – ein Raum mit 4-stelligem Code (z. B. `KNBH`) wird erstellt.
2. Mitspielende öffnen `/play` auf dem Smartphone (oder scannen den QR-Code), geben Code und Namen ein.
   Am Anfang zeigt der TV den Bildschirm **„Wer spielt mit?“** mit großem QR-Code; alle Beigetretenen erscheinen unten mit Avatar und Namen. Mit `Enter`, „Alle da – los geht’s“ am TV oder auf dem Handy mit „Wahl“ geht es ins Menü. Der Beitreten-Knopf in der Symbolleiste holt den Bildschirm zurück.
3. Spiel wählen:
   - **am TV** mit Maus, Tastatur oder Fernbedienung (`←` `→` wählen, `Enter` öffnen), oder
   - **per Smartphone**: Die zuerst beigetretene Person sieht die Spielauswahl auf dem Handy (Badge „Wahl“).
     Der Host kann die Auswahl jederzeit übernehmen (Menü → „Spielauswahl am Bildschirm“).
   - **Titelbildschirm**: Ein geöffnetes Spiel zeigt am TV zuerst seinen eigenen Titelbildschirm im Spiel-Look
     (z. B. Zirkuszelt beim Klingenrad, Kinosaal bei Couch-Match) mit den passenden Knöpfen – Spielen,
     Spielmodi, Einstellungen, Regeln, Zurück. Das Handy mit „Wahl“ wird zur **Fernbedienung** und zeigt dieselben
     Knöpfe; Einstellungen lassen sich dort direkt antippen, der TV zeigt dieselbe Seite. Alle anderen Handys
     zeigen „Schau zum Fernseher!“. Am TV: Pfeile = Fokus, `Enter` = auslösen, `Esc`/Rücktaste = zurück.
   - **Warten mit Minispiel**: In der Lobby startet man auf dem Handy *Flatterflug*, *Schlange* oder *Minensuche* im Vollbild – dort scrollt und zoomt nichts, die Spiele passen sich dem Bildschirm an (Rekorde bleiben auf dem Handy). Die wählende Person kommt mit „Auswahl“ zurück zur Spielauswahl; startet ein Spiel, wechseln alle Handys automatisch.
4. **Montagsmaler**: Wer dran ist, wählt ein Wort und zeichnet auf dem Handy. Die Zeichnung erscheint live auf dem TV,
   die anderen raten über ihr Handy. Vermutungen erscheinen als Chat-Bubbles links oder rechts unten.
5. Nach der letzten Runde: Rangliste mit Siegertreppchen, „Nochmal spielen“ oder „Zurück zum Launcher“.
6. **Spiel vorzeitig beenden:** In jedem Spiel gibt es oben rechts am TV den Knopf **„✕ Beenden“** und auf dem Handy
   des Spielleiters (die Person mit der Spielauswahl) oben in der Mitte ein kleines **✕**. Nach einer kurzen Rückfrage
   („Spiel beenden? Ja / Nein“) geht es für alle zurück zum Launcher.

Eigene Wörter: TV-Menü → „Eigene Wörter“, auf dem Handy in der Lobby oder unter `/words`. Im Spiel unter
Einstellungen → Wörter → **Eigene Wörter** (nur eigene) oder **Mix** wählen und die Listen aktivieren.

---

## Spiele

### Montagsmaler
Zeichnen & Raten im Comic-Stil (siehe oben).

- **Kategorien & Schwierigkeit** lassen sich direkt im Startbildschirm des Spiels auswählen (TV oder Handy),
  z. B. nur „Tiere“ + „Redewendungen“. Standard ist „Mittel“ + „Schwer“; „Leicht“ lässt sich zuschalten.
- Kategorien: Tiere, Essen, Gegenstände, Berufe, Natur, Fahrzeuge, Aktivitäten, Orte, Redewendungen,
  Begriffe (abstrakt, z. B. „Fernweh“, „Datenschutz“), Deutschrap, Englischer Rap, Geeker-Vocab
  (standardmässig aus, im Startbildschirm zuschaltbar) und Sonstiges.

### Echt jetzt?
Bluff- und Schreibspiel für **3–12 Spieler**, angelehnt an „Der wahre Walter“ – mit eigenem Namen, eigenen Sätzen
und eigenem Look (Notizzettel auf einer Pinnwand, Handschrift).

- Reihum ist eine Person **dran** und ergänzt einen persönlichen Satz **ehrlich**, z. B. „Mein heimliches Talent ist BLUBB“.
- Alle anderen schreiben gleichzeitig eine **Fälschung**, die nach dieser Person klingt.
- Dann erscheinen alle Antworten gemischt als Notizzettel; alle außer der Person, die dran ist, **stimmen ab**, welche echt ist
  (für die eigene Antwort kann man nicht stimmen). Gleiche Antworten werden zusammengefasst.
- **Punkte:** richtig geraten +1 (und +1 für die Person, die dran ist) · je reingelegter Person +1 · genau dieselbe Antwort
  wie die Person, die dran ist +2.
- **266 eigene Sätze** in fünf Sammlungen: Klassisch, Familie & Freunde, Schule & Arbeit, Was wäre wenn und Party
  (etwas frecher) – im Startbildschirm wählbar. Einstellungen: Runden, Sätze pro Person, Schreibzeit.
- **Mehrere BLUBB pro Satz** möglich, auch mitten im Wort („Mein LieblingsBLUBB ist der BLUBB“): Jede Lücke bekommt
  ihre **eigene Antwort** (nummerierte Felder auf dem Handy, nummerierte Zeilen auf dem Zettel). Zwei Antworten gelten
  nur als gleich, wenn alle Teile übereinstimmen.
- **Eigene Sätze:** Im Startbildschirm unter „Eigene Sätze → Verwalten“ beliebig viele Sammlungen anlegen
  (eine Zeile pro Satz, BLUBB oder ___ markiert die Lücke, bis 600 Sätze). Sie werden privat gespeichert –
  mit Konto auf allen eigenen Geräten, sonst auf dem Gerät – und lassen sich mit den eingebauten Sammlungen mischen.

### Larpmaxxer
Bluff-Quiz für **2–10 Spieler** im Stil „wahrer Fakt mit Lücke, alle erfinden eine Antwort“ – mit eigenem Namen,
eigenen Fakten und eigenem Look. „Larpen“ heißt im Internet-Slang *so tun als ob*, „-maxxing“ *etwas ausreizen*:
Hier larpt man also so hart, dass alle es glauben.

- **Meister Larp** (Kapuze, Pappkrone mit Klebeband, Schaumstoffschwert) moderiert. Seine **Cutscenes** laufen auf dem
  Fernseher wie ein Hochformat-Livestream: Ringlicht, Untertitel Wort für Wort, durchrauschende Kommentare („bro is
  larping 💀“, „+1000 Aura“). Begrüßung, Runden-Intros und eine Krönung am Schluss. Auf Wunsch spricht er mit der
  Systemstimme; alle Cutscenes lassen sich überspringen, wenn die Hälfte auf dem Handy drückt.
- Pro Frage: wahrer, absurder Fakt mit Lücke → alle **larpen** eine falsche Antwort (oder lassen sich mit
  „Larp für mich“ einen Larp einflüstern) → Wahrheit, alle Larps und ein paar **Larps von Meister Larp** erscheinen →
  alle tippen auf die Wahrheit und geben guten Larps ein **💜 W** → dramatische Auflösung Larp für Larp, die Wahrheit zuletzt.
- **Aura:** Wahrheit gefunden +1000 · je Person, die auf deinen Larp reinfällt +500 · auf Meister Larp reingefallen −500 ·
  je W +100. Antworten, die (fast) die Wahrheit sind, lehnt der Server ab.
- **Drei Runden:** Aufwärmen (×1), Doppelte Aura (×2) und der Endboss-Larp im Finale (×3, eine Frage).
- **147 Fakten** in sechs Themen (Tiere, Geschichte, Mittelalter, Internet & Popkultur, Wissenschaft & Welt, Absurd & Kurios). Einstellungen:
  Fragen pro Runde, Zeit zum Larpen, Themen, Stimme an/aus.
- **Musik:** eigener „Mittelalter-Phonk“ (Laute, Mönchschor, Kuhglocke, verzerrte 808), komplett per Code erzeugt mit
  `node scripts/larp-audio.mjs` – dazu passende Cutscene-Effekte (Braam, Riser, Impact).

### Plopp!

Antwort tippen, Kugelfisch weitergeben – bevor er platzt (2–12 Spieler).

- Alle sehen dieselbe Aufgabe („Ein Tier“, „Eine Stadt mit Z“, „Ein Deutschrapper“ …). Wer den Fisch hat, tippt eine passende Antwort aufs Handy. Gilt sie, wandert der Fisch zur nächsten Person; jede Antwort zählt nur einmal pro Runde.
- Jede Person hat pro Runde ihre eigene versteckte Zündschnur (je nach Einstellung 5–12, 8–18 oder 12–28 Sekunden). Sie brennt nur, solange man selbst den Fisch hält – wie eine Schachuhr; langsame Mitspieler kosten dich keine Zeit. Wessen Schnur zuerst abbrennt, bei dem platzt der Fisch: ein Leben weniger. Die letzte Person im Wasser gewinnt.
- Der Fernseher liest jede gültige Antwort per Sprachausgabe (Text-to-Speech des Browsers, deutsche Stimme) vor.
- **Autokorrektur:** Eingaben werden normalisiert (Groß/klein, Umlaute, Artikel, Satzzeichen) und mit Mehrzahl-Endungen und Tippfehler-Toleranz verglichen – „Tigger“ → „Tiger“, „Elefannt“ → „Elefant“, „Katzen“ → „Katze“, „Schwiz“ → „Schweiz“. Schreibvarianten (Rüebli/Karotte, Velo/Fahrrad) sind hinterlegt.
- Kennt das Spiel eine Antwort nicht, stimmen die anderen per Daumen ab (die Zündschnur hält so lange an). Abschaltbar; pro Runde und Person gibt es nur einen Einspruch.
- Über 60 Kategorien mit zusammen über 7000 Antworten in 8 Paketen (Alltag, Essen, Länder & Orte, Tiere & Natur, Film/Serien/Games, Musik & Rap, Sport, Geeker & Party) plus automatisch erzeugte Buchstaben-Aufgaben – keine KI nötig.
- Code: `src/games/plopp/` (Aufgaben in `prompts-*.ts`, Prüfung in `logic/answers.ts`).

### Wortknacker

Geheimes Wort mit 5 Buchstaben in 6 Versuchen erraten – alle gleichzeitig (1–12 Spieler).

- Jede Person rät auf dem Handy mit eigener Tastatur (QWERTZ mit Ä, Ö, Ü). Grün = richtig an dieser Stelle, Gelb = kommt vor, aber woanders, Grau = kommt nicht vor; doppelte Buchstaben werden korrekt behandelt.
- Der Fernseher zeigt alle Raster nebeneinander – nur die Farben, die Buchstaben erst bei der Auflösung.
- Nur echte Wörter zählen als Versuch: rund 2900 geläufige deutsche Wörter mit 5 Buchstaben – nur was im Wiktionary steht *und* in Häufigkeitslisten vorkommt (Untertitel und Web), Namen, Orte und englische Wörter von Hand entfernt. Lösungswörter sind knapp 500 bekannte Grundformen.
- Punkte: im 1. Versuch 6, im 6. Versuch 1, dazu +2/+1 für die zwei Schnellsten. Einstellbar: Anzahl Wörter und Zeit pro Wort.
- Code: `src/games/wort/`.

### Klingenrad

Messer ins drehende Rad werfen – aber nie ein Messer treffen, das schon steckt (1–12 Spieler).

- **Einzeln:** Alle spielen auf dem eigenen Handy dieselben Stufen (gleicher Startwert). Die ganze Spiellogik läuft auf dem Handy – keine Verzögerung; das Handy meldet nur Fortschritt. Stufen werden schneller, bekommen Hindernis-Messer, Bonus-Sterne und wechselnde Drehrichtungen. Jede 3. Stufe ist ein Boss – 15 verschiedene mit eigenem Look und eigener Mechanik (Schilde, Monde, Fangarm, Geist, Dunkelheit, Zeitbombe, wandernde Messer …), der Feuerdrache kommt zuletzt. Ein Fehlwurf kostet ein Leben, die Stufe läuft aber weiter. Das Spiel der führenden Person wird live auf den Fernseher übertragen (Handy schickt ~10 Bilder/s, der Fernseher rechnet dazwischen mit derselben Simulation weiter).
- **Messer:** Am Anfang 10 Sekunden Zeit, eines von 16 Messern auszusuchen (beide Modi). Die Trefferzone (`MIN_GAP`) ist schmaler als die gezeichneten Messer. Wer in der Spielzeit (1–8 min) die meisten Stufen schafft, gewinnt. Leben 1–3.
- **Ein Rad:** Alle werfen per Handy ins große Rad auf dem Fernseher. Runde 1: jede Person 1 Messer, Runde 2: 2 Messer usw. – das Rad wird immer voller. Wer ein Messer trifft, ist raus; die letzte Person gewinnt. Die Treffer berechnet der Fernseher (er zeigt das Rad), der Server zählt nur.
- Neu dafür im Gerüst: `GameEngine.handleHostAction` – der Hauptbildschirm kann Aktionen an die Engine schicken.
- Code: `src/games/klingen/` (Rad-Logik in `logic/wheel.ts`, Bosse in `logic/bosses.ts`, Simulation in `logic/sim.ts`; ein Bot-Test prüft, dass alle Stufen und Bosse schaffbar sind).

### Vollmond

Werwolf-Gruppenspiel – das Spiel passiert im Gespräch, das Handy hütet nur die Geheimnisse (4–16 Spieler, am besten ab 6).

- Rollen: Werwolf, Dorfbewohner, Seherin, Hexe (je ein Heil- und Gifttrank), Jäger (nimmt beim Tod jemanden mit), Leibwächter (schützt nachts, nie zweimal dieselbe Person). Werwölfe automatisch nach Spielerzahl oder fest; Sonderrollen abwählbar.
- Die Rolle sieht man nur, solange man den Finger auf die Karte hält – niemand kann mitlesen.
- Nachts tippen **alle** etwas an (wer keine Rolle hat, wählt zur Tarnung eine verdächtige Person), damit niemand an Bewegungen erkennt, wer handelt. Werwölfe sehen die Wahl der anderen Wölfe.
- Tagsüber: Diskussion mit Zeitlimit (oder früher, wenn zwei Drittel bereit sind), dann offene Abstimmung auf dem Handy; Gleichstand = niemand wird verbannt.
- Der Fernseher erzählt – auf Wunsch mit deutscher Sprachausgabe des Browsers. Am Ende werden alle Rollen aufgedeckt. Punkte: Sieg 3, überlebt +1.
- Code: `src/games/vollmond/`.

### Imposter
Bluff-Spiel für **3–12 Spieler** im mysteriösen Look (dunkel, violetter Nebel).

- Alle bekommen dasselbe geheime Wort aufs Handy – nur der **Imposter** nicht. Die Karte wird nur angezeigt,
  solange man sie **gedrückt hält** (damit niemand mitliest).
- **Hinweisrunden:** Reihum sagt jede Person laut ein passendes Wort und tippt „Fertig“. Der Imposter beginnt nie.
- **Diskussion** (Zeit einstellbar), dann **Abstimmung** auf dem Handy. Wird der Imposter enttarnt, darf er noch
  das Wort raten.
- **Punkte:** Imposter entkommt +3 · erwischt, aber Wort erraten +2 · Crew bei Enttarnung +1, wer richtig gestimmt hat +1 extra.
- Wörter und **Kategorien wie beim Montagsmaler** – direkt im Startbildschirm auswählbar.
- Einstellungen: Runden, Hinweisrunden (1–3), Diskussionszeit, Kategorie für alle sichtbar.

### Mini-Rallye
Rennspiel von oben für **1–8 Spieler** mit eingebautem **Strecken-Editor** (eigenes Spiel, eigene Grafik und Physik).

- **Steuerung ganz einfach:** Gas gibt das Auto selbst. Auf dem Handy ist die linke Hälfte „links“, die rechte
  Hälfte „rechts“, beide zusammen bremsen (langsam: rückwärts). „Zurück auf Strecke“ setzt aufs letzte sichere Feld.
  Am Computer gehen auch die Pfeiltasten.
- **Untergründe:** Strasse, rot-weisse Randsteine, Sand (bremst), Wasser (man versinkt und startet kurz danach neu),
  Booster (schiessen nach vorn), Start/Ziel-Linie. Daneben je nach Welt: Gras/Sand bremst, Eis rutscht, im Weltall und
  über den Wolken fällt man ins Nichts, im Vulkan versinkt man in der Lava.
- **9 Welten:** Graslandschaft, Wüste, Eislandschaft, Weltall, Wolken, Vulkan, Strand, Herbstwald, Stadt bei Nacht.
- **Sprungschanzen:** mit Tempo gerade drauf, und das Auto fliegt (grösser, mit Schatten) über Wasser, Lava oder
  Abgründe. In der Luft keine Kontrolle – wer zu langsam springt, landet im Nass.
- **Extras aus Kisten** (abschaltbar): 🔥 Nitro, 🛢️ Ölfleck (hinter dir), 🚀 Zielrakete (jagt das Auto vor dir,
  explodiert an Wänden), 🛡️ Schild (hält einen Treffer ab), ⚡ Schockwelle (wirbelt alle in der Nähe herum). Hinten gibt
  es eher Angriff, vorne eher Verteidigung. Auf dem Handy erscheint ein runder Extra-Knopf mit Würfel-Animation
  (oder nach oben wischen). Treffer lassen das Auto mit Sternchen über dem Kopf herumwirbeln.
- **Computerfahrer:** 0–7 🤖 füllen das Feld bis 8 Autos auf (Stärke Gemütlich/Flott/Profi), setzen selbst Extras
  ein und zählen nicht für die Punkte. Kommt jemand Neues dazu, macht ein Computer Platz.
- **K.O.-Modus:** statt Runden zu zählen fliegt bei jeder neuen Runde der Spitze das letzte Auto mit einer
  Explosion raus („K.O.!“-Banner, Letzte/r blinkt rot in der Rangliste, das Handy warnt) – bis nur noch eins übrig ist.
- **Stadt bei Nacht:** echte Dunkelheit mit Scheinwerferkegeln aller Autos und leuchtenden Laternen.
- **Siegerpodest:** nach dem letzten Rennen fahren Platz 2, 1 und 3 auf ein Podest, mit Krone und Feuerwerk.
- **Rundenrekorde:** pro Strecken-Inhalt dauerhaft gespeichert (wird die Strecke geändert, beginnt der Rekord neu).
  Anzeige im Intro und oben im Rennen, „NEUER REKORD!“ mit Feuerwerk.
- **12 eingebaute Strecken** – eine pro Welt, ein kurzer Sprint und zwei Sprungstrecken (Schanzen-Himmel, Kraterspringen).
- **Strecken-Editor** (Menüpunkt „Strecken-Editor“ – auf dem Handy der Spielleitung oder am Fernseher mit Maus):
  quadratisches Raster in S/M/L, malen durch Antippen oder Wischen, gleiche Teile verbinden sich automatisch zu
  abgerundeten Flächen. Kategorien: **Strecke** (Strasse, Randstein, Sand, Wasser, Booster, Sprungschanze,
  Extra-Kiste, Start/Ziel),
  **Blöcke in 10 Farben**, **Tribünen** (mit jubelnden Zuschauern) und **Deko** mit eigenen Hitboxen (Busch, Kaktus,
  Stein, Baum, Palme, Reifenstapel, Hütchen, Heuballen, Fass, Schneemann, Asteroid, Kristall, Leuchtsäule, Blumen ohne
  Hitbox). Werkzeuge: Malen, Radieren, Füllen, Drehen, Rückgängig/Wiederholen, Richtung für Booster/Schanze/Start/Tribüne.
  Name, Welt, Grösse und Runden im Streckenblatt. Eine Live-Prüfung zeigt, ob die Strecke fahrbar ist (geschlossene
  Runde, Platz für die Startaufstellung). Der Entwurf erscheint live auf dem anderen Gerät.
- **Speichern & Auswählen:** Strecken werden auf dem Server gespeichert (online privat pro Gerät/Konto, im LAN für
  alle) und sind sofort ausgewählt. Unter „Strecken wählen“ gibt es Vorschaubilder aller eingebauten und eigenen
  Strecken; eingebaute lassen sich als Kopie bearbeiten. „Testfahrt“ startet direkt ein Rennen auf dem Entwurf.
- **Fernseher:** ganze Strecke im Blick, Namensschilder über den Autos, Startampel, Bremsspuren, Staub, Funken bei
  Zusammenstössen, Spritzer/Lava/Sternenstaub beim Versinken, Booster-Flammen, jubelnde Tribünen, Konfetti im Ziel,
  Rangliste und Ergebnis mit bester Rundenzeit. Punkte je Platz 10/8/6/5/4/3/2/1, 20 s Frist nach dem Ersten.
- **Technik:** Physik auf dem Server (60 Hz), Autopositionen gehen mit 30 Hz an den Fernseher und werden dort
  interpoliert. Der Rundenfortschritt wird aus einer Distanzkarte ab der Startlinie berechnet, daher funktionieren
  beliebige selbst gebaute Strecken.

### Hügelflitzer
Seitenansicht-Rennen für **1–8 Spieler** mit selbst gezeichneten Karts (eigenes Spiel, eigene Physik).

- **Werkstatt (vor jedem Rennen):** Auf dem Handy das Kart von der Seite malen (10 Farben, 2 Stiftbreiten, Radierer,
  Rückgängig), zwei Achsen antippen/verschieben, Radgrösse S/M/L wählen und dann im **Teile-Shop** einkaufen.
  Budget pro Rennen: 100 + 15 pro Person, die mehr Punkte hat (Aufholhilfe). Teile:
  Helikopterrotor (60, in der Luft Gas = schweben/gleiten, Energie lädt am Boden), Rakete (45, zweiter Nitro),
  Federreifen und schwere Reifen (je 20, pro Achse), Spoiler (25), Schwimmer (30), Spikes (25), Ballast (15,
  verschiebt den Schwerpunkt), Turbolader (40, mehr Kraft und Tempo am Boden), Sprungfeder (35, eigener HÜPF-Knopf –
  vorne gesetzt hebt sie die Nase, hinten das Heck), Fallschirm (25, öffnet bei tiefen Stürzen), Überrollbügel (20,
  dreht das Kart nach Überschlägen zurück) und Hitzeschild (30, auf Lava surfen statt verbrennen). Teile mit Platz werden aufs Kart getippt und lassen sich verschieben.
  Ab dem zweiten Rennen öffnet die Werkstatt mit dem bisherigen Kart direkt im Shop. Der Fernseher zeigt alle
  Zeichnungen live und die nächste Welt.
- **Acht Welten:** Blumenwiese, Sonnenstrand, Feuervulkan, Wolkenreich, Gletscher, Mondbasis (wenig Schwerkraft),
  Bonbonland und Baustelle – jede mit eigener Optik, Bodenbelägen und Hindernissen: befahrbare Wolken und Stahlträger,
  Wasserbecken, Lava mit Bimsstein-Trittsteinen (teils mit grosser Lücke), Eisschollen, Schokoseen, Gruben, Sandkuhlen, Karamell, Boost-Bänder,
  Sprungpilze/-federn, Geysire, Wind und schwebende Asteroiden. Einstellbar: gemischt oder eine feste Welt.
- **Rennen:** Handy: grosse Pedale für Gas und Rückwärts, Nitro und „Aufstellen“. In der Luft kippt Gas nach hinten,
  Rückwärts nach vorne. Überschläge stellen das Kart wieder auf, wer feststeckt, wird ein Stück abgeschleppt.
- **Physik auf dem Server** (240 Hz, gefederte Räder, Grip je Belag, Auftrieb in Flüssigkeiten, Umriss der Zeichnung
  als Karosserie, Schwerpunkt aus Zeichnung und Ballast).
- **Fernseher:** Die Kamera zoomt so, dass immer alle Fahrenden im Bild sind (Karts werden beim Herauszoomen
  vergrössert). Wer ins Ziel kommt, fliegt mit Salto aufs **Podest** (Plätze 1–3 auf die Stufen, alle anderen
  rundherum) mit Konfetti; solange noch gefahren wird, zeigt ein Bild-im-Bild das Podest.
- Einstellungen: 1–6 Rennen, Welt, Streckenlänge kurz/mittel/lang, 30–180 s Zeit zum Malen. Punkte je Platz 10, 8, 6, 5, 4, 3, 2, 1.

### Hühnerjagd
Schwerkraft-Flucht für **1–8 Spieler**, nach dem Vorbild des Hühner-Minispiels aus „1 2 3 4 Player Games“ –
eigene Grafik, eigene Level.

- **Alle Hühner laufen im selben Level**, die Kamera scrollt immer schneller nach rechts.
- **Steuerung:** ein Knopf auf dem Handy – **Schwerkraft umdrehen**: vom Boden an die Decke und zurück
  (nur mit festem Stand, mit kurzem Eingabe-Puffer).
- **Plattformen auf verschiedenen Höhen** am Boden und an der Decke, mit Lücken und Stufen; ab „Dorfstraße“
  auch schwebende Blöcke in der Mitte.
- **Raus ist**, wer in eine Lücke fällt (abgestürzt), einem **Polizisten** in die Arme läuft (stehen oben und unten)
  oder hinten vom **Polizei-Helikopter** eingeholt wird (zu weit zurückgefallen, z. B. an einer Wand hängen geblieben).
- **Start in einer 2 Einheiten hohen Röhre:** alle stehen nebeneinander (abwechselnd unten und oben), niemand übereinander.
- **Kollisionen zwischen den Hühnern:** wer auf derselben Seite läuft, schubst seitlich. In der Luft fliegen die Hühner
  aneinander vorbei – niemand wird weggehauen oder bleibt auf einem anderen stehen.
- **Polizei-Absperrungen** (rot-weiß, mit Blinklicht) am Boden oder an der Decke: Wer hineinläuft, wird gebremst und fällt
  zurück (Richtung Polizei-Helikopter) – so zieht sich das Feld auseinander. In der Startröhre stehen sie abwechselnd
  unten und oben, danach verteilt im ganzen Level.
- **6 Level** mit Schwierigkeit 1–5 (Bauernhof ★ … Nachtrazzia ★★★★★): Tempo, Lückenhäufigkeit, Höhenunterschiede,
  Polizisten und schwebende Blöcke steigen. Der Generator garantiert, dass es immer einen Weg gibt (per Test geprüft,
  inkl. Bot, der jedes Level schafft). Level kommen per Seed – Server und Fernseher erzeugen dasselbe Level.
- **Punkte:** je früher ausgeschiedenem Huhn 1 Punkt, Rundensieg +1. Solo: Punkte nach Strecke.
- **Sound:** Wusch beim Umdrehen, Boing beim Rempeln, Pfeifton beim Absturz, Gackern + Trillerpfeife beim Schnappen,
  Martinshorn wenn die Polizei nah ist, Countdown, Fanfare und Fluchtmelodie (Web Audio, keine Dateien).

### Kettenchaos (Panzer-Arena)
Eigenes Panzer-Partyspiel in Draufsicht für **2–12 Spieler**, inspiriert von klassischen Panzer-Minispielen –
mit eigenen Grafiken, eigenem Namen und eigenen Arenen.

- **Steuerung:** drei Knöpfe. **Fahrknopf** gedrückt = sofort vorwärts, losgelassen = auf der Stelle drehen,
  kurz tippen = Drehrichtung wechseln. **Feuer** schießt, **Item** setzt das eingesammelte Power-up ein.
  Funktioniert hochkant und quer.
- **Regeln:** Kugeln prallen nicht ab – sie verschwinden an der Wand. Max. 3 eigene Kugeln gleichzeitig.
  Der letzte Panzer gewinnt die Runde; wer zuerst die eingestellte Zahl an Runden gewinnt, ist Champion.
- **16 Panzerfarben** zur Auswahl (jede Farbe nur einmal pro Partie).
- **13 Arenen** (Offenes Feld, Kreuzung, Labyrinth, Säulenhalle, Festung, X-Kreuz, Schachbrett, Spirale,
  Zwei Lager, Gassen, Ring, Inseln, Engpass) in vier Themen (Sand, Gras, Schnee, Asphalt).
- **Reifenspuren**, die langsam verblassen, und Brandflecken nach Explosionen.
- **8 Power-ups** aus Kisten: Laser (Strahl quer durchs Feld), Schrot (7 Kugeln), Lenkrakete, Mine, Schild,
  Dauerfeuer, Splitterbombe, Tarnkappe.
- Einstellungen: Siege zum Gewinnen, Power-up-Häufigkeit, Arenen-Auswahl, Zufall oder der Reihe nach.
- **Look:** flacher Stil im Geiste der Google-Minispiele (Schachbrett-Boden, flache Blöcke, keine Konturen),
  Kugeln mit Leuchtspur in der Farbe des Schützen, Einschlag-Funken, Mündungsblitze, Partikel-Explosionen.
- Technik: Server-Simulation mit 60 Hz, Positionsdaten mit 20 Hz an den Fernseher (dort auf 60 fps interpoliert),
  Handys senden nur den Knopfzustand.

### Wurfgewitter
Rundenbasiertes Wurf-Duell in der Seitenansicht für **2–8 Spieler** – eigene Figuren, eigene Waffen, zerstörbares Gelände.

- **Charakterauswahl vor dem Start:** Alle wählen auf dem Handy einen von **14 Kämpfern** (gleiche Wahl erlaubt) und
  tippen „Bereit“. Wer nicht wählt, bekommt nach Ablauf der Zeit jemanden zugelost.
- **Steuerung:** Joystick auf dem Handy – Richtung = Wurfrichtung, Abstand zur Mitte = Stärke. **Loslassen wirft**,
  zurück in die Mitte bricht ab. Der Fernseher zeigt den Anfang der Flugbahn als Punkte (Zielhilfe kurz/lang/aus).
- **Kämpfer & Waffen:** Pia Pfeilspitz (Pfeil), Opa Bumm (Bombe), Kaktus-Kurt (Dreifach-Stacheln), Oma Krawumm
  (springende Granate), Bumerang-Bea (Bumerang kommt zurück), Amboss-Anton (Amboss), Maulwurf Moe (Bohrer gräbt
  sich ein und explodiert), Konfetti-Coco (Streubombe), Nori Nachtschatten (Wurfstern, teleportiert), Graf Zahnlos
  (Fledermaus, heilt), Funker Fritz (Leuchtfackel ruft Luftschlag), Rakete Rita (Rakete), Gummi-Gustav (Flummi),
  Frost-Frieda (Eiszapfen friert ein – nächster Zug fällt aus).
- **Fähigkeiten zur Fortbewegung (einmal pro Runde):** Jeder Kämpfer hat eine eigene Bewegung – Seilpfeil (Pia),
  Bombensprung (Opa Bumm), Steppenroller (Kurt), Schirmflug (Oma), Bumerang-Ritt (Bea), Amboss-Stampfer (Anton),
  Tunnelblitz (Moe), Menschenkanone (Coco), Schattenschritt (Nori), Fledermausschwarm (Graf), Fallschirm-Abwurf aus dem
  Flugzeug (Fritz), Düsenrucksack (Rita), Gummisprung (Gustav), Eisrutsche (Frieda). Am Handy oben zwischen Waffe und
  Fähigkeit umschalten; die Bewegung beendet den Zug nicht – danach wird noch geworfen. Kein Fallschaden dabei, Wasser bleibt tödlich.
- **Angepasste Zielhilfe:** Punkte in Form und Farbe der Waffe/des Charakters, Stachel-Trio zeigt die drei Äste, Bumerang
  seine Kurve, Einschlag mit Explosionsradius. Bei Fähigkeiten zeigt der Fernseher den ganzen Weg und den Landepunkt (☠️, wenn's ins Wasser geht).
- **Killcam:** Bei jedem K.O. Zeitlupe und Standbild mit Zoom, Balken, „K.O.!“, Konfetti in Charakterfarben, aufsteigender
  Seele und wer wen erwischt hat. Server und Fernseher rechnen dieselbe Dauer.
- **Zerstörbares Gelände:** Explosive Waffen sprengen Krater; wer keinen Boden mehr hat, fällt (Fallschaden), ins
  Wasser/in die Lava = raus. Kopftreffer machen mehr Schaden.
- **Karten:** 4 Formen (Hügelland, Inselkette, Die Schlucht, Schwebende Inseln) × 4 Themen (Wiese, Wüste, Schnee, Vulkan).
- **Wasser steigt:** Nach einigen Zügen steigt das Wasser bei jedem Zug – keine endlosen Runden.
- **Punkte:** Rundensieg +3, jeder Abschuss +1. Einstellbar: Runden, Zeit zum Zielen, Lebenspunkte, Zielhilfe, Wasser steigt.
- Technik: Der Server simuliert den ganzen Wurf auf einmal (Physik mit 120 Hz) und schickt eine Aufzeichnung;
  der Fernseher spielt sie synchron ab und baut das Gelände aus Startwert + Kratern nach. Zielen geht nur an den Fernseher.
- Musik: selbst synthetisiertes Western-Duell, `node scripts/wurf-audio.mjs`.

### Farbblitz
Eigenes Farb-Ablegespiel für **2–10 Spieler** mit eigenem Look (vier Farben: Glut, Welle, Blatt, Sonne).

- Gleiche Farbe oder gleiche Zahl ablegen, sonst ziehen. Aktionskarten: Aussetzen, Richtungswechsel, +2, Farbwahl, +4,
  **Wirbel** (alle Hände wandern eine Person weiter).
- **Stapeln** (einstellbar): +2 auf +2, +4 auf alles – wer nicht kontern kann, zieht alles.
- Bei zwei Karten „Letzte!“ drücken – sonst können dich die anderen 4 Sekunden lang erwischen (+2).
- Wer ablegt, bekommt die Kartenpunkte der anderen. Einstellbar: Runden, Startkarten, Zeit pro Zug, Stapeln.
- **Effekte:** Karten fliegen von den Plätzen auf den Stapel, Schockwellen, Blitze, Bildschirmwackeln, Comic-Sprechblasen,
  drehender Richtungsring, Feuerwerk beim Rundensieg.

### Tschau Sepp
Der Schweizer Klassiker mit Jasskarten für **2–10 Spieler** – gleiche Engine und Effekte wie Farbblitz.

- 7 = zwei ziehen (7 auf 7 stapelbar) · 8 = aussetzen · Banner = Richtungswechsel · Under = Wunschfarbe (passt auf alles) · Ass = nochmal.
- Mit der zweitletzten Karte **„Tschau!“**, vor der letzten **„Sepp!“** – wer’s vergisst, zieht zwei Strafkarten.

### Jass (Schieber)
Schieber zu viert, **2–4 Personen** – leere Plätze übernehmen Computer-Jasser (auch wenn jemand geht).

- Ansagen: Trumpf (Schellen, Rosen, Schilten, Eicheln), Obenabe, Undenufe – oder **schieben**.
- Regeln: Farbe angeben oder stechen, kein Untertrumpfen, Buur muss nie angegeben werden; Buur 20, Nell 14,
  letzter Stich +5, **Match** +100, **Stöck** +20, **Weis** (Folgen und Vierlinge) automatisch nach dem ersten Stich.
- Einstellbar: Zielpunkte (500–2500), Teams (gegeneinander/zusammen/Zufall), Zeit pro Zug, Weis, Multiplikatoren.
- Fernseher: Jassteppich mit Kreidetafel, Trumpf-Slam beim Ansagen, Stich wandert zum Gewinner, Buur-/Nell-Blitze,
  Weis-Banner, Match-Feuerwerk. Handy: eigene neun Karten (erlaubte leuchten), Trumpf wählen oder schieben.

### Prost! (Trinkspiele)
Trinkspiel-Party für **2–16 Personen** – jede Runde ein anderes Spiel, der Fernseher zählt die Schlucke.

- **Wer würde eher …** (abstimmen), **Ich hab noch nie …**, **Schnellster Finger** (Reaktion, zu früh = trinken),
  **Höher oder Tiefer** (Busfahrer-Raterunde), **Wahrheit oder Schluck**, **Kategorie-Bombe** (heisse Kartoffel mit geheimem Zünder).
- Einstellbar: Runden, Intensität (1–3 Schlucke pro „Trinken!“), welche Spiele mitmachen. Alle Sätze sind eigene.
- Effekte: Disco-Lichtkegel, Bierblasen, Bier-Regen, Explosion der Bombe, Schluck-Tabelle.

### Verlierer-Strafe
In der Lobby legt die Spielleitung fest, was wer verliert machen muss (z. B. „1 Bier“, „10 Liegestütze“ oder eigener
Text). Am Ende jedes Spiels zeigen Fernseher und Handys mit Blaulicht und Sirene, wen es trifft.

### Party-Pokal (Gesamtwertung des Abends)
Jedes beendete Spiel zählt automatisch in eine Gesamtwertung über alle Spiele des Raums: 10 · 7 · 5 · 4 · 3 · 2 Punkte
für die Plätze 1–6, danach 1 Punkt fürs Mitmachen (geteilte Plätze = gleiche Punkte; bei Duellen wie Schach zählen nur
die beiden Spielenden). Wer neu beitritt und denselben Namen nimmt, behält seine Punkte.
- Fernseher: nach jedem Spiel ein Pokal-Hinweis (wer führt, wer aufgestiegen ist), im Home-Menü ein Pokal-Knopf.
- Siegerehrung: großer Pokal, erst der alte Stand, dann überholen sich die Balken, +Punkte, Auf-/Abstiegspfeile,
  Krone für die Führung, Feuerwerk und Fanfare. Schließen mit Esc oder per Handy.
- Handy: eigener Pokalplatz mit Ausklapp-Rangliste; die Spielleitung startet die Siegerehrung oder setzt den Pokal für
  einen neuen Abend zurück.

### Couch-Match (Film- & Serien-Tinder)

Gemeinsam entscheiden, was ihr schaut (1–12 Spieler).

- Vorher wählt die Spielleitung Filme, Serien oder beides sowie beliebig viele Genres (14 Genres).
- Alle bekommen dieselben 25 Titel in eigener, zufälliger Reihenfolge aufs Handy und wischen nach rechts (♥) oder links (✕). Jede Karte zeigt Titel, Jahr, Genres und eine Kurzbeschreibung in zwei Sätzen.
- Sind alle durch, zeigt der Fernseher die Rangliste nach Matches (Top 3 groß mit Beschreibung und wer sie sehen will, dann Platz 4–11). „Neue 25 Titel“ startet eine frische Runde.
- Datenbank: rund 510 Filme und Serien (alle MCU-Filme bis 2025, alle Star-Wars- und Harry-Potter-Filme samt Ablegern und Serien) in `src/games/kino/data/` (Titel und Jahre sind Fakten, die Beschreibungen eigene Kurzfassungen).
- **Cover:** Alle Karten zeigen das Cover von TMDB, der Titel steht darunter. Die Cover-Pfade sind vorab geholt und liegen in `src/games/kino/data/posters.ts` – die App braucht dafür keinen Schlüssel, die Bilder lädt der Browser direkt von image.tmdb.org. Neue Titel nachtragen: `TMDB_API_KEY=… npm run posters` (Lesezugriffstoken oder API-Schlüssel von themoviedb.org). Optional kann der Server mit `TMDB_API_KEY` Titel ohne gespeicherten Pfad auch live nachschlagen. Fehlt ein Bild, erscheint eine gezeichnete Ersatzkarte. *This product uses the TMDB API but is not endorsed or certified by TMDB.*

### Was ist das?
Ein Bild taucht auf dem TV auf und wird langsam klarer – wer es zuerst erkennt, holt die meisten Punkte (100 → 10, +25 für die erste Person). Falsche Tipps steigen als durchgestrichene Blasen über den Bildschirm.
- **Enthüllung:** Verschwommen, Ganz nah (Zoom), Pixel, Kacheln, Taschenlampe, Silhouette – oder **Mix** (jede Runde anders).
- **Antworten:** *Tippen* (beliebig oft, Tippfehler und andere Namen wie „Rüebli“ zählen, „knapp daneben“-Hinweis) oder *Auswahl* (4 Antworten, ein Versuch).
- **Kategorien:** Tiere, Essen & Trinken, Dinge, Natur & Wetter, Fahrzeuge, Sport & Freizeit (gut 160 Emojis, vom Gerät gezeichnet) und **Filme & Serien** (Cover aus dem Couch-Match-Katalog über TMDB).
- **Eure Fotos:** Fotos aus der Galerie der Mitspielenden (siehe *Fotos teilen*). Die Beschreibung ist die Lösung; wer das Foto geteilt hat, rät in dieser Runde nicht mit und darf anfeuern. Bei der Auflösung steht „Foto von …“.
- Einstellbar: 3–30 Bilder, 10–60 Sekunden pro Bild. Ab 1 Person spielbar.

### Wessen Foto?
Alle teilen vorher auf dem Handy ein paar Fotos aus der Galerie (mindestens zwei Personen, ab 3 Mitspielenden). In der Dunkelkammer hängt ein Sofortbild nach dem anderen an der Leine und entwickelt sich – alle tippen auf dem Handy, wem es gehört.
- **Punkte:** richtig 100 + bis zu 50 fürs Tempo; wer das Foto geteilt hat, rät nicht mit (Pokerface!) und bekommt 25 Punkte pro getäuschter Person.
- Die Fotos werden so gemischt, dass nie zweimal hintereinander dieselbe Person dran ist. Bei der Auflösung fliegen die Avatare der Tippenden zu der Person, auf die sie getippt haben.
- Einstellbar: 3–30 Fotos, 8–30 Sekunden pro Foto.

### Fotos teilen (für Foto-Spiele)
Auf dem Handy in der Lobby (bzw. oben, sobald ein Foto-Spiel im Menü offen ist): **Fotos aus der Galerie wählen**. Jedes Bild wird direkt auf dem Handy verkleinert (längste Kante 640 px, JPEG, max. 220 KB – typisch 10–60 KB), dann per Socket hochgeladen. Der Server hält die Fotos nur im Arbeitsspeicher des Raums (max. 30 pro Person, 240 pro Raum) und löscht sie, wenn die Person den Raum verlässt oder der Raum schliesst. Abruf über `/api/photos/<Raum>/<zufällige ID>`.

**Freigabe:** Fotos der Mitspielenden sind erst im Spiel, wenn die Spielleitung (die Person, die das Menü steuert) sie freigegeben hat. Auf ihrem Handy erscheint in der Lobby ein Kartenstapel: nach rechts wischen = behalten, nach links = löschen (oder ✓/✗ tippen). Eigene Fotos der Spielleitung sind sofort frei.

### Schach

Klassisches Schach zu zweit, alle anderen schauen zu.

- Die ersten zwei Personen im Raum spielen (Farben zufällig oder „Erste:r hat Weiß“). Bedenkzeit: Bullet 1 min, Blitz 3+2 / 5 min, Schnell 10 / 15+10 oder ohne Uhr.
- Handy: Brett aus der eigenen Sicht, Figur antippen → erlaubte Felder werden markiert → Ziel antippen; Umwandlung mit Auswahl, Remis anbieten, Aufgeben.
- Fernseher: großes grün/cremefarbenes Brett mit letztem Zug, Schach-Markierung, Uhren, geschlagenen Figuren, Materialvorteil und Zugliste.
- Regeln (Rochade, en passant, Matt, Patt, Wiederholung, 50 Züge) über die Bibliothek chess.js; Sieg 3 Punkte, Remis 1.

### Mühle

Neunsteinmühle zu zweit auf einem Holzbrett.

- Erst je 9 Steine setzen, dann entlang der Linien ziehen; mit 3 Steinen springen (abschaltbar). Mühle = gegnerischen Stein wegnehmen (Steine in einer Mühle nur, wenn es keine anderen gibt).
- Verloren hat, wer nur noch zwei Steine hat oder nicht mehr ziehen kann; 50 Züge ohne Mühle = Remis.
- Regeln als reine Logik in `src/games/muehle/logic/rules.ts` (getestet).

### Textprobe (Theater-Text lernen)
Karaoke-artiges Lernprogramm für Theaterskripte – Rolle und Text erscheinen groß auf dem Fernseher,
gesteuert wird Zeile für Zeile per Handy.

- **Skript hochladen:** In den Einstellungen eine Word-Datei (`.docx`) wählen. Der Browser erkennt
  „Szene 1: Titel“, „Figuren: …“, Regieanweisungen in Klammern und Zeilen wie „Name: Text“
  (eingebettete Anweisungen werden kleiner und kursiv dargestellt). Seitenzahlen entsprechen den
  Seiten im Word-Dokument. Tippfehler in Rollennamen („Aplh“ → „Alph“) werden anhand der
  Figurenlisten zusammengeführt; kurze Namen (Zip/Zap/Zop) bleiben getrennt. Vorschau vor dem Speichern.
- **Privat:** Skripte liegen nur auf dem eigenen Server (online pro Gerät bzw. Konto), nicht im Code.
- **Handy:** Szene und Seite wählen, große Tasten **Nach oben** / **Nach unten**, eine Taste zum
  Ausblenden (alles sichtbar → Zeile davor → Zeile danach → beide), dazu Optionen:
  Regieanweisungen überspringen, eigene Rolle(n) hervorheben, Probe beenden.
- **Fernseher:** Bühne mit Vorhang, aktuelle Zeile im Scheinwerferlicht, zwei Zeilen davor und
  drei danach; ausgeblendete Zeilen zeigen nur die Rolle und Platzhalter.

## Zuschauer-Emotes & Bildschirmeffekte

In allen Spielen: Wer gerade nicht mitspielt, rausgeflogen oder schon fertig ist, bekommt auf dem Handy ein Emote-Menü.

- **10 Emotes** (3×3-Raster plus „GG!“), jeweils vom eigenen Avatar gespielt (Lachen, Jubeln, Wütend, Weinen, Staunen, Verliebt, Daumen hoch, Gähnen, Ätsch, GG). Beliebig oft, aber mit 8 Sekunden Abklingzeit. Das Emote fliegt auf dem Handy nach oben aus dem Bildschirm und erscheint dann als Sprechblase mit Avatar am Rand des Fernsehers – nie in der Mitte.
- **Bildschirmeffekte**, einmal pro Spiel und Person: Konfetti, Laserlampen, Discokugel, Feuerwerk, Herzregen, Seifenblasen.
- Jedes Spiel meldet über `spectating(state, meId)` im Client-Modul, wann jemand nur zuschaut; der Server prüft Abklingzeit und Effekt-Limit (`player:emote`).

## Musik & Geräusche

- Jedes Spiel und das Menü haben eigene Hintergrundmusik (FreePD / Kevin MacLeod, gemeinfrei/CC0; Larpmaxxer mit selbst synthetisiertem Mittelalter-Phonk, Wurfgewitter mit selbst synthetisiertem Western-Duell), die beim Wechsel weich überblendet. Vollmond wechselt zwischen Nacht- und Tagmusik; während der Erzähler spricht, wird die Musik leiser.
- Geräusche sind echte Aufnahmen (Kenney und „adbertiser-sfx“, CC0): Menü-Klicks, Fenster auf/zu, Beitreten, Start-Jingle, Fanfare bei der Rangliste und passende Effekte in jedem Spiel.
- Lautstärke für Musik und Geräusche sowie „Ton aus“ im Einstellungsmenü (Zahnrad) – gilt pro Gerät.
- Dateien liegen in `public/audio/` (Quellen und Lizenzen: `public/audio/CREDITS.md`), Code in `src/app/audio/` (`useMusic`, `playSfx`).

## Handy als Controller: Haptik & Home-Bildschirm

- **Haptik** (`src/app/haptics.ts`, für alle Spiele nutzbar): Tasten und Spielereignisse
  (Power-up, Treffer, zerstört, Countdown) geben spürbare Rückmeldung. Im Gamepad-Menü abschaltbar.
  - **Android:** echte Vibrationsmuster über die Vibration API.
  - **iPhone (ab iOS 18):** Safari kennt keine Vibration API. Genutzt wird, dass Safari beim Umschalten
    eines `<input type="checkbox" switch>` einen kurzen haptischen Klick auslöst – zuverlässig bei
    Tastendrücken, stärkere Rückmeldungen als mehrere Klicks. Abgestufte Stärken gibt es auf dem iPhone
    nur in einer nativen App.
- **Als App installieren:** Web-App-Manifest + App-Symbole. Auf dem iPhone in Safari: *Teilen → Zum Home-Bildschirm*
  (der Beitrittsbildschirm zeigt dazu einen Tipp) – dann läuft der Controller im Vollbild ohne Safari-Leisten.

## Konten & Avatare

- **Konto (optional):** Benutzername + Passwort. Gäste können weiterhin ohne Konto mitspielen.
  Mit Konto kommen Name und Avatar automatisch mit – auf jedem Gerät.
- **Knubbel-Avatare** – eigenes Figuren-System (keine Menschenköpfe): glänzende Vinyl-Spielzeugfiguren
  mit Licht, Reflexlicht, Glanzpunkten und Bodenschatten. Editor auf dem Handy (`/konto` oder in der Lobby):
  - **Form** (Kugel, Ei, Würfel, Tropfen, Bohne, Geist, Wolke) und 14 Körperfarben
  - **Augen** (8 Stile) mit Augenfarbe und Reglern für **Größe, Abstand und Höhe**
  - **Brauen** (5), **Mund** (8 Stile) mit Reglern für **Größe und Höhe**, rosige Bäckchen
  - **Extras** (Antenne, Hörner, Katzenohren, Blatt, Krone, Schleife, Mütze) und **Hintergrundfarbe**
  - große 3D-Vorschau (schwebt, kippt mit Finger/Maus), Mini-Vorschau je Option, „Würfeln“
  - alte Avatare werden automatisch in Knubbel umgewandelt; im Spiel optional mit Comic-Kontur
- **Profil:** Statistik (Partien, Siege, Punkte, je Spiel mit Rekord) – wird nach jeder Partie automatisch
  gezählt –, Benutzername ändern, Passwort ändern, abmelden, Konto löschen.
- Ein Gast kann sich in der Lobby anmelden – sein Platz im Raum wird dann mit dem Konto verknüpft.
- Gleiches Konto auf einem zweiten Gerät übernimmt den bestehenden Platz im Raum.
- **Sicherheit:** Passwörter mit scrypt gehasht, signierte Anmelde-Tokens (HMAC), Passwortänderung
  meldet andere Geräte ab, Konto löschen jederzeit möglich, Rate-Limit für Anmeldeversuche.
- **Online:** Eigene Wortlisten gehören dem Konto (statt dem Gerät), sobald man angemeldet ist.

### Speicherung

| Umgebung | Speicher |
| --- | --- |
| Desktop-Programm / `npm run dev` | JSON-Dateien (`data/` bzw. `%APPDATA%\LumaParty`) |
| Online mit `DATABASE_URL` | PostgreSQL (Tabelle `luma_documents`, wird automatisch angelegt) |

Für Render (oder jeden anderen Anbieter) eine kostenlose PostgreSQL-Datenbank anlegen, z. B. bei
<https://neon.tech>, die Verbindungsadresse kopieren und bei Render unter **Environment** als
`DATABASE_URL` eintragen. Ohne Datenbank laufen Konten online nur bis zum nächsten Neustart.

## Design

- **Launcher (Home-Menü):** hell und freundlich – Kachelraster (5×3 pro Seite) mit glänzenden Rahmen,
  cyanfarbener Auswahl mit „Start“-Leiste, Sprechblase mit dem Spielnamen, Seitenpunkte oben,
  Raum-Kachel oben links und eine Icon-Leiste unten (Spieler, Beitreten, Wörter, Vollbild, Hilfe, Einstellungen).
  Bedienung mit Maus, Touch oder Pfeiltasten/Enter (TV-Fernbedienung). Das Handy der auswahlberechtigten
  Person zeigt dasselbe Raster. Inspiriert von Konsolen-Home-Menüs, aber mit eigenen Grafiken und Icons.
- **Spiele (Comic auf Karopapier):** Jedes Spiel bringt seinen eigenen Stil mit. Montagsmaler nutzt den
  Comic-Baukasten in `src/components/comic/` (Karopapier-Blatt mit Lochrand, Comic-Buttons, Sprechblasen,
  „BÄM!“-Sterne, Countdown, Punktetafel) – auf TV und Handy, inklusive eigener Rangliste (`ResultsView`).
- Schriften (Nunito, Bangers, Comic Neue) sind lokal eingebunden und funktionieren auch offline.

## Architektur

```
src/
├── app/                    # Bildschirme (Routing-Ziele)
│   ├── landing/            # Startseite: TV oder Smartphone
│   ├── launcher/           # Hauptbildschirm: HostApp, Top-Bar, Menü, Launcher
│   ├── game-screen/        # generische TV-Spielansicht (lädt das Spielmodul)
│   ├── mobile/             # Smartphone-App (Beitritt, Lobby, Spiel, Ergebnis)
│   ├── words/              # Seite zur Wortverwaltung
│   └── session/            # Socket, Session-Store, Host-/Spieler-Verbindung, Hooks
├── components/
│   ├── ui/                 # Button, Modal, Toast, Toggle, Countdown, Logo, Ladezustände, Verbindungsstatus
│   ├── launcher/           # HomeGrid, HomeTile, HomeDock, LaunchPanel, Kachel-Grafiken, Einstellungs-Sheet
│   ├── comic/              # Comic-Baukasten für Spiele (Papier, Buttons, Sprechblasen, Sterne …)
│   ├── lobby/              # Raumcode, Spielerliste, Avatar, QR-Beitritt
│   ├── mobile-controller/  # Join-Screen, Lobby, Spielauswahl auf dem Handy
│   ├── game/               # neutrale Rangliste (für Spiele ohne eigene ResultsView)
│   └── word-manager/       # Wortlisten-Verwaltung + API-Client
├── games/
│   ├── game-types.ts       # Client-Interface für Spiele
│   ├── game-registry.ts    # Client-Registry
│   ├── game-catalog.ts     # Metadaten aller Spiele (für Launcher & Server)
│   ├── montagsmaler/
│   │   ├── index.ts        # Client-Modul (Cover, TV-Ansicht, Handy-Ansicht, Einstellungen)
│   │   ├── game-config.ts  # Metadaten, Einstellungen (Zod), Punkte, Palette
│   │   ├── game-engine.ts  # Server-Engine (maßgebliche Spiellogik)
│   │   ├── types.ts        # Zustände, Aktionen, Events, Zeichenoperationen
│   │   ├── logic/          # Zeichenmodell, Wortvergleich, Punkte (Client + Server)
│   │   ├── words/          # 586 Standardwörter
│   │   ├── components/     # UI für TV und Smartphone
│   │   └── hooks/          # Live-Canvas, gebündeltes Senden
├── server/
│   ├── index.ts            # Express + Socket.IO (startServer)
│   ├── main.ts             # Startpunkt für npm run dev / npm start
│   ├── rooms/              # Room (Spieler, Rechte, Lebenszyklus), RoomManager (Codes, Aufräumen)
│   ├── sockets/            # Event-Handler mit Berechtigungsprüfung & Rate-Limit
│   ├── game-engine/        # Server-Interface für Spiele (GameEngine, GameContext, ServerGameModule)
│   ├── game-manager/       # GameSession (Zustandsversand, Timer, Cleanup), Server-Registry
│   ├── storage/            # Persistente Wortlisten (JSON-Datei)
│   └── routes/             # REST-API für Wortlisten
├── desktop/                # Desktop-Programm: startet Server, öffnet App-Fenster
└── shared/                 # Typen, Socket-Events, Konstanten, Hilfsfunktionen
```

### Datenfluss

- **Server ist die einzige Quelle der Wahrheit.** Clients senden nur Absichten (`game:action`), der Server validiert
  und verschickt Zustände.
- Pro Spiel gibt es einen **öffentlichen Zustand** (an alle) und einen **privaten Zustand** pro Spieler.
  Das geheime Wort existiert nur im privaten Zustand des Zeichners (und von Spielern, die es bereits erraten haben).
- Kurzlebige Ereignisse (Zeichenoperationen, Chat, Treffer) laufen über `game:event`.
- Zustandsänderungen werden pro Tick gebündelt; vor jedem Event wird ausstehender Zustand zuerst gesendet,
  damit die Reihenfolge stimmt.

### Zeichnen in Echtzeit

- Pointer Events (Touch, Maus, Stift) inkl. `getCoalescedEvents` für flüssige Linien.
- Übertragen werden **Zeichenoperationen**, keine Bilder: `Strich beginnen`, `Punkte anhängen`, `Undo`, `Leeren`.
  Koordinaten sind auf 0–1000 normalisiert (geräteunabhängig), Farben werden als Palettenindex gesendet.
- Punkte werden ~30× pro Sekunde gebündelt und zusammengefasst.
- Der Server prüft Absender (nur der aktuelle Zeichner), Phase, Wertebereiche und Obergrenzen, speichert den Stand
  und schickt ihn bei (Wieder-)Verbindung an TV oder Handy (`canvas-sync`).

### Sicherheit & Stabilität

- Antworten werden nur serverseitig geprüft (Groß-/Kleinschreibung, Umlaute `ä/ae`, `ß/ss`, Akzente egal).
  „Knapp daneben“ wird nur privat an die ratende Person gemeldet.
- Richtige Antworten werden nicht als Chat angezeigt; wer richtig geraten hat, kann nicht erneut punkten.
- Rate-Limits: Token-Bucket pro Socket für alle Spielaktionen, zusätzlich max. 5 Rateversuche pro 4 s.
- Eingaben (Namen, Wörter, Rateversuche) werden bereinigt und in der Länge begrenzt; Einstellungen per Zod validiert.
- Berechtigungen: Host-Aktionen nur mit Host-Token; Spielauswahl/Start nur Host oder berechtigter Spieler.
- **Wiederverbindung**: Host und Spieler erhalten ein geheimes Token (im `localStorage`). Nach Neuladen oder
  Netzabbruch wird die Sitzung automatisch fortgesetzt. Getrennte Spieler bleiben 3 Minuten reserviert;
  verliert der Zeichner die Verbindung, endet sein Zug nach 15 s. Kurz getrennte Rater zählen 10 s lang weiter mit.
- Wer mit einem bereits verwendeten Namen beitritt, während dieser Spieler getrennt ist, übernimmt dessen Platz.
- Spieler können jederzeit beitreten (auch während eines Spiels) und zeichnen ab der nächsten Runde mit.

---

## Ein neues Spiel hinzufügen

1. **Modul anlegen**: `src/games/<spiel>/`
2. **Metadaten & Einstellungen** in `game-config.ts` (React-frei): `GameMeta`, Default-Einstellungen, `parseSettings`.
3. **Server-Engine** in `game-engine.ts`: `GameEngine` implementieren (`start`, `getPublicState`, `getPrivateState`,
   `handleAction`, optionale Spieler-Hooks, `dispose`) und ein `ServerGameModule` exportieren.
   Kommunikation ausschließlich über den übergebenen `GameContext` (`publishState`, `emit`, `setTimer`, `endGame`).
4. **Registrieren**: Server in `src/server/game-manager/server-game-registry.ts`,
   Metadaten in `src/games/game-catalog.ts`.
5. **Oberflächen** in `index.ts` als `ClientGameModule`: `HostView` (TV), `PlayerView` (Handy),
   optional `SettingsPanel`, `ResultsView` und `Cover` (quadratische Kachel-Grafik); in `src/games/game-registry.ts` registrieren.
6. Fertig – der Launcher zeigt das Spiel automatisch an, inklusive Einstellungen, Start, Rangliste und Wiederverbindung.

Ergebnisse meldet die Engine mit `ctx.endGame({ scores })`; die Rangliste rendert der Launcher generisch.

---

## Technische Entscheidungen

| Entscheidung | Begründung |
| --- | --- |
| **Vite + React + TypeScript** statt Next.js | Die App ist eine reine Echtzeit-SPA; SSR bringt hier nichts. Vite ist schneller und einfacher. |
| **Ein Paket** mit `src/server` und `src/shared` | Gemeinsame Typen ohne Monorepo-Overhead; `tsx` führt den Server direkt aus. |
| **Kein PostgreSQL/Redis** in Version 1 | Spielzustände sind kurzlebig (im Speicher). Wortlisten werden als JSON-Datei (`data/word-lists.json`) atomar gespeichert. Der `WordListStore` ist klein genug, um später gegen Prisma/PostgreSQL getauscht zu werden. |
| **Wortlisten serverseitig** statt `localStorage` | Listen sollen von TV *und* Handys gepflegt werden und in jedem Raum verfügbar sein. Spieleinstellungen merkt sich der Hauptbildschirm zusätzlich im `localStorage`. |
| **Zod** für Einstellungen & REST | Strikte Validierung an der Vertrauensgrenze. |
| **Tailwind CSS v4, Framer Motion, Lucide** | Wie gewünscht; Cover sind eigene SVG/CSS-Grafiken (keine fremden Assets). |
| **Quadratische Zeichenfläche** | Passt gleichermaßen auf Hochkant-Handys und 16:9-TVs und lässt links/rechts Platz für Punkte und Chat-Bubbles. |

### Bekannte Grenzen

- Spielstände liegen im Arbeitsspeicher; ein Server-Neustart beendet laufende Räume.
- Für eine Verteilung über mehrere Server-Instanzen wäre ein Redis-Adapter für Socket.IO nötig.
- Es gibt keine Benutzerkonten: Im Heimnetz teilen sich alle Geräte die Wortlisten, online gehören sie dem jeweiligen Gerät (Browser-Daten löschen = Listen weg, sofern nicht auf dem Server vorhanden).
