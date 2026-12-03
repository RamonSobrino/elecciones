import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Sesion } from './nucleo/sesion';

/**
 * Deja pasar si hay sesión guardada (aunque no haya red); si no, manda a Entrar.
 * Con una clave temporal pendiente de cambiar, solo se puede ir a «Cambia tu contraseña».
 */
export const requiereSesion: CanActivateFn = () => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  if (!sesion.activa()) return router.createUrlTree(['/entrar']);
  return sesion.debeCambiarPassword() ? router.createUrlTree(['/cambiar-password']) : true;
};

/** Solo para quien debe cambiar la clave; el resto va a su inicio. */
export const requiereCambio: CanActivateFn = () => {
  const sesion = inject(Sesion);
  const router = inject(Router);
  if (!sesion.activa()) return router.createUrlTree(['/entrar']);
  return sesion.debeCambiarPassword() ? true : router.createUrlTree(['/mesa']);
};

/** «Mi mesa» es del interventor; el apoderado empieza por sus concejos. */
export const soloInterventor: CanActivateFn = () => (inject(Sesion).esApoderado() ? inject(Router).createUrlTree(['/concejos']) : true);

/** Los concejos son del apoderado. */
export const soloApoderado: CanActivateFn = () => (inject(Sesion).esApoderado() ? true : inject(Router).createUrlTree(['/mesa']));

export const routes: Routes = [
  { path: 'entrar', loadComponent: () => import('./pantallas/entrar').then((m) => m.Entrar) },
  { path: 'cambiar-password', canActivate: [requiereCambio], loadComponent: () => import('./pantallas/cambiar-password').then((m) => m.CambiarPassword) },
  { path: 'mesa', canActivate: [requiereSesion, soloInterventor], loadComponent: () => import('./pantallas/mi-mesa').then((m) => m.MiMesa) },
  { path: 'mesa/:codigo', canActivate: [requiereSesion], loadComponent: () => import('./pantallas/mi-mesa').then((m) => m.MiMesa) },
  { path: 'concejos', canActivate: [requiereSesion, soloApoderado], loadComponent: () => import('./pantallas/concejos').then((m) => m.Concejos) },
  { path: 'concejos/:ine', canActivate: [requiereSesion, soloApoderado], loadComponent: () => import('./pantallas/mesas-concejo').then((m) => m.MesasConcejo) },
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
