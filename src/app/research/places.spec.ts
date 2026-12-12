import { findPlace, goalOf } from './places';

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

describe('Google Maps formats', () => {
  it('reads degrees, minutes and seconds', () => {
    expect(findPlace(`29°59'18.6"N 31°32'23.3"E`)).toEqual({
      name: '',
      lat: 29.9885,
      lng: 31.53981,
    });
  });

  it('reads a Google Maps link', () => {
    expect(findPlace('https://www.google.com/maps/@29.98850,31.53981,17z')).toEqual({
      name: '',
      lat: 29.9885,
      lng: 31.53981,
    });
    expect(findPlace('https://maps.google.com/?q=29.9885,31.5398')).toEqual({
      name: '',
      lat: 29.9885,
      lng: 31.5398,
    });
  });

  it('keeps the rest of the message as the goal', () => {
    expect(goalOf('I have a plot here and I want the best business 29.9885, 31.5398')).toBe(
      'I have a plot here and I want the best business',
    );
    expect(goalOf('29.9885, 31.5398')).toBe('');
  });
});
