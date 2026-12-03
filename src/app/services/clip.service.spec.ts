import { AngularFireAuth } from '@angular/fire/compat/auth';
import { AngularFireStorage } from '@angular/fire/compat/storage';
import { of, throwError } from 'rxjs';
import Image from '../models/clip.model';
import { RouterTestingModule } from '@angular/router/testing';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { TestBed } from '@angular/core/testing';

import { ClipService } from './clip.service';

describe('ClipService', () => {
  let service: ClipService;
  let get: jasmine.Spy;
  let deleteObject: jasmine.Spy;
  let deleteDocument: jasmine.Spy;
  let refFromURL: jasmine.Spy;

  beforeEach(() => {
    get = jasmine.createSpy('get');
    deleteObject = jasmine.createSpy('delete object').and.returnValue(of(undefined));
    deleteDocument = jasmine.createSpy('delete document').and.resolveTo();
    refFromURL = jasmine.createSpy('refFromURL').and.returnValue({ delete: deleteObject });
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      providers: [
        { provide: AngularFireAuth, useValue: { user: of(null) } },
        { provide: AngularFireStorage, useValue: { refFromURL } },
        { provide: AngularFirestore, useValue: { collection: () => ({
          ref: { orderBy: () => ({ get }) },
          doc: () => ({ delete: deleteDocument })
        }) } }
      ]
    });
    service = TestBed.inject(ClipService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('can reload the gallery after a failed request', async () => {
    get.and.rejectWith(new Error('Firestore unavailable'));
    await expectAsync(service.getClips()).toBeRejected();
    expect(service.pendingReq).toBeFalse();

    get.and.resolveTo({ docs: [{ id: 'clip-id', data: () => ({ title: 'Panorama' }) }] });
    await service.getClips();

    expect(service.pageClips.length).toBe(1);
    expect(service.pageClips[0].docID).toBe('clip-id');
  });

  it('deletes the Storage object using the saved URL, including legacy array values', async () => {
    const source = 'https://example.test/legacy.jpg';
    const clip = { docID: 'clip-id', url: [source] } as Image;
    await service.deleteClip(clip);

    expect(refFromURL).toHaveBeenCalledOnceWith(source);
    expect(deleteObject).toHaveBeenCalledBefore(deleteDocument);
  });

  it('still deletes the record when its Storage object was already removed', async () => {
    deleteObject.and.returnValue(throwError(() => ({ code: 'storage/object-not-found' })));
    await service.deleteClip({ docID: 'clip-id', url: 'https://example.test/photo.jpg' } as Image);
    expect(deleteDocument).toHaveBeenCalledTimes(1);
  });

  it('keeps the record when deleting its Storage object fails', async () => {
    const failure = new Error('Storage unavailable');
    deleteObject.and.returnValue(throwError(() => failure));
    await expectAsync(service.deleteClip({ docID: 'clip-id', url: 'https://example.test/photo.jpg' } as Image))
      .toBeRejectedWith(failure);
    expect(deleteDocument).not.toHaveBeenCalled();
  });
});