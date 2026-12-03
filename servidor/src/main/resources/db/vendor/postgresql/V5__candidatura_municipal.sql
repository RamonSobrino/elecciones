-- Dos elecciones el mismo día: autonómicas (candidaturas de Asturias) y municipales (candidaturas de cada concejo).
ALTER TABLE candidatura ADD COLUMN eleccion VARCHAR(12) NOT NULL DEFAULT 'AUTONOMICA';
ALTER TABLE candidatura ADD COLUMN concejo_id BIGINT NULL REFERENCES concejo(id);
ALTER TABLE candidatura DROP CONSTRAINT candidatura_siglas_key;
CREATE UNIQUE INDEX uq_candidatura_autonomica ON candidatura(siglas) WHERE eleccion = 'AUTONOMICA';
CREATE UNIQUE INDEX uq_candidatura_municipal ON candidatura(concejo_id, siglas) WHERE eleccion = 'MUNICIPAL';
