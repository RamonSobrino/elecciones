# Costes de ejecutar el sistema en la nube (AWS y Azure)

Estimación a 4 de diciembre de 2026 para sacar el sistema del servidor de casa y darlo a un cliente con dominio propio.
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

## Opciones

- **Mínima.** Lo mismo que hoy en casa, el mismo `docker compose` en **una sola VM** con TLS (Caddy/Let's Encrypt o
  CDN) y copias diarias. Si la VM cae, se recrea desde la copia en 15 a 30 minutos, y los móviles guardan los envíos
  en su cola local y los reenvían. Es barata, pero tiene un punto único de fallo la noche electoral.
- **Recomendada.** **Fuera de campaña**, una VM pequeña (o apagada) para formación y demos. **Un mes antes de las
  elecciones** se levanta el entorno con alta disponibilidad, se hacen los simulacros y se amplía la semana
  electoral. Después se apaga y se conservan copias y fotos.
- **Alta disponibilidad todo el año.** Solo tiene sentido con varias elecciones al año o un SLA contratado. Se da
  como referencia.

### Arquitectura recomendada (mes electoral)

| Función | AWS | Azure |
|---|---|---|
| Entrada HTTPS | ALB + AWS WAF, certificado ACM gratis | Application Gateway Standard_v2, certificado gestionado |
| API, consumidores, web y panel | 2 x EC2 m7g.large (2 vCPU, 8 GB) en 2 zonas | 2 x VM D2as_v5 (2 vCPU, 8 GB) en 2 zonas |
| PostgreSQL | RDS db.m7g.large Multi-AZ, 50 GB gp3 | Flexible Server D2ds_v5 con HA entre zonas, 64 GB |
| Kafka | Amazon MSK, 3 brokers kafka.t3.small | Event Hubs Standard con endpoint Kafka (1 TU) |
| Fotos de actas y APK | S3 con versionado | Blob Storage ZRS con soft delete |
| Copias | Copias automáticas de RDS (PITR 7 días) + AWS Backup de EBS | Copias de PostgreSQL incluidas + Azure Backup de las VM |
| DNS | Route 53 + health checks | Azure DNS |
| Monitorización | CloudWatch (logs, métricas, alarmas) | Azure Monitor / Log Analytics |
| Soporte 24x7 | Business Support+ (29 $/mes) | Standard (100 $/mes); Developer (29 $) solo en horario laboral |

**Semana electoral.** Las VM de aplicación suben a 4 vCPU / 16 GB. En AWS, además, MSK pasa a kafka.m7g.large,
porque los t3 tienen créditos de CPU y AWS no los recomienda para producción. Hay que respetar la regla de
`docs/rendimiento.md`: 2 instancias x `KAFKA_CONCURRENCIA=3` <= 6 particiones. Los cambios se hacen **antes** de la
noche electoral, nunca durante.

## Resultado (euros al mes)

| Escenario | AWS sin IVA | AWS con IVA | Azure sin IVA | Azure con IVA |
|---|---|---|---|---|
| Apagado entre elecciones (solo discos, copias, fotos, DNS y dominio) | 11 | 13 | 24 | 29 |
| Reposo: 1 VM de 8 GB encendida, pago por uso | 63 | 76 | 85 | 103 |
| Reposo: 1 VM de 8 GB reservada 1 año | 44 | 54 | 66 | 80 |
| Mínima electoral: 1 VM de 16 GB, todo en compose, mes completo | 187 | 226 | 206 | 249 |
| **Recomendada: alta disponibilidad, mes completo** | **600** | **726** | **865** | **1.046** |
| Suplemento de la semana electoral (escalado) | 111 | 134 | 35 | 43 |

### Total por año con una elección

| Plan | AWS sin IVA | AWS con IVA | Azure sin IVA | Azure con IVA |
|---|---|---|---|---|
| Mínimo: 11 meses apagado + 1 mes en 1 VM | 309 | 374 | 471 | 570 |
| **Recomendado: 11 meses en reposo (reservado) + 1 mes de alta disponibilidad + semana escalada** | **1.197** | **1.449** | **1.627** | **1.969** |
| Alta disponibilidad los 12 meses | 7.197 | 8.708 | 10.375 | 12.553 |

Fuera de la nube, el dominio cuesta de 10 a 16 €/año y ya va incluido en las cifras de arriba.

**AWS sale más barato** en la opción con alta disponibilidad por dos motivos:

- El balanceador de AWS cuesta unos 28 €/mes, frente a unos 178 € del Application Gateway de Azure.
- Azure exige el soporte Standard para tener atención 24x7.

En Azure se puede bajar a unos 700 €/mes cambiando el Application Gateway por un Load Balancer Standard (17 €) y TLS
en las propias VM con Caddy. Se pierde la terminación TLS gestionada.

## Desglose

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

- **Infraestructura como código (Terraform o Bicep/CloudFormation):** el entorno con alta disponibilidad se levanta y
  se apaga en minutos, que es lo que hace barata la opción recomendada.
- **Simulacro completo** (`simular.py`) en el entorno de la nube una o dos semanas antes, y vaciado de `envio_voto`,
  `envio` y `envio_estado` después.
- **Alarmas:** 5xx del balanceador, retraso del consumidor de `envios.entrada`, CPU y conexiones de la base y espacio
  en disco.
- **Después de la elección:** exportar la base y las fotos y pasarlas a almacenamiento frío (S3 Glacier Instant
  Retrieval 0,005 $/GB; Blob Cool 0,009 €/GB), y apagar.

## Recomendación

**AWS en eu-south-2 (España), con la opción recomendada.** Cuesta unos **1.450 €/año con IVA**:

- Unos 54 €/mes de reposo.
- Unos 730 € el mes de las elecciones.
- Unos 135 € más la semana electoral.

Es la más barata con alta disponibilidad real. Todo está en una región española, y MSK es Kafka nativo, que es lo
que el código ya usa. Azure es viable por unos 2.000 €/año con IVA, o unos 1.800 € quitando el Application Gateway.

**Si el presupuesto es muy justo,** la opción mínima cuesta unos 375 €/año con IVA en AWS. Se apoya en la cola local
del móvil para aguantar una caída, sin redundancia.
