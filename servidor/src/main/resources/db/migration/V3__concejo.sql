-- Concejos (ayuntamientos) con su número legal de concejales, para la proyección municipal del panel.
-- La tabla mesa sigue guardando el nombre del concejo en texto.
CREATE TABLE concejo (
    id          BIGSERIAL PRIMARY KEY,
    ine         VARCHAR(5)   NOT NULL UNIQUE,
    nombre      VARCHAR(100) NOT NULL UNIQUE,
    concejales  INTEGER      NOT NULL CHECK (concejales > 0)
);
