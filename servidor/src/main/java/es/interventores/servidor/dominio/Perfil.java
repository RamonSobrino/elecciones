package es.interventores.servidor.dominio;

/** Perfil de un usuario: qué puede enviar y qué puede gestionar. */
public enum Perfil {
    /** Envía datos de las mesas que tiene asignadas. */
    INTERVENTOR,
    /** Envía datos de todas las mesas de los concejos que tiene asignados. */
    APODERADO,
    /** Ve el panel, gestiona usuarios y puede fijar datos. */
    COORDINACION,
    /** Como coordinación, pero solo ve y gestiona las mesas de sus zonas (Juntas Electorales de Zona). */
    COORDINADOR_ZONA
}
