# AM-AUTO – Checkliste für den ersten Termin am Auto

Reihenfolge einhalten: **Teil A ändert nichts am Auto.** Erst wenn A
erledigt und gesichert ist, kommt Teil B, die Installation, und zwar nur
über den Store. Zu jedem Punkt in [OFFEN.md](OFFEN.md) ist vermerkt, wo er
geklärt wird.

Grundregeln für den ganzen Termin:

- **cluster-render nie stoppen oder neu starten** (README von cluster-render,
  „iDrive 8“). Kein `systemctl stop|restart cluster-render`, kein `kill`.
- Keine Dateien von Hand auf die Head-Unit legen; Rev Arcade kommt nur
  über den Store.
- Alle Ausgaben auf dem Laptop sichern (`… | tee ~/revarcade-am-auto/<name>.txt`).
- Das Auto steht, Parkbremse an, Gang P.

## Vorbereitung (zu Hause)

1. Ordner anlegen: `mkdir -p ~/revarcade-am-auto`.
2. Das Projekt auf GitHub pushen (eigenes Repository) und den Link
   bereithalten; nötig für Teil B (OFFEN.md Nr. 21).
3. Am Mac `npm test` laufen lassen: alles grün.
4. Prüfen, wie die SSH-Verbindung zur Head-Unit sonst aufgebaut wird
   (Adresse, Schlüssel). Im Folgenden steht `hu` für `ssh root@<adresse>`.

## Teil A – nur lesen

### A1. Stand der Head-Unit

5. Versionen festhalten (lesend):

   ```bash
   hu 'cat /etc/os-release; uname -a' | tee ~/revarcade-am-auto/os.txt
   ```

6. cluster-render-Version und Status (lesend; `status` fragt den Dienst nur ab):

   ```bash
   hu 'ls -l /var/opt/cluster-render/; /var/opt/cluster-render/current/cluster-render status' | tee ~/revarcade-am-auto/cluster-render-status.txt
   ```

   Notieren: Version ≥ 0.5.10? (OFFEN Nr. 10). Liste der Targets und
   Drop-ins, und ob Content 43203721 oder Scene 0x4d4755005241 schon belegt
   sind (OFFEN Nr. 9).
7. Belegte Widget-Contents aller Drop-ins (lesend):

   ```bash
   hu 'cat /var/opt/cluster-render/conf.d/*.conf /var/opt/*/current/cluster-render.d/*.conf 2>/dev/null' | tee ~/revarcade-am-auto/dropins.txt
   ```

### A2. Signale für Drehzahl, Pedal und Tempo finden (OFFEN Nr. 1–4)

Ziel: Interface, Instanz und Attributnamen, über die eine OAP-App Drehzahl,
Fahrpedalstellung und Fahrzeuggeschwindigkeit lesen kann, samt Einheiten
und Update-Rate. Das KombiIF-Abo der Store-App ist das Muster dafür
(mgu-store `apps/robertn_store/src/store.js`, `_setupClusterClock`).

8. SOME/IP-Manifeste der installierten BMW-Apps nach Fahrzeug-Interfaces
   durchsuchen (lesend):

   ```bash
   hu 'find / -xdev -name manifest.json -path "*oap*" 2>/dev/null' | tee ~/revarcade-am-auto/manifests.txt
   hu 'for f in $(find / -xdev -name manifest.json -path "*oap*" 2>/dev/null); do grep -l -i -E "vehicle|kombi|powertrain|speed" "$f"; done' | tee ~/revarcade-am-auto/manifests-vehicle.txt
   ```

9. In diesen Manifesten die Einträge zu `de.bmw.infotainment.vehicle.Vehicle`,
   `de.bmw.infotainment.KombiIF` und ähnlichen ansehen: Welche Attribute
   abonniert eine BMW-App? Gesucht sind Namen mit `speed`, `velocity`,
   `rpm`, `engine`, `pedal`, `accel`:

   ```bash
   hu 'for f in $(find / -xdev -name manifest.json -path "*oap*" 2>/dev/null); do echo "== $f"; grep -i -E "speed|velocit|rpm|engine|pedal|accel" "$f"; done' | tee ~/revarcade-am-auto/attribute-candidates.txt
   ```

10. Schnittstellenbeschreibungen auf dem Gerät suchen (lesend):

    ```bash
    hu 'find / -xdev \( -name "*.fidl" -o -name "*.fdepl" -o -name "*introspection*" \) 2>/dev/null | head -200' | tee ~/revarcade-am-auto/interface-files.txt
    ```

11. Ergebnis notieren: Interface, Instanz, Attribut, Typ und Einheit je
    Signal. **Noch nichts installieren oder ausprobieren.** Ein Test-Abo
    wird später als eigene App-Version gebaut (signals/car.js), nicht von
    Hand am Auto.
12. Ohne App beobachten, wenn möglich: Zeigt das Kombi im Stand 0 km/h, und
    zittert die Anzeige? (OFFEN Nr. 2)

### A3. Kopie des Root-Dateisystems für die ROOTFS-Tests

