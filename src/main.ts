import { bootstrapApplication } from '@angular/platform-browser';
import { provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideHttpClient } from '@angular/common/http';
import { UI_ICON_BASE_URL } from 'uniflow-ui';
import { AppComponent } from './app/app.component';

bootstrapApplication(AppComponent, {
  providers: [provideBrowserGlobalErrorListeners(), provideAnimationsAsync(), provideHttpClient(), { provide: UI_ICON_BASE_URL, useValue: new URL('assets/uniflow-ui/icons', document.baseURI).href }],
}).catch(console.error);
