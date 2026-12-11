# Instalación y operación

## Requisitos

- **Node.js 26** o más reciente. El proyecto usa `npm@11`.
- **MongoDB**, en esta computadora o en un servidor al que se llegue por la red.
- Un navegador actual: Chrome, Edge, Safari o Firefox.
- Opcional: un **lector de código de barras USB** que funcione como teclado y termine con Enter.
- Opcional: hojas de etiquetas adhesivas tamaño carta de 30 por hoja, como las Avery 5160.

## Instalar paso a paso

1. Descarga el proyecto:

   ```bash
   git clone https://github.com/ilusCode/ilusa_sales_manager.git
   cd ilusa_sales_manager
   ```

2. Instala las dependencias:

   ```bash
   npm install
   ```

3. Crea el archivo `config.env` en la carpeta del proyecto. **No se sube a Git**, porque lleva la
   contraseña:

   ```ini
   MONGODB_URI=mongodb://usuario:contraseña@servidor:27017/ilusia
   # Opcional: otra carpeta para los respaldos, como iCloud o un disco externo.
   BACKUP_FOLDER="/ruta/de/la/carpeta"
   ```

4. Inicia la aplicación:

   ```bash
   npm start
   ```

5. Abre <http://localhost:4200/>.

> `npm start` inicia el servicio y las pantallas. Con `ng serve` solo se inician las pantallas, y la
> aplicación muestra «Sin conexión con la base de datos».

## Qué pasa al iniciar

```mermaid
flowchart TD
  A(["npm start"]) --> B{"¿config.env tiene<br/>MONGODB_URI?"}
  B -- No --> X(["Se detiene:<br/>«Falta MONGODB_URI…»"])
  B -- Sí --> C["Servicio en 127.0.0.1:4300"]
  C --> D["Conecta con MongoDB<br/>y limpia imágenes sin usar"]
  C --> E["Respaldos cada 10 minutos"]
  C --> F["ng serve en localhost:4200"]
  F --> G(["Abrir el navegador"])
  G --> H{"¿Responde<br/>la base de datos?"}
  H -- No --> I["«Sin conexión con la base de datos»<br/>y botón Reintentar"]
  H -- Sí --> J["Carga los datos, migra lo del navegador<br/>y cierra los cortes pendientes"]
```

## Comandos

| Comando | Para qué |
|---|---|
| `npm start` | Inicia todo: servicio, respaldos y pantallas. |
| `npm test -- --watch=false` | Pruebas de la aplicación (Vitest). |
| `npm run test:server` | Pruebas del servicio (`node --test`). No usan la base real. |
| `npm run build` | Compila la aplicación en `dist/`. |
| `npx prettier --write src` | Da formato al código. |

## Respaldos

- **Dónde:** `backups/auto`, o la carpeta de `BACKUP_FOLDER`. Conviene que esté en la nube o en
  otro disco.
- **Cuándo:** cada 10 minutos mientras `npm start` esté encendido, si hubo cambios.
- **Cuántos:** los 20 más recientes, uno por día de los últimos 30 días y uno por mes del último año.
- **Restaurar:** en el módulo **Respaldos**, el botón de restaurar del que se quiera. Se pide
  confirmación.
- **Permisos:** los archivos solo los puede leer el usuario de la computadora.

## Problemas comunes

| Síntoma | Qué revisar |
|---|---|
| «Sin conexión con la base de datos» | Que MongoDB esté encendido y que la aplicación se haya iniciado con `npm start`. Luego, «Reintentar». |
| «Falta MONGODB_URI en el archivo config.env» | Crea `config.env` como en el paso 3. |
| «No se pudo hacer el respaldo» en la consola | La conexión con MongoDB se cortó. Se reintenta en el siguiente ciclo. |
| El lector no agrega productos | Que el lector termine con Enter y que no haya un campo de texto seleccionado (o usa el buscador). |
| Las etiquetas salen corridas | Al imprimir el PDF, elige **tamaño real (100 %)**, sin ajustar a la página. |
| «Los datos cambiaron» al guardar | Otra pestaña guardó antes. La aplicación lo reintenta sola. Si persiste, recarga la página. |

## Publicar una versión

1. Sube `version` en `package.json` y anota los cambios en [CHANGELOG.md](../CHANGELOG.md).
2. Revisa que pasen `npm test -- --watch=false`, `npm run test:server` y `npm run build`.
3. Lleva `develop` a `main`, crea la etiqueta `vX.Y.Z` y publica la versión en GitHub.

## Alcance actual

- Pensada para **computadora**; la versión para teléfono será una app aparte.
- Para **una sola computadora**: el servicio solo atiende a `localhost`. Para usarla desde otros
  equipos habrá que publicarla en un servidor con acceso protegido.
- Sin usuarios ni contraseñas dentro de la aplicación. Quien abre la página puede hacer todo.
