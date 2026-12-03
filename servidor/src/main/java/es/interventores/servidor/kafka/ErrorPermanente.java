package es.interventores.servidor.kafka;

/** Error que no se arregla reintentando (datos incorrectos, JSON ilegible): va directo a envios.rechazados. */
public class ErrorPermanente extends RuntimeException {
    public ErrorPermanente(String mensaje, Throwable causa) {
        super(mensaje, causa);
    }
}
