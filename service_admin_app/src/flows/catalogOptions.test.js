import { getMockForPath } from '../api/mockData';
import { normalizeCatalogGroups } from './useCatalog';

describe('catalog-backed dropdown options', () => {
  it('does not turn unavailable dynamic option APIs into successful empty lists', () => {
    expect(getMockForPath('/api/catalog?groups=industry,manufacturer')).toBeNull();
    expect(getMockForPath('/api/roles')).toBeNull();
    expect(getMockForPath('/api/field/catalog')).toBeNull();
  });

  it('accepts the catalog group response shape and keeps legitimate empty groups empty', () => {
    expect(normalizeCatalogGroups({
      groups: {
        manufacturer: [{ code: 'abb', label: 'ABB' }],
        hardware_type: [],
      },
    }, ['manufacturer', 'hardware_type'])).toEqual({
      manufacturer: [{ code: 'abb', label: 'ABB' }],
      hardware_type: [],
    });
  });

  it('rejects missing or incorrectly mapped option groups instead of caching them as empty', () => {
    expect(() => normalizeCatalogGroups({ groups: [] }, ['industry']))
      .toThrow('invalid options response');
    expect(() => normalizeCatalogGroups({ groups: { industry: [{ value: 'healthcare' }] } }, ['industry']))
      .toThrow('invalid "industry" options');
  });
});
