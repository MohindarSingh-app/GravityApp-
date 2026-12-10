import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminApiService } from '../../../../core/services/admin-api.service';
import { OperationsService } from '../../../../core/services/operations.service';
import { DirectoryPage } from './directory-page';

describe('DirectoryPage', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DirectoryPage],
      providers: [
        {
          provide: AdminApiService,
          useValue: {
            getRegistrations: vi.fn(async () => []),
            errorMessage: (_error: unknown, fallback: string) => fallback,
          },
        },
        { provide: OperationsService, useValue: { partnerRoleCounts: signal([]) } },
        provideRouter([]),
      ],
    }).compileComponents();
  });

  it('uses icon-only registration metrics and gives the partner overview the full hero content area', async () => {
    const fixture = TestBed.createComponent(DirectoryPage);
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.hero-copy')?.contains(element.querySelector('.partner-overview'))).toBe(true);
    expect(Array.from(element.querySelectorAll('.registration-stats .stat-icon .menu-icon'))
      .map((icon) => icon.getAttribute('data-icon'))).toEqual(['users', 'pulse', 'tool', 'check']);
    expect(element.querySelectorAll('.registration-stats .stat-trend')).toHaveLength(0);
    expect(element.querySelectorAll('.partner-role-card')).toHaveLength(4);
    expect(Array.from(element.querySelectorAll<HTMLElement>('.partner-role-icon'))
      .map((icon) => [icon.getAttribute('data-role'), icon.querySelector('.menu-icon')?.getAttribute('data-icon')]))
      .toEqual([
        ['service', 'users'],
        ['repairing', 'tool'],
        ['panelmaker', 'grid'],
        ['supplier', 'truck'],
      ]);
    expect(Array.from(element.querySelectorAll('.partner-role-icon'))
      .every((icon) => !icon.textContent?.trim())).toBe(true);
  });
});
