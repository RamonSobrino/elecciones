CREATE TABLE circunscripcion (
    id        BIGSERIAL PRIMARY KEY,
    nombre    VARCHAR(40)  NOT NULL UNIQUE,
    escanos   INTEGER      NOT NULL CHECK (escanos > 0)
);

-- Código de mesa: PROVINCIA-MUNICIPIO-DISTRITO-SECCION-LETRA, p. ej. 33-044-01-001-A
CREATE TABLE mesa (
    id                  BIGSERIAL PRIMARY KEY,
    codigo              VARCHAR(32)  NOT NULL UNIQUE,
    concejo             VARCHAR(100) NOT NULL,
    circunscripcion_id  BIGINT       NOT NULL REFERENCES circunscripcion(id),
    colegio             VARCHAR(200) NOT NULL DEFAULT '',
    censo               INTEGER      NOT NULL CHECK (censo >= 0)
);

CREATE TABLE candidatura (
    id      BIGSERIAL PRIMARY KEY,
    siglas  VARCHAR(40)  NOT NULL UNIQUE,
    nombre  VARCHAR(200) NOT NULL,
    orden   INTEGER      NOT NULL DEFAULT 0
);

CREATE TABLE interventor (
    id             BIGSERIAL PRIMARY KEY,
    usuario        VARCHAR(64)  NOT NULL UNIQUE,
    nombre         VARCHAR(200) NOT NULL,
    telefono       VARCHAR(20)  NOT NULL DEFAULT '',
    password_hash  VARCHAR(100) NOT NULL,
    coordinacion   BOOLEAN      NOT NULL DEFAULT FALSE,
    activo         BOOLEAN      NOT NULL DEFAULT TRUE
);

CREATE TABLE asignacion (
    interventor_id  BIGINT NOT NULL REFERENCES interventor(id),
    mesa_id         BIGINT NOT NULL REFERENCES mesa(id),
    PRIMARY KEY (interventor_id, mesa_id)
);

-- Cada envío recibido. Nunca se borra ni se modifica: una corrección es otra versión.
CREATE TABLE envio (
    id              BIGSERIAL PRIMARY KEY,
    uuid_cliente    UUID         NOT NULL UNIQUE,
    mesa_id         BIGINT       NOT NULL REFERENCES mesa(id),
    interventor_id  BIGINT       NOT NULL REFERENCES interventor(id),
    tipo            VARCHAR(20)  NOT NULL,
    version         INTEGER      NOT NULL,
    votantes        INTEGER      NOT NULL CHECK (votantes >= 0),
    votos_blancos   INTEGER,
    votos_nulos     INTEGER,
    observaciones   VARCHAR(1000) NOT NULL DEFAULT '',
    creado_en_movil TIMESTAMP WITH TIME ZONE NOT NULL,
    recibido_en     TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_envio_mesa_tipo_version UNIQUE (mesa_id, tipo, version)
);
CREATE INDEX ix_envio_mesa_tipo ON envio(mesa_id, tipo);

CREATE TABLE envio_voto (
    envio_id  BIGINT      NOT NULL REFERENCES envio(id),
    siglas    VARCHAR(40) NOT NULL,
    votos     INTEGER     NOT NULL CHECK (votos >= 0),
    PRIMARY KEY (envio_id, siglas)
);
