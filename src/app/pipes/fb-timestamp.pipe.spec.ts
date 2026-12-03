import { DatePipe } from '@angular/common';
import { FbTimestampPipe } from './fb-timestamp.pipe';

describe('FbTimestampPipe', () => {
  it('create an instance', () => {
    const pipe = new FbTimestampPipe(new DatePipe('en-US'));
    expect(pipe).toBeTruthy();
  });
});
