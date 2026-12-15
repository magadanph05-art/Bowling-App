import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { suavizar } from '../core/geometria';
import type { FotogramaPose } from '../core/types';

/**
 * Detección del cuerpo con MediaPipe Pose (33 puntos por fotograma), dentro
 * del móvil y sin internet una vez descargados el modelo y el wasm.
 */

const BASE = import.meta.env.BASE_URL;
let landmarker: Promise<PoseLandmarker> | null = null;
// MediaPipe exige marcas de tiempo crecientes en todas las llamadas.
let relojMs = 0;
const siguienteTs = (deseado: number) => (relojMs = Math.max(relojMs + 1, Math.round(deseado)));

function cargar(): Promise<PoseLandmarker> {
  landmarker ??= (async () => {
    const vision = await FilesetResolver.forVisionTasks(`${BASE}mediapipe/wasm`);
    const crear = (delegate: 'GPU' | 'CPU') =>
      PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: `${BASE}mediapipe/pose_landmarker_full.task`, delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    try { return await crear('GPU'); } catch { return crear('CPU'); }
  })();
  landmarker.catch(() => { landmarker = null; });
  return landmarker;
}

/** Precarga el modelo (para que el primer tiro no espere). */
export function precargar() {
  cargar().catch(() => {});
}

function esperar(video: HTMLVideoElement, evento: string) {
  return new Promise<void>((res, rej) => {
    const ok = () => { limpiar(); res(); };
    const ko = () => { limpiar(); rej(new Error('No se pudo leer el vídeo')); };
    const limpiar = () => { video.removeEventListener(evento, ok); video.removeEventListener('error', ko); };
    video.addEventListener(evento, ok, { once: true });
    video.addEventListener('error', ko, { once: true });
  });
}

export interface ResultadoPose {
  frames: FotogramaPose[];
  aspecto: number; // ancho / alto
  duracionMs: number;
}

/**
 * Recorre el vídeo fotograma a fotograma (a `fps`) y saca la pose de cada uno.
 * Las x se multiplican por ancho/alto para que los ángulos sean reales.
 */
export async function analizarVideo(blob: Blob, onProgreso?: (p: number) => void, fps = 30): Promise<ResultadoPose> {
  const pose = await cargar();
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  try {
    await esperar(video, 'loadeddata');
    // Algunos navegadores dan duración Infinity con vídeos de MediaRecorder.
    if (!Number.isFinite(video.duration)) {
      video.currentTime = 1e6;
      await esperar(video, 'seeked');
    }
    const duracion = video.duration;
    const aspecto = video.videoWidth / video.videoHeight || 1;
    const frames: FotogramaPose[] = [];
    const paso = 1 / fps;
    const base = relojMs + 1;
    for (let t = 0; t < duracion; t += paso) {
      video.currentTime = t;
      await esperar(video, 'seeked');
      const r = pose.detectForVideo(video, siguienteTs(base + t * 1000));
      const lm = r.landmarks[0];
      if (lm) {
        frames.push({
          t: Math.round(t * 1000),
          p: lm.map((q) => ({ x: q.x * aspecto, y: q.y, v: q.visibility ?? 1 })),
        });
      }
      onProgreso?.(Math.min(1, t / duracion));
    }
    return { frames: suavizar(frames), aspecto, duracionMs: duracion * 1000 };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Pose en vivo para la guía de encuadre de la pantalla de grabar. */
export async function poseEnVivo(video: HTMLVideoElement) {
  const pose = await cargar();
  const r = pose.detectForVideo(video, siguienteTs(relojMs + 33));
  return r.landmarks[0] ?? null;
}
