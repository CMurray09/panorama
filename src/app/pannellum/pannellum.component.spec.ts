import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of } from 'rxjs';
import { ClipService } from '../services/clip.service';
import { PannellumComponent } from './pannellum.component';

describe('Panorama setup', () => {
  let component: PannellumComponent;
  let updatePanorama: jasmine.Spy;
  let navigate: jasmine.Spy;

  beforeEach(() => {
    const route = { snapshot: { paramMap: convertToParamMap({ id: 'clip-id' }) } } as ActivatedRoute;
    updatePanorama = jasmine.createSpy('updatePanorama').and.resolveTo();
    navigate = jasmine.createSpy('navigate').and.resolveTo(true);
    const clips = {
      getUploadedImage: () => of({ data: () => ({ url: ['https://example.test/photo.jpg'], panorama: { vaov: 60, yaw: 10 } }) }),
      updatePanorama
    } as unknown as ClipService;
    component = new PannellumComponent(route, clips, { navigate } as unknown as Router);
    component.ngOnInit();
  });

  it('loads the original photo and its saved angle', () => {
    expect(component.source).toBe('https://example.test/photo.jpg');
    expect(component.horizontal).toBeNull();
    expect(component.vertical).toBe(60);
  });

  it('uses horizontal coverage when entered and keeps the saved orientation', async () => {
    component.horizontal = 140;
    await component.save();

    expect(updatePanorama).toHaveBeenCalledOnceWith('clip-id', { haov: 140, yaw: 10 });
    expect(navigate).toHaveBeenCalledOnceWith(['image', 'clip-id']);
  });

  it('shows a save failure without leaving the setup page', async () => {
    updatePanorama.and.rejectWith(new Error('Firestore unavailable'));
    await component.save();

    expect(navigate).not.toHaveBeenCalled();
    expect(component.errorMessage).toContain('Could not save');
    expect(component.inSubmission).toBeFalse();
  });
});
