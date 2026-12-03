import { ValidadorEnvio } from './validador-envio';

describe('ValidadorEnvio', () => {
  const v = new ValidadorEnvio();
  const siglas = ['PARTIDO-A', 'PARTIDO-B', 'PARTIDO-C'];
  const escrutinioOk = {
    tipo: 'ESCRUTINIO' as const,
    votantes: 465,
    votosBlancos: 10,
    votosNulos: 5,
    votosCandidaturas: { 'PARTIDO-A': 250, 'PARTIDO-B': 150, 'PARTIDO-C': 50 },
  };

  it('acepta una participación correcta', () => {
    expect(v.validar({ tipo: 'PARTICIPACION_14', votantes: 120 }, 500, [])).toEqual([]);
  });

  it('acepta participación a las 12 y a las 16', () => {
    expect(v.validar({ tipo: 'PARTICIPACION_12', votantes: 50 }, 500, [])).toEqual([]);
    expect(v.validar({ tipo: 'PARTICIPACION_16', votantes: 501 }, 500, [])).toHaveLength(1);
    expect(v.validar({ tipo: 'PARTICIPACION_16', votantes: 5, votosNulos: 1 }, 500, [])).toHaveLength(1);
  });

  it('avisa si los votantes son menores que los de una hora anterior', () => {
    const previas = [
      { tipo: 'PARTICIPACION_12' as const, votantes: 80 },
      { tipo: 'PARTICIPACION_18' as const, votantes: 300 },
    ];
    expect(v.avisos('PARTICIPACION_14', 100, previas)).toEqual([]);
    expect(v.avisos('PARTICIPACION_14', 70, previas)).toHaveLength(1);
    expect(v.avisos('PARTICIPACION_16', 350, previas)).toHaveLength(1);
    expect(v.avisos('PARTICIPACION_14', null, previas)).toEqual([]);
    expect(v.avisos('ESCRUTINIO', 10, previas)).toEqual([]);
  });

  it('rechaza votantes por encima del censo', () => {
    expect(v.validar({ tipo: 'PARTICIPACION_18', votantes: 501 }, 500, [])).toEqual([
      'Los votantes (501) superan el censo de la mesa (500).',
    ]);
  });

  it('pide votantes si el campo está vacío o no es un entero', () => {
    expect(v.validar({ tipo: 'PARTICIPACION_14', votantes: null }, 500, [])).toEqual(['Indica el número de votantes.']);
    expect(v.validar({ tipo: 'PARTICIPACION_14', votantes: NaN }, 500, [])).toEqual(['Indica el número de votantes.']);
  });

  it('rechaza votantes negativos', () => {
    expect(v.validar({ tipo: 'PARTICIPACION_14', votantes: -1 }, 500, [])).toContain('Los votantes no pueden ser negativos.');
  });

  it('la participación solo lleva votantes', () => {
    expect(v.validar({ tipo: 'PARTICIPACION_14', votantes: 10, votosBlancos: 1 }, 500, [])).toEqual([
      'Un dato de participación solo lleva el número de votantes.',
    ]);
    expect(
      v.validar({ tipo: 'PARTICIPACION_14', votantes: 10, votosCandidaturas: { 'PARTIDO-A': 1 } }, 500, []),
    ).toHaveLength(1);
  });

  it('acepta un escrutinio que cuadra', () => {
    expect(v.validar(escrutinioOk, 500, siglas)).toEqual([]);
  });

  it('exige blancos, nulos y candidaturas', () => {
    expect(v.validar({ ...escrutinioOk, votosBlancos: null }, 500, siglas)).toEqual([
      'El escrutinio necesita votos en blanco, nulos y de cada candidatura.',
    ]);
    expect(v.validar({ ...escrutinioOk, votosCandidaturas: null }, 500, siglas)).toHaveLength(1);
  });

  it('exige todas las candidaturas', () => {
    const r = v.validar({ ...escrutinioOk, votosCandidaturas: { 'PARTIDO-A': 250, 'PARTIDO-B': 150 } }, 500, siglas);
    expect(r).toContain('Faltan votos de: PARTIDO-C (pon 0 si no tienen votos).');
  });

  it('rechaza candidaturas desconocidas', () => {
    const r = v.validar({ ...escrutinioOk, votosCandidaturas: { ...escrutinioOk.votosCandidaturas, X: 0 } }, 500, siglas);
    expect(r).toContain('Candidaturas desconocidas: X.');
  });

  it('rechaza votos negativos o vacíos', () => {
    const r = v.validar({ ...escrutinioOk, votosCandidaturas: { 'PARTIDO-A': -5, 'PARTIDO-B': null, 'PARTIDO-C': 50 } }, 500, siglas);
    expect(r).toEqual(['Votos vacíos o negativos en: PARTIDO-A, PARTIDO-B.']);
  });

  it('rechaza blancos y nulos negativos', () => {
    expect(v.validar({ ...escrutinioOk, votosBlancos: -1 }, 500, siglas)).toContain('Los votos en blanco no pueden ser negativos.');
    expect(v.validar({ ...escrutinioOk, votosNulos: -1 }, 500, siglas)).toContain('Los votos nulos no pueden ser negativos.');
  });

  it('detecta sumas que no cuadran', () => {
    expect(v.validar({ ...escrutinioOk, votantes: 470 }, 500, siglas)).toEqual([
      'Las sumas no cuadran: candidaturas (450) + blancos (10) + nulos (5) = 465, pero los votantes son 470.',
    ]);
  });

  describe('escrutinio municipal', () => {
    const municipales = ['PSOE', 'PP', 'AV'];
    const ok = {
      tipo: 'ESCRUTINIO_MUNICIPAL' as const,
      votantes: 100,
      votosBlancos: 3,
      votosNulos: 2,
      votosCandidaturas: { PSOE: 50, PP: 30, AV: 15 },
    };

    it('acepta un escrutinio municipal correcto con sus siglas', () => {
      expect(v.validar(ok, 500, municipales)).toEqual([]);
    });

    it('rechaza siglas autonómicas que no son de este concejo y las que faltan', () => {
      const e = v.validar({ ...ok, votosCandidaturas: { PSOE: 50, PP: 30, VOX: 15 } }, 500, municipales);
      expect(e.some((m) => m.includes('desconocidas: VOX'))).toBe(true);
      expect(e.some((m) => m.includes('Faltan votos de: AV'))).toBe(true);
    });

    it('exige que las sumas cuadren y que los votantes no superen el censo', () => {
      expect(v.validar({ ...ok, votantes: 99 }, 500, municipales).some((m) => m.includes('no cuadran'))).toBe(true);
      expect(v.validar(ok, 90, municipales).some((m) => m.includes('superan el censo'))).toBe(true);
    });

    it('exige blancos, nulos y candidaturas', () => {
      expect(v.validar({ tipo: 'ESCRUTINIO_MUNICIPAL', votantes: 10 }, 500, municipales)).toHaveLength(1);
    });

    it('no da avisos de hora', () => {
      expect(v.avisos('ESCRUTINIO_MUNICIPAL', 10, [{ tipo: 'PARTICIPACION_12', votantes: 50 }])).toEqual([]);
    });
  });
});
