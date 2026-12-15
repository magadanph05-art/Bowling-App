// Copia el wasm de MediaPipe y descarga el modelo de pose a public/mediapipe,
// para que la app funcione sin depender de un CDN.
import { cp, mkdir, stat, writeFile } from 'node:fs/promises';

const destino = new URL('../public/mediapipe/', import.meta.url);
const MODELO = 'pose_landmarker_full.task';
const URL_MODELO = `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/${MODELO}`;

await mkdir(new URL('wasm/', destino), { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) {
  await cp(new URL(`../node_modules/@mediapipe/tasks-vision/wasm/${f}`, import.meta.url), new URL(`wasm/${f}`, destino));
}

const ruta = new URL(MODELO, destino);
const existe = await stat(ruta).then((s) => s.size > 1e6, () => false);
if (!existe) {
  const r = await fetch(URL_MODELO);
  if (!r.ok) throw new Error(`No se pudo descargar el modelo: ${r.status}`);
  await writeFile(ruta, Buffer.from(await r.arrayBuffer()));
  console.log('Modelo de pose descargado');
}
console.log('MediaPipe listo en public/mediapipe');
