import { MediaModule } from 'src/app/media/media.module';
import { ToastrService } from 'ngx-toastr';
import { ClipService } from 'src/app/services/clip.service';
import { of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { EditComponent } from './edit.component';

describe('EditComponent', () => {
  let component: EditComponent;
  let fixture: ComponentFixture<EditComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MediaModule],
      providers: [
        { provide: ToastrService, useValue: {} },
        { provide: ClipService, useValue: { pageClips: [], getClips: () => Promise.resolve(), getUserClips: () => of([]) } }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(EditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
