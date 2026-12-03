-- Fotos de las actas de escrutinio. Los ficheros viven en el almacén (disco o S3); aquí solo los metadatos.
-- Nunca se borran ni se modifican. Válido en PostgreSQL y H2.
CREATE TABLE acta_foto (
    id               BIGSERIAL PRIMARY KEY,
    uuid_cliente     UUID         NOT NULL UNIQUE,
    mesa_id          BIGINT       NOT NULL REFERENCES mesa(id),
    tipo             VARCHAR(30)  NOT NULL,
    interventor_id   BIGINT       NOT NULL REFERENCES interventor(id),
    ruta             VARCHAR(300) NOT NULL,
    content_type     VARCHAR(50)  NOT NULL,
    bytes            INTEGER      NOT NULL,
    sha256           VARCHAR(64)  NOT NULL,
    ancho            INTEGER,
    alto             INTEGER,
    creada_en_movil  TIMESTAMP WITH TIME ZONE,
    recibida_en      TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX ix_acta_foto_mesa_tipo ON acta_foto(mesa_id, tipo);
CREATE INDEX ix_acta_foto_interventor ON acta_foto(interventor_id);
