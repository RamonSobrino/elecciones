package es.interventores.servidor.dominio;

import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EnvioEstadoRepository extends JpaRepository<EnvioEstado, UUID> {}
