import { colorCandidatura } from './colores';

describe('colores', () => {
  it('las siglas municipales que coinciden con las autonómicas usan el mismo color', () => {
    expect(colorCandidatura('PSOE')).toBe('#E30613');
    expect(colorCandidatura('iu-cxa')).toBe(colorCandidatura('IU-CXA'));
  });

  it('las agrupaciones locales tienen un color de respaldo estable por siglas', () => {
    expect(colorCandidatura('AV')).toBe(colorCandidatura('AV'));
    expect(colorCandidatura('AV')).toMatch(/^#[0-9A-F]{6}$/i);
    for (const s of ['PSOE', 'PP', 'VOX', 'IU-CXA', 'FORO', 'PODEMOS']) expect(colorCandidatura('AV')).not.toBe(colorCandidatura(s));
  });
});
