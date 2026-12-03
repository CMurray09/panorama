import { NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { AngularFireStorage } from '@angular/fire/compat/storage';
import { NgxFileDropEntry } from 'ngx-file-drop';
import { of, Subject } from 'rxjs';
import 'firebase/compat/firestore';
import { ClipService } from '../../services/clip.service';
import { UploadComponent } from './upload.component';

describe('UploadComponent', () => {
  let component: UploadComponent;
  let upload: jasmine.Spy;
  let deleteObject: jasmine.Spy;
  let createImage: jasmine.Spy;
  let navigate: jasmine.Spy;
  let progress: Subject<number>;
  const url = 'https://example.test/panorama.png';
  const image = new File(['image'], 'panorama.png', { type: 'image/png' });

  function fileEntry(readFile: FileSystemFileEntry['file']): NgxFileDropEntry {
    return new NgxFileDropEntry('panorama.png', { isFile: true, file: readFile } as FileSystemFileEntry);
  }

  beforeEach(() => {
    progress = new Subject<number>();
    upload = jasmine.createSpy('upload');
    deleteObject = jasmine.createSpy('delete').and.returnValue(of(undefined));
    createImage = jasmine.createSpy('createImage').and.resolveTo({ id: 'new-clip' });
    navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    const storage = {
      upload,
      ref: () => ({ getDownloadURL: () => of(url), delete: deleteObject })
    } as unknown as AngularFireStorage;
    const auth = { user: of({ uid: 'user-id', displayName: 'Alex' }) } as unknown as AngularFireAuth;

    component = new UploadComponent(storage, auth, { createImage } as unknown as ClipService,
      { navigate } as unknown as Router, new NgZone({ enableLongStackTrace: false }));
  });

  it('keeps the latest file when an earlier file callback completes late', () => {
    let completeFirst!: FileCallback;
    component.dropped([fileEntry(callback => completeFirst = callback)]);
    component.dropped([fileEntry(callback => callback(image))]);
    completeFirst(new File(['old'], 'old.png', { type: 'image/png' }));

    expect(component.files).toEqual([image]);
  });

  it('rejects a non-image file', () => {
    const text = new File(['text'], 'notes.txt', { type: 'text/plain' });
    component.dropped([fileEntry(callback => callback(text))]);

    expect(component.files).toEqual([]);
    expect(component.alertMsg).toContain('not an image');
  });

  it('tracks progress, stores the actual filename and opens panorama setup', async () => {
    let completeUpload!: () => void;
    const task = new Promise<void>(resolve => completeUpload = resolve);
    upload.and.returnValue(Object.assign(task, { percentageChanges: () => progress }));
    component.files = [image];
    component.mediaForm.setValue({ title: '  Mountain view  ', author: '  Alex  ' });

    const submission = component.uploadFile();
    await Promise.resolve();
    progress.next(42);
    expect(component.percentage).toBeCloseTo(0.42);
    expect(component.mediaForm.disabled).toBeTrue();
    expect(createImage).not.toHaveBeenCalled();

    completeUpload();
    await submission;

    const path: string = upload.calls.mostRecent().args[0];
    expect(path).toMatch(/^images\/[^/]+\.png$/);
    expect(upload).toHaveBeenCalledWith(path, image);
    expect(createImage).toHaveBeenCalledWith(jasmine.objectContaining({
      uid: 'user-id', title: 'Mountain view', author: 'Alex', url, fileName: path.slice('images/'.length)
    }));
    expect(navigate).toHaveBeenCalledWith(['pannellum', 'new-clip']);
    expect(component.inSubmission).toBeFalse();
    expect(progress.observed).toBeFalse();
  });

  it('cleans up the uploaded file and enables retry if saving the clip fails', async () => {
    upload.and.returnValue(Object.assign(Promise.resolve(), { percentageChanges: () => progress }));
    createImage.and.rejectWith(new Error('Firestore unavailable'));
    spyOn(console, 'error');
    component.files = [image];
    component.title.setValue('Mountain view');

    await component.uploadFile();

    expect(deleteObject).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    expect(component.mediaForm.enabled).toBeTrue();
    expect(component.inSubmission).toBeFalse();
    expect(component.alertMsg).toContain('Upload failed');
  });
});
