# Imagen del servidor: compilación con Maven y ejecución con un JRE ligero.
FROM maven:3.9-eclipse-temurin-21 AS compilacion
WORKDIR /app
# Primero solo el pom, para aprovechar la caché de dependencias.
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B -DskipTests package && cp target/*.jar /app/servidor.jar

FROM eclipse-temurin:21-jre
# wget para el healthcheck de compose (la imagen JRE no trae curl).
RUN apt-get update && apt-get install -y --no-install-recommends wget && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 10001 --no-create-home servidor \
    && mkdir -p /datos/actas && chown servidor /datos/actas
WORKDIR /app
COPY --from=compilacion /app/servidor.jar servidor.jar
USER servidor
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/servidor.jar"]
