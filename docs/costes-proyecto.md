# Costes del proyecto (documento interno)

**Interno. No va en el material comercial** (`docs/comercial/`): allí solo se dice "en servidor propio o en la nube"
y "precios a consultar", para no condicionar la negociación.

Este documento reúne **todo lo que le cuesta a Ramon ofrecer el sistema**: la infraestructura y lo demás (legal,
fiscal, tiendas de apps, seguros, herramientas, tiempo). Importes consultados en diciembre de 2026, con IVA salvo
que se indique; los que son estimación se marcan con "≈". La propuesta de precios de venta está en
`docs/propuesta-precios.md`.

## 1. Infraestructura por elección

Detalle completo y desglose de precios en `docs/costes-nube.md`. Resumen con la infraestructura encendida solo en dos
ventanas (pruebas y elecciones) y apagada el resto del año:

| Opción | Por día encendido | Año con 5 días de pruebas + 5 de elecciones |
|---|---|---|
| Alta disponibilidad en AWS (recomendada) | ≈ 41 € | ≈ 486 € |
| Alta disponibilidad en Azure | ≈ 35 € | ≈ 497 € |
| Una sola máquina (mínima) | ≈ 5 € | ≈ 90 a 120 € |

Si hay varios clientes a la vez (una instancia por cliente, ver la propuesta de precios), se multiplica por cliente.

### Créditos de AWS para cuentas nuevas

Hasta **200 $** (100 $ al abrir la cuenta y 100 $ por actividades guiadas). Con ellos:

- **La máquina única para pruebas y elecciones sale gratis** (35 a 45 $).
- **Pruebas en una máquina + 5 días de alta disponibilidad** con Kafka pequeño (kafka.t3.small) también cabe (≈ 185 $),
  en plan de pago.
- La alta disponibilidad recomendada en las dos ventanas (≈ 370 $) solo queda cubierta a medias.

Condiciones y riesgos (cierre a los 6 meses en plan gratuito, fechas, titular de la cuenta) en
`docs/costes-nube.md`, sección "Créditos de AWS para cuentas nuevas". **Los créditos son de un solo uso por cliente
(cuenta) y solo el primer año:** no cuentan como ahorro recurrente al poner precio.

## 2. Costes fijos de la actividad (al año)

| Concepto | Importe | Nota |
|---|---|---|
| Cuota de autónomos, primer año (tarifa plana) | ≈ 1.064 € | 80 €/mes + 0,9 % MEI = 88,64 €/mes, 12 meses (Seguridad Social, 2026) |
| Cuota de autónomos, después | ≈ 2.400 a 3.600 € | Por tramos de rendimiento neto. Con pluriactividad (si Ramon ya cotiza como asalariado) hay bonificaciones y devolución de exceso |
| Gestoría (IVA trimestral, IRPF, facturas) | ≈ 600 a 1.200 € | 50 a 100 €/mes; con pocas facturas al año, una gestoría online basta |
| Seguro de responsabilidad civil profesional + ciberriesgo | ≈ 250 a 600 € | Muy recomendable: un fallo la noche electoral o una brecha de datos de afiliación política tiene impacto alto |
| Dominio propio del producto (.es) | ≈ 12 € | Incluido también en los costes de nube |
| Infraestructura apagada entre elecciones | ≈ 25 a 35 € | Copias, fotos, DNS (2 a 3 €/mes) |
| Repositorio privado y herramientas | 0 a ≈ 50 € | GitHub gratis con repos privados; plan Team 4 $/usuario/mes si se suma gente |
| Herramientas de desarrollo con IA | la suscripción que se use | Coste propio de Ramon; imputar la parte proporcional al proyecto |
| **Total fijo** | **≈ 2.000 a 3.000 € el primer año; ≈ 3.300 a 5.500 € después** | Sin contar el tiempo propio |

## 3. Costes de puesta en marcha (una vez)

