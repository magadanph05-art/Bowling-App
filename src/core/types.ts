/** Tipos compartidos de Strike Coach. */

export type Estilo = 'dos-manos' | 'una-mano';
export type Mano = 'diestro' | 'zurdo';
export type ModoGrabacion = 'tecnica' | 'recorrido';

export interface Perfil {
  estilo: Estilo;
  mano: Mano;
  /** Altura del jugador en cm, para pasar de píxeles a centímetros. */
  alturaCm: number;
  bolaActual: string;
  pista: string; // condición de aceite: "seca", "media", "larga"…
}

/** Un punto del cuerpo normalizado (0–1), con y hacia abajo, como lo da MediaPipe. */
export interface Punto {
  x: number;
  y: number;
  v: number; // visibilidad 0–1
}

/** Pose de un fotograma: 33 puntos de MediaPipe. */
export interface FotogramaPose {
  t: number; // milisegundos desde el inicio del clip
  p: Punto[];
}

export type FaseId = 'pushaway' | 'swing' | 'backswing' | 'slide' | 'suelta' | 'follow';

export interface Fases {
  /** Tiempos (ms) de cada momento clave. */
  inicio: number;
  pushawayFin: number;
  swingFondo: number;
  backswingTope: number;
  pieApoyo: number; // el pie de slide se detiene
  suelta: number;
  fin: number;
}

export type Metricas = Record<string, number>;

export interface Correccion {
  metrica: string;
  fase: FaseId;
  valor: number;
  rango: [number, number];
  texto: string;
  peso: number;
  lesion: boolean;
}

export interface Analisis {
  fases: Fases;
  metricas: Metricas;
  estadoFases: Record<FaseId, 'bien' | 'ajustar'>;
  correcciones: Correccion[];
  prioridad: Correccion | null;
  /** Avisos de calidad de la grabación (cuerpo fuera de encuadre, etc.). */
  avisos: string[];
}

export interface Tiro {
  id: string;
  partidaId: string;
  numero: number; // 1.. dentro de la partida
  creado: number;
  modo: ModoGrabacion;
  /** Bolos que quedaron en pie tras el tiro (1–10). null = sin marcar. */
  bolosEnPie: number[] | null;
  pose: FotogramaPose[];
  analisis: Analisis | null;
  modelo: boolean;
  bola: string;
  pista: string;
  estilo: Estilo;
}

export interface Partida {
  id: string;
  sesionId: string;
  numero: number;
  inicio: number;
  cerrada: boolean;
}

export interface Sesion {
  id: string;
  fecha: number;
  bola: string;
  pista: string;
}

export type EstadoCambio = 'en-prueba' | 'comodo' | 'incomodo' | 'descartado' | 'adoptado';

export interface CambioEnPrueba {
  id: string;
  texto: string;
  metrica: string;
  inicio: number;
  estado: EstadoCambio;
}
