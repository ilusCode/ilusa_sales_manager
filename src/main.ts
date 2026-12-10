import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { vaciarDatosDePrueba } from './app/vaciar';

vaciarDatosDePrueba();
bootstrapApplication(App, appConfig).catch((err) => console.error(err));
