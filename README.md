# IlusiaSalesManager

This project was generated using [Angular CLI](https://github.com/angular/angular-cli) version 22.3.1.

## Cómo iniciarla

1. Enciende MongoDB.
2. Crea el archivo `mongodb.env` con la conexión (no se sube a Git): `MONGODB_URI=mongodb://...`
3. Ejecuta `npm install` la primera vez y luego `npm start`.
4. Abre `http://localhost:4200/`.

`npm start` inicia también el servicio de la carpeta `server`, que guarda los datos en MongoDB.
Con `ng serve` no se inicia ese servicio y la aplicación no encuentra la base de datos.

## Respaldos

Mientras la aplicación está iniciada, se respaldan todos los datos cada 10 minutos si hubo cambios.
Se guardan en `backups/auto` y se restauran desde el módulo «Respaldos». Para usar otra carpeta,
por ejemplo en iCloud o en un disco externo, agrega `BACKUP_FOLDER="/ruta/de/la/carpeta"` a
`mongodb.env`.

Las pruebas del servicio se ejecutan con `npm run test:server`.

## Code scaffolding

Angular CLI includes powerful code scaffolding tools. To generate a new component, run:

```bash
ng generate component component-name
```

For a complete list of available schematics (such as `components`, `directives`, or `pipes`), run:

```bash
ng generate --help
```

## Building

To build the project run:

```bash
ng build
```

This will compile your project and store the build artifacts in the `dist/` directory. By default, the production build optimizes your application for performance and speed.

## Running unit tests

To execute unit tests with the [Vitest](https://vitest.dev/) test runner, use the following command:

```bash
ng test
```

## Running end-to-end tests

For end-to-end (e2e) testing, run:

```bash
ng e2e
```

Angular CLI does not come with an end-to-end testing framework by default. You can choose one that suits your needs.

## Additional Resources

For more information on using the Angular CLI, including detailed command references, visit the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.
