import { RouterTestingModule } from '@angular/router/testing';
import { AngularFirestore } from '@angular/fire/compat/firestore';
import { AngularFireAuth } from '@angular/fire/compat/auth';
import { of } from 'rxjs';
import { TestBed } from '@angular/core/testing';

import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let createAccount: jasmine.Spy;
  let updateProfile: jasmine.Spy;
  let selectUser: jasmine.Spy;
  let saveUser: jasmine.Spy;
  const profile = { name: 'Alex', email: 'alex@example.test', age: 28, phoneNumber: '01234-567890' };

  beforeEach(() => {
    updateProfile = jasmine.createSpy('updateProfile').and.resolveTo();
    createAccount = jasmine.createSpy('createAccount').and.resolveTo({ user: { uid: 'user-id', updateProfile } });
    saveUser = jasmine.createSpy('saveUser').and.resolveTo();
    selectUser = jasmine.createSpy('selectUser').and.returnValue({ set: saveUser });
    TestBed.configureTestingModule({
      imports: [RouterTestingModule],
      providers: [
        { provide: AngularFirestore, useValue: { collection: () => ({ doc: selectUser }) } },
        { provide: AngularFireAuth, useValue: { user: of(null), createUserWithEmailAndPassword: createAccount } }
      ]
    });
    service = TestBed.inject(AuthService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('creates an account and stores only its profile fields in Firestore', async () => {
    await service.createUser({ ...profile, password: 'example-password!' });

    expect(createAccount).toHaveBeenCalledOnceWith(profile.email, 'example-password!');
    expect(selectUser).toHaveBeenCalledOnceWith('user-id');
    expect(saveUser).toHaveBeenCalledOnceWith(profile);
    expect(updateProfile).toHaveBeenCalledOnceWith({ displayName: profile.name });
  });

  it('rejects a registration with no password before contacting Firebase', async () => {
    await expectAsync(service.createUser(profile)).toBeRejectedWithError('Password is not provided');

    expect(createAccount).not.toHaveBeenCalled();
    expect(saveUser).not.toHaveBeenCalled();
  });
});