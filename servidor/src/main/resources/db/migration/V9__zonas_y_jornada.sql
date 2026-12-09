-- Zonas (Juntas Electorales de Zona), coordinadores de zona, constitución de mesa, incidencias, participación de
-- referencia y ampliación de los documentos (acta_foto). Válido en PostgreSQL y H2.

CREATE TABLE zona (
    id      BIGSERIAL PRIMARY KEY,
    codigo  VARCHAR(30)  NOT NULL UNIQUE,
    nombre  VARCHAR(100) NOT NULL UNIQUE,
    orden   INTEGER      NOT NULL DEFAULT 0
);

ALTER TABLE concejo ADD COLUMN zona_id BIGINT NULL;
ALTER TABLE concejo ADD CONSTRAINT fk_concejo_zona FOREIGN KEY (zona_id) REFERENCES zona(id);
CREATE INDEX ix_concejo_zona ON concejo(zona_id);

-- Un coordinador de zona puede tener una o varias zonas.
CREATE TABLE coordinador_zona (
    interventor_id  BIGINT NOT NULL REFERENCES interventor(id),
    zona_id         BIGINT NOT NULL REFERENCES zona(id),
    PRIMARY KEY (interventor_id, zona_id)
);
CREATE INDEX ix_coordinador_zona_zona ON coordinador_zona(zona_id);

-- Último login correcto (semáforo de cobertura).
ALTER TABLE interventor ADD COLUMN ultimo_acceso TIMESTAMP WITH TIME ZONE NULL;

-- Constitución de la mesa. Nunca se modifica ni borra: vale la última recibida para la mesa.
CREATE TABLE constitucion_mesa (
    id               BIGSERIAL PRIMARY KEY,
    uuid_cliente     UUID         NOT NULL UNIQUE,
    mesa_id          BIGINT       NOT NULL REFERENCES mesa(id),
    interventor_id   BIGINT       NOT NULL REFERENCES interventor(id),
    constituida      BOOLEAN      NOT NULL,
    hora             TIME         NULL,
    observaciones    VARCHAR(500) NULL,
    coordinacion     BOOLEAN      NOT NULL DEFAULT FALSE,
    creada_en_movil  TIMESTAMP WITH TIME ZONE,
    recibida_en      TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX ix_constitucion_mesa ON constitucion_mesa(mesa_id, id);

-- Incidencias en directo.
CREATE TABLE incidencia (
    id               BIGSERIAL PRIMARY KEY,
    uuid_cliente     UUID          NOT NULL UNIQUE,
    mesa_id          BIGINT        NOT NULL REFERENCES mesa(id),
    interventor_id   BIGINT        NOT NULL REFERENCES interventor(id),
    categoria        VARCHAR(40)   NOT NULL,
    gravedad         VARCHAR(10)   NOT NULL,
    descripcion      VARCHAR(1000) NOT NULL,
    estado           VARCHAR(20)   NOT NULL,
    creada_en_movil  TIMESTAMP WITH TIME ZONE,
    recibida_en      TIMESTAMP WITH TIME ZONE NOT NULL,
    actualizada_en   TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX ix_incidencia_mesa ON incidencia(mesa_id);
CREATE INDEX ix_incidencia_interventor ON incidencia(interventor_id);
CREATE INDEX ix_incidencia_estado ON incidencia(estado);

CREATE TABLE incidencia_historial (
    id             BIGSERIAL PRIMARY KEY,
    incidencia_id  BIGINT       NOT NULL REFERENCES incidencia(id),
    estado         VARCHAR(20)  NOT NULL,
    nota           VARCHAR(500) NULL,
    usuario_id     BIGINT       NOT NULL REFERENCES interventor(id),
    en             TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX ix_incidencia_historial_incidencia ON incidencia_historial(incidencia_id);

-- Participación de una elección anterior por concejo, a las 14 h, a las 18 h y final (hora = 14 | 18 | FINAL).
-- concejo_id NULL = ámbito Asturias (solo existe el avance global de toda Asturias a las 14 y 18 h).
CREATE TABLE participacion_referencia (
    id          BIGSERIAL PRIMARY KEY,
    eleccion    VARCHAR(60) NOT NULL,
    concejo_id  BIGINT      NULL REFERENCES concejo(id),
    hora        VARCHAR(5)  NOT NULL,
    censo       INTEGER     NOT NULL,
    votantes    INTEGER     NOT NULL
);
CREATE UNIQUE INDEX ux_participacion_referencia ON participacion_referencia(eleccion, concejo_id, hora);

-- Documentos: la foto puede ser del acta de constitución, de una incidencia o de otro documento.
ALTER TABLE acta_foto ADD COLUMN incidencia_id BIGINT NULL;
ALTER TABLE acta_foto ADD COLUMN descripcion VARCHAR(200) NULL;
ALTER TABLE acta_foto ADD CONSTRAINT fk_acta_foto_incidencia FOREIGN KEY (incidencia_id) REFERENCES incidencia(id);
CREATE INDEX ix_acta_foto_incidencia ON acta_foto(incidencia_id);
CREATE INDEX ix_acta_foto_recibida ON acta_foto(recibida_en);
