const VISIT_MINIMUM_INR = 200;
const TRAVEL_RATE_INR_PER_KM = 12;

function roundedKm(value) {
  const distance = Number(value);
  if (!Number.isFinite(distance) || distance < 0) return 0;
  return Math.round(distance * 100) / 100;
}

function travelAmount(distanceKm, multiplier = 1) {
  return Math.round(roundedKm(distanceKm) * TRAVEL_RATE_INR_PER_KM * multiplier);
}

function visitAmount(distanceKm) {
  return VISIT_MINIMUM_INR + travelAmount(distanceKm);
}

function cancellationAmount(distanceKm, trackingStatus) {
  if (trackingStatus === 'arrived') return visitAmount(distanceKm);
  return travelAmount(distanceKm, 2);
}

function presentTripEstimate(job) {
  if (!job) return null;
  const travelledKm = roundedKm(job.trip_distance_km);
  const trackingStatus = job.trip_tracking_status || 'not_started';
  const savedCancellationAmount = trackingStatus === 'cancelled'
    && job.trip_fee_status === 'cancellation_estimate'
    ? Number(job.trip_fee_amount || 0)
    : null;
  return {
    trackingStatus,
    trackingQuality: job.trip_tracking_quality || 'unverified',
    trackingAccuracyM: job.trip_tracking_accuracy_m == null
      ? null
      : Number(job.trip_tracking_accuracy_m),
    trackingUpdatedAt: job.trip_tracking_updated_at || null,
    travelledKm,
    visitEstimateAmount: trackingStatus === 'arrived' ? visitAmount(travelledKm) : null,
    cancellationEstimateAmount: Number.isFinite(savedCancellationAmount)
      ? savedCancellationAmount
      : cancellationAmount(travelledKm, trackingStatus),
    minimumVisitFee: VISIT_MINIMUM_INR,
    perKmRate: TRAVEL_RATE_INR_PER_KM,
    currency: 'INR',
    isEstimate: true,
  };
}

module.exports = {
  VISIT_MINIMUM_INR,
  TRAVEL_RATE_INR_PER_KM,
  cancellationAmount,
  presentTripEstimate,
  roundedKm,
  travelAmount,
  visitAmount,
};
