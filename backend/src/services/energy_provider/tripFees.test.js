const assert = require('node:assert/strict');
const test = require('node:test');
const {
  cancellationAmount,
  presentTripEstimate,
  travelAmount,
  visitAmount,
} = require('./tripFees');

test('travel and visit estimates apply the agreed rate and minimum', () => {
  assert.equal(travelAmount(3.2), 38);
  assert.equal(visitAmount(3.2), 238);
  assert.equal(visitAmount(0), 200);
});

test('cancellation estimate doubles outbound distance before arrival only', () => {
  assert.equal(cancellationAmount(3.2, 'tracking'), 77);
  assert.equal(cancellationAmount(3.2, 'arrived'), 238);
});

test('incomplete GPS is explicitly represented while estimates remain non-chargeable', () => {
  const estimate = presentTripEstimate({
    trip_distance_km: 3.2,
    trip_tracking_status: 'tracking',
    trip_tracking_quality: 'incomplete',
  });

  assert.equal(estimate.trackingQuality, 'incomplete');
  assert.equal(estimate.cancellationEstimateAmount, 77);
  assert.equal(estimate.isEstimate, true);
  assert.equal(estimate.currency, 'INR');
});

test('a cancelled job keeps the estimate that the customer confirmed', () => {
  const estimate = presentTripEstimate({
    trip_distance_km: 3.2,
    trip_tracking_status: 'cancelled',
    trip_tracking_quality: 'verified',
    trip_fee_status: 'cancellation_estimate',
    trip_fee_amount: 238,
  });

  assert.equal(estimate.cancellationEstimateAmount, 238);
});
