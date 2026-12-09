/** Modelo y utilidades puras de la gestión de usuarios (interventores y apoderados). */

import { ZonaRef } from '../modelo';

export type PerfilUsuario = 'INTERVENTOR' | 'APODERADO' | 'COORDINACION' | 'COORDINADOR_ZONA';

export interface MesaDeUsuario {
  codigo: string;
  concejo: string;
  colegio: string;
  localidad?: string | null;
}

export interface ConcejoRef {
  ine: string;
  nombre: string;
}

export interface Usuario {
  id: number;
  usuario: string;
  perfil: PerfilUsuario;
  nombre: string;
  apellidos: string;
  dni: string | null;
  telefono: string | null;
  email: string | null;
  notas: string | null;
  activo: boolean;
  debeCambiarPassword: boolean;
  /** Mesa del interventor (como mucho una). */
  mesa?: MesaDeUsuario | null;
  /** Por compatibilidad: 0 o 1 elementos. */
  mesas: MesaDeUsuario[];
  concejos: ConcejoRef[];
  /** Zonas del coordinador de zona (puede faltar en servidores antiguos). */
  zonas?: ZonaRef[];
}

export interface PaginaUsuarios {
  contenido: Usuario[];
  total: number;
}

export interface UsuarioConClave {
  usuario: Usuario;
  passwordTemporal: string;
}

export interface ConcejoResumen extends ConcejoRef {
  /** Id del concejo (para mover concejos entre zonas). */
  id?: number;
  circunscripcion: string;
  mesas: number;
  /** Zona a la que pertenece; null/ausente si no tiene. */
  zonaId?: number | null;
}

export interface AsignadoA {
  id: number;
  usuario: string;
  nombre: string;
  apellidos: string;
}

export interface MesaAsignable {
  codigo: string;
  concejo: string;
  colegio: string;
  localidad?: string | null;
  asignadoA: AsignadoA[];
}

/** Datos personales editables (todo texto; vacío = sin dato). */
export interface DatosPersonales {
  nombre: string;
  apellidos: string;
  dni: string;
  telefono: string;
  email: string;
  notas: string;
}

export interface DatosNuevo extends DatosPersonales {
  usuario: string;
  perfil: 'INTERVENTOR' | 'APODERADO' | 'COORDINADOR_ZONA';
}

export const PATRON_USUARIO = /^[a-z0-9._-]{3,64}$/;
export const TAM_PAGINA = 25;

export const TEXTO_PERFIL: Record<PerfilUsuario, string> = {
  INTERVENTOR: 'Interventor',
  APODERADO: 'Apoderado',
  COORDINACION: 'Coordinación',
  COORDINADOR_ZONA: 'Coordinador de zona',
};

export function datosVacios(): DatosNuevo {
  return { usuario: '', perfil: 'INTERVENTOR', nombre: '', apellidos: '', dni: '', telefono: '', email: '', notas: '' };
}

export function datosDe(u: Usuario): DatosPersonales {
  return {
    nombre: u.nombre,
    apellidos: u.apellidos ?? '',
    dni: u.dni ?? '',
    telefono: u.telefono ?? '',
    email: u.email ?? '',
    notas: u.notas ?? '',
  };
}

/** Cuerpo para la API: los textos vacíos pasan a null y se recortan los espacios. */
export function cuerpoDatos(d: DatosPersonales): Record<string, string | null> {
  const nulo = (s: string) => s.trim() || null;
  return {
    nombre: d.nombre.trim(),
    apellidos: d.apellidos.trim(),
    dni: nulo(d.dni),
    telefono: nulo(d.telefono),
    email: nulo(d.email),
    notas: nulo(d.notas),
  };
}

/** Errores por campo; un objeto vacío significa que el formulario es válido. */
export function validarDatos(d: DatosPersonales & { usuario?: string }, nuevo: boolean): Record<string, string> {
  const e: Record<string, string> = {};
  if (nuevo) {
    const u = (d.usuario ?? '').trim();
    if (!u) e['usuario'] = 'El usuario es obligatorio.';
    else if (!PATRON_USUARIO.test(u)) e['usuario'] = 'Entre 3 y 64 caracteres: minúsculas, números, punto, guion y guion bajo.';
  }
  if (!d.nombre.trim()) e['nombre'] = 'El nombre es obligatorio.';
  const email = d.email.trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e['email'] = 'El correo no parece válido.';
  const tel = d.telefono.trim();
  if (tel && telefonoNacional(tel) === null) e['telefono'] = 'Teléfono no válido (9 dígitos).';
  return e;
}

