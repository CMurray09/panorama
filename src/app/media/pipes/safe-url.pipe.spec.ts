import { TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { SafeURLPipe } from './safe-url.pipe';

describe('SafeURLPipe', () => {
  it('create an instance', () => {
    const pipe = new SafeURLPipe(TestBed.inject(DomSanitizer));
    expect(pipe).toBeTruthy();
  });
});
