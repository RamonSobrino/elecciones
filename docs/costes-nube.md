# Costes de ejecutar el sistema en la nube (AWS y Azure)

Estimación a 4 de diciembre de 2026 (recalculada el 9 de diciembre para uso solo en ventanas de días) para sacar el sistema del servidor de casa y darlo a un cliente con dominio propio.
Precios de lista consultados ese día:

- **AWS:** Price List API oficial, región **eu-south-2 (España, Aragón)**. Todo existe allí, incluido MSK.
- **Azure:** Retail Prices API oficial, región **Spain Central (Madrid)**. Las VM ARM no están en Madrid y no se usan.
- **Cambio:** BCE 03-12-2026, 1 USD = 0,924 EUR. AWS factura en USD; Azure da precio en EUR.
- **IVA:** las cifras van **sin IVA**, con el total **con IVA del 21 %** al lado. AWS Europe y Microsoft Ireland
  aplican inversión del sujeto pasivo a empresas con NIF-IVA intracomunitario, pero el 21 % se paga igual en España.
- **Mes:** 730 horas. Una semana son 168 horas.

Son precios de lista, sin descuentos de empresa ni créditos. Conviene pasar el resultado por la calculadora oficial
(AWS Pricing Calculator, Azure Pricing Calculator) antes de presupuestar al cliente.

## Qué hay que alojar

Sale de `despliegue/prueba/docker-compose.yml`, `docs/rendimiento.md` y el diseño de fotos de actas.

| Pieza | Hoy en casa | En la nube |
|---|---|---|
| API y consumidores Spring Boot | 1 contenedor, `-Xmx640m` | 1 VM (mínima) o 2 VM en dos zonas (recomendada) |
| Web móvil y panel (Angular + nginx) | 2 contenedores | En las mismas VM que la API |
| PostgreSQL 17 | contenedor, 512 MB | En la VM (mínima) o gestionado con réplica en otra zona |
| Kafka (`envios.entrada` con 6 particiones, reintentos, rechazados) | 1 broker | En la VM (mínima) o gestionado de 3 nodos |
| Fotos de actas (`ACTAS_DIR`) | volumen local | Almacenamiento de objetos (S3 / Blob) |
| APK (`/descargas`) | volumen local | Igual que las fotos o en la web |
| TLS y acceso público | túnel Cloudflare, `*.ramon-lab-ai.com` | Dominio nuevo del cliente, certificado gestionado gratis |

**El volumen es pequeño.** 1.443 mesas, unos 1.500 usuarios y 8.658 envíos por elección. Una prueba lanzó 11.544
peticiones en 40 s, es decir unas 300 por segundo, y el servidor de casa (4 núcleos) lo absorbió todo.

- **Base de datos:** menos de 5 GB.
- **Fotos:** 1.443 mesas x 2 escrutinios x 1 a 3 fotos de unos 0,6 MB (2.000 px). Son de 2 a 5 GB por elección.
- **Tráfico de salida:** cabe en los 100 GB gratis al mes de ambas nubes. Incluye 1.500 descargas del APK, la web y
  el SSE del panel.

**No hace falta potencia. Lo que se paga es alta disponibilidad la noche electoral:** dos máquinas, base con
réplica, Kafka de tres nodos y copias de seguridad.

## Cómo se usa: solo unos días al año

Ramon fijó el uso el 9-12-2026. **La infraestructura completa solo se enciende unos días alrededor de las
elecciones**: uno o pocos días antes, el día electoral y uno después. Las pruebas (simulacro general, formación) usan
otra ventana parecida. **El resto del año no hay nada encendido.** Solo se guardan las copias, las fotos, la zona DNS y
el dominio.

Esto obliga a tener **infraestructura como código** (Terraform, o CloudFormation/Bicep). Con ella el entorno se
levanta en unos 30 a 45 minutos (MSK y RDS Multi-AZ son lo más lento), se restaura la copia y se apaga borrando todo
salvo las copias. En la nube se paga por hora: un entorno de 5 días cuesta 5 días, no un mes.

**Ventanas que se presupuestan:**

| Ventana | Días | Qué se hace |
|---|---|---|
| Pruebas | 5 (también 3) | Levantar, cargar mesas y usuarios, simulacro completo con `simular.py`, formación, apagar |
| Elecciones | 5 | Día -3 levantar y verificar, días -2 y -1 pruebas de los interventores, día E, día +1 consultas y exportar |