| Concepto | Importe | Nota |
|---|---|---|
| Marca en la OEPM, clases 9 y 42, trámite electrónico | 210,72 € | 127,88 € primera clase + 82,84 € la segunda (tasas desde 1-4-2026). Dura 10 años |
| Registro de la propiedad intelectual del software (Registro Territorial de Asturias) | ≈ 15 a 30 € | Tasa pequeña; ver el informe de registro y licencia |
| Sello de fecha del código (Safe Creative o similar) | 0 a ≈ 60 € | Alternativa o complemento barato al registro |
| Protección de datos: contrato de encargado (art. 28 RGPD), EIPD y textos legales | ≈ 300 a 1.500 € | La lista de interventores revela afiliación política (dato de categoría especial): conviene que lo revise un profesional |
| Infraestructura como código (Terraform) para levantar y apagar el entorno | tiempo propio | Imprescindible para el modelo de "encender solo unos días" |
| Móviles de prueba (un Android barato, un iPhone usado) | ≈ 150 a 400 € | Para probar la app y la web en dispositivos reales |
| **Total** | **≈ 700 a 2.200 €** | |

## 4. Costes opcionales

| Concepto | Importe | Cuándo |
|---|---|---|
| Google Play Console | 25 $ una vez | Si se publica la app en la tienda en vez de repartir el APK |
| Apple Developer Program | 99 $/año | Solo si se hace app nativa de iPhone; hoy funciona desde el navegador |
| Soporte 24x7 de la nube | 29 $ (AWS) o 100 $ (Azure) el mes de las elecciones | Ya incluido en los costes de nube |
| SMS o correo para enviar claves | 0 € | No hace falta: las claves temporales se muestran en pantalla a coordinación |
| Certificado TLS | 0 € | Gestionado gratis por la nube o Let's Encrypt |
| Firma electrónica de contratos | 0 a ≈ 15 €/mes | Con certificado de la FNMT es gratis |

## 5. Costes por cliente y elección (variables)

| Concepto | Estimación | Nota |
|---|---|---|
| Infraestructura (alta disponibilidad, 5 + 5 días) | ≈ 490 € | Ver apartado 1 |
| Preparación: carga de mesas, candidaturas y usuarios, configuración | 8 a 16 h | Mesas del BOPA, candidaturas del BOP |
| Simulacro general y formación (online) | 6 a 12 h | `simular.py` + sesión con coordinación |
| Guardia la semana y la noche electoral | 16 a 30 h | Disponible de 9 a 24 h el día E, el día anterior y el siguiente |
| Desplazamiento si se está en la sede la noche electoral | ≈ 0 a 300 € | Según el cliente |
| Exportar y entregar datos y actas, apagar | 2 a 4 h | |
| **Tiempo total por cliente** | **≈ 32 a 62 h** | A 40 €/h, entre 1.300 y 2.500 € de coste de oportunidad |

## 6. Resumen

| Escenario | Coste anual aproximado |
|---|---|
| Primer año, un cliente, alta disponibilidad (sin tiempo propio) | ≈ 3.200 a 5.700 € (fijo + puesta en marcha + nube) |
| Años siguientes, un cliente | ≈ 3.800 a 6.000 € |
| Cada cliente adicional | ≈ 500 € de nube + 32 a 62 h de trabajo |

Lo caro no es la nube (≈ 500 € por elección) sino la estructura (autónomo, gestoría, seguro) y el tiempo. Por eso el
precio debe cubrir al menos la estructura con uno o dos clientes al año; ver `docs/propuesta-precios.md`.

**Impuestos.** Las facturas a clientes llevan 21 % de IVA, que se ingresa a Hacienda (no es ingreso). Los gastos con
IVA de proveedores españoles se deducen. AWS y Azure facturan desde Irlanda; con NIF-IVA intracomunitario (alta en el
ROI) se aplica inversión del sujeto pasivo. El beneficio tributa en el IRPF.
