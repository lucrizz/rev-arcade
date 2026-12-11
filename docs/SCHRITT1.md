# Schritt 1: Was die Doku für Rev Arcade festlegt

Stand der gelesenen Repos: `idrive-apps` bei `1ab584a` (cluster-render 0.9.4),
`mgu-store` wie am 2026-12-11 geklont. Abkürzungen: **CR** =
`idrive-apps/native/cluster-render/`, **MS** = `mgu-store/`.

## Ableitungen

1. Version 1 zeichnet auf dem vorhandenen Target `widget` (2240x896). Den
   eigenen Menüeintrag „Rev Arcade“ liefert das getrennte, optionale Tool
   `revarcade-widget`; die App nimmt dessen Target `revarcade`, sobald das
   `hello` des Dienstes es nennt.
2. Spielfeld: x 814–1426, y 185–695 (Schnitt aus M-Layout und beiden
   gemessenen Safe-Rects); der schwarze Ausschnitt oben (bis y ≈ 167)
   bleibt frei.
3. Sprites: ein `rgba8`-Atlas, einmal gesendet; `effect`-Layer sampeln
   Zellen daraus; bewegt per `set`. Im Leerlauf wird nichts gesendet.
4. `cluster_render_client.js` (MPL-2.0, Node 8, nur `net`/`events`) wird
   kopiert. `cluster_render_text.js` ist GPL-3.0 und wird nicht benutzt;
   Text zeichnet ein eigener Shader aus einer eigenen Pixel-Schrift.
5. `requires`: `cluster-render` ≥ 0.8.11; das Tool zusätzlich ≥ 0.5.10
   (Drop-ins).
6. App als Source-Package (`mgu-app.json`, `build: "unit"`) im Repo-Baum
   (`mgu-repo.json`), ohne SDK-Dateien; ID8-UI nach `MS/apps/robertn_store`.
7. Der Drop-in wirkt erst beim nächsten Start von cluster-render, auf
   iDrive 8 also beim nächsten Boot; nichts in diesem Projekt startet den
   Dienst neu.
8. Das Kombi nimmt ein Widget bei jedem Layoutwechsel weg: Rev Arcade
   pausiert, sobald seine Layer nicht `shown` sind.
9. Auf iDrive 8 keine Cut-outs, kein `preload`, keine Instanzen; nur
   `rgba8`-Assets und GLSL ES 1.00.
10. Für Drehzahl, Pedal und Tempo nennen die Repos keine Quelle:
    `signals/car` ist ein Stub.

## Antworten mit Belegen

1. **Target:** `widget` (CR/README.md:548, erscheint erst nach Auswahl im
   Widget-Menü). `map` hat den Medien-Platzhalter darüber (README.md:545),
   `popup` drängt sich mit `focus 1` selbst auf (cluster-render.conf:321-339).
2. **Eigener Eintrag:** nur per Drop-in `cluster-render.d/<name>.conf` eines
   unter `/var/opt/<id>/current` installierten Tools, root-eigen und für
   niemanden sonst schreibbar (CR/README.md:563-580, cluster-render.conf:341-384).
   Tool-Dateien liegen unter `/var/opt/<id>/versions/<v>/` mit `current`
   (MS/deploy/README.md:448); eine App kann das nicht (MS/docs/PUBLISHING.md:47-51).
3. **Sichtbar:** normal x 400–1720, y 143–765; M-Layout x 690–1530,
   y 185–700; Ausschnitt oben bis y ≈ 167; Safe-Rects Layout 4
   630x570@805,125, Layout 5 612x527@814,170 (CR/README.md:551-557).
4. **Layer:** `effect` über `rgba8`-Assets für Sprites (CR/PROTOCOL.md:469-504),
   `effect` mit Uniforms für Text, `set`/`animate` für Bewegung
   (PROTOCOL.md:479-480). Budget für alle Apps 5500 KB/s, mindestens
   2000 (CR/README.md:223-229).
5. **Signale:** keine Quelle in den Repos. Nur `de.bmw.infotainment.vehicle.Vehicle`
   im Manifest (Waze `package/manifest.json:64`, Store `package/manifest.json:56`)
   und das Abo-Muster in `MS/apps/robertn_store/src/store.js:636-643`.
