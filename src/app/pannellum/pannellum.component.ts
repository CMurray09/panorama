import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { legacyPanorama, panoramaSource, PanoramaSettings } from '../clip/panorama-settings';
import { ClipService } from '../services/clip.service';

@Component({
  selector: 'app-pannellum',
  templateUrl: './pannellum.component.html',
  styleUrls: ['./pannellum.component.css']
})
export class PannellumComponent implements OnInit {
  source = '';
  settings?: PanoramaSettings;
  horizontal: number | null = null;
  vertical: number | null = null;
  errorMessage = '';
  inSubmission = false;
  private docID = '';

  constructor(private route: ActivatedRoute, private clips: ClipService, private router: Router) {}

  ngOnInit(): void {
    this.docID = this.route.snapshot.paramMap.get('id') ?? '';
    if (!this.docID) return;

    this.clips.getUploadedImage(this.docID).subscribe({
      next: snapshot => {
        const clip = snapshot.data();
        const legacy = legacyPanorama(clip?.pannellum);
        this.source = legacy.source ?? panoramaSource(clip?.url);
        this.settings = clip?.panorama ?? legacy.settings;
        this.horizontal = this.settings?.haov ?? null;
        this.vertical = this.settings?.vaov ?? null;
        if (!this.source) this.errorMessage = 'No panorama image is available.';
      },
      error: () => this.errorMessage = 'Could not load the uploaded image.'
    });
  }

  preview(): void {
    const { haov, vaov, ...orientation } = this.settings ?? {};
    this.settings = {
      ...orientation,
      ...(this.horizontal === null ? {} : { haov: this.horizontal }),
      ...(this.horizontal === null && this.vertical !== null ? { vaov: this.vertical } : {})
    };
  }

  async save(): Promise<void> {
    if (!this.source || this.inSubmission) return;
    this.inSubmission = true;
    this.errorMessage = '';
    this.preview();
    try {
      await this.clips.updatePanorama(this.docID, this.settings ?? {});
      await this.router.navigate(['image', this.docID]);
    } catch {
      this.errorMessage = 'Could not save panorama settings. Please try again.';
    } finally {
      this.inSubmission = false;
    }
  }
}
