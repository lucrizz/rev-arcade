# OFFEN – was sich nur am Auto (oder beim Autor von cluster-render) klären lässt

Hier steht alles, was die Doku offen lässt. Statt zu raten, ist jeder Punkt
hier notiert, mit dem, was der Code bis zur Klärung tut. Die Prüfschritte
dazu stehen in [AM-AUTO.md](AM-AUTO.md).

## Fahrzeugsignale

1. **Woher kommen Drehzahl, Gaspedal und Tempo?** Weder mgu-store noch
   idrive-apps nennen eine Quelle (siehe docs/SCHRITT1.md, Frage 5). Offen
   sind Interface, Instanz, Attributnamen, Einheiten (Pedal in % oder 0..1?
   Tempo in km/h oder m/s?), Update-Rate und Rechte (manifest.json,
   permissions.json).
   *Bis dahin:* `signals/car.js` ist ein Stub und meldet kein gültiges
   Tempo. Das Spiel zeigt am Auto daher dauerhaft „PAUSIERT“, und die
   App-Seite sagt das.
2. **Meldet das Tempo im Stand exakt 0?** Die Sperre lässt das Spiel nur
   bei `speedKmh === 0` laufen. Zittert das Signal im Stand (z. B. 0,3 km/h)
   oder hat es eine Totzone, läuft das Spiel nie. Eine Toleranz wird
   bewusst nicht geraten; sie wäre eine Entscheidung des Besitzers, mit
   Begründung aus echten Messwerten.
3. **Auflösung und Verzögerung des Pedalsignals.** Die Gasstoß-Schwellen
   (150 ms, +0,25) sind am Mac mit Tastatur und Regler abgestimmt. Bei
   grober Auflösung oder 100 ms Update-Takt müssen `core/config.js` BLIP
   und eventuell `windowMs` angepasst werden.
4. **Was meldet das Signal bei Zündung an und Motor aus,** bei
   Start-Stopp und in Gang „P“? Das Spiel braucht nur Tempo 0 und
   Pedalbewegung; ob das Pedal ohne laufenden Motor überhaupt gemeldet
   wird, ist offen.

## Kombi und cluster-render

5. **Welche Layoutnummer ist das M-Layout?** Die Doku nennt sichtbare
   Bereiche für normal (x 400–1720, y 143–765) und M (x 690–1530,
   y 185–700) sowie Safe-Rects für Layout 4 und 5, gemessen an einem M4.
   Ob der M2 G87 dieselben Ansichten und Maße hat, ist offen.
   *Bis dahin:* Alles Spielrelevante liegt im Schnitt aus M-Bereich und
   beiden Safe-Rects (x 814–1426, y 185–695).
6. **Breite des schwarzen Ausschnitts oben in der Mitte.** Dokumentiert
   ist nur „bis y ≈ 167“. Das Spielfeld beginnt bei y 185 und hält ihn
   über die volle Breite frei.
7. **Wie öffnet man das Widget-Menü des Kombis im M2?** Die Doku sagt nur
   „the cluster's widget menu“. README und App-Seite nennen deshalb nur den
   Eintrag, keine Tasten.
8. **Bildgröße und Format für `id8_<name>_preview`.** Die Doku nennt nur
   „eine reguläre Datei bis 1 MB“, laut Kommentar eine PNG. Das Tool liefert
   `preview.png` (240×120) mit, trägt sie aber nicht ein: Ohne Bild listet
   das Menü den Eintrag trotzdem (laut cluster-render.conf am Auto
   geprüft).
9. **Kollidieren Content 43203721 oder Scene 0x4d4755005241 mit dem
   Widget-Tool eines Dritten?** In mgu-store und idrive-apps nutzt beide
   niemand. Bei einer Kollision überspringt cluster-render den Drop-in
   als Ganzes; `cluster-render status` zeigt dann `skipped` und den Grund.
10. **Mindestversion von cluster-render.** Die Doku nennt keine
    Mindestversion für Effect-Layer auf dem iD8-Widget. Belegt ist nur:
    Vor 0.5.10 werden `+=` und die `id8_<name>_*`-Schlüssel abgelehnt
    (cluster-render.conf, Zeile 263). Deshalb verlangen App und Tool
    `cluster-render` ≥ 0.5.10. (In Schritt 1 stand 0.8.11; das galt den
    Text-Layern, die Rev Arcade nicht mehr nutzt.)
11. **cluster-render selbst hat `"restart": ["cluster-render.service"]`**
    in seiner `component.json`. Ein Update von cluster-render über den Store
    startet den Dienst also neu, obwohl die README sagt, er solle auf
    iDrive 8 nie neu gestartet werden. Das liegt außerhalb dieses Projekts;
    Rev Arcade startet und stoppt nichts. Frage an den Autor von
    cluster-render.
