import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { suavizar } from '../core/geometria';
import type { FotogramaPose } from '../core/types';

/**
 * Detección del cuerpo con MediaPipe Pose (33 puntos por fotograma), dentro
 * del móvil y sin internet una vez descargados el modelo y el wasm.
 *
 * El detector en modo VIDEO recuerda la pose de los fotogramas anteriores.
 * Para que el mismo vídeo dé siempre el mismo resultado, cada vídeo se analiza
 * con un detector nuevo, distinto del que usa la cámara en vivo.
 */

const BASE = import.meta.env.BASE_URL;
let fileset: ReturnType<typeof FilesetResolver.forVisionTasks> | null = null;
let enVivo: Promise<PoseLandmarker> | null = null;
let relojVivo = 0;

function crearDetector(): Promise<PoseLandmarker> {
  fileset ??= FilesetResolver.forVisionTasks(`${BASE}mediapipe/wasm`);
  const f = fileset;
  f.catch(() => { fileset = null; });
  return f.then(async (vision) => {
    const crear = (delegate: 'GPU' | 'CPU') =>
      PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: `${BASE}mediapipe/pose_landmarker_full.task`, delegate },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    try { return await crear('GPU'); } catch { return crear('CPU'); }
  });
}

function detectorEnVivo(): Promise<PoseLandmarker> {
  enVivo ??= crearDetector();
  enVivo.catch(() => { enVivo = null; });
  return enVivo;
}

/** Precarga el modelo (para que el primer tiro no espere). */
export function precargar() {
  detectorEnVivo().catch(() => {});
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

/**
 * Tras un salto, espera a que el fotograma esté de verdad listo para leerlo
 * (algunos móviles avisan del salto antes de tener la imagen).
 */
function fotogramaListo(video: HTMLVideoElement) {
  return new Promise<void>((res) => {
    const v = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    };
    if (!v.requestVideoFrameCallback) { res(); return; }
    let hecho = false;
    const id = v.requestVideoFrameCallback(() => { hecho = true; res(); });
    setTimeout(() => { if (!hecho) { v.cancelVideoFrameCallback?.(id); res(); } }, 120);
  });
}

async function saltarA(video: HTMLVideoElement, t: number) {
  const listo = fotogramaListo(video);
  video.currentTime = t;
  await esperar(video, 'seeked');
  await listo;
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
  const pose = await crearDetector();
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  // En el documento (invisible) para que el navegador pinte cada fotograma.
  video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
  document.body.appendChild(video);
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
    const total = Math.floor(duracion * fps);
    for (let i = 0; i < total; i++) {
      // Un poco después del borde del fotograma, para caer siempre en el mismo.
      const t = i / fps + 0.004;
      await saltarA(video, t);
      const r = pose.detectForVideo(video, Math.round(t * 1000) + 1);
      const lm = r.landmarks[0];
      if (lm) {
        frames.push({
          t: Math.round((i / fps) * 1000),
          p: lm.map((q) => ({ x: q.x * aspecto, y: q.y, v: q.visibility ?? 1 })),
        });
      }
      onProgreso?.((i + 1) / total);
    }
    return { frames: suavizar(frames), aspecto, duracionMs: duracion * 1000 };
  } finally {
    pose.close();
    video.remove();
    URL.revokeObjectURL(url);
  }
}

/** Pose en vivo para la guía de encuadre de la pantalla de grabar. */
export async function poseEnVivo(video: HTMLVideoElement) {
  const pose = await detectorEnVivo();
  relojVivo = Math.max(relojVivo + 1, Math.round(performance.now()));
  const r = pose.detectForVideo(video, relojVivo);
  return r.landmarks[0] ?? null;
}
