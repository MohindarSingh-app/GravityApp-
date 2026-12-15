import { describe, expect, it, jest } from '@jest/globals';
import { categorySignature, categorySkills, readSpecializationState } from '../specializationProfile';

describe('specialization profile screens', () => {
  it('builds complete stable specialization signatures and category payloads', () => {
    const selections = ['Electrical work::MCB / MCCB / RCCB', 'Electrical work::Earthing & Lightning'];
    const first = categorySignature(true, selections);
    const reordered = categorySignature(true, [...selections].reverse());
    expect(first).toBe(reordered);

    const state = readSpecializationState({
      categories: {
        electrician: { enabled: true, skills: ['General Wiring & Repair'] },
        plcScada: { enabled: true, skills: ['Siemens', 'Omron'] },
      },
      approvedCategories: {
        plcScada: { enabled: true, skills: ['Siemens'] },
      },
    });
    expect(categorySkills(state.categories.electrician)).toContain('General Wiring & Repair');
    expect(categorySkills(state.approvedCategories.plcScada)).toEqual(['Siemens']);
  });

  it('separates approved expertise from pending additions', () => {
    const state = readSpecializationState({
      approvalStatus: 'pending',
      approvedCategories: {
        plcScada: { enabled: true, skills: ['Siemens'] },
      },
      categories: {
        plcScada: { enabled: true, skills: ['Siemens', 'Omron'] },
      },
    });
    expect(state.status).toBe('pending');
    expect(categorySkills(state.approvedCategories.plcScada)).toEqual(['Siemens']);
    expect(categorySkills(state.categories.plcScada)).toEqual(['Siemens', 'Omron']);
  });
});
