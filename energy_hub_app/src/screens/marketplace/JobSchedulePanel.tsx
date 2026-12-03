import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Text, TextInput, View } from 'react-native';
import { AppButton } from '../../components/AppButton';
import { registerThemeStyles, theme } from '../../components/theme';
import { apiService } from '../../services/api';

type ScheduleDay = {
  id: string;
  work_date: string;
  expected_hours: number;
  plan: string;
  status: string;
};

type Milestone = {
  id: string;
  title: string;
  amount: number;
  due_date: string;
  status: string;
};

type ScheduleSnapshot = {
  proposals: Array<{ id: string; revision: number; status: string; decision_note?: string }>;
  days: ScheduleDay[];
  milestones: Milestone[];
  events: Array<{ event_type: string; note: string; created_at: string }>;
};

interface JobSchedulePanelProps {
  jobId: number;
  enabled: boolean;
}

const dateInput = (value: string) => value.trim();

export function JobSchedulePanel({ jobId, enabled }: JobSchedulePanelProps) {
  const [snapshot, setSnapshot] = useState<ScheduleSnapshot | null>(null);
  const [days, setDays] = useState([{ date: '', hours: '8', plan: '' }]);
  const [milestones, setMilestones] = useState([{ title: '', amount: '', dueDate: '' }]);
  const [reason, setReason] = useState('');
  const [progressNotes, setProgressNotes] = useState<Record<string, string>>({});
  const [milestoneNotes, setMilestoneNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const response = await apiService.getJobSchedule(jobId);
      setSnapshot(response?.data || null);
    } catch (loadError: any) {
      setError(loadError.response?.data?.message || 'Could not load the work schedule.');
    } finally {
      setLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    load();
  }, [load]);

  const propose = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await apiService.proposeJobSchedule(jobId, {
        days: days.map((day) => ({
          date: dateInput(day.date),
          hours: Number(day.hours),
          plan: day.plan.trim(),
        })),
        milestones: milestones.map((milestone) => ({
          title: milestone.title.trim(),
          amount: Number(milestone.amount),
          dueDate: dateInput(milestone.dueDate),
        })),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      setNotice('Schedule and milestone proposal sent to the customer for approval.');
      await load();
    } catch (submitError: any) {
      setError(submitError.response?.data?.message || 'Schedule proposal could not be submitted.');
    } finally {
      setBusy(false);
    }
  };

  const updateDay = async (day: ScheduleDay, status: 'in_progress' | 'completed' | 'blocked') => {
    const note = String(progressNotes[day.id] || '').trim();
    if (!note) {
      setError('Add a real progress note before updating a work day.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await apiService.updateScheduleDayProgress(jobId, day.id, { status, note });
      setProgressNotes((current) => ({ ...current, [day.id]: '' }));
      setNotice(`Day ${day.work_date} updated to ${status.replace('_', ' ')}.`);
      await load();
    } catch (updateError: any) {
      setError(updateError.response?.data?.message || 'Work-day progress could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  const markMilestoneDue = async (milestone: Milestone) => {
    const note = String(milestoneNotes[milestone.id] || '').trim();
    if (!note) {
      setError('Explain the completed milestone before requesting payment.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await apiService.requestMilestonePayment(jobId, milestone.id, note);
      setNotice('Customer has been asked to pay this milestone through the secure payment link.');
      await load();
    } catch (updateError: any) {
      setError(updateError.response?.data?.message || 'Milestone payment could not be requested.');
    } finally {
      setBusy(false);
    }
  };

  if (!enabled) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Multi-day schedule & payments</Text>
      <Text style={styles.copy}>Customer approval is required before scheduled work. Keep progress updates factual; unpaid due milestones block the next scheduled work day.</Text>
      {loading ? <ActivityIndicator color={theme.colors.primary} /> : null}
      {snapshot?.proposals.map((proposal) => (
        <View key={proposal.id} style={styles.row}>
          <Text style={styles.label}>Proposal #{proposal.revision}: {proposal.status.replaceAll('_', ' ')}</Text>
          {proposal.decision_note ? <Text style={styles.copy}>{proposal.decision_note}</Text> : null}
        </View>
      ))}
      {snapshot?.days.filter((day) => day.status !== 'superseded').map((day) => (
        <View key={day.id} style={styles.row}>
          <Text style={styles.label}>Day {day.work_date} · {day.expected_hours} hours · {day.status.replaceAll('_', ' ')}</Text>
          <Text style={styles.copy}>{day.plan}</Text>
          {day.status !== 'completed' ? (
            <>
              <TextInput
                value={progressNotes[day.id] || ''}
                onChangeText={(value) => setProgressNotes((current) => ({ ...current, [day.id]: value }))}
                placeholder="Actual progress or blocker (required)"
                placeholderTextColor={theme.colors.secondaryText}
                multiline
                style={styles.input}
              />
              <View style={styles.actions}>
                <AppButton title="Start / resume" onPress={() => updateDay(day, 'in_progress')} loading={busy} style={styles.action} />
                <AppButton title="Mark complete" onPress={() => updateDay(day, 'completed')} loading={busy} variant="outline" style={styles.action} />
                <AppButton title="Pause with reason" onPress={() => updateDay(day, 'blocked')} loading={busy} variant="outline" style={styles.action} />
              </View>
            </>
          ) : null}
        </View>
      ))}
      {snapshot?.milestones.filter((milestone) => milestone.status !== 'superseded').map((milestone) => (
        <View key={milestone.id} style={styles.row}>
          <Text style={styles.label}>
            {milestone.title} · ₹{Number(milestone.amount).toLocaleString('en-IN')} · {milestone.status.replaceAll('_', ' ')}
          </Text>
          {milestone.status === 'awaiting_work' ? (
            <>
              <TextInput
                value={milestoneNotes[milestone.id] || ''}
                onChangeText={(value) => setMilestoneNotes((current) => ({ ...current, [milestone.id]: value }))}
                placeholder="Explain the completed milestone"
                placeholderTextColor={theme.colors.secondaryText}
                style={styles.input}
              />
              <AppButton title="Request milestone payment" onPress={() => markMilestoneDue(milestone)} loading={busy} variant="outline" />
            </>
          ) : null}
        </View>
      ))}
      {snapshot?.events.slice(0, 10).map((event, index) => (
        <Text key={`${event.event_type}-${event.created_at}-${index}`} style={styles.copy}>
          {new Date(event.created_at).toLocaleString()} · {event.event_type.replaceAll('_', ' ')} · {event.note}
        </Text>
      ))}
      <Text style={styles.section}>Propose or revise schedule</Text>
      {days.map((day, index) => (
        <View key={`day-${index}`} style={styles.formRow}>
          <TextInput value={day.date} onChangeText={(date) => setDays((current) => current.map((item, i) => i === index ? { ...item, date } : item))}
            placeholder="YYYY-MM-DD" placeholderTextColor={theme.colors.secondaryText} style={styles.input} />
          <TextInput value={day.hours} onChangeText={(hours) => setDays((current) => current.map((item, i) => i === index ? { ...item, hours } : item))}
            placeholder="Hours" keyboardType="decimal-pad" placeholderTextColor={theme.colors.secondaryText} style={[styles.input, styles.hours]} />
          <TextInput value={day.plan} onChangeText={(plan) => setDays((current) => current.map((item, i) => i === index ? { ...item, plan } : item))}
            placeholder="Work planned for this day" placeholderTextColor={theme.colors.secondaryText} style={[styles.input, styles.wide]} />
        </View>
      ))}
      <AppButton title="Add work day" onPress={() => setDays((current) => [...current, { date: '', hours: '8', plan: '' }])} variant="outline" />
      {milestones.map((milestone, index) => (
        <View key={`milestone-${index}`} style={styles.formRow}>
          <TextInput value={milestone.title} onChangeText={(title) => setMilestones((current) => current.map((item, i) => i === index ? { ...item, title } : item))}
            placeholder="Milestone" placeholderTextColor={theme.colors.secondaryText} style={[styles.input, styles.wide]} />
          <TextInput value={milestone.amount} onChangeText={(amount) => setMilestones((current) => current.map((item, i) => i === index ? { ...item, amount } : item))}
            placeholder="Amount ₹" keyboardType="decimal-pad" placeholderTextColor={theme.colors.secondaryText} style={styles.input} />
          <TextInput value={milestone.dueDate} onChangeText={(dueDate) => setMilestones((current) => current.map((item, i) => i === index ? { ...item, dueDate } : item))}
            placeholder="Due YYYY-MM-DD" placeholderTextColor={theme.colors.secondaryText} style={styles.input} />
        </View>
      ))}
      <AppButton title="Add payment milestone" onPress={() => setMilestones((current) => [...current, { title: '', amount: '', dueDate: '' }])} variant="outline" />
      <TextInput value={reason} onChangeText={setReason} placeholder="Proposal note (optional)" placeholderTextColor={theme.colors.secondaryText} style={styles.input} />
      <AppButton title="Send for customer approval" onPress={propose} loading={busy} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
    </View>
  );
}

const build_styles = () => ({
  card: { backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, marginVertical: theme.spacing.md, gap: 9 },
  title: { color: theme.colors.mainText, fontSize: 15, fontWeight: '800' as const },
  section: { color: theme.colors.secondaryText, fontSize: 11, fontWeight: '800' as const, textTransform: 'uppercase' as const, marginTop: 8 },
  copy: { color: theme.colors.secondaryText, fontSize: 11, lineHeight: 16 },
  label: { color: theme.colors.mainText, fontSize: 12, fontWeight: '700' as const },
  row: { gap: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: theme.colors.border },
  formRow: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6 },
  input: { minWidth: 100, flexGrow: 1, paddingHorizontal: 9, paddingVertical: 8, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.sm, backgroundColor: theme.colors.background, color: theme.colors.mainText, fontSize: 12 },
  hours: { flexGrow: 0, width: 76 },
  wide: { flexBasis: '55%' as const },
  actions: { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 6 },
  action: { flexGrow: 1, flexBasis: 110, marginBottom: 0 },
  error: { color: theme.colors.error, fontSize: 12 },
  notice: { color: theme.colors.success, fontSize: 12, fontWeight: '700' as const },
});
let styles = build_styles();
registerThemeStyles(() => { styles = build_styles(); });
