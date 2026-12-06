import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';

type ReferralStatus = 'invited' | 'joined' | 'installed' | 'pending' | 'approved';
type ReferralStatusFilter = 'all' | ReferralStatus;

interface ReferralContact {
  id: string;
  referrerId: string;
  name: string;
  phone: string;
  joinedAt: string;
  status: ReferralStatus;
}

interface ReferralUser {
  id: string;
  name: string;
  phone: string;
  color: string;
}

interface ReferralAgent extends ReferralUser {
  sent: number;
  joined: number;
  installed: number;
  approved: number;
}

const SAMPLE_USERS: ReferralUser[] = [
  { id: 'rohit', name: 'Rohit Saini', phone: '+91 98765 43210', color: '#7657e8' },
  { id: 'ananya', name: 'Ananya Patel', phone: '+91 98765 12340', color: '#139b86' },
  { id: 'vikram', name: 'Vikram Mehta', phone: '+91 98765 23450', color: '#3478d4' },
  { id: 'neha', name: 'Neha Sharma', phone: '+91 98765 34560', color: '#e18a32' },
];

const SAMPLE_REFERRALS: ReferralContact[] = [
  { id: 'r-1', referrerId: 'rohit', name: 'Aman Sharma', phone: '+91 90000 00001', joinedAt: 'Today, 9:42 AM', status: 'approved' },
  { id: 'r-2', referrerId: 'rohit', name: 'Priya Verma', phone: '+91 90000 00002', joinedAt: 'Yesterday, 6:18 PM', status: 'pending' },
  { id: 'r-3', referrerId: 'rohit', name: 'Sohan Kumar', phone: '+91 90000 00003', joinedAt: 'Yesterday, 1:05 PM', status: 'installed' },
  { id: 'r-4', referrerId: 'rohit', name: 'Karan Joshi', phone: '+91 90000 00004', joinedAt: 'Dec 2, 11:24 AM', status: 'joined' },
  { id: 'r-5', referrerId: 'rohit', name: 'Meena Gupta', phone: '+91 90000 00005', joinedAt: '—', status: 'invited' },
  { id: 'a-1', referrerId: 'ananya', name: 'Nisha Rao', phone: '+91 90000 00006', joinedAt: 'Today, 8:16 AM', status: 'approved' },
  { id: 'a-2', referrerId: 'ananya', name: 'Dev Malhotra', phone: '+91 90000 00007', joinedAt: 'Yesterday, 4:32 PM', status: 'approved' },
  { id: 'a-3', referrerId: 'ananya', name: 'Riya Kapoor', phone: '+91 90000 00008', joinedAt: 'Dec 3, 10:10 AM', status: 'joined' },
  { id: 'a-4', referrerId: 'ananya', name: 'Rahul Das', phone: '+91 90000 00009', joinedAt: '—', status: 'invited' },
  { id: 'v-1', referrerId: 'vikram', name: 'Ayesha Khan', phone: '+91 90000 00010', joinedAt: 'Today, 7:50 AM', status: 'pending' },
  { id: 'v-2', referrerId: 'vikram', name: 'Kabir Singh', phone: '+91 90000 00011', joinedAt: 'Dec 3, 2:44 PM', status: 'installed' },
  { id: 'v-3', referrerId: 'vikram', name: 'Arjun Nair', phone: '+91 90000 00012', joinedAt: '—', status: 'invited' },
  { id: 'n-1', referrerId: 'neha', name: 'Tanvi Shah', phone: '+91 90000 00013', joinedAt: 'Dec 2, 5:05 PM', status: 'approved' },
  { id: 'n-2', referrerId: 'neha', name: 'Ishan Roy', phone: '+91 90000 00014', joinedAt: 'Dec 1, 12:20 PM', status: 'joined' },
];

const STATUS_LABELS: Record<ReferralStatus, string> = {
  invited: 'Invite sent',
  joined: 'Joined',
  installed: 'App installed',
  pending: 'Approval pending',
  approved: 'Approved',
};

@Component({
  selector: 'app-referral-dashboard',
  templateUrl: './referral-dashboard.html',
  styleUrl: './referral-dashboard.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReferralDashboard {
  readonly selectedUserId = signal('rohit');
  readonly search = signal('');
  readonly statusFilter = signal<ReferralStatusFilter>('all');
  readonly statusOptions: ReferralStatus[] = ['invited', 'joined', 'installed', 'pending', 'approved'];

  readonly agents = computed<ReferralAgent[]>(() => SAMPLE_USERS
    .map((user) => {
      const referrals = SAMPLE_REFERRALS.filter((contact) => contact.referrerId === user.id);
      return {
        ...user,
        sent: referrals.length,
        joined: referrals.filter((contact) => contact.status !== 'invited').length,
        installed: referrals.filter((contact) =>
          ['installed', 'pending', 'approved'].includes(contact.status),
        ).length,
        approved: referrals.filter((contact) => contact.status === 'approved').length,
      };
    })
    .sort((first, second) => second.sent - first.sent));
  readonly topReferrers = computed(() => this.agents().slice(0, 3));

  readonly selectedAgent = computed(() =>
    this.agents().find((agent) => agent.id === this.selectedUserId()),
  );
  readonly summary = computed(() => this.agents().reduce(
    (total, agent) => ({
      sent: total.sent + agent.sent,
      joined: total.joined + agent.joined,
      installed: total.installed + agent.installed,
      approved: total.approved + agent.approved,
    }),
    { sent: 0, joined: 0, installed: 0, approved: 0 },
  ));
  readonly stages = computed(() => {
    const summary = this.summary();
    return [
      { label: 'Invites sent', count: summary.sent, color: '#7657e8' },
      { label: 'Joined', count: summary.joined, color: '#3478d4' },
      { label: 'App installed', count: summary.installed, color: '#139b86' },
      { label: 'Approved', count: summary.approved, color: '#e18a32' },
    ].map((stage) => ({
      ...stage,
      percentage: summary.sent ? Math.round((stage.count / summary.sent) * 100) : 0,
    }));
  });
  readonly filteredContacts = computed(() => {
    const search = this.search().trim().toLowerCase();
    const status = this.statusFilter();
    return SAMPLE_REFERRALS.filter((contact) => {
      if (contact.referrerId !== this.selectedUserId()) return false;
      if (status !== 'all' && contact.status !== status) return false;
      return !search || contact.name.toLowerCase().includes(search) || contact.phone.includes(search);
    });
  });

  selectUser(id: string): void {
    if (!SAMPLE_USERS.some((user) => user.id === id)) return;
    this.selectedUserId.set(id);
    this.search.set('');
    this.statusFilter.set('all');
  }

  onAgentRowKeydown(event: KeyboardEvent, id: string): void {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    this.selectUser(id);
  }

  searchContacts(event: Event): void {
    const target = event.target;
    if (target instanceof HTMLInputElement) this.search.set(target.value);
  }

  filterStatus(event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) return;
    if (target.value === 'all') {
      this.statusFilter.set('all');
      return;
    }
    const status = this.statusOptions.find((option) => option === target.value);
    if (status) this.statusFilter.set(status);
  }

  statusLabel(status: ReferralStatus): string {
    return STATUS_LABELS[status];
  }
}
