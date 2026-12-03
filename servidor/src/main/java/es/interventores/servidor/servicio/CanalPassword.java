package es.interventores.servidor.servicio;

import es.interventores.servidor.dominio.Interventor;

/**
 * Cómo le llega a un usuario su contraseña temporal. La implementación por defecto
 * ({@link CanalPasswordMostrar}) la devuelve para que coordinación se la pase al usuario. Para enviarla por
 * correo o SMS basta con registrar otra implementación (que no debe escribir la clave en ningún registro).
 */
public interface CanalPassword {
    /**
     * Entrega la contraseña temporal al usuario.
     *
     * @return la clave que debe mostrarse a coordinación en la respuesta de la API, o {@code null} si ya se
     *         envió por otro canal y no debe mostrarse
     */
    String entregar(Interventor usuario, String passwordTemporal);
}
