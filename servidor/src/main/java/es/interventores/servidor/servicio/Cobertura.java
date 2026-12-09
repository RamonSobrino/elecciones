package es.interventores.servidor.servicio;

/** Semáforo de cobertura de una mesa. */
public enum Cobertura {
    VERDE, AMBAR, ROJO;

    public record Estado(Cobertura cobertura, String motivo) {}

    /**
     * Rojo: sin interventor activo asignado y sin apoderado activo de su concejo. Ámbar: solo la cubre un apoderado,
     * o tiene interventor asignado que aún no ha entrado en la app. Verde: interventor asignado que ya ha entrado, o
     * constitución de la mesa confirmada.
     *
     * @param constituida   hay una constitución vigente con {@code constituida = true}
     * @param interventores interventores activos asignados
     * @param entrados      de ellos, los que han entrado en la app (según el inicio de jornada)
     * @param apoderado     el concejo tiene algún apoderado activo
     */
    public static Estado clasificar(boolean constituida, int interventores, int entrados, boolean apoderado) {
        if (constituida) return new Estado(VERDE, "Mesa constituida");
        if (entrados > 0) return new Estado(VERDE, "Interventor en la app");
        if (interventores > 0) return new Estado(AMBAR, "Interventor asignado que aún no ha entrado en la app");
        if (apoderado) return new Estado(AMBAR, "Solo la cubre un apoderado");
        return new Estado(ROJO, "Sin interventor ni apoderado");
    }
}
