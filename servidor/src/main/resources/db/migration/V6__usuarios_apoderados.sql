-- Perfiles de usuario (interventor, apoderado, coordinación), datos personales y cambio obligatorio de clave.
-- La tabla interventor sigue siendo la de usuarios. Válido en PostgreSQL y H2.
ALTER TABLE interventor ADD COLUMN perfil VARCHAR(20) NOT NULL DEFAULT 'INTERVENTOR';
ALTER TABLE interventor ADD COLUMN apellidos VARCHAR(200) NOT NULL DEFAULT '';
ALTER TABLE interventor ADD COLUMN dni VARCHAR(20) NULL;
ALTER TABLE interventor ADD COLUMN email VARCHAR(200) NULL;
ALTER TABLE interventor ADD COLUMN notas VARCHAR(500) NULL;
ALTER TABLE interventor ADD COLUMN debe_cambiar_password BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE interventor SET perfil = 'COORDINACION' WHERE coordinacion = TRUE;

-- Concejos de un apoderado: puede enviar datos de todas las mesas de esos concejos.
CREATE TABLE apoderado_concejo (
    interventor_id  BIGINT NOT NULL REFERENCES interventor(id),
    concejo_id      BIGINT NOT NULL REFERENCES concejo(id),
    PRIMARY KEY (interventor_id, concejo_id)
);
CREATE INDEX ix_apoderado_concejo_concejo ON apoderado_concejo(concejo_id);
CREATE INDEX ix_mesa_concejo ON mesa(concejo);
CREATE INDEX ix_asignacion_mesa ON asignacion(mesa_id);
