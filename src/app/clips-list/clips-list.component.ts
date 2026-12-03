import { Component, OnInit } from '@angular/core';
import { ClipService } from '../services/clip.service';
import { panoramaSource } from '../clip/panorama-settings';

@Component({
  selector: 'app-clips-list',
  templateUrl: './clips-list.component.html',
  styleUrls: ['./clips-list.component.css']
})
export class ClipsListComponent implements OnInit {
  readonly imageSource = panoramaSource;
  loadError = false;

  constructor(public imageService: ClipService) {}

  async ngOnInit(): Promise<void> {
    this.loadError = false;
    try {
      await this.imageService.getClips();
    } catch {
      this.loadError = true;
    }
  }
}
