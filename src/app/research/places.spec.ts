import { findPlace } from './places';

describe('findPlace', () => {
  it('reads typed coordinates', () => {
    expect(findPlace('30.0074, 31.4913')).toEqual({ name: '', lat: 30.0074, lng: 31.4913 });
  });

  it('rejects coordinates out of range', () => {
    expect(findPlace('95, 31')).toBeNull();
  });

  it('knows the demo places and returns null otherwise', () => {
    expect(findPlace('a café in new cairo')?.name).toBe('New Cairo, 5th Settlement');
    expect(findPlace('somewhere nice')).toBeNull();
  });
});
