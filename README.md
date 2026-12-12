# Rev Arcade

Ein Minispiel für die Mitte des Kombiinstruments eines BMW mit iDrive 8
(entwickelt für einen M2 G87). Es läuft über
[cluster-render](https://github.com/robertnisipeanu/idrive-apps/tree/main/native/cluster-render)
und wird über den [mgu-store](https://github.com/robertnisipeanu/mgu-store)
verteilt.

Das erste Spiel heißt **Rev Bird**: Eine Figur fällt durch Schwerkraft, ein
kurzer Gasstoß lässt sie springen, und sie muss durch die Lücken von
Hindernissen fliegen. Grafik und Schrift sind selbst gezeichnet
(`core/sprites.js`).

> **Nur im Stand.** Das Spiel läuft ausschließlich bei 0 km/h. Sobald das
> Auto rollt (oder kein gültiges Tempo vorliegt), pausiert es im selben
> Augenblick und zeigt nur noch „PAUSIERT“.

> **Stand dieser Version:** Die Fahrzeugsignale (Drehzahl, Pedal, Tempo)
> sind noch nicht angebunden; ihre Quelle muss erst am Auto gefunden werden
> ([AM-AUTO.md](AM-AUTO.md), [OFFEN.md](OFFEN.md)). Bis dahin zeigt das
> Spiel im Auto „PAUSIERT“. Am Mac ist es vollständig spielbar.

## Installation über den Store

1. Dieses Projekt in ein eigenes GitHub-Repository pushen. Der Store liest
   es als *Repo-Baum* über `mgu-repo.json` im Wurzelverzeichnis.
2. Im Store auf der Head-Unit unter **Sources** das Repository hinzufügen
   (Kanal: Branch `main`, oder Tags `x.y.z`).
3. Der Store listet zwei Komponenten (nur iDrive 8):
   - **Rev Arcade** (App `lucrizz_revarcade`): das Spiel und seine Seite auf
     dem Zentraldisplay. Die Head-Unit baut die App selbst aus dem
     Quellcode (`build: "unit"`); BMW-SDK-Dateien sind nicht im Paket.
     Voraussetzung: das Tool **cluster-render** ≥ 0.5.10.
   - **Rev Arcade widget** (Tool `revarcade-widget`, optional): ein eigener
     Eintrag „Rev Arcade“ im Widget-Menü des Kombis, mit schwarzem
     Hintergrund hinter dem Spiel. Er wirkt erst **nach dem nächsten Start
     der Head-Unit**.
4. Zuerst nur die App installieren. Das Tool ist optional und kann jederzeit
   folgen.

Rev Arcade startet, stoppt oder startet cluster-render nie neu.

## Im Kombi auswählen

- **Ohne das Tool:** Im Widget-Menü des Kombis den Eintrag
  **„Cluster renderer“** wählen. Das ist das gemeinsame Widget von
  cluster-render; Rev Arcade zeichnet darauf.
- **Mit dem Tool** (nach dem nächsten Start der Head-Unit): den Eintrag
  **„Rev Arcade“** wählen.

Wie man das Widget-Menü im M2 öffnet, steht noch nicht in der Doku und wird
am Auto ergänzt (OFFEN.md Nr. 7). Bei jedem Wechsel der Kombi-Ansicht nimmt
das Kombi das Widget kurz weg und zeigt es nach 1–7 s wieder; das Spiel
hält solange an.

## Bedienung

| Was | Wie |
|---|---|
| Start | Gasstoß im Stand |
| Springen | Gasstoß: Pedal innerhalb von 150 ms um mindestens 25 % durchtreten. Je kräftiger der Stoß, desto höher der Sprung (gedeckelt). Gehaltenes Pedal zählt als ein Stoß. |
| Punkte | jedes durchflogene Hindernis; die Lücke wird mit der Punktzahl enger |
| Game Over | Berührung mit einem Hindernis oder dem Boden |
| Neustart | Gasstoß, kurz nach dem Game Over |
| Rollen | Spiel pausiert sofort; wieder bei 0 km/h geht es erst mit einem neuen Gasstoß weiter |
| Hintergrund | glimmt mit der Drehzahl heller, ab 6500/min rot |

Auf dem Zentraldisplay öffnet die Kachel **Rev Arcade** eine Seite mit dem
Status, dem Stand der Fahrzeugsignale, dem Rekord, dem Schalter
**„Spiel aktiv“** (aus: Rev Arcade gibt das Kombi frei) und einer kurzen
Anleitung. Der Rekord wird auf der Head-Unit gespeichert.

Alle Schwellen stehen in [`core/config.js`](core/config.js).

## Am Mac

```bash
npm run preview
```

Öffnet `http://127.0.0.1:8740/` mit der vollen Kombi-Fläche (2240×896,
verkleinert), umschaltbar mit eingezeichnetem M- und normalem Layout.

- **Leertaste** = Gasstoß (Stärke über den Regler), **R** = neues Spiel
- Regler für Drehzahl, Tempo und Stoßstärke; „Widget im Kombi angezeigt“
  simuliert das Wegnehmen durch das Kombi.
- Angezeigt werden die Bildrate und die geschätzte Datenmenge, die das
  Cluster-Backend für dieselben Bilder an cluster-render senden würde.

```bash
npm test
```

Testet die Spiellogik (Physik, Kollision, Gasstoß-Erkennung, Tempo-Sperre),
das Layout, den Planer, das Cluster-Backend gegen einen Fake-cluster-render
auf einem echten Unix-Socket (nur gültige Nachrichten nach PROTOCOL.md,
nichts im Leerlauf), Node-8-Tauglichkeit, das Store-Paket und die Vorschau.

```bash
npm run build    # nach Änderungen an core/, backends/cluster/ oder signals/car.js
npm run pngs     # nach Änderungen an core/sprites.js
```

## Aufbau

| Ordner | Inhalt |
|---|---|
| `core/` | reine Spiellogik: Zeitschritt und Signale rein, Zeichenliste raus; Seed für den Zufall; keine Ein-/Ausgabe (Node 8) |
| `backends/browser/` | zeichnet die Zeichenliste in ein Canvas |
| `backends/cluster/` | übersetzt dieselbe Liste in cluster-render-Layer (Effect-Layer, ein rgba8-Atlas, Animation im Dienst; Node 8, nur `net`/`events`) |
| `signals/` | `sim` (Tastatur, Regler, Tests), `script` (Zeitreihen für Tests), `car` (Stub) |
| `apps/lucrizz_revarcade/` | die Store-App (Source-Package); `src/` außer dem Einstieg wird von `npm run build` erzeugt |
| `tools/revarcade-widget/` | das optionale Tool mit dem Drop-in für den eigenen Widget-Eintrag |
| `preview/` | die Mac-Vorschau |
| `test/` | die Tests |

## Lizenzen

Eigener Code: MIT. `backends/cluster/cluster_render_client.js` ist eine
unveränderte Kopie aus idrive-apps unter MPL-2.0 (Text in
`backends/cluster/MPL-2.0.txt`). Der GPL-3.0-Text-Helper von cluster-render
wird nicht benutzt.
