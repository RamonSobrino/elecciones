-- Equivalente de V5 de PostgreSQL para la base en memoria de desarrollo y pruebas. H2 no admite índices únicos
-- parciales ni conoce el nombre de la restricción UNIQUE, así que se recrea la tabla (en memoria siempre está
-- vacía al migrar) con una unicidad menos estricta: (siglas, eleccion, concejo_id).
DROP TABLE candidatura;
CREATE TABLE candidatura (
    id         BIGSERIAL PRIMARY KEY,
    siglas     VARCHAR(40)  NOT NULL,
    nombre     VARCHAR(200) NOT NULL,
    orden      INTEGER      NOT NULL DEFAULT 0,
    eleccion   VARCHAR(12)  NOT NULL DEFAULT 'AUTONOMICA',
    concejo_id BIGINT       NULL REFERENCES concejo(id)
);
CREATE UNIQUE INDEX uq_candidatura ON candidatura(siglas, eleccion, concejo_id);
