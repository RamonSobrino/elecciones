-- Seguimiento de los envíos que entran por Kafka: ACEPTADO, GUARDADO o RECHAZADO.
CREATE TABLE envio_estado (
    uuid_cliente    UUID          PRIMARY KEY,
    interventor_id  BIGINT        NOT NULL REFERENCES interventor(id),
    mesa_codigo     VARCHAR(32)   NOT NULL,
    tipo            VARCHAR(20)   NOT NULL,
    estado          VARCHAR(20)   NOT NULL,
    motivo          VARCHAR(1000),
    version         INTEGER,
    actualizado_en  TIMESTAMP WITH TIME ZONE NOT NULL
);
