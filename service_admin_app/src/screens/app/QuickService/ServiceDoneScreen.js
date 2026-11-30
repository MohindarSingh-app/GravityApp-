import { useCallback, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { customerApi } from '../../../api/resources';
import { Button } from '../../../components/Button';
import { EmptyState } from '../../../components/EmptyState';
import { Facts } from '../../../components/Facts';
import { FlowScreen } from '../../../components/FlowScreen';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { useTheme } from '../../../theme/ThemeContext';
import { getErrorMessage } from '../../../utils/errors';

const ACTION_ROUTES = {
  repair_center: 'RepairCenter',
};

function whenLabel(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString();
}

function acceptedRequest(request, confirmation) {
  return Boolean(
    request
    && confirmation
    && request.requestNumber
    && confirmation.requestNumber === request.requestNumber
    && confirmation.serviceRequestId === request.id,
  );
}

export function ServiceDoneScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const { type } = useTheme();
  const initial = route.params && route.params.serviceRequest;
  const confirmation = route.params && route.params.confirmation;
  const [request, setRequest] = useState(initial);
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState('');
  const [quoteWorking, setQuoteWorking] = useState(false);
  const [paymentWorking, setPaymentWorking] = useState(false);
  const requestId = request && request.id;
  const requestStatus = request && request.status;
  const paymentStatus = payment && payment.status;
  const ok = acceptedRequest(request, confirmation);

  const refresh = useCallback(async () => {
    if (!ok || !requestId) return;
    try {
      const data = await customerApi.serviceRequest(requestId);
      if (data && data.serviceRequest && data.serviceRequest.requestNumber) {
        const nextRequest = data.serviceRequest;
        setRequest(nextRequest);
        if (nextRequest.status === 'completed') {
          const paymentData = await customerApi.servicePayment(requestId);
          setPayment(paymentData && paymentData.payment ? paymentData.payment : null);
        } else {
          setPayment(null);
        }
        setError('');
      }
    } catch (err) {
      setError(getErrorMessage(err));
    }
  }, [ok, requestId]);

  useFocusEffect(useCallback(() => {
    const active = ['searching', 'assigned', 'scheduled', 'in_progress'].includes(requestStatus);
    const paymentPending = requestStatus === 'completed' && paymentStatus !== 'paid';
    if (!ok || !requestId || (!active && !paymentPending)) return undefined;
    refresh();
    const timer = setInterval(refresh, 12000);
    return () => clearInterval(timer);
  }, [ok, refresh, requestId, requestStatus, paymentStatus]));

  async function payOnline() {
    setPaymentWorking(true);
    setError('');
    try {
      const data = await customerApi.createServicePaymentLink(requestId);
      const nextPayment = data && data.payment;
      setPayment(nextPayment || null);
      if (nextPayment && nextPayment.paymentUrl) {
        await Linking.openURL(nextPayment.paymentUrl);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPaymentWorking(false);
    }
  }

  async function decideQuote(decision) {
    setQuoteWorking(true);
    setError('');
    try {
      const data = await customerApi.decideServiceQuote(request.id, { decision });
      if (data && data.serviceRequest) {
        setRequest(data.serviceRequest);
      } else {
        await refresh();
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setQuoteWorking(false);
    }
  }

  function dashboard() {
    const parent = navigation.getParent();
    if (parent) parent.navigate('Dashboard');
    else navigation.navigate('Dashboard');
  }

  if (!ok) {
    return (
      <FlowScreen title="Done" onBack={dashboard}>
        <EmptyState
          title="Request was not submitted"
          message="This screen opens after the service accepts the request."
          action={<Button title="Back to dashboard" variant="secondary" onPress={dashboard} />}
        />
      </FlowScreen>
    );
  }

  const service = [request.categoryName]
    .concat((request.selections || []).map((item) => item.optionName))
    .filter(Boolean)
    .join(' · ');
  const address = [request.siteAddress, request.siteCity].filter(Boolean).join(', ');
  const actionRoute = request.nextAction ? ACTION_ROUTES[request.nextAction] : '';

  return (
    <FlowScreen
      title="Done"
      steps={['Category', 'Service', 'Site', 'Review', 'Done']}
      step={4}
      onBack={dashboard}
      error={error}
      onRefresh={refresh}
      footer={(
        <View style={{ gap: 8 }}>
          {actionRoute && request.nextActionLabel ? (
            <Button
              title={request.nextActionLabel}
              variant="secondary"
              onPress={() => {
                const parent = navigation.getParent();
                if (parent) parent.navigate(actionRoute);
              }}
            />
          ) : null}
          {request.status === 'completed' && payment && payment.amount > 0 && payment.status !== 'paid' && payment.status !== 'not_due' ? (
            <Button
              title={paymentWorking ? 'Preparing secure payment…' : `Pay ₹${Number(payment.amount || 0).toLocaleString('en-IN')} online`}
              loading={paymentWorking}
              onPress={payOnline}
            />
          ) : null}
          <Button title="Back to dashboard" onPress={dashboard} />
        </View>
      )}
    >
      <Text style={type.display} accessibilityRole="header">Request submitted</Text>
      <Text style={type.muted}>
        {request.statusLabel || request.status}
        {request.status === 'searching' ? ' A specialist is shown here after the service assigns one.' : ''}
      </Text>
      {confirmation.offerDispatchStatus === 'offers_created' ? (
        <Text style={type.muted}>Matching online specialists have been notified about this request.</Text>
      ) : confirmation.offerDispatchStatus === 'no_matching_online_partners' ? (
        <Text style={type.muted}>No matching online specialist has accepted yet. This request remains in the service queue, and eligible specialists will be notified when they come online.</Text>
      ) : confirmation.offerDispatchStatus === 'failed' ? (
        <Text style={type.muted}>The request was saved, but partner offers could not be sent yet. It remains visible in the service queue.</Text>
      ) : null}
      <StatusBadge label={request.statusLabel || request.status} status={request.status} />
      <Text style={type.muted}>
        Completion OTP: after the partner finishes the work and requests sign-off, a 6-digit code is sent to your registered phone (or email if no phone is available). Share it with the partner; it is entered in the Energy Hub app, not on this screen.
      </Text>
      {request.status === 'completed' && payment ? (
        <View style={{ gap: 8 }}>
          <Text style={[type.display, { fontSize: 18 }]}>Customer payment</Text>
          <Facts rows={[
            { label: 'Amount', value: `₹${Number(payment.amount || 0).toLocaleString('en-IN')}` },
            { label: 'Status', value: payment.status === 'paid' ? 'Payment confirmed' : payment.status === 'pending' ? 'Payment due' : payment.status === 'processing' ? 'Payment link is being prepared' : payment.status },
          ]} />
          {payment.status === 'paid' ? (
            <Text style={type.muted}>Payment received. The partner payout will be processed separately.</Text>
          ) : payment.amount <= 0 ? (
            <Text style={type.muted}>The final service amount is not available yet. Contact support before making a payment.</Text>
          ) : (
            <Text style={type.muted}>Pay securely online after the partner completes the service. Payment is confirmed by the server before partner payout.</Text>
          )}
        </View>
      ) : null}
      {request.quote ? (
        <View style={{ gap: 8, padding: 14, borderRadius: 12, borderWidth: 1 }}>
          <Text style={[type.display, { fontSize: 18 }]}>Partner estimate · Revision {request.quote.revision}</Text>
          <Facts
            rows={[
              { label: 'Service charge', value: `₹${Number(request.quote.serviceCharge || 0).toLocaleString('en-IN')}` },
              { label: 'Parts', value: `₹${Number(request.quote.partsTotal || 0).toLocaleString('en-IN')}` },
              { label: 'Total', value: `₹${Number(request.quote.totalAmount || 0).toLocaleString('en-IN')}` },
              { label: 'Decision', value: request.quote.status.replace(/_/g, ' ') },
            ]}
          />
          {(request.quote.parts || []).length ? (
            <Facts rows={request.quote.parts.map((part) => ({
              label: `${part.name} × ${part.quantity}`,
              value: `₹${Number(part.lineTotal || 0).toLocaleString('en-IN')}`,
            }))} />
          ) : null}
          {request.quote.status === 'pending_customer' ? (
            <>
              <Text style={type.muted}>Review the estimate before the partner continues with parts and repair work.</Text>
              <Button title="Approve estimate" loading={quoteWorking} onPress={() => decideQuote('approve')} />
              <Button title="Reject and request revision" variant="danger" loading={quoteWorking} onPress={() => decideQuote('reject')} />
            </>
          ) : request.quote.status === 'approved' ? (
            <Text style={type.muted}>Estimate approved. The partner can continue the work.</Text>
          ) : request.quote.status === 'rejected' ? (
            <Text style={type.muted}>The partner has been asked to submit a revised estimate.</Text>
          ) : null}
        </View>
      ) : null}
      <Facts
        rows={[
          { label: 'Request number', value: request.requestNumber },
          { label: 'Status', value: request.statusLabel || request.status },
          { label: 'Service', value: service },
          { label: 'Site', value: request.siteName },
          { label: 'Address', value: address },
          { label: 'Site type', value: request.siteType },
          { label: 'Company', value: request.companyName },
          { label: 'Specialist', value: request.assignedEngineerName },
          { label: 'Submitted', value: whenLabel(request.submittedAt) },
          { label: 'Next step', value: !actionRoute ? request.nextActionLabel : '' },
        ]}
      />
      {(request.answers || []).length ? (
        <Facts
          rows={request.answers.map((answer) => ({
            label: answer.label,
            value: answer.displayValue,
          }))}
        />
      ) : null}
    </FlowScreen>
  );
}
