import { Component, NgZone, OnDestroy } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { AngularFireStorage, AngularFireStorageReference } from '@angular/fire/compat/storage';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { Router } from '@angular/router';
import { NgxFileDropEntry } from 'ngx-file-drop';
import { firstValueFrom } from 'rxjs';
import firebase from 'firebase/compat/app';
import { ClipService } from '../../services/clip.service';

@Component({
  selector: 'app-upload',
  templateUrl: './upload.component.html',
  styleUrls: ['./upload.component.css']
})
export class UploadComponent implements OnDestroy {
  files: File[] = [];
  showAlert = false;
  alertColour = 'red';
  alertMsg = '';
  inSubmission = false;
  percentage = 0;
  showPercentage = false;
  private selection = 0;
  private destroyed = false;

  title = new FormControl('', { nonNullable: true, validators: [
    Validators.required, Validators.minLength(3), Validators.maxLength(50)
  ] });
  author = new FormControl('', { nonNullable: true, validators: [
    Validators.minLength(3), Validators.maxLength(50)
  ] });
  mediaForm = new FormGroup({ title: this.title, author: this.author });

  constructor(
    private storage: AngularFireStorage,
    private auth: AngularFireAuth,
    private imageService: ClipService,
    private router: Router,
    private zone: NgZone
  ) {}

  ngOnDestroy(): void {
    this.destroyed = true;
    this.selection++;
  }

  dropped(entries: NgxFileDropEntry[]): void {
    if (this.inSubmission || !entries.length) return;
    const selection = ++this.selection;
    this.files = [];
    this.showAlert = false;

    const entry = entries[0].fileEntry;
    if (entries.length !== 1 || !entry.isFile) {
      this.showError('Select one image file.');
      return;
    }

    (entry as FileSystemFileEntry).file(file => this.zone.run(() => {
      if (selection !== this.selection) return;
      if (!file.type.startsWith('image/')) {
        this.showError('The selected file is not an image.');
        return;
      }
      this.files = [file];
    }), () => this.zone.run(() => {
      if (selection === this.selection) this.showError('Could not read the selected file.');
    }));
  }

  async uploadFile(): Promise<void> {
    const [file] = this.files;
    if (!file || this.inSubmission || this.mediaForm.invalid) return;
    const title = this.title.value.trim();
    const author = this.author.value.trim();
    if (title.length < 3) {
      this.showError('Enter an image title with at least three characters.');
      return;
    }

    this.mediaForm.disable();
    this.inSubmission = this.showAlert = this.showPercentage = true;
    this.alertColour = 'blue';
    this.alertMsg = 'Please wait! Your image is being uploaded.';
    this.percentage = 0;

    let uploaded = false;
    let published = false;
    let ref: AngularFireStorageReference | undefined;
    try {
      const user = await firstValueFrom(this.auth.user);
      if (!user) {
        this.showError('Sign in to upload an image.');
        return;
      }

      const extension = file.name.match(/\.[a-z\d]+$/i)?.[0] ?? '';
      const fileName = crypto.randomUUID() + extension;
      const path = `images/${fileName}`;
      ref = this.storage.ref(path);
      const upload = this.storage.upload(path, file);
      const progress = upload.percentageChanges().subscribe({
        next: value => this.percentage = (value ?? 0) / 100,
        error: () => {}
      });
      try {
        await upload;
        uploaded = true;
      } finally {
        progress.unsubscribe();
      }

      const url = await firstValueFrom(ref.getDownloadURL());
      const clip = await this.imageService.createImage({
        uid: user.uid,
        displayName: user.displayName ?? '',
        title, author, fileName, url,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
      });
      published = true;
      if (!this.destroyed && !(await this.router.navigate(['pannellum', clip.id]))) {
        this.showError('Your image was uploaded, but the setup page could not open.');
      }
    } catch (error) {
      if (ref && uploaded && !published) {
        await firstValueFrom(ref.delete()).catch(cleanupError => console.error(cleanupError));
      }
      console.error(error);
      this.showError(published ? 'Your image was uploaded, but the setup page could not open.' :
        'Upload failed. Please try again.');
    } finally {
      this.mediaForm.enable();
      this.inSubmission = this.showPercentage = false;
    }
  }

  private showError(message: string): void {
    this.showAlert = true;
    this.alertColour = 'red';
    this.alertMsg = message;
  }
}
