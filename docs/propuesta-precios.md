# Propuesta de precios y licenciamiento (documento interno)

**Interno. No va en el material comercial**, que mantiene "condiciones y precios a consultar". Este documento es la
base para preparar ofertas. Costes en `docs/costes-proyecto.md`.

Es una propuesta razonada, no un estudio de mercado: no hay precios públicos de productos equivalentes para
interventores en España con los que comparar. Conviene contrastarla con los primeros clientes.

## Cómo poner el precio

1. **Por lo que vale para el cliente, no por lo que cuesta la nube.** La alternativa del partido es un centro de
   llamadas con voluntarios, hojas de cálculo y datos tarde y con errores. Saber a las 21 h cómo queda el último
   escaño o qué mesas faltan tiene un valor político alto.
2. **La unidad que el cliente entiende es la mesa.** Un partido sabe cuántas mesas cubre con interventores. Precio
   por mesa cubierta, con mínimo por proceso, escala igual de un concejo pequeño a toda Asturias.
3. **Se vende por proceso electoral** (licencia de uso para esa elección), que encaja con cómo gastan los partidos:
   presupuesto de campaña, no cuota mensual.
4. **Una instancia por cliente.** Cada partido tiene su propio entorno y sus datos aislados. Es lo que exige la
   confianza (los datos de interventores revelan afiliación) y es sencillo de operar.

## Planes por proceso electoral

Precios sin IVA. "Mesa" = mesa que el cliente cubre (con interventor o apoderado), no todas las del territorio.

| | **Básico** | **Gestionado** (recomendado) | **Premium** |
|---|---|---|---|
| Para quién | Partido con equipo técnico propio | La mayoría de partidos | Partido grande o con cobertura total |
| Dónde se ejecuta | En la infraestructura del cliente (máquina única con Docker Compose) | En la nube, gestionado por nosotros, con alta disponibilidad | Igual que Gestionado |
| Carga de mesas, candidaturas y usuarios | Guía y plantillas | Incluida | Incluida |
| Simulacro general | Guiado (remoto) | Uno, incluido | Dos, incluidos |
| Formación | Documentación y vídeo | Sesión online para coordinación | Sesiones online + presencial en la sede |
| Soporte | Correo en horario laboral | Guardia de 9 a 24 h el día E y los días -1 y +1 | Guardia + técnico presente en la sede la noche electoral |
| Precio por mesa | 2,5 € | 5 € | 8 € |
| Mínimo por proceso | 600 € | 1.500 € | 3.000 € |
| **Ejemplo: toda Asturias (1.443 mesas)** | **3.600 €** | **7.200 €** | **11.500 €** |
| Ejemplo: Oviedo (≈ 200 mesas) | 600 € | 1.500 € | 3.000 € |

Margen orientativo en Gestionado para Asturias: ≈ 7.200 € de ingreso frente a ≈ 500 € de nube y 32 a 62 h de trabajo.

**Elecciones concurrentes** (autonómicas y municipales a la vez, como en Asturias): incluidas en el precio, porque la
participación es común y solo se añade el segundo escrutinio. Si un cliente quiere solo las municipales de un concejo,
aplica el mínimo.

## Extras (sin IVA)

| Concepto | Precio |
|---|---|
| Simulacro adicional | 400 € |
| Jornada presencial adicional (formación o sede) | 350 €/día + desplazamiento |
| Personalización o desarrollo a medida | 45 a 60 €/h, presupuesto cerrado |
| Conservación de datos y actas tras la elección (más allá de 3 meses) | 100 €/año |
| Exclusividad territorial (no se vende a otros partidos en esa comunidad y ese proceso) | +50 % sobre el plan |

La exclusividad es delicada: dobla el precio a un cliente pero cierra el mercado al resto. Solo tiene sentido si ese
cliente paga más de lo que pagarían los demás juntos.

## Contratos de varios procesos

En España hay varias elecciones en un ciclo de 4 años (generales, autonómicas, municipales, europeas, a veces
anticipadas). Un contrato para el ciclo da ingresos estables y fideliza:

- **Ciclo de 4 años, todos los procesos del territorio:** 15 % de descuento sobre la suma de los procesos.
- **Mantenimiento entre elecciones (opcional):** 10 % del precio del último proceso al año. Incluye actualizaciones
  (nuevas mesas del BOPA, cambios legales), la instancia apagada con sus datos y un simulacro de prueba al año.

## Facturación y condiciones

- **Pagos:** 50 % al firmar (cubre preparación y nube) y 50 % la semana siguiente a la elección.
- **Mínimo de antelación:** 4 semanas antes de la elección para Gestionado y Premium; con menos, +20 % por urgencia.
- **Cancelación:** si se cancela antes de la carga de datos, se devuelve el 50 % pagado menos los gastos; después, no.
- **Elección anticipada o repetida:** nuevo proceso, con el 30 % de descuento si se repite en menos de 6 meses.
- **Precio por mesa** se fija con el número de mesas cubiertas al firmar; se ajusta al alza si el cliente amplía.
- **Licencia:** derecho de uso no exclusivo para el proceso contratado; el software y su código siguen siendo de
  Ramon. Los datos del cliente son suyos: Ramon actúa como encargado del tratamiento (contrato del art. 28 RGPD).
- **IVA:** 21 % añadido a todos los precios.

## Otras formas de facturar (descartadas o para más adelante)

| Modelo | Por qué no ahora |
|---|---|
| Suscripción mensual (SaaS) | Los partidos no usan el sistema entre elecciones; pagarían por nada y lo cancelarían |
| Precio por interventor (usuario) | Penaliza que el partido dé de alta a más gente, justo lo que interesa |
| Precio fijo único por territorio | Simple, pero deja fuera a partidos pequeños que cubren pocas mesas |
| Venta del código (licencia perpetua) | Pierde el ingreso recurrente y el control; solo con un precio muy alto (≥ 30.000 €) y cesión limitada |
| Gratis para partidos pequeños, de pago para grandes (freemium) | Posible más adelante como captación: plan Básico gratis hasta 50 mesas |

## Recomendación

Empezar con **tres planes por proceso y precio por mesa con mínimo**, con el plan **Gestionado a 5 €/mesa (mínimo
1.500 €)** como el que se ofrece por defecto. Para toda Asturias son unos **7.200 € + IVA** por proceso. Con un solo
cliente de ese tamaño se cubre de sobra la estructura del año (≈ 3.000 a 5.500 €). Después de las primeras ventas,
ajustar el precio por mesa según lo que acepten los clientes y las horas reales dedicadas.
