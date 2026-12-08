const GST_RATE = 18;

function calculateServiceEstimate(serviceCharge, partsTotal) {
  const subtotal = Math.round((Number(serviceCharge || 0) + Number(partsTotal || 0)) * 100) / 100;
  const gstAmount = Math.round(subtotal * GST_RATE) / 100;
  return {
    subtotal,
    gstRate: GST_RATE,
    gstAmount,
    totalAmount: Math.round((subtotal + gstAmount) * 100) / 100,
  };
}

module.exports = { GST_RATE, calculateServiceEstimate };
