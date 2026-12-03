import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import Image from '../models/clip.model';
import { ClipService } from '../services/clip.service';
import { ClipsListComponent } from './clips-list.component';

describe('ClipsListComponent', () => {
  let fixture: ComponentFixture<ClipsListComponent>;
  let clips: jasmine.SpyObj<ClipService>;

  beforeEach(async () => {
    clips = jasmine.createSpyObj<ClipService>('ClipService', ['getClips']);
    clips.getClips.and.resolveTo();

    await TestBed.configureTestingModule({
      declarations: [ClipsListComponent],
      imports: [RouterTestingModule],
      providers: [{ provide: ClipService, useValue: clips }]
    }).compileComponents();

    clips.pageClips = [];
    fixture = TestBed.createComponent(ClipsListComponent);
  });

  it('loads panoramas and links legacy image records to the viewer', async () => {
    const source = 'data:image/png;base64,';
    clips.pageClips = [{ docID: 'legacy', url: [source], title: 'Mountains' } as Image];

    fixture.detectChanges();
    await fixture.whenStable();

    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a');
    const image = link.querySelector('img')!;
    expect(clips.getClips).toHaveBeenCalledTimes(1);
    expect(link.getAttribute('href')).toBe('/image/legacy');
    expect(image.getAttribute('src')).toBe(source);
    expect(image.alt).toBe('Mountains');
  });

  it('shows a retry after a failed load and clears it after recovery', async () => {
    clips.getClips.and.rejectWith(new Error('Firestore unavailable'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const alert: HTMLElement = fixture.nativeElement.querySelector('[role="alert"]');
    expect(alert.textContent).toContain('Could not load panoramas.');

    clips.getClips.and.resolveTo();
    alert.querySelector('button')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(clips.getClips).toHaveBeenCalledTimes(2);
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeNull();
  });
});
