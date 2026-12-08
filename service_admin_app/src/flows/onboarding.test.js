import {
  ONBOARDING,
  ONBOARDING_STEPS,
  onboardingRouteForStatus,
  stepIndexForStatus,
} from '../constants/onboarding';

describe('registration onboarding order', () => {
  it('routes verified users through personal info, company, and sites', () => {
    expect(onboardingRouteForStatus(ONBOARDING.PROFILE_PENDING)).toBe('Profile');
    expect(onboardingRouteForStatus(ONBOARDING.COMPANY_PENDING)).toBe('CompanyDetails');
    expect(onboardingRouteForStatus(ONBOARDING.SITES_PENDING)).toBe('Sites');
  });

  it('shows the same order in the progress header', () => {
    expect(ONBOARDING_STEPS.map((step) => step.label)).toEqual([
      'Verify',
      'Personal info',
      'Company',
      'Sites',
    ]);
    expect(stepIndexForStatus(ONBOARDING.PROFILE_PENDING, true)).toBe(1);
    expect(stepIndexForStatus(ONBOARDING.COMPANY_PENDING, true)).toBe(2);
    expect(stepIndexForStatus(ONBOARDING.SITES_PENDING, true)).toBe(3);
  });
});
