import { Component, OnDestroy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import Image from '../models/clip.model';
import { legacyPanorama, panoramaSource, PanoramaSettings } from './panorama-settings';

@Component({
  selector: 'app-clip',
  templateUrl: './clip.component.html',
  styleUrls: ['./clip.component.css']
})
export class ClipComponent implements OnDestroy {
  source = '';
  settings?: PanoramaSettings;
  private routeData: Subscription;

  constructor(route: ActivatedRoute) {
    this.routeData = route.data.subscribe(data => {
      const image = data['clip'] as Image | null;
      const legacy = legacyPanorama(image?.pannellum);
      this.source = legacy.source ?? panoramaSource(image?.url);
      this.settings = image?.panorama ?? legacy.settings;
    });
  }

  ngOnDestroy(): void {
    this.routeData.unsubscribe();
  }
}
