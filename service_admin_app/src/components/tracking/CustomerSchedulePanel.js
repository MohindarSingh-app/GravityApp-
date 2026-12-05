import { useCallback, useEffect, useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';
import { customerApi } from '../../api/resources';
import { Button } from '../Button';
import { useTheme } from '../../theme/ThemeContext';
import { getErrorMessage } from '../../utils/errors';

const { DEMO_MODE_ENABLED } = require('../../../../shared/api-config');

export function CustomerSchedulePanel({ requestId }) {
  const { colors } = useTheme();
  const [schedule, setSchedule] = useState(null);
  const [payments, setPayments] = useState({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const next = await customerApi.serviceSchedule(requestId);
      setSchedule(next);
      const payables = (next?.milestones || []).filter((item) =>
        !['superseded', 'awaiting_work'].includes(item.status),
      );
      const states = await Promise.all(payables.map(async (milestone) => {
        try {
          const value = await customerApi.serviceMilestonePayment(requestId, milestone.id);
          return [milestone.id, value?.payment || null];
        } catch (_loadError) {
          return [milestone.id, { status: 'unavailable', error: getErrorMessage(_loadError) }];
        }
      }));
      setPayments(Object.fromEntries(states));
      setError('');
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    }
  }, [requestId]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  async function decide(proposal, decision) {
    if (decision === 'rejected' && reason.trim().length < 3) {
      setError('Add a short reason when requesting a schedule change.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await customerApi.decideServiceSchedule(requestId, proposal.id, {
        decision,
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      setReason('');
      setNotice(decision === 'approved'
        ? 'Schedule approved. The partner may now begin the agreed work.'
        : 'Schedule changes requested. The partner must submit a new proposal.');
      await load();
    } catch (decisionError) {
      setError(getErrorMessage(decisionError));
    } finally {
      setBusy(false);
    }
  }

  async function payMilestone(milestone) {
    setBusy(true);
    setError('');
    try {
      const result = DEMO_MODE_ENABLED
        ? await customerApi.completeDemoServiceMilestonePayment(requestId, milestone.id)
        : await customerApi.createServiceMilestonePaymentLink(requestId, milestone.id);
      const payment = result?.payment;
      setPayments((current) => ({ ...current, [milestone.id]: payment }));
      if (DEMO_MODE_ENABLED && payment?.demo) {
        setNotice('Demo milestone payment completed. No real money was charged.');
      } else if (!DEMO_MODE_ENABLED && payment?.paymentUrl) {
        await Linking.openURL(payment.paymentUrl);
        setNotice('Secure Razorpay milestone link opened. Work remains gated until payment is captured.');
      } else if (payment?.status === 'paid') {
        setNotice('This milestone payment is already recorded as paid.');
      } else {
        setNotice('Payment link is being prepared. Refresh this schedule before retrying.');
      }
    } catch (paymentError) {
      setError(getErrorMessage(paymentError));
    } finally {
      setBusy(false);
    }
  }

  if (!schedule) {
    return error
      ? <Text style={{ color: colors.danger, marginVertical: 8 }}>{error}</Text>
      : <Text style={{ color: colors.textSecondary, marginVertical: 8 }}>Loading approved schedule and milestones…</Text>;
  }

  const activeProposals = (schedule.proposals || []).filter((item) => item.status === 'pending_customer');
  const visibleDays = (schedule.days || []).filter((item) => item.status !== 'superseded');
  const visibleMilestones = (schedule.milestones || []).filter((item) => item.status !== 'superseded');

  return (
    <View style={{ padding: 14, marginVertical: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 12, backgroundColor: colors.surface, gap: 9 }}>
      <Text style={{ color: colors.text, fontSize: 15, fontWeight: '800' }}>Schedule, daily progress & payments</Text>
      {activeProposals.map((proposal) => (
        <View key={proposal.id} style={{ gap: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Text style={{ color: colors.text, fontWeight: '700' }}>Proposal #{proposal.revision} needs your approval</Text>
          {(proposal.dayPlan || []).map((day) => (
            <Text key={`${proposal.id}-${day.dayNumber}`} style={{ color: colors.textSecondary, fontSize: 12 }}>
              Day {day.dayNumber}: {day.date} · {day.hours}h · {day.plan}
            </Text>
          ))}
          {(proposal.milestones || []).map((milestone) => (
            <Text key={`${proposal.id}-m-${milestone.sequence}`} style={{ color: colors.textSecondary, fontSize: 12 }}>
              {milestone.title} · ₹{Number(milestone.amount).toLocaleString('en-IN')} · due {milestone.dueDate}
            </Text>
          ))}
          <TextInput value={reason} onChangeText={setReason} placeholder="Reason if requesting changes"
            placeholderTextColor={colors.textTertiary} style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 9, color: colors.text }} />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Approve schedule" onPress={() => decide(proposal, 'approved')} disabled={busy} />
            <Button title="Request changes" variant="secondary" onPress={() => decide(proposal, 'rejected')} disabled={busy} />
          </View>
        </View>
      ))}
      {visibleDays.map((day) => (
        <View key={day.id} style={{ paddingVertical: 7, borderTopWidth: 1, borderTopColor: colors.border }}>
          <Text style={{ color: colors.text, fontWeight: '700' }}>{day.work_date} · {day.status.replaceAll('_', ' ')}</Text>
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{day.expected_hours} hours · {day.plan}</Text>
        </View>
      ))}
      {visibleMilestones.map((milestone) => {
        const payment = payments[milestone.id];
        return (
          <View key={milestone.id} style={{ gap: 5, paddingVertical: 7, borderTopWidth: 1, borderTopColor: colors.border }}>
            <Text style={{ color: colors.text, fontWeight: '700' }}>
              {milestone.title} · ₹{Number(milestone.amount).toLocaleString('en-IN')} · {milestone.status.replaceAll('_', ' ')}
            </Text>
            {payment?.status === 'paid' || ['paid', 'verified', 'payout_pending', 'paid_out'].includes(milestone.status) ? (
              <Text style={{ color: colors.success, fontSize: 12 }}>
                {payment?.demo
                  ? 'Demo milestone payment completed. No real money was charged or paid out.'
                  : 'Captured payment confirmed. Superadmin verification controls partner payout eligibility.'}
              </Text>
            ) : milestone.status === 'payment_due' ? (
              <Button title={DEMO_MODE_ENABLED
                ? 'Complete demo milestone payment'
                : payment?.paymentUrl ? 'Reopen secure payment link' : 'Pay milestone online'}
                onPress={() => payMilestone(milestone)} disabled={busy} />
            ) : null}
            {payment?.status === 'unavailable' ? (
              <Text style={{ color: colors.danger, fontSize: 12 }}>Payment status unavailable: {payment.error}</Text>
            ) : null}
          </View>
        );
      })}
      {(schedule.events || []).slice(0, 12).map((event, index) => (
        <Text key={`${event.id || event.event_type}-${index}`} style={{ color: colors.textSecondary, fontSize: 11 }}>
          {new Date(event.created_at).toLocaleString()} · {event.event_type.replaceAll('_', ' ')} · {event.note}
        </Text>
      ))}
      {error ? <Text style={{ color: colors.danger }}>{error}</Text> : null}
      {notice ? <Text style={{ color: colors.success }}>{notice}</Text> : null}
    </View>
  );
}
