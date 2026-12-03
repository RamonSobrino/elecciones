# Panel de coordinación para el entorno de prueba: compila Angular y lo sirve con nginx.
FROM node:22 AS compilacion
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build:prueba

FROM nginx:1.28-alpine
COPY despliegue/nginx.conf /etc/nginx/conf.d/default.conf
# Con "outputPath.browser" vacío, Angular deja los ficheros directamente en dist/dashboard.
COPY --from=compilacion /app/dist/dashboard /usr/share/nginx/html
EXPOSE 80
