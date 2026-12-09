import { FILTROS_DOCUMENTOS_VACIOS, Documento, autorDocumento, descripcionDocumento, paramsDocumentos, textoTipoDocumento } from './documentos';

const doc: Documento = { id: 1, mesa: '33-1-1-1-U', tipo: 'OTRO', usuario: 'ana', nombre: 'Ana López', perfil: 'INTERVENTOR', bytes: 1, contentType: 'image/jpeg', recibidaEn: '2026-12-03T20:00:00Z' };

describe('documentos', () => {
  it('parámetros: página y tamaño siempre, filtros solo si tienen valor', () => {
    expect(paramsDocumentos(FILTROS_DOCUMENTOS_VACIOS, 0)).toEqual({ pagina: '0', tamano: '24' });
    expect(paramsDocumentos({ zona: '2', concejo: '', mesa: ' 33-1 ', tipo: 'INCIDENCIA', usuario: 'ana' }, 3, 10)).toEqual({
      pagina: '3', tamano: '10', zona: '2', mesa: '33-1', tipo: 'INCIDENCIA', usuario: 'ana',
    });
  });

  it('textos', () => {
    expect(textoTipoDocumento('CONSTITUCION')).toBe('Acta de constitución');
    expect(textoTipoDocumento('X')).toBe('X');
    expect(autorDocumento(doc)).toBe('Ana López · Interventor');
    expect(autorDocumento({ usuario: 'a33044', nombre: '', perfil: 'APODERADO' })).toBe('a33044 · Apoderado');
    expect(descripcionDocumento({ ...doc, descripcion: 'Papeleta' })).toBe('Otro documento de la mesa 33-1-1-1-U: Papeleta');
  });
});
