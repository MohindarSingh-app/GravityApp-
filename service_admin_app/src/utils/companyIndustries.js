export const DEFAULT_COMPANY_INDUSTRIES = [
  'Manufacturing',
  'Textile Manufacturing',
  'Facilities Management',
  'Healthcare',
  'Logistics & Warehousing',
  'Construction',
  'Energy & Utilities',
  'Hospitality',
  'Retail',
  'Other',
];

export function companyIndustryOptions(catalogItems) {
  const labels = Array.isArray(catalogItems) && catalogItems.length
    ? catalogItems.map((item) => item.label)
    : DEFAULT_COMPANY_INDUSTRIES;

  return labels.map((label) => ({ value: label, label }));
}
