-- Dirección y localidad del local electoral de cada mesa (relación oficial de locales del BOPA).
ALTER TABLE mesa ADD COLUMN direccion VARCHAR(300) NULL;
ALTER TABLE mesa ADD COLUMN localidad VARCHAR(150) NULL;
