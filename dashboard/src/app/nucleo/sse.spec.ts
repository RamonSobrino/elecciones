import { analizarSse, versionDeEvento } from './sse';

describe('analizarSse', () => {
  it('lee un evento completo', () => {
    const r = analizarSse('', 'event: version\ndata: {"version": 7}\n\n');
    expect(r.eventos).toEqual([{ evento: 'version', datos: '{"version": 7}' }]);
    expect(r.resto).toBe('');
  });

  it('guarda el resto cuando el evento llega partido', () => {
    const a = analizarSse('', 'event: vers');
    expect(a.eventos).toEqual([]);
    const b = analizarSse(a.resto, 'ion\ndata: {"version":');
    expect(b.eventos).toEqual([]);
    const c = analizarSse(b.resto, '3}\n\nevent: version\n');
    expect(c.eventos).toEqual([{ evento: 'version', datos: '{"version":3}' }]);
    const d = analizarSse(c.resto, 'data: {"version":4}\n\n');
    expect(d.eventos).toEqual([{ evento: 'version', datos: '{"version":4}' }]);
  });

  it('ignora los comentarios de latido', () => {
    const r = analizarSse('', ': ping\n\nevent: version\ndata: {"version":1}\n\n: ping\n\n');
    expect(r.eventos.length).toBe(1);
    expect(r.resto).toBe('');
  });

  it('acepta finales de línea CRLF aunque \\r y \\n lleguen en trozos distintos', () => {
    const a = analizarSse('', 'event: version\r\ndata: {"version":9}\r\n\r');
    expect(a.eventos).toEqual([]);
    const b = analizarSse(a.resto, '\n');
    expect(b.eventos).toEqual([{ evento: 'version', datos: '{"version":9}' }]);
  });

  it('une varias líneas data y varios eventos en un trozo', () => {
    const r = analizarSse('', 'data: a\ndata: b\n\nevent: x\ndata: c\n\n');
    expect(r.eventos).toEqual([
      { evento: 'message', datos: 'a\nb' },
      { evento: 'x', datos: 'c' },
    ]);
  });

  it('procesa byte a byte igual que de una vez', () => {
    const texto = ': ping\n\nevent: version\ndata: {"version":12}\n\nevent: version\ndata: {"version":13}\n\n';
    let resto = '';
    const todos = [];
    for (const c of texto) {
      const r = analizarSse(resto, c);
      resto = r.resto;
      todos.push(...r.eventos);
    }
    expect(todos.map(versionDeEvento)).toEqual([12, 13]);
  });
});

describe('versionDeEvento', () => {
  it('devuelve null si no es un evento version válido', () => {
    expect(versionDeEvento({ evento: 'otro', datos: '{"version":1}' })).toBeNull();
    expect(versionDeEvento({ evento: 'version', datos: 'no es json' })).toBeNull();
    expect(versionDeEvento({ evento: 'version', datos: '{"version":"2"}' })).toBeNull();
    expect(versionDeEvento({ evento: 'version', datos: '{"version":5}' })).toBe(5);
  });
});