/** 9 dígitos del móvil/fijo español a partir de lo escrito (admite espacios, +34, 0034), o null. */
export function telefonoNacional(texto: string | null | undefined): string | null {
  let d = (texto ?? '').replace(/\D/g, '');
  if (d.startsWith('0034')) d = d.slice(4);
  else if (d.length === 11 && d.startsWith('34')) d = d.slice(2);
  return /^\d{9}$/.test(d) ? d : null;
}

export function mensajeClave(nombre: string, usuario: string, clave: string): string {
  return (
    `Hola ${nombre}. Tu acceso a la app de interventores: usuario «${usuario}», contraseña temporal «${clave}». ` +
    'Al entrar tendrás que cambiarla.'
  );
}

/** Enlace de WhatsApp con el aviso, o null si no hay un teléfono válido. */
export function enlaceWhatsapp(telefono: string | null | undefined, nombre: string, usuario: string, clave: string): string | null {
  const t = telefonoNacional(telefono);
  return t ? `https://wa.me/34${t}?text=${encodeURIComponent(mensajeClave(nombre, usuario, clave))}` : null;
}

export function enlaceTelefono(telefono: string | null | undefined): string | null {
  const t = telefonoNacional(telefono);
  return t ? `tel:+34${t}` : null;
}

export function nombreCompleto(u: Pick<Usuario, 'nombre' | 'apellidos'>): string {
  return `${u.nombre} ${u.apellidos ?? ''}`.trim();
}

export type EstadoUsuario = 'inactivo' | 'cambiar' | 'activo';

export function estadoUsuario(u: Pick<Usuario, 'activo' | 'debeCambiarPassword'>): EstadoUsuario {
  return !u.activo ? 'inactivo' : u.debeCambiarPassword ? 'cambiar' : 'activo';
}

export const TEXTO_ESTADO: Record<EstadoUsuario, string> = {
  inactivo: 'Inactivo',
  cambiar: 'Debe cambiar la contraseña',
  activo: 'Activo',
};

/** Resumen de la asignación para la tabla: mesas (interventor) o concejos (apoderado). */
export function resumenAsignacion(u: Pick<Usuario, 'perfil' | 'mesas' | 'concejos'> & { zonas?: ZonaRef[] }): string {
  if (u.perfil === 'COORDINADOR_ZONA') {
    const z = u.zonas ?? [];
    if (!z.length) return 'Sin zonas';
    return z.length <= 2 ? z.map((x) => x.nombre).join(', ') : `${z[0].nombre} y ${z.length - 1} más`;
  }
  if (u.perfil === 'APODERADO') {
    const n = u.concejos.length;
    if (!n) return 'Sin concejos';
    return n <= 2 ? u.concejos.map((c) => c.nombre).join(', ') : `${u.concejos[0].nombre} y ${n - 1} más`;
  }
  const m = u.mesas[0];
  return m ? `${m.colegio} · ${detalleMesa(m)}` : 'Sin mesa';
}

/** Localidad (si hay y difiere del concejo) y concejo de una mesa. */
export function lugarMesa(m: { concejo: string; localidad?: string | null }): string {
  const loc = m.localidad?.trim();
  return [loc && loc.toLowerCase() !== m.concejo.trim().toLowerCase() ? loc : '', m.concejo].filter(Boolean).join(' · ');
}

/** Línea secundaria de una mesa: código, localidad y concejo. */
export function detalleMesa(m: { codigo: string; concejo: string; localidad?: string | null }): string {
  return `${m.codigo} · ${lugarMesa(m)}`;
}

/** Páginas (desde 1) y rango mostrado para el paginador. */
export function paginado(total: number, pagina: number, tam: number): { paginas: number; desde: number; hasta: number } {
  const paginas = Math.max(1, Math.ceil(total / tam));
  return { paginas, desde: total === 0 ? 0 : pagina * tam + 1, hasta: Math.min(total, (pagina + 1) * tam) };
}
