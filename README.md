# Bowling App (Strike Coach)

App personal para analizar tiros de bolos con el móvil: graba cada tiro, analiza el cuerpo y la bola, y propone una sola corrección cada vez.

## Estado

- **Fase 0:** diseño de pantallas en estilo neón años 50–60, en `design/`. Falta la guía de técnica con fuentes.
- **Fase 1 (en curso):** PWA con grabación lateral, esqueleto con MediaPipe, fases del tiro, reglas para una y dos manos, "Ver mis movimientos", tiro modelo, puntuación por bolos e informe para copiar.
- Fases siguientes: recorrido, entrenador y consistencia, lectura de la pista.

## Desarrollo

```bash
npm install
npm run dev      # descarga el modelo de pose a public/mediapipe y arranca en http://localhost:5173
npm test         # pruebas de la lógica (fases, reglas, puntuación, consistencia)
npm run build    # versión para publicar en dist/
```

Para probar en el móvil hace falta HTTPS (la cámara no funciona en http salvo en localhost): publica `dist/` en GitHub Pages o Cloudflare Pages, o usa un túnel.

## Estructura

- `src/core/`: lógica pura y probada. `fases.ts` (fases y medidas del cuerpo), `reglas.ts` (rangos por estilo: **provisionales**, a sustituir por los de la guía de técnica), `puntuacion.ts`, `consistencia.ts`, `informe.ts`.
- `src/pose/analizador.ts`: MediaPipe Pose, fotograma a fotograma, dentro del móvil.
- `src/data/db.ts`: IndexedDB (sesiones, partidas, tiros, vídeos, cambios en prueba). Al cerrar una partida solo se guardan los vídeos del mejor y el peor tiro, y los de los tiros modelo.
- `src/ui/`: pantallas sin framework, estilo neón.

## Pantallas (`design/`)

1. `Main.dc.html`: grabar
2. `Mapa.dc.html`: mapa del tiro
3. `Movimientos.dc.html`: ver mis movimientos
4. `Partida.dc.html`: resumen de partida
5. `Evolucion.dc.html`: evolución

`canvas.json` es el índice del lienzo de diseño. Los archivos `.dc.html` se abren en el editor de diseño de Claude.
