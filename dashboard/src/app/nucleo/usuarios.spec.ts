import {
  Usuario,
  cuerpoDatos,
  datosVacios,
  enlaceTelefono,
  enlaceWhatsapp,
  detalleMesa,
  estadoUsuario,
  paginado,
  resumenAsignacion,
  telefonoNacional,
  validarDatos,
} from './usuarios';

const valido = { ...datosVacios(), usuario: 'ana.lopez', nombre: 'Ana' };

describe('validarDatos', () => {
  it('acepta un usuario nuevo correcto', () => {
    expect(validarDatos(valido, true)).toEqual({});
  });

  it.each(['', 'ab', 'Ana', 'ana lopez', 'ana@x', 'a'.repeat(65), 'añ1'])('rechaza el usuario «%s»', (usuario) => {
    expect(validarDatos({ ...valido, usuario }, true)['usuario']).toBeTruthy();
  });

  it.each(['abc', 'a.b-c_9', 'a'.repeat(64)])('acepta el usuario «%s»', (usuario) => {
    expect(validarDatos({ ...valido, usuario }, true)['usuario']).toBeUndefined();
  });

  it('el nombre es obligatorio (también solo espacios)', () => {
    expect(validarDatos({ ...valido, nombre: '' }, true)['nombre']).toBeTruthy();
    expect(validarDatos({ ...valido, nombre: '   ' }, false)['nombre']).toBeTruthy();
  });

  it('al editar no se valida el usuario', () => {
    expect(validarDatos({ ...valido, usuario: '' }, false)).toEqual({});
  });

  it('valida correo y teléfono solo si se rellenan', () => {
    expect(validarDatos({ ...valido, email: 'no-es-correo' }, true)['email']).toBeTruthy();
    expect(validarDatos({ ...valido, email: 'ana@correo.es' }, true)['email']).toBeUndefined();
    expect(validarDatos({ ...valido, telefono: '123' }, true)['telefono']).toBeTruthy();
    expect(validarDatos({ ...valido, telefono: '+34 600 11 22 33' }, true)['telefono']).toBeUndefined();
  });
});

describe('teléfonos y enlaces', () => {
  it('normaliza a 9 dígitos', () => {
    expect(telefonoNacional('600 11 22 33')).toBe('600112233');
    expect(telefonoNacional('+34 600112233')).toBe('600112233');
    expect(telefonoNacional('0034600112233')).toBe('600112233');
    expect(telefonoNacional('12345')).toBeNull();
    expect(telefonoNacional(null)).toBeNull();
  });

  it('WhatsApp lleva usuario y clave codificados', () => {
    const url = enlaceWhatsapp('600 11 22 33', 'Ana', 'ana.lopez', 'K7mP3xQ9zA')!;
    expect(url.startsWith('https://wa.me/34600112233?text=')).toBe(true);
    const texto = decodeURIComponent(url.split('?text=')[1]);
    expect(texto).toContain('ana.lopez');
    expect(texto).toContain('K7mP3xQ9zA');
    expect(url).not.toContain(' ');
  });

  it('sin teléfono válido no hay enlaces', () => {
    expect(enlaceWhatsapp('', 'Ana', 'ana', 'x')).toBeNull();
    expect(enlaceTelefono('abc')).toBeNull();
    expect(enlaceTelefono('600112233')).toBe('tel:+34600112233');
  });
});

describe('presentación', () => {
  const base: Usuario = {
    id: 1, usuario: 'u', perfil: 'INTERVENTOR', nombre: 'A', apellidos: '', dni: null, telefono: null, email: null, notas: null,
    activo: true, debeCambiarPassword: false, mesas: [], concejos: [],
  };

  it('estado: inactivo > debe cambiar > activo', () => {
    expect(estadoUsuario({ activo: false, debeCambiarPassword: true })).toBe('inactivo');
    expect(estadoUsuario({ activo: true, debeCambiarPassword: true })).toBe('cambiar');
    expect(estadoUsuario({ activo: true, debeCambiarPassword: false })).toBe('activo');
  });

  it('resume la asignación', () => {
    expect(resumenAsignacion(base)).toBe('Sin mesa');
    expect(resumenAsignacion({ ...base, mesas: [{ codigo: 'M1', concejo: 'Aller', colegio: 'X' }] })).toBe('X · M1 · Aller');
    expect(detalleMesa({ codigo: 'M1', concejo: 'Allande', localidad: 'Pola de Allande' })).toBe('M1 · Pola de Allande · Allande');
    expect(detalleMesa({ codigo: 'M1', concejo: 'Allande', localidad: 'allande' })).toBe('M1 · Allande');
    expect(detalleMesa({ codigo: 'M1', concejo: 'Allande', localidad: null })).toBe('M1 · Allande');
    const c = (n: string) => ({ ine: n, nombre: n });
    expect(resumenAsignacion({ ...base, perfil: 'APODERADO', concejos: [c('Aller'), c('Lena')] })).toBe('Aller, Lena');
    expect(resumenAsignacion({ ...base, perfil: 'APODERADO', concejos: [c('Aller'), c('Lena'), c('Mieres')] })).toBe('Aller y 2 más');
    expect(resumenAsignacion({ ...base, perfil: 'COORDINADOR_ZONA' })).toBe('Sin zonas');
    expect(resumenAsignacion({ ...base, perfil: 'COORDINADOR_ZONA', zonas: [{ id: 1, nombre: 'Gijón' }] })).toBe('Gijón');
    expect(resumenAsignacion({ ...base, perfil: 'COORDINADOR_ZONA', zonas: [{ id: 1, nombre: 'A' }, { id: 2, nombre: 'B' }, { id: 3, nombre: 'C' }] })).toBe('A y 2 más');
  });

  it('paginado', () => {
    expect(paginado(0, 0, 25)).toEqual({ paginas: 1, desde: 0, hasta: 0 });
    expect(paginado(60, 2, 25)).toEqual({ paginas: 3, desde: 51, hasta: 60 });
  });

  it('el cuerpo de la API recorta y pasa los vacíos a null', () => {
    expect(cuerpoDatos({ nombre: ' Ana ', apellidos: ' L ', dni: ' ', telefono: '600', email: '', notas: '' })).toEqual({
      nombre: 'Ana', apellidos: 'L', dni: null, telefono: '600', email: null, notas: null,
    });
  });
});
