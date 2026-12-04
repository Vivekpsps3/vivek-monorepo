import { TOWN_SPRITE_IDS, buildingSprite, knownBuildingStyle, townSpriteUrl } from './town-sprites';

describe('Town sprites', () => {
  it('exposes exactly 29 unique stable IDs', () => {
    const buildings = ['library', 'inn', 'treasury', 'forge', 'garden', 'cottage', 'clinic', 'gym'];
    const expected = buildings.flatMap(kind => [1, 2, 3].map(stage => `${kind}-${stage}`));
    expected.push('treasury-locked', 'clinic-locked', 'gym-locked', 'lot-empty', 'lot-locked');
    expect(TOWN_SPRITE_IDS.length).toBe(29);
    expect(new Set(TOWN_SPRITE_IDS).size).toBe(29);
    expect<readonly string[]>(TOWN_SPRITE_IDS).toEqual(expected);
    expect(Object.isFrozen(TOWN_SPRITE_IDS)).toBeTrue();
  });

  it('allowlists habit styles and falls back to the forge sprite', () => {
    expect(knownBuildingStyle('garden')).toBe('garden');
    expect(knownBuildingStyle('cottage')).toBe('cottage');
    expect(knownBuildingStyle('forge')).toBe('forge');
    expect(knownBuildingStyle('castle')).toBe('forge');
    expect(knownBuildingStyle(undefined)).toBe('forge');
    expect(knownBuildingStyle(null)).toBe('forge');
    expect(townSpriteUrl(buildingSprite(knownBuildingStyle('castle'), 1))).toBe('/town/forge-1.svg');
  });

});
