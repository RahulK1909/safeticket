/**
 * Mandatory Business Rule:
 * Resale Price MUST ALWAYS be exactly 80% of the Original Ticket Price (20% Discount).
 * Sellers are NEVER permitted to enter a custom resale price.
 */

const DISCOUNT_RATE = 0.20;
const RESALE_MULTIPLIER = 0.80;

function calculateResalePrice(originalPriceInput) {
  const originalPrice = Number(originalPriceInput);
  if (!Number.isFinite(originalPrice) || originalPrice <= 0) {
    throw new Error('Original ticket price must be a positive number greater than 0.');
  }
  if (originalPrice > 500000) {
    throw new Error('Original ticket price exceeds the maximum supported limit (₹5,00,000).');
  }

  const normalizedOriginal = Number(originalPrice.toFixed(2));
  const resalePrice = Number((normalizedOriginal * RESALE_MULTIPLIER).toFixed(2));
  const discountAmount = Number((normalizedOriginal - resalePrice).toFixed(2));

  if (resalePrice >= normalizedOriginal || resalePrice <= 0) {
    throw new Error('Calculated resale price violates business pricing rules.');
  }

  return {
    originalPrice: normalizedOriginal,
    resalePrice,
    discountAmount,
    discountPercent: 20
  };
}

/**
 * Validates that no custom or tampered resale price was injected by the client.
 */
function assertNoCustomPriceTampering(originalPriceInput, suppliedResalePrice) {
  const pricing = calculateResalePrice(originalPriceInput);

  if (suppliedResalePrice !== undefined && suppliedResalePrice !== null && suppliedResalePrice !== '') {
    const supplied = Number(suppliedResalePrice);
    if (!Number.isFinite(supplied) || Math.abs(supplied - pricing.resalePrice) > 0.001) {
      const err = new Error(
        `Custom resale pricing is not allowed. Resale price is strictly fixed at 80% of original price (₹${pricing.resalePrice.toFixed(2)}).`
      );
      err.statusCode = 400;
      throw err;
    }
  }

  return pricing;
}

module.exports = {
  DISCOUNT_RATE,
  RESALE_MULTIPLIER,
  calculateResalePrice,
  assertNoCustomPriceTampering
};
