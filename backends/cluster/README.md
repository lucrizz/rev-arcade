# backends/cluster

- `cluster_render_client.js`: unverändert kopiert aus
  `idrive-apps/native/cluster-render/js/cluster_render_client.js` (Stand 1ab584a),
  Lizenz MPL-2.0 (Kopf der Datei, Text in `MPL-2.0.txt`). Änderungen an dieser
  Datei bleiben unter MPL-2.0 und müssen offengelegt werden.
- `planner.js`: Zeichenliste → Protokoll-Nachrichten (rein, auch im Browser).
- `shaders.js`: die Fragment-Shader (GLSL ES 1.00).
- `cluster_backend.js`: verbindet Planner und Client; wählt das Target.

Der GPL-3.0-Text-Helper (`cluster_render_text.js`) wird bewusst nicht benutzt;
Text zeichnet ein eigener Shader aus der eigenen Pixelschrift.
