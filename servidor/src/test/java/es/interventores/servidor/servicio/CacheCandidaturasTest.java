package es.interventores.servidor.servicio;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import es.interventores.servidor.dominio.*;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** Las siglas se leen una vez de la base de datos y se vuelven a leer solo tras invalidar. */
class CacheCandidaturasTest {
    CandidaturaRepository repo = mock(CandidaturaRepository.class);
    CacheCandidaturas cache = new CacheCandidaturas(repo);

    @Test
    void cargaUnaVezYReleeTrasInvalidar() {
        Concejo oviedo = new Concejo("33044", "Oviedo", 21);
        when(repo.autonomicas()).thenReturn(List.of(new Candidatura("A", "A", 1), new Candidatura("B", "B", 2)));
        when(repo.todasMunicipales()).thenReturn(List.of(new Candidatura("A", "A", 1, oviedo),
                new Candidatura("LOCAL", "Local", 2, oviedo)));

        assertEquals(Set.of("A", "B"), cache.autonomicas());
        assertEquals(Set.of("A", "LOCAL"), cache.municipalesDe("Oviedo"));
        assertEquals(Set.of(), cache.municipalesDe("Gijón"));
        verify(repo, times(1)).autonomicas();
        verify(repo, times(1)).todasMunicipales();

        when(repo.autonomicas()).thenReturn(List.of(new Candidatura("C", "C", 1)));
        assertEquals(Set.of("A", "B"), cache.autonomicas(), "sin invalidar sigue el valor en memoria");
        cache.invalidar();
        assertEquals(Set.of("C"), cache.autonomicas());
        verify(repo, times(2)).autonomicas();
    }

    @Test
    void noFijaUnaListaVacia() {
        when(repo.autonomicas()).thenReturn(List.of());
        when(repo.todasMunicipales()).thenReturn(List.of());
        assertTrue(cache.autonomicas().isEmpty());
        when(repo.autonomicas()).thenReturn(List.of(new Candidatura("A", "A", 1)));
        assertEquals(Set.of("A"), cache.autonomicas());
    }
}