12. **Übersetzen die Shader auf der iD8-GPU?** GLSL ES 1.00. Der
    Text-Shader liest ein Uniform-Array in einer Schleife mit konstanten
    Grenzen, was ES 1.00 zulässt; am Auto ungeprüft. Ein Fehler käme als
    `error`-Ereignis `refused` ins Log der App.
13. **Läuft die Bewegung mit 30 `set`-Nachrichten pro Sekunde flüssig?**
    Der Dienst zeichnet mit seiner eigenen Rate. Bei Ruckeln kämen für die
    Hindernisse `animate translate` mit konstanter Geschwindigkeit in
    Frage.
14. **Welche `layer`-Zustände kommen auf iD8 bei einem Layoutwechsel?**
    Das Spiel hält an, sobald der Hintergrund-Layer nicht `shown` ist. Ob
    dabei `suspended`, `waiting` oder `hidden` kommt, ist für den Code egal,
    aber am Auto zu beobachten.
15. **Hinter dem normalen `widget`-Target (ohne Tool) bleibt die
    Kombi-Grafik sichtbar,** außerhalb des schwarzen Spielfeld-Hintergrunds,
    weil `id8_widget_background_id` in der Standardkonfiguration leer ist.
    Erst das Tool setzt 43400005. Das Spiel zeichnet die ganze Fläche
    schwarz; ob die Gauges davor oder dahinter liegen, ist am Auto zu sehen.

## Store-Paket und App

16. **Reicht `manifest.json`?** Es enthält nur die ID8-HMI-Interfaces
    aus dem Manifest der Store-App, die eine Seite mit Kachel braucht. Ob
    die App damit startet, zeigt erst das Log am Auto.
17. **Ist der Datenordner beschreibbar?** Der Highscore liegt wie bei der
    Store-App in `__dirname/../../data/revarcade.json`. Gelingt das
    Schreiben nicht, warnt das Log, und der Rekord gilt nur bis zum
    Neustart der App.
18. **Sprachen.** Texte gibt es für de_DE, en_GB und en_US. Ob andere
    HMI-Sprachen auf `defaultLanguage` en_GB zurückfallen, ist offen. Die
    Laufzeit-Texte (Status, Rekord, An/Aus) sind deutsch.
19. **Kachel im App-Menü.** `insertionStateId` 20974 usw. sind von der
    Store-App übernommen. Ob die Kachel am selben Ort erscheint, zeigt sich
    am Auto.
20. **Lange Hilfetexte in `LT_ScrollLabel`:** Ob sie umbrechen oder laufen,
    ist offen.
21. **Ein Repo-Baum wird vom Store aus GitHub gelesen.** Dieses Projekt ist
    lokal und noch nicht auf GitHub. Der Besitzer muss es erst in ein
    eigenes Repository pushen und dieses im Store als Quelle hinzufügen
    (Kanal `branch` oder `tags`).
22. **Das Tool wirkt erst beim nächsten Start der Head-Unit.** Es hat
    keinen `activate`-Hook, der den Neustart ankündigt. Der Store zeigt es
    als installiert, auch wenn der Eintrag erst nach dem nächsten Boot im
    Menü erscheint.

## Projektregeln

23. **mgu-store AGENTS.md:** „never hand the owner SSH, shell steps or files
    to place“. Das gilt für die Entwicklung des Stores selbst. AM-AUTO.md
    enthält trotzdem lesende SSH-Schritte, weil der Besitzer genau das
    ausdrücklich bestellt hat (Signale finden, ROOTFS ziehen). Die
    Installation läuft ausschließlich über den Store.
24. **Host-Tests von cluster-render auf macOS** (gelaufen in einer Kopie von
    `native/cluster-render` im Scratch-Ordner; idrive-apps blieb
    unverändert):
    - Ein unverändertes `make test` bricht beim Übersetzen ab:
      `test/generation_test.cpp:43` ruft `mkdtemp` ohne `<unistd.h>` auf.
      Unter glibc reicht `<stdlib.h>`, unter macOS nicht. Abhilfe ohne
      Quelländerung: `CXX="c++ -include unistd.h"`.
    - Danach scheitert `make test` an Apples GNU Make 3.81, das
      `--output-sync` nicht kennt. Die Testziele liefen deshalb direkt mit
      `make -k -j8` (dieselben Ziele, ohne die Ausgabe-Option).
    - Ergebnis: `test-js` „all ok“; C++ 2412 Prüfungen ok, 3 fehlgeschlagen:
      zweimal Text-Layer im `service_test` („no text layers: shader did not
      compile“ mit dem GL des Macs) und einmal `idle_memory` mit drei
      Clients (+4344 B über 24 h statt höchstens 4 KB, vermutlich der
      Allokator von macOS). Rev Arcade benutzt keine Text-Layer. Ob dieselben
      Tests unter Linux grün sind, zeigt `make test-x86` mit Docker.
    - Docker lief auf diesem Mac nicht: `make test-x86`, `make target`,
      `test-ramses27 ROOTFS=…` wurden übersprungen (ROOTFS kommt aus
      AM-AUTO.md, Schritt 14).
