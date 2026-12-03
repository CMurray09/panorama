import { RouterTestingModule } from '@angular/router/testing';
import { ClipsListComponent } from 'src/app/clips-list/clips-list.component';
import { ClipService } from 'src/app/services/clip.service';
import { of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ImageViewerComponent } from './image-viewer.component';

describe('ImageViewerComponent', () => {
  let component: ImageViewerComponent;
  let fixture: ComponentFixture<ImageViewerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ ImageViewerComponent, ClipsListComponent ],
      imports: [RouterTestingModule],
      providers: [
        { provide: ClipService, useValue: { pageClips: [], getClips: () => Promise.resolve(), getUserClips: () => of([]) } }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ImageViewerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
