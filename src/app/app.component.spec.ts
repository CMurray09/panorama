import { UserModule } from 'src/app/user/user.module';
import { NavComponent } from 'src/app/nav/nav.component';
import { AuthService } from 'src/app/services/auth.service';
import { of } from 'rxjs';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { TestBed } from '@angular/core/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        RouterTestingModule, UserModule
      ],
      declarations: [
        AppComponent, NavComponent
      ],
      providers: [
        { provide: AuthService, useValue: { isAuthenticated$: of(false), isAuthenticatedWithDelay$: of(false) } },
        { provide: AngularFireAuth, useValue: { user: of(null), fetchSignInMethodsForEmail: () => Promise.resolve([]) } }
      ]
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it(`should have as title 'panorama'`, () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app.title).toEqual('panorama');
  });

  it('should render panorama navigation', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-nav nav a')?.textContent).toContain('Panorama');
  });
});
