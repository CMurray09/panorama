import { UserModule } from 'src/app/user/user.module';
import { AuthService } from 'src/app/services/auth.service';
import { of } from 'rxjs';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AuthModalComponent } from './auth-modal.component';

describe('AuthModalComponent', () => {
  let component: AuthModalComponent;
  let fixture: ComponentFixture<AuthModalComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UserModule],
      providers: [
        { provide: AuthService, useValue: { isAuthenticated$: of(false), isAuthenticatedWithDelay$: of(false) } },
        { provide: AngularFireAuth, useValue: { user: of(null), fetchSignInMethodsForEmail: () => Promise.resolve([]) } }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AuthModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
