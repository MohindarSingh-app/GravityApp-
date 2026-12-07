import { useCallback, useRef, useState } from 'react';
import { Alert, Linking, Pressable, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { customerApi } from '../../../api/resources';
import { Button } from '../../../components/Button';
import { EmptyState } from '../../../components/EmptyState';
import { Facts } from '../../../components/Facts';
import { FlowScreen } from '../../../components/FlowScreen';
import { StatusBadge } from '../../../components/ui/StatusBadge';
import { useTheme } from '../../../theme/ThemeContext';
import { getErrorMessage } from '../../../utils/errors';
import { DEMO_MODE_ENABLED } from '../../../config/demoMode';

const ACTION_ROUTES = {
  repair_center: 'RepairCenter',
};
const CANCELLABLE_STATUSES = ['searching', 'assigned', 'scheduled', 'in_progress'];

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
  const { type, colors } = useTheme();
  const initial = route.params && route.params.serviceRequest;
  const confirmation = route.params && route.params.confirmation;
  const [request, setRequest] = useState(initial);
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState('');
  const [quoteWorking, setQuoteWorking] = useState(false);
  const [paymentWorking, setPaymentWorking] = useState(false);
  const [cancellationWorking, setCancellationWorking] = useState(false);
  const [ratingInfo, setRatingInfo] = useState(null);
  const [selectedRating, setSelectedRating] = useState(0);
  const [ratingFeedback, setRatingFeedback] = useState('');
  const [ratingWorking, setRatingWorking] = useState(false);
  const [ratingError, setRatingError] = useState('');
  const requestId = request && request.id;
  const requestStatus = request && request.status;
  const paymentStatus = payment && payment.status;
  const ok = acceptedRequest(request, confirmation);
  const previousStatus = useRef(requestStatus);

  const loadRating = useCallback(async () => {
    if (!ok || !requestId) return;
    try {
      const data = await customerApi.serviceRating(requestId);
      setRatingInfo(data);
      if (data && data.rating) {
        setSelectedRating(data.rating.stars);
        setRatingFeedback(data.rating.feedback || '');
      }
      setRatingError('');
    } catch (err) {
      setRatingError(getErrorMessage(err));
    }
  }, [ok, requestId]);

  const refresh = useCallback(async () => {
    if (!ok || !requestId) return;
    try {
      const data = await customerApi.serviceRequest(requestId);
      if (data && data.serviceRequest && data.serviceRequest.requestNumber) {
        const nextRequest = data.serviceRequest;
        if (previousStatus.current === 'searching' && nextRequest.status === 'assigned') {
          Alert.alert(
            'Specialist accepted your request',
            `${nextRequest.assignedEngineerName || 'An Energy Hub specialist'} accepted request ${nextRequest.requestNumber}.`,
          );
        }
        previousStatus.current = nextRequest.status;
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

  useFocusEffect(useCallback(() => {
    if (requestStatus !== 'completed') return undefined;
    loadRating();
    return undefined;
  }, [loadRating, requestStatus]));

  async function payOnline() {
    setPaymentWorking(true);
    setError('');
    try {
      if (DEMO_MODE_ENABLED) {
        const data = await customerApi.completeDemoServicePayment(requestId);
        setPayment(data && data.payment ? data.payment : null);
        return;
      }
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

  function confirmCancellation(estimate) {
    const amount = Number(estimate.amount || 0);
    const distance = Number(estimate.totalBillableDistanceKm || 0);
    const detail = amount > 0
      ? `Estimated travel: ${distance.toFixed(2)} km · ₹${amount.toLocaleString('en-IN')}. This is an estimate only; no payment is collected in the app.`
      : 'No partner travel fee is currently estimated. No payment is collected in the app.';
    const quality = estimate.trackingQuality === 'verified'
      ? ''
      : '\nGPS tracking was incomplete, so the estimate may need manual review.';
    Alert.alert('Review cancellation estimate', `${detail}${quality}`, [
      { text: 'Keep request', style: 'cancel' },
      {
        text: 'Confirm cancellation',
        style: 'destructive',
        onPress: () => submitCancellation(estimate),
      },
    ]);
  }

  async function submitCancellation(estimate) {
    setCancellationWorking(true);
    setError('');
    try {
      const data = await customerApi.cancelServiceRequest(requestId, {
        note: 'Cancelled by customer from Quick Service.',
        confirmCancellationFee: true,
        expectedCancellationFee: estimate.amount,
      });
      if (data && data.serviceRequest) {
        setRequest(data.serviceRequest);
      } else {
        await refresh();
      }
    } catch (err) {
      if (['CANCELLATION_FEE_CHANGED', 'CANCELLATION_FEE_CONFIRMATION_REQUIRED'].includes(err && err.code)) {
        try {
          const updatedEstimate = err.details && typeof err.details.amount === 'number'
            ? err.details
            : (await customerApi.serviceCancellationEstimate(requestId)).cancellationEstimate;
          setError('The travel estimate changed. Review the updated amount before cancelling.');
          confirmCancellation(updatedEstimate);
        } catch (estimateError) {
          setError(getErrorMessage(estimateError));
        }
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setCancellationWorking(false);
    }
  }

  async function cancelRequest() {
    setCancellationWorking(true);
    setError('');
    try {
      const data = await customerApi.serviceCancellationEstimate(requestId);
      confirmCancellation(data.cancellationEstimate || { amount: 0 });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setCancellationWorking(false);
    }
  }

  async function submitRating() {
    if (!selectedRating) {
      setRatingError('Select a star rating before submitting.');
      return;
    }
    setRatingWorking(true);
    setRatingError('');
    try {
      const data = await customerApi.submitServiceRating(requestId, {
        rating: selectedRating,
        feedback: ratingFeedback.trim(),
      });
      setRatingInfo(data);
      setSelectedRating(data.rating.stars);
      setRatingFeedback(data.rating.feedback || '');
    } catch (err) {
      setRatingError(getErrorMessage(err));
    } finally {
      setRatingWorking(false);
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
              title={paymentWorking
                ? (DEMO_MODE_ENABLED ? 'Completing demo payment…' : 'Preparing secure payment…')
                : DEMO_MODE_ENABLED
                  ? 'Simulate payment success'
                  : `Pay ₹${Number(payment.amount || 0).toLocaleString('en-IN')} online`}
              loading={paymentWorking}
              onPress={payOnline}
            />
          ) : null}
          {CANCELLABLE_STATUSES.includes(request.status) ? (
            <Button
              title="Cancel request"
              variant="danger"
              loading={cancellationWorking}
              onPress={cancelRequest}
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
        {request.status === 'cancelled' ? ' No payment was collected in the app.' : ''}
      </Text>
      {request.assignedEngineerName ? (
        <Text style={[type.muted, { fontWeight: '700' }]}>
          Accepted by {request.assignedEngineerName}
        </Text>
      ) : null}
      {confirmation.offerDispatchStatus === 'offers_created' ? (
        <Text style={type.muted}>Matching online specialists have been notified about this request.</Text>
      ) : confirmation.offerDispatchStatus === 'no_matching_online_partners' ? (
        <Text style={type.muted}>No matching online specialist has accepted yet. This request remains in the service queue, and eligible specialists will be notified when they come online.</Text>
      ) : confirmation.offerDispatchStatus === 'failed' ? (
        <Text style={type.muted}>The request was saved, but partner offers could not be sent yet. It remains visible in the service queue.</Text>
      ) : null}
      <StatusBadge label={request.statusLabel || request.status} status={request.status} />
      {request.tripEstimate && request.marketplacePartnerAssigned ? (
        <View style={{ gap: 6, padding: 12, borderWidth: 1, borderRadius: 12 }}>
          <Text style={[type.display, { fontSize: 17 }]}>Travel estimate</Text>
          <Facts rows={[
            { label: 'Distance tracked', value: `${Number(request.tripEstimate.travelledKm || 0).toFixed(2)} km` },
            { label: 'Visit after arrival', value: request.tripEstimate.visitEstimateAmount == null
              ? `₹${request.tripEstimate.minimumVisitFee} minimum + ₹${request.tripEstimate.perKmRate}/km`
              : `₹${Number(request.tripEstimate.visitEstimateAmount).toLocaleString('en-IN')}` },
            { label: 'Cancel now', value: `₹${Number(request.tripEstimate.cancellationEstimateAmount || 0).toLocaleString('en-IN')} estimated` },
            { label: 'GPS status', value: request.tripEstimate.trackingQuality === 'verified'
              ? request.tripEstimate.trackingStatus
              : 'Incomplete; manual review may be needed' },
          ]} />
          <Text style={type.muted}>Travel GPS is foreground-only. These are estimates; no payment is collected automatically.</Text>
        </View>
      ) : null}
      <Text style={type.muted}>
        Completion OTP: after the partner finishes the work and requests sign-off, a 6-digit code is sent to your registered phone (or email if no phone is available). Share it with the partner; it is entered in the Energy Hub app, not on this screen.
      </Text>
      {request.status === 'completed' && payment ? (
        <View style={{ gap: 8 }}>
          <Text style={[type.display, { fontSize: 18 }]}>Customer payment</Text>
          {DEMO_MODE_ENABLED && payment.status !== 'paid' ? (
            <Text style={type.muted}>
              Demo only: this marks the completed service total as simulated paid. No real money is charged or transferred.
            </Text>
          ) : null}
          {payment.demo ? (
            <Text style={[type.muted, { color: colors.success }]}>
              Demo payment completed. No real money was charged.
            </Text>
          ) : null}
          <Facts rows={[
            { label: 'Amount', value: `₹${Number(payment.amount || 0).toLocaleString('en-IN')}` },
            { label: 'Status', value: payment.status === 'paid' ? 'Payment confirmed' : payment.status === 'pending' ? 'Payment due' : payment.status === 'processing' ? 'Payment link is being prepared' : payment.status },
          ]} />
          {payment.status === 'paid' && payment.demo ? (
            <Text style={type.muted}>Demo only — no real payment or partner payout was made.</Text>
          ) : payment.status === 'paid' ? (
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
      {request.status === 'completed' && ratingInfo && ratingInfo.eligible ? (
        <View style={styles.ratingCard}>
          <Text style={[type.display, { fontSize: 18 }]}>Rate your service partner</Text>
          {ratingInfo.rating ? (
            <>
              <View style={styles.stars} accessibilityLabel={`${ratingInfo.rating.stars} out of 5 stars`}>
                {Array.from({ length: 5 }, (_, index) => (
                  <Text key={index} style={[styles.star, index < ratingInfo.rating.stars && styles.starSelected]}>★</Text>
                ))}
              </View>
              <Text style={type.muted}>Thanks for your feedback. You have already rated this completed job.</Text>
              {ratingInfo.rating.feedback ? <Text style={type.body}>{ratingInfo.rating.feedback}</Text> : null}
            </>
          ) : (
            <>
              <Text style={type.muted}>How was the work? Your rating helps customers find reliable partners.</Text>
              <View style={styles.stars}>
                {Array.from({ length: 5 }, (_, index) => {
                  const value = index + 1;
                  return (
                    <Pressable
                      key={value}
                      accessibilityRole="radio"
                      accessibilityLabel={`${value} star${value === 1 ? '' : 's'}`}
                      accessibilityState={{ checked: selectedRating === value }}
                      disabled={ratingWorking}
                      onPress={() => setSelectedRating(value)}
                      hitSlop={8}
                    >
                      <Text style={[styles.star, value <= selectedRating && styles.starSelected]}>★</Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextInput
                accessibilityLabel="Optional feedback"
                placeholder="Add a comment (optional)"
                value={ratingFeedback}
                onChangeText={setRatingFeedback}
                maxLength={1000}
                multiline
                editable={!ratingWorking}
                style={[
                  styles.feedbackInput,
                  { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              />
              {ratingError ? <Text style={styles.ratingError}>{ratingError}</Text> : null}
              <Button title="Submit rating" loading={ratingWorking} onPress={submitRating} />
            </>
          )}
        </View>
      ) : null}
      {request.status === 'completed' && ratingError && !ratingInfo ? (
        <View style={styles.ratingCard}>
          <Text style={styles.ratingError}>{ratingError}</Text>
          <Button title="Retry loading rating" variant="secondary" onPress={loadRating} />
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

const styles = {
  ratingCard: {
    gap: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  stars: {
    flexDirection: 'row',
    gap: 7,
  },
  star: {
    color: '#a0a7b2',
    fontSize: 34,
    lineHeight: 40,
  },
  starSelected: {
    color: '#e5a317',
  },
  feedbackInput: {
    minHeight: 86,
    padding: 12,
    borderWidth: 1,
    borderColor: '#cbd2dc',
    borderRadius: 10,
    textAlignVertical: 'top',
  },
  ratingError: {
    color: '#b42318',
  },
};
