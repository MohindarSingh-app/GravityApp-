import { companyIndustryOptions, DEFAULT_COMPANY_INDUSTRIES } from '../utils/companyIndustries';

describe('company industry options', () => {
  it('provides local choices when the backend catalog is empty', () => {
    expect(companyIndustryOptions([])).toEqual(
      DEFAULT_COMPANY_INDUSTRIES.map((label) => ({ value: label, label })),
    );
  });

  it('prefers industry choices returned by the backend catalog', () => {
    expect(companyIndustryOptions([{ label: 'Automotive' }])).toEqual([
      { value: 'Automotive', label: 'Automotive' },
    ]);
  });
});
