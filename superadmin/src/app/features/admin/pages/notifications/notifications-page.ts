import { ChangeDetectionStrategy, Component, HostListener, computed, inject, signal } from '@angular/core';
import type { AuditEntry } from '../../../../core/models/user.model';
import { NotificationService } from '../../../../core/services/notification.service';

type NotificationFilter = 'all' | 'unread' | 'security' | 'access';

@Component({
  selector: 'app-notifications-page',
  templateUrl: './notifications-page.html',
  styleUrl: './notifications-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotificationsPage {
  readonly notifications = inject(NotificationService);
  readonly filter = signal<NotificationFilter>('all');
  readonly query = signal('');
  readonly selectedEventId = signal<string | null>(null);
  readonly filters: NotificationFilter[] = ['all', 'unread', 'security', 'access'];
  readonly visibleEvents = computed(() => {
    const events = this.notifications.events();
    const filter = this.filter();
    const query = this.query().trim().toLowerCase();
    return events.filter((event) => {
      const matchesFilter = filter === 'all' ||
        (filter === 'unread' && !this.notifications.isRead(event.id)) ||
        (filter === 'security' && event.action.startsWith('auth.')) ||
        (filter === 'access' &&
          (event.action.startsWith('user.') || event.action.startsWith('permissions.')));
      if (!matchesFilter || !query) return matchesFilter;
      const searchable = [
        this.eventTitle(event.action),
        event.actorEmail ?? '',
        event.targetType,
        event.targetId,
        this.eventDetails(event.details),
      ].join(' ').toLowerCase();
      return searchable.includes(query);
    });
  });
  readonly selectedEvent = computed(() =>
    this.notifications.events().find((event) => event.id === this.selectedEventId()) ?? null,
  );
  readonly unreadCount = computed(() => this.notifications.unreadCount());

  constructor() {
    void this.notifications.refresh(true);
  }

  setFilter(filter: NotificationFilter): void {
    this.filter.set(filter);
    this.selectedEventId.set(null);
  }

  setQuery(event: Event): void {
    const input = event.target instanceof HTMLInputElement ? event.target : null;
    this.query.set(input?.value ?? '');
  }

  openEvent(event: AuditEntry): void {
    this.selectedEventId.update((id) => id === event.id ? null : event.id);
  }

  closeEvent(): void {
    this.selectedEventId.set(null);
  }

  @HostListener('document:keydown.escape')
  closeEventOnEscape(): void {
    if (this.selectedEventId()) this.closeEvent();
  }

  markRead(event: AuditEntry): void {
    this.notifications.markRead(event.id);
  }

  filterLabel(filter: NotificationFilter): string {
    const labels: Record<NotificationFilter, string> = {
      all: 'Inbox',
      unread: 'Unread',
      security: 'Security',
      access: 'Access management',
    };
    return labels[filter];
  }

  filterCount(filter: NotificationFilter): number {
    if (filter === 'all') return this.notifications.events().length;
    if (filter === 'unread') return this.notifications.unreadCount();
    if (filter === 'security') {
      return this.notifications.events().filter((event) => event.action.startsWith('auth.')).length;
    }
    return this.notifications.events().filter((event) =>
      event.action.startsWith('user.') || event.action.startsWith('permissions.'),
    ).length;
  }

  senderLabel(event: AuditEntry): string {
    return event.actorEmail || (event.actorId ? 'Administrator account' : 'Gravity Hub system');
  }

  senderInitials(event: AuditEntry): string {
    return (event.actorEmail?.[0] ?? (event.actorId ? 'A' : 'G')).toUpperCase();
  }

  eventPreview(event: AuditEntry): string {
    return this.eventDetails(event.details) ||
      (event.targetType ? `${event.targetType} · ${event.targetId}` : 'Open to view this recorded system event.');
  }

  eventTitle(action: string): string {
    const knownTitles: Record<string, string> = {
      'system.bootstrap': 'Superadmin account initialized',
      'auth.login_succeeded': 'Successful sign-in',
      'auth.login_failed': 'Failed sign-in attempt',
      'auth.login_throttled': 'Sign-in temporarily rate-limited',
      'auth.logout': 'Signed out',
      'auth.password_changed': 'Password changed',
      'auth.password_change_failed': 'Password change failed',
      'auth.permission_denied': 'Access denied',
      'auth.impersonation_started': 'User session started',
      'auth.impersonation_ended': 'User session ended',
      'auth.impersonation_link_created': 'Secure user-session link created',
      'user.created': 'Admin account created',
      'user.deleted': 'Admin account deleted',
      'user.updated': 'Admin account updated',
      'user.permissions_updated': 'User permissions updated',
      'user.avatar_updated': 'Profile photo updated',
      'user.avatar_removed': 'Profile photo removed',
      'permissions.updated': 'Role permissions updated',
      'company.profile_updated': 'Company profile updated',
      'company.credit_hold_changed': 'Company credit status changed',
      'company.asset_serial_changed': 'Asset serial number updated',
      'finance.milestone_policy_updated': 'Milestone payment policy updated',
      'finance.milestone_payment_verified': 'Milestone payment verified',
      'invoice.marked_paid': 'Invoice marked as paid',
      'dispute.created': 'Dispute case created',
      'dispute.status_changed': 'Dispute status changed',
      'dispute.verdict_recorded': 'Dispute decision recorded',
      'inventory.item_created': 'Inventory item created',
      'inventory.items_imported': 'Inventory items imported',
      'inventory.item_updated': 'Inventory item updated',
      'inventory.item_archived': 'Inventory item archived',
      'inventory.stock_moved': 'Inventory stock moved',
      'inventory.supplier_created': 'Inventory supplier created',
      'inventory.location_created': 'Inventory location created',
      'projects.status_changed': 'Project status changed',
      'projects.milestone_created': 'Project milestone created',
      'projects.milestone_updated': 'Project milestone updated',
      'jobs.partner_assigned': 'Partner assigned to job',
      'jobs.partner_unassigned': 'Partner removed from job',
      'jobs.multi_day_reschedule_proposed': 'Job reschedule proposed',
      'repair.partner_bulk_assigned': 'Partner assigned to repair tickets',
      'repair.workshop_updated': 'Repair workshop updated',
      'repair.stage_changed': 'Repair stage changed',
      'livemonitor.tracking_profile_opened': 'Partner tracking profile opened',
      'customer_app.module_changed': 'Customer app module changed',
    };
    return knownTitles[action] ?? action
      .replaceAll('.', ' ')
      .replaceAll('_', ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  }

  eventCategory(action: string): string {
    if (action.startsWith('auth.')) return 'Security';
    if (action.startsWith('user.') || action.startsWith('permissions.')) return 'Access management';
    if (action.startsWith('verification.') || action.startsWith('registration.')) return 'Partner review';
    if (action.startsWith('finance.') || action.startsWith('invoice.')) return 'Finance';
    if (action.startsWith('company.')) return 'Company management';
    if (action.startsWith('dispute.')) return 'Disputes';
    if (action.startsWith('inventory.')) return 'Inventory';
    if (action.startsWith('projects.')) return 'Projects';
    if (action.startsWith('jobs.')) return 'Jobs';
    if (action.startsWith('repair.')) return 'Repair operations';
    if (action.startsWith('customer_app.')) return 'App configuration';
    if (action.startsWith('livemonitor.')) return 'Live monitoring';
    return 'System activity';
  }

  eventExplanation(action: string): string {
    const category = this.eventCategory(action).toLowerCase();
    return `This notification was generated when the ${category} action “${this.eventTitle(action)}” was recorded in the server audit log.`;
  }

  eventReason(event: AuditEntry): string {
    const reason = event.details?.['reason'];
    if (typeof reason === 'string' && reason.trim()) return reason.trim();
    const knownReasons: Record<string, string> = {
      'auth.login_succeeded': 'This account signed in successfully. The event is recorded for security monitoring.',
      'auth.login_failed': 'The authentication service rejected this sign-in attempt. For security, the audit log does not reveal whether the account was unknown, disabled, or the password was incorrect.',
      'auth.login_throttled': 'Repeated unsuccessful sign-in attempts triggered the temporary sign-in limit.',
      'auth.logout': 'This account ended an authenticated session. The event is recorded for security monitoring.',
      'auth.password_change_failed': 'Current-password verification failed, so the password was not changed.',
      'auth.permission_denied': 'The requested operation was blocked because the acting account lacked the required permission.',
      'user.created': 'An administrator account was created. This change is recorded for access auditing.',
      'user.deleted': 'An administrator account was deleted. This change is recorded for access auditing.',
      'user.permissions_updated': 'An administrator’s access was changed. This change is recorded for access auditing.',
      'permissions.updated': 'Role access rules were changed. This change is recorded for access auditing.',
    };
    if (knownReasons[event.action]) return knownReasons[event.action];
    return `No additional reason was attached. This ${this.eventCategory(event.action).toLowerCase()} activity was recorded for audit tracking.`;
  }

  detailEntries(details: AuditEntry['details'] | null | undefined): Array<{ label: string; value: string }> {
    if (!details || typeof details !== 'object' || Array.isArray(details)) return [];
    return Object.entries(details)
      .map(([key, value]) => ({
        label: this.detailLabel(key),
        value: this.detailValue(value),
      }));
  }

  detailValue(value: unknown): string {
    if (value === null || value === undefined) return 'Not provided';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (typeof value === 'object') return JSON.stringify(value, null, 2) ?? 'Not provided';
    return String(value);
  }

  detailLabel(key: string): string {
    return key
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replaceAll('_', ' ')
      .replace(/\b\w/g, (letter) => letter.toUpperCase())
      .replace(/\bId\b/g, 'ID')
      .replace(/\bIp\b/g, 'IP')
      .replace(/\bUrl\b/g, 'URL')
      .replace(/\bApi\b/g, 'API');
  }

  eventDetails(details: AuditEntry['details']): string {
    return this.detailEntries(details)
      .map(({ label, value }) => `${label}: ${value}`)
      .join(' · ');
  }

  formatDate(value: string): string {
    const timestamp = Date.parse(value);
    return Number.isNaN(timestamp)
      ? 'Time unavailable'
      : new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(timestamp);
  }
}
