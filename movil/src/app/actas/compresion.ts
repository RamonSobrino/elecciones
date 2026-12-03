import { LADO_MAXIMO_PX, TAMANO_MAXIMO_BYTES } from './modelos-actas';

export interface Dimensiones {
  ancho: number;
  alto: number;
}

/** Reduce manteniendo la proporción hasta que el lado mayor sea `maximo`; nunca amplía. */
export function dimensionesDestino(ancho: number, alto: number, maximo = LADO_MAXIMO_PX): Dimensiones {
  const lado = Math.max(ancho, alto);
  if (lado <= maximo) return { ancho, alto };
  const f = maximo / lado;
  return { ancho: Math.max(1, Math.round(ancho * f)), alto: Math.max(1, Math.round(alto * f)) };
}

export const CALIDAD_INICIAL = 0.8;
/** Calidades de reintento si el resultado supera el límite del servidor. */
export const CALIDADES_REINTENTO = [0.65, 0.5, 0.35];

export type Codificador = (ancho: number, alto: number, calidad: number) => Promise<Blob>;

export interface ResultadoCompresion extends Dimensiones {
  blob: Blob;
}

/**
 * Codifica a calidad 0,8 y, si pesa más de lo que admite el servidor, baja la calidad y por último el tamaño.
 * El codificador real usa un canvas; aquí solo está la decisión (se prueba sin navegador).
 */
export async function comprimirConLimite(
  origen: Dimensiones,
  codificar: Codificador,
  limite = TAMANO_MAXIMO_BYTES,
): Promise<ResultadoCompresion> {
  let dim = dimensionesDestino(origen.ancho, origen.alto);
  let blob = await codificar(dim.ancho, dim.alto, CALIDAD_INICIAL);
  for (const q of CALIDADES_REINTENTO) {
    if (blob.size <= limite) break;
    blob = await codificar(dim.ancho, dim.alto, q);
  }
  // Último recurso (fotos absurdamente detalladas): reducir el lado.
  for (let i = 0; i < 3 && blob.size > limite; i++) {
    dim = { ancho: Math.max(1, Math.round(dim.ancho / 1.5)), alto: Math.max(1, Math.round(dim.alto / 1.5)) };
    blob = await codificar(dim.ancho, dim.alto, CALIDADES_REINTENTO[CALIDADES_REINTENTO.length - 1]);
  }
  if (blob.size > limite) throw new Error('No se pudo reducir la foto por debajo de 8 MB.');
  return { blob, ...dim };
}

interface Imagen {
  dibujable: CanvasImageSource;
  ancho: number;
  alto: number;
  liberar: () => void;
}

/** createImageBitmap respetando la orientación EXIF; si no existe (o falla), <img> (los navegadores modernos ya la aplican). */
async function cargarImagen(archivo: Blob): Promise<Imagen> {
  if (typeof createImageBitmap === 'function') {
    try {
      const b = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
      return { dibujable: b, ancho: b.width, alto: b.height, liberar: () => b.close() };
    } catch {
      /* sin soporte de la opción o formato raro: se prueba con <img> */
    }
  }
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return { dibujable: img, ancho: img.naturalWidth, alto: img.naturalHeight, liberar: () => undefined };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Convierte la foto elegida o hecha con la cámara en un JPEG de lado mayor 2000 px y calidad 0,8. */
export async function comprimirFoto(archivo: Blob): Promise<ResultadoCompresion> {
  const img = await cargarImagen(archivo);
  try {
    if (!img.ancho || !img.alto) throw new Error('La imagen está vacía o no se puede leer.');
    return await comprimirConLimite({ ancho: img.ancho, alto: img.alto }, (w, h, q) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return Promise.reject(new Error('No se pudo preparar la foto.'));
      ctx.fillStyle = '#fff'; // PNG con transparencia: fondo blanco en lugar de negro
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img.dibujable, 0, 0, w, h);
      return new Promise<Blob>((ok, ko) =>
        canvas.toBlob((b) => (b ? ok(b) : ko(new Error('No se pudo codificar la foto.'))), 'image/jpeg', q),
      );
    });
  } finally {
    img.liberar();
  }
}
