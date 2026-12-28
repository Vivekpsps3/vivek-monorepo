import { bootstrapApplication } from '@angular/platform-browser';
import { GalleryComponent } from './app/gallery.component';
import { galleryConfig } from './app/gallery.config';

bootstrapApplication(GalleryComponent, galleryConfig).catch(error => console.error(error));
