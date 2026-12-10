import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { clearTestData } from './app/clear-test-data';

clearTestData();
bootstrapApplication(App, appConfig).catch((err) => console.error(err));
