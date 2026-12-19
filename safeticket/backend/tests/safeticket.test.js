const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateResalePrice, assertNoCustomPriceTampering } = require('../src/utils/pricing');
const { hashTicketIdentifier, encryptTicketCode, decryptTicketCode, maskTicketCode } = require('../src/utils/hashUtil');
const { checkTicketWithProvider, executeProviderTransfer } = require('../src/utils/providerAdapter');

test('Pricing Rule: Automatic 80% calculation matches mandatory examples', () => {
  assert.equal(calculateResalePrice(1000).resalePrice, 800);
  assert.equal(calculateResalePrice(2000).resalePrice, 1600);
  assert.equal(calculateResalePrice(5000).resalePrice, 4000);
  assert.equal(calculateResalePrice(1000).discountPercent, 20);
});

test('Pricing Rule EP/BVA: Rejects zero, negative, and custom tampered resale prices', () => {
  assert.throws(() => calculateResalePrice(0), /positive number/i);
  assert.throws(() => calculateResalePrice(-100), /positive number/i);

  // Tampering attempts: > 80% (₹801, ₹950) or custom lower/higher value
  assert.throws(() => assertNoCustomPriceTampering(1000, 801), /Custom resale pricing is not allowed/i);
  assert.throws(() => assertNoCustomPriceTampering(1000, 950), /Custom resale pricing is not allowed/i);
  assert.throws(() => assertNoCustomPriceTampering(1000, 1200), /Custom resale pricing is not allowed/i);

  // Exact 80% succeeds
  const valid = assertNoCustomPriceTampering(1000, 800);
  assert.equal(valid.resalePrice, 800);
});

test('Security: Deterministic SHA-256 duplicate detection and AES-256-GCM encryption', () => {
  const h1 = hashTicketIdentifier(1, 'bms-code-1234');
  const h2 = hashTicketIdentifier(1, '  BMS-CODE-1234 ');
  const h3 = hashTicketIdentifier(2, 'BMS-CODE-1234');

  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.equal(h1.length, 64);

  const encrypted = encryptTicketCode('SECRET-QR-PAYLOAD-999');
  assert.notEqual(encrypted, 'SECRET-QR-PAYLOAD-999');
  assert.equal(decryptTicketCode(encrypted), 'SECRET-QR-PAYLOAD-999');
  assert.equal(maskTicketCode('BMS-987654321'), 'BMS-****-4321');
});

test('Verification Security: Provider API vs Honest Manual Verification fallback', async () => {
  const manualProvider = { provider_name: 'PVR INOX', api_integration_available: 0, permits_transfer: 1, permits_resale: 1 };
  const manualRes = await checkTicketWithProvider(manualProvider, 'PVR-12345');
  assert.equal(manualRes.apiAvailable, false);
  assert.equal(manualRes.verificationMethod, 'manual_admin');

  const apiProvider = { provider_name: 'BookMyShow', api_integration_available: 1, permits_transfer: 1, permits_resale: 1 };
  const usedRes = await checkTicketWithProvider(apiProvider, 'BMS-USED-9999');
  assert.equal(usedRes.isUnused, false);

  const fakeRes = await checkTicketWithProvider(apiProvider, 'BMS-FAKE-9999');
  assert.equal(fakeRes.isAuthentic, false);

  const validRes = await checkTicketWithProvider(apiProvider, 'BMS-VALID-9999');
  assert.equal(validRes.isAuthentic, true);
  assert.equal(validRes.isUnused, true);
});

test('Transfer Security: Truthfully reports seller copy invalidation only when provider supports it', async () => {
  const resWithInvalidation = await executeProviderTransfer({
    provider: { provider_id: 1, provider_name: 'BookMyShow', supports_invalidation: 1 },
    ticket: { event_name: 'Concert' },
    buyerEmail: 'buyer@safeticket.in'
  });
  assert.equal(resWithInvalidation.sellerCopyInvalidated, true);

  const resWithoutInvalidation = await executeProviderTransfer({
    provider: { provider_id: 3, provider_name: 'PVR INOX', supports_invalidation: 0 },
    ticket: { event_name: 'Movie' },
    buyerEmail: 'buyer@safeticket.in'
  });
  assert.equal(resWithoutInvalidation.sellerCopyInvalidated, false);
});
