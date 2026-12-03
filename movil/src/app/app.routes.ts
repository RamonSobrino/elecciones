import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Sesion } from './nucleo/sesion';

/** Deja pasar si hay sesión guardada (aunque no haya red); si no, manda a Entrar. */
const requiereSesion: CanActivateFn = () => (inject(Sesion).activa() ? true : inject(Router).createUrlTree(['/entrar']));

export const routes: Routes = [
  { path: 'entrar', loadComponent: () => import('./pantallas/entrar').then((m) => m.Entrar) },
  { path: 'mesa', canActivate: [requiereSesion], loadComponent: () => import('./pantallas/mi-mesa').then((m) => m.MiMesa) },
  {
    path: 'mesa/:codigo/participacion/:hora',
    canActivate: [requiereSesion],
    loadComponent: () => import('./pantallas/participacion').then((m) => m.Participacion),
  },
  {
    path: 'mesa/:codigo/escrutinio',
    canActivate: [requiereSesion],
    loadComponent: () => import('./pantallas/escrutinio').then((m) => m.Escrutinio),
    data: { tipo: 'ESCRUTINIO' },
  },
  {
    path: 'mesa/:codigo/escrutinio-municipal',
    canActivate: [requiereSesion],
    loadComponent: () => import('./pantallas/escrutinio').then((m) => m.Escrutinio),
    data: { tipo: 'ESCRUTINIO_MUNICIPAL' },
  },
  { path: 'enviados', canActivate: [requiereSesion], loadComponent: () => import('./pantallas/enviados').then((m) => m.Enviados) },
  { path: '**', redirectTo: 'mesa' },
];
