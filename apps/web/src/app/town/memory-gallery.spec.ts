import { galleryDay, galleryPlaceFor, galleryTrips } from './memory-gallery';

describe('memory gallery days', () => {
  it('keeps real dates and drops impossible ones', () => {
    expect(galleryDay('2024-03-10')).toBe('2024-03-10');
    expect(galleryDay('2024-02-29')).toBe('2024-02-29');
    expect(galleryDay('2024-02-31')).toBeNull();
    expect(galleryDay('0000-01-01')).toBeNull();
    expect(galleryDay('03-10-2024')).toBeNull();
    expect(galleryDay(null)).toBeNull();
  });

  it('reads saved trip days and does not invent a span', () => {
    const trips = galleryTrips({
      in_progress: [{
        id: 4,
        title: 'Paper coast',
        start_date: '2024-03-01',
        end_date: '2024-03-20',
        days: [
          { on_date: '2024-03-10', city: 'Harbor' },
          { on_date: '2024-02-31', city: 'Skip' },
          { on_date: '2024-03-10', city: 'Harbor' },
        ],
      }],
      upcoming: [{ id: '8', title: 'Second', days: [{ on_date: '2024-04-02', city: '' }] }],
      past: [{ id: 0, title: 'Zero', days: [{ on_date: '2024-05-01', city: 'No' }] }],
      trips: [{ id: 9, title: 'Other list', days: [{ on_date: '2024-06-01', city: 'No' }] }],
    });
    expect(trips.map(({ id, title, days }) => ({ id, title, days }))).toEqual([
      { id: '4', title: 'Paper coast', days: [{ day: '2024-03-10', city: 'Harbor' }] },
      { id: '8', title: 'Second', days: [{ day: '2024-04-02', city: '' }] },
    ]);
  });

  it('orders sparse dates across groups and distinguishes identical trips', () => {
    const trip = { title: 'Harbor', days: [{ on_date: '2025-01-04' }, { on_date: '2024-12-29' }] };
    const trips = galleryTrips({
      in_progress: [{ ...trip, id: 4 }, { ...trip, id: 6, title: 'Harbor (#5)' }],
      past: [{ ...trip, id: 4 }, { ...trip, id: 5 }, { ...trip, id: '9007199254740992' }],
    });
    expect(trips.length).toBe(3);
    expect(trips[0].days.map(day => day.day)).toEqual(['2024-12-29', '2025-01-04']);
    expect(trips[2].days).toEqual(trips[0].days);
    expect(new Set(trips.map(trip => trip.title)).size).toBe(3);
    expect(new Set(trips.map(trip => trip.label)).size).toBe(3);
  });

  it('places the gallery on home rooms and the terminal gallery only', () => {
    expect(galleryPlaceFor('/town/home/living?date=2024-03-10')).toBe('home');
    expect(galleryPlaceFor('/town/home/study')).toBe('home');
    expect(galleryPlaceFor('/town/home/bedroom/')).toBe('home');
    expect(galleryPlaceFor('/town/home/courtyard')).toBe('home');
    expect(galleryPlaceFor('/town/home/exterior')).toBeNull();
    expect(galleryPlaceFor('/travel/terminal?room=gallery&day=2024-03-10')).toBe('terminal');
    expect(galleryPlaceFor('/travel/terminal?room=map')).toBeNull();
    expect(galleryPlaceFor('/travel/terminal?room=ferry')).toBeNull();
    expect(galleryPlaceFor('/hub')).toBeNull();
  });
});