Las dos ventanas usan la **misma configuración**, para que el simulacro pruebe exactamente lo que se usará.

### Opciones

- **Recomendada: alta disponibilidad.** Dos servidores de aplicación en dos zonas, base de datos gestionada con
  réplica, Kafka de tres nodos, balanceador con TLS, WAF y soporte 24x7 el mes de las elecciones.
- **Mínima.** El mismo `docker compose` de hoy en **una sola VM** de 4 vCPU / 16 GB, con TLS (Caddy/Let's Encrypt) y
  copias. Si la VM cae, se recrea desde la copia en 15 a 30 minutos y los móviles guardan los envíos en su cola local
  y los reenvían. Es un punto único de fallo la noche electoral.

### Arquitectura recomendada (durante las ventanas)

| Función | AWS | Azure |
|---|---|---|
| Entrada HTTPS | ALB + AWS WAF, certificado ACM gratis | Application Gateway Standard_v2, certificado gestionado |
| API, consumidores, web y panel | 2 x EC2 m7g.xlarge (4 vCPU, 16 GB) en 2 zonas | 2 x VM D4as_v5 (4 vCPU, 16 GB) en 2 zonas |
| PostgreSQL | RDS db.m7g.large Multi-AZ, 50 GB gp3 | Flexible Server D2ds_v5 con HA entre zonas, 64 GB |
| Kafka | Amazon MSK, 3 brokers kafka.m7g.large | Event Hubs Standard con endpoint Kafka (2 TU) |
| Fotos de actas y APK | S3 con versionado (siempre) | Blob Storage ZRS con soft delete (siempre) |
| Copias | Snapshots de RDS y EBS que se conservan al apagar | Volcado de PostgreSQL a Blob al apagar |
| DNS | Route 53 + health checks | Azure DNS |
| Monitorización | CloudWatch (logs, métricas, alarmas) | Azure Monitor / Log Analytics |
| Soporte 24x7 | Business Support+, 29 $ el mes de las elecciones | Standard, 100 $ el mes de las elecciones |

Los 2 servidores usan `KAFKA_CONCURRENCIA=3` (2 x 3 = 6 particiones, regla de `docs/rendimiento.md`). Se dimensiona
ya a lo grande porque, al pagar por horas, la diferencia es de pocos euros al día.

## Resultado

### Coste por día encendido (sin IVA)

| Concepto | AWS €/día | Azure €/día |
|---|---|---|
| Servidores de aplicación (2) y sus discos | 8,2 | 10,1 |
| Balanceador | 0,9 | 5,9 |
| PostgreSQL con réplica y su disco | 8,7 | 9,8 |
| Kafka | 15,3 | 3,3 |
| WAF, health checks, IP públicas | 0,8 | 0,1 |
| **Total alta disponibilidad** | **34,0** | **29,2** |
| Mínima (1 VM de 16 GB, disco e IP) | 4,3 | 5,2 |

Con IVA: unos **41 €/día en AWS** y **35 €/día en Azure** con alta disponibilidad; unos 5 a 6 €/día la mínima.

En AWS, MSK con kafka.t3.small en vez de m7g.large baja el día a unos 22 € sin IVA. AWS no lo recomienda para
producción (créditos de CPU), aunque la carga real es pequeña.

### Costes fijos

| Concepto | AWS | Azure |
|---|---|---|
| Apagado, al mes (copias de la base, fotos, zona DNS, dominio .es) | 2,6 € | 1,8 € |
| Soporte 24x7, solo el mes de las elecciones | 27 € (29 $) | 92 € (100 $) |
| Monitorización (logs y alarmas) por ventana | unos 3 € | unos 3 € |

### Total por año con una elección

| Plan | AWS sin IVA | AWS con IVA | Azure sin IVA | Azure con IVA |
|---|---|---|---|---|
| **Recomendada: 5 días de pruebas + 5 días de elecciones** | **402** | **486** | **411** | **497** |
| Recomendada: 3 días de pruebas + 5 de elecciones | 334 | 404 | 352 | 426 |
| Recomendada: 2 días de pruebas + 4 de elecciones | 266 | 322 | 294 | 356 |
| Mínima (1 VM): 5 + 5 días, con soporte | 101 | 122 | 166 | 201 |
| Mínima (1 VM): 5 + 5 días, sin soporte | 74 | 89 | 73 | 89 |

Cada día más de cualquier ventana suma unos 41 € con IVA en AWS y 35 € en Azure. El dominio va incluido.

**Las dos nubes salen casi igual.** Por día Azure es algo más barato (Event Hubs cuesta mucho menos que MSK), pero su
soporte 24x7 cuesta 100 $ frente a 29 $ en AWS. Sin soporte, Azure sería unos 70 € más barato al año.

Como comparación, con el planteamiento anterior (una VM en reposo todo el año y un mes entero con alta
disponibilidad) salían unos 1.450 € con IVA en AWS y 1.970 € en Azure. Las tablas mensuales del desglose siguen
valiendo como referencia de precios.

## Créditos de AWS para cuentas nuevas

Consultado el 9-12-2026 en https://aws.amazon.com/free/ y en la guía de EC2 (Free Tier usage):

- **Créditos:** una cuenta nueva recibe 100 $ al registrarse y hasta 100 $ más al completar actividades guiadas
  (probar EC2, RDS, Budgets...). En total, hasta 200 $.
- **Plan gratuito:** no cobra nunca, pero solo da acceso a una selección de servicios y la cuenta **se cierra a los 6
  meses** o al agotar los créditos (AWS guarda los datos 90 días por si se pasa a pago). En EC2 solo permite
  t3.micro/small, t4g.micro/small, t8i y t9g micro/small, **c7i-flex.large** y **m7i-flex.large** (2 vCPU, 8 GB).
- **Plan de pago:** conserva los créditos, da acceso a todo (MSK, ALB, WAF, soporte) y cobra lo que pase de ellos.

**Qué cubren (precios de este documento):**

| Uso | Coste aproximado | ¿Lo cubren 200 $? |
|---|---|---|
| Mínima: 1 VM m7i-flex.large (8 GB) con el compose, 5 días de pruebas + 5 de elecciones, más discos e IP | 35 a 45 $ | Sí, de sobra (incluso con 100 $) |
| Pruebas en 1 VM + elecciones 5 días en alta disponibilidad con MSK kafka.t3.small + soporte el mes electoral | unos 185 $ | Sí, justo, y solo con los 200 $ completos y en plan de pago |
| Alta disponibilidad recomendada (MSK m7g.large) en las dos ventanas | unos 370 $ | No, cubre algo más de la mitad |

**Avisos:**

- **Fechas.** En el plan gratuito la cuenta se cierra a los 6 meses. Si las elecciones son en mayo de 2027, una
  cuenta abierta hoy cerraría en junio, demasiado justo. Hay que abrirla más tarde (febrero o marzo de 2027) o pasar
  a plan de pago desde el principio.
- **Alta disponibilidad solo en plan de pago.** MSK, ALB, WAF y el soporte no están en el plan gratuito.
- **Presupuesto.** Con plan de pago hay que crear un AWS Budget con alerta (por ejemplo a 150 $) para que nada
  cobre por sorpresa.
- **Titular.** Los créditos son de la cuenta: si el sistema es para un cliente, conviene que la cuenta sea suya
  (o del partido) desde el principio, para no migrar después.
- **m7i-flex** es una instancia "flexible" de 8 GB sin la potencia sostenida de una m7g. Para la carga medida
  (11.544 peticiones en 40 s con 4 núcleos en casa) basta para pruebas; la noche electoral es mejor una VM de 16 GB
  o la alta disponibilidad.

## Desglose

Precios por mes completo (730 h), como referencia. Las cifras por día de arriba salen de estos mismos precios.

### AWS, alta disponibilidad (mes)

| Concepto | USD/mes | EUR/mes |
|---|---|---|
| 2 x EC2 m7g.large (0,0909 $/h) | 132,8 | 122,7 |
| 2 x EBS gp3 30 GB | 5,3 | 4,9 |
| ALB (0,0252 $/h + unas 2 LCU) | 30,0 | 27,7 |
| RDS PostgreSQL db.m7g.large Multi-AZ (0,3728 $/h) | 272,1 | 251,4 |
| RDS gp3 50 GB Multi-AZ (0,254 $/GB) | 12,7 | 11,7 |
| MSK 3 x kafka.t3.small (0,0499 $/h) | 109,3 | 101,0 |
| MSK almacenamiento 3 x 20 GB (0,11 $/GB) | 6,6 | 6,1 |
| S3 50 GB con versionado | 1,3 | 1,2 |
| Copias extra (snapshots EBS, backup RDS por encima del tamaño) | 5,0 | 4,6 |
| AWS WAF (ACL 5 $ + 5 reglas + peticiones) | 11,0 | 10,2 |
| Route 53 (zona + health checks) | 3,5 | 3,2 |
| CloudWatch (logs, unas 10 alarmas) | 15,0 | 13,9 |
| 4 IPv4 públicas (0,005 $/h) | 14,6 | 13,5 |
| Business Support+ | 29,0 | 26,8 |
| Dominio (.es 10 $/año, .com 16 $/año en Route 53) | 0,8 | 0,8 |
| **Total** | **649** | **600** |

**Suplemento de la semana electoral:**

| Cambio | USD | EUR |
|---|---|---|
| EC2 a m7g.xlarge | 30,5 | 28,2 |
| MSK a kafka.m7g.large (0,2273 $/h por broker) | 89,4 | 82,6 |

**Sin NAT Gateway.** Las EC2 van en subredes públicas con grupos de seguridad cerrados (solo el ALB entra), y así se
ahorran unos 35 $/mes. Si el cliente exige subredes privadas, hay que sumarlos.

**Kafka autogestionado.** Montar Kafka en 3 x t4g.medium cuesta unos 81 $/mes más los discos, más barato que MSK de
m7g. Pero la operación pasa a ser nuestra, y no compensa para una noche.

**MSK Serverless no compensa.** Solo el clúster cuesta 0,8625 $/h, unos 630 $/mes.

### Azure, alta disponibilidad (mes)

| Concepto | EUR/mes |
|---|---|
| 2 x VM D2as_v5 (0,0921 €/h) | 134,5 |
| 2 x disco Premium SSD P10 | 39,5 |
| Application Gateway Standard_v2 (fijo + 1 CU) | 178,0 |
| PostgreSQL Flexible D2ds_v5 con HA entre zonas (2 x 0,1932 €/h) | 282,1 |
| Almacenamiento PostgreSQL 64 GB x 2 (0,1248 €/GB) | 16,0 |
| Event Hubs Standard: 1 TU (19,9 €) + medidor Kafka Endpoint (59,9 €) | 80,0 |
| Blob ZRS 50 GB | 1,2 |
| Azure Backup de 2 VM | 20,3 |
| Azure DNS | 0,6 |
| Log Analytics (unos 10 GB, los 5 primeros gratis) + alertas | 15,6 |
| IP pública estándar | 3,4 |
| Soporte Standard (100 $) | 92,4 |
| Dominio .es (en un registrador externo) | 1,0 |
| **Total** | **865** |

**Suplemento de la semana electoral:** las VM a D4as_v5 (30,9 €) y una segunda TU de Event Hubs (4,6 €).

**Application Gateway WAF_v2.** Añade unos 150 €/mes y es lo equivalente al AWS WAF.

**Precio de Event Hubs por confirmar.** La API lista el medidor "Standard Kafka Endpoint" (0,082 €/h) aparte de la TU.
Hay que verificar en la calculadora si se cobra además de ella. Si no, el Kafka de Azure baja a unos 20 €/mes.
Premium (889 €/mes por PU) es innecesario para este volumen.

**HDInsight Kafka no es una opción.** Sus versiones de Kafka se retiraron en 2025.

### Reposo y mínima

| Concepto | AWS (USD/mes) | Azure (EUR/mes) |
|---|---|---|
| VM 8 GB de pago por uso | t4g.large 53,7 | B2ms 60,9 |
| VM 8 GB reservada 1 año | t4g.large RI 33,9 | D2as_v5 RI 41,5 |
| Disco | gp3 40 GB 3,5 | E10 8,8 |
| Copias | snapshots 3,0 | Azure Backup 10,1 |
| IP pública | 3,65 | 3,4 |
| Fotos, DNS y dominio | 1,9 | 1,9 |
| Monitorización básica | 2,0 | 0,5 |

La mínima electoral usa una VM de 16 GB (m7g.xlarge, unos 123 €; D4as_v5, unos 134 €) con discos, copias,
monitorización y soporte. En AWS se puede poner CloudFront con el plan Pro de tarifa fija (15 $/mes, incluye WAF y
certificado) delante.

## Otros costes y avisos para el cliente

- **Dominio nuevo:** un .es cuesta de 10 a 15 €/año en registradores españoles (DonDominio y otros) o 10 $/año en
  Route 53. Un .com cuesta 16 $/año en Route 53 o 12 $/año en App Service Domains. Azure no vende .es.
  - Dos subdominios, por ejemplo `app.` (web, API, APK) y `coordinacion.` (panel).
  - Al cambiar de dominio hay que reconstruir el APK (`URL_PUBLICA`) y ajustar `CORS_ORIGENES_EXTRA`.
- **TLS:** gratis en ambas nubes con certificados gestionados (ACM, App Service/Front Door) o Let's Encrypt.
- **Cloudflare (alternativa barata al WAF):** el plan gratis de Cloudflare puede seguir delante con el dominio nuevo.
  Da DNS, TLS, protección DDoS y reglas básicas sin coste, en ambas nubes.
- **Google Play (opcional):** 25 $ una vez, si se quiere publicar la app en vez de distribuir el APK.

### Cambios en el código antes de pasar a dos instancias

- **Fotos de actas.** Hoy se guardan en disco (`ACTAS_DIR`). Con dos VM tienen que ir a S3 / Blob, porque si no
  cada instancia vería solo las suyas. Es un cambio acotado en el servicio de actas, y el almacenamiento queda
  replicado y con versionado, sin volumen que respaldar aparte. La alternativa es un disco compartido (EFS / Azure
  Files), que es más caro y más lento.
- **Kafka con SASL/SSL.** Está pendiente de probar (`KAFKA_SECURITY_PROTOCOL`, `KAFKA_SASL_MECHANISM`,
  `KAFKA_SASL_JAAS`) y lo exigen MSK (IAM o SCRAM) y Event Hubs.
- **Límite de Event Hubs Standard:** admite 10 event hubs (topics) por namespace. Hay que contar los topics de
  reintento que crea Spring y confirmarlo.
- **Panel en cada instancia.** Cada instancia recalcula el panel en segundo plano, y el SSE funciona tras ALB o
  Application Gateway sin afinidad. Hay que subir el tiempo de espera inactivo del balanceador (ALB 60 s por
  defecto) o mandar un latido SSE más frecuente.

### Operación

- **Infraestructura como código (Terraform o Bicep/CloudFormation):** imprescindible. Levanta el entorno en unos 30
  a 45 minutos, restaura la copia y lo borra al terminar conservando solo copias y fotos.
- **Simulacro completo** (`simular.py`) en el entorno de la nube una o dos semanas antes, y vaciado de `envio_voto`,
  `envio` y `envio_estado` después.
- **Alarmas:** 5xx del balanceador, retraso del consumidor de `envios.entrada`, CPU y conexiones de la base y espacio
  en disco.
- **Después de la elección:** exportar la base y las fotos y pasarlas a almacenamiento frío (S3 Glacier Instant
  Retrieval 0,005 $/GB; Blob Cool 0,009 €/GB), y apagar.

## Recomendación

**Alta disponibilidad solo en las ventanas, con infraestructura como código.** Cuesta unos **490 €/año con IVA**
con cinco días de pruebas y cinco de elecciones, en cualquiera de las dos nubes. Cada día extra suma unos 35 a 41 €.

- **AWS (eu-south-2, España):** unos 486 €/año. MSK es el mismo Kafka que ya usa el código, y el soporte 24x7 es
  barato (29 $).
- **Azure (Spain Central, Madrid):** unos 497 €/año. Event Hubs habla el protocolo Kafka pero no es Kafka: hay que
  probar los topics de reintento y SASL antes.

Recomiendo **AWS** por compatibilidad con el Kafka actual y menos riesgo, a igualdad de precio.

**Si el presupuesto es muy justo,** la mínima (una VM con el compose de hoy) cuesta unos 90 a 120 €/año con IVA. Se
apoya en la cola local del móvil para aguantar una caída, sin redundancia.

El trabajo previo que hace falta en ambos casos es la infraestructura como código y una prueba de levantar, restaurar
y apagar el entorno completo.
