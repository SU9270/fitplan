import { fitPhoto } from './size';

describe('fitPhoto', () => {
  it('shrinks the short edge to 1024, whichever it is', () => {
    expect(fitPhoto(4032, 3024)).toEqual({ height: 1024 });
    expect(fitPhoto(3024, 4032)).toEqual({ width: 1024 });
  });

  it('never enlarges', () => {
    expect(fitPhoto(1200, 900)).toBeNull();
    expect(fitPhoto(1024, 2000)).toBeNull();
  });

  it('keeps a very long picture under the upload limit', () => {
    expect(fitPhoto(1290, 9000)).toEqual({ height: 2048 });
    expect(fitPhoto(9000, 900)).toEqual({ width: 2048 });
  });
});
