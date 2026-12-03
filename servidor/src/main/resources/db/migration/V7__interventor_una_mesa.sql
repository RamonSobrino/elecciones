-- Un interventor tiene como mucho una mesa asignada. Si hubiera duplicados se conserva la de menor mesa_id.
DELETE FROM asignacion
WHERE EXISTS (SELECT 1 FROM asignacion b
              WHERE b.interventor_id = asignacion.interventor_id AND b.mesa_id < asignacion.mesa_id);
CREATE UNIQUE INDEX ux_asignacion_interventor ON asignacion(interventor_id);