Die Tests `make test-ramses ROOTFS=…` und `make test-ramses27 ROOTFS=…` in
`idrive-apps/native/cluster-render` brauchen eine Kopie des
Root-Dateisystems der Head-Unit (README von cluster-render, „Building and
testing“). Für iDrive 8 gilt `test-ramses27`. Gebraucht werden
mindestens `/lib`, `/usr/lib`, `/lib/ld-linux-x86-64.so.2`, für
`test-dlt` außerdem `/usr/bin/dlt-daemon`, `/usr/bin/dlt-control` und
`/etc/dlt.conf`.

13. Freien Platz am Laptop prüfen (mehrere GB):
    `df -h ~`.
14. Das Root-Dateisystem lesend als Archiv auf den Laptop streamen. Auf der
    Head-Unit wird dabei nichts geschrieben; `--one-file-system` lässt
    `/proc`, `/sys`, `/dev` und `/dev/shm` aus:

    ```bash
    hu 'tar -C / --one-file-system -cf - lib lib64 usr/lib usr/bin etc 2>/dev/null' > ~/revarcade-am-auto/rootfs.tar
    ```

    Gibt es `lib64` nicht, meldet `tar` das nur; das Archiv entsteht
    trotzdem.
15. Am Mac auspacken (zu Hause, nicht am Auto):

    ```bash
    mkdir -p ~/revarcade-am-auto/rootfs && tar -C ~/revarcade-am-auto/rootfs -xf ~/revarcade-am-auto/rootfs.tar
    ```

16. Später am Mac mit laufendem Docker, in einer Kopie von
    `native/cluster-render`:
    `make test-ramses27 ROOTFS=~/revarcade-am-auto/rootfs`.

### A4. Kombi ansehen (ohne App)

17. Im Kombi das Widget-Menü öffnen und notieren, wie man dorthin kommt
    (Taste, Menüpfad); das kommt ins README (OFFEN Nr. 7).
18. Steht dort schon ein Eintrag „Cluster renderer“? Foto machen.
19. Zwischen den Kombi-Ansichten wechseln (normal, M) und Fotos machen,
    damit die sichtbaren Bereiche mit den Maßen in `core/config.js`
    verglichen werden können (OFFEN Nr. 5, 6).

## Teil B – Installation über den Store

Erst wenn Teil A gesichert ist.

20. Im Store unter „Sources“ das eigene GitHub-Repository als Quelle
    hinzufügen (Kanal: Branch `main` oder Tags).
21. Prüfen, dass der Store „Rev Arcade“ (App) und „Rev Arcade widget“
    (Tool, optional) für iDrive 8 listet. Wenn der Store eine Komponente
    ablehnt, steht der Grund in der Fehlermeldung der Quelle: Foto machen.
22. Nur die **App** installieren. Die Head-Unit baut sie aus dem Quellcode
    gegen das oap-sdk einer BMW-App auf dem Gerät. Wenn der Store einen
    Neustart der Head-Unit verlangt (iDrive 8 kann Apps erst nach dem
    nächsten Start aktivieren), dann normal neu starten (Zündung aus,
    Auto verriegeln, warten); niemals nur cluster-render neu starten.
23. Die Kachel „Rev Arcade“ öffnen (OFFEN Nr. 19). Die Seite soll Status,
    „Fahrzeugsignale: noch nicht angebunden“, Rekord, „Spiel aktiv: An“ und
    die Anleitung zeigen (OFFEN Nr. 20).
24. Im Widget-Menü des Kombis „Cluster renderer“ wählen. Erwartet: schwarze
    Fläche mit „PAUSIERT“, weil die Signale noch fehlen. Der Status auf der
    Seite springt auf „im Kombi angezeigt“. Foto machen (OFFEN Nr. 12, 15).
25. Layout des Kombis wechseln: Das Widget verschwindet für 1–7 s und kommt
    wieder. Die Seite zeigt solange „noch nicht gewählt“ (OFFEN Nr. 14).
26. „Spiel aktiv“ ausschalten: Das Kombi zeigt wieder seinen eigenen Inhalt.
    Wieder einschalten.
27. Optional das **Tool** „Rev Arcade widget“ installieren. Es wirkt erst
    beim nächsten Start der Head-Unit (OFFEN Nr. 22). Nach dem nächsten
    normalen Start: Steht „Rev Arcade“ im Widget-Menü? Ist der Hintergrund
    schwarz? Zur Kontrolle `cluster-render status` wie in Schritt 6
    (Drop-in `loaded` oder `skipped` mit Grund).
28. Logs der App sichern, falls die Head-Unit sie über das Log-Werkzeug des
    Stores anbietet; sonst lesend die Log-Zeilen mit `revarcade` und
    `cluster:` heraussuchen.

## Nach dem Termin

29. Alle Notizen in OFFEN.md übernehmen und die Punkte dort schließen.
30. Mit den gefundenen Signalen `signals/car.js` ausbauen (Abo wie in der
    Store-App) und eine neue Version über den Store verteilen.
