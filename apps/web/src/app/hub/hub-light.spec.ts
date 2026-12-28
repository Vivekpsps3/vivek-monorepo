import { shoreLight, shoreLightOffset } from './hub-light';

describe('Hub shoreline light', () => {
  it('picks four static editions from local hour without using activity', () => {
    expect(shoreLight(5)).toBe('morning');
    expect(shoreLight(10)).toBe('morning');
    expect(shoreLight(11)).toBe('midday');
    expect(shoreLight(16)).toBe('midday');
    expect(shoreLight(17)).toBe('evening');
    expect(shoreLight(20)).toBe('evening');
    expect(shoreLight(21)).toBe('night');
    expect(shoreLight(4)).toBe('night');
    expect(shoreLightOffset('night')).toBe(192);
  });
});
