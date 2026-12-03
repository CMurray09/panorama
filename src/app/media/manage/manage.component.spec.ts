import { RouterTestingModule } from '@angular/router/testing';
import { MediaModule } from 'src/app/media/media.module';
import { ToastrService } from 'ngx-toastr';
import { ClipService } from 'src/app/services/clip.service';
import { of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ManageComponent } from './manage.component';

describe('ManageComponent', () => {
  let component: ManageComponent;
  let fixture: ComponentFixture<ManageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RouterTestingModule, MediaModule],
      providers: [
        { provide: ToastrService, useValue: {} },
        { provide: ClipService, useValue: { pageClips: [], getClips: () => Promise.resolve(), getUserClips: () => of([]) } }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(ManageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
