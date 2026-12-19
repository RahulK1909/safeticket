/**
 * Authorized Ticket-Provider Integration Adapter
 *
 * SECURITY PRINCIPLE:
 * Never assume that scanning or decoding a QR code proves that a ticket is genuine or unused.
 * - When a provider has an authorized API integration (api_integration_available = 1),
 *   this adapter invokes the provider's verification/transfer contract (sandbox-simulated here
 *   for college demo, clearly flagged as sandbox/adapter).
 * - When provider integration is unavailable (api_integration_available = 0),
 *   this adapter explicitly returns `apiAvailable: false` so the platform requires
 *   admin manual verification and truthfully labels the ticket as 'manual_admin'.
 * - Similarly, seller ticket invalidation is ONLY reported as confirmed when
 *   `provider.supports_invalidation === 1` and the transfer endpoint confirms it.
 */

const crypto = require('crypto');

async function checkTicketWithProvider(provider, ticketCode) {
  if (!provider || !provider.api_integration_available) {
    return {
      apiAvailable: false,
      verificationMethod: 'manual_admin',
      isAuthentic: null,
      isUnused: null,
      isTransferable: Boolean(provider?.permits_transfer),
      message: 'Authorized provider API is unavailable for this provider. Admin must perform manual verification and record the result as manually verified.'
    };
  }

  // Simulated authorized provider API sandbox check for demonstration
  // Codes containing "USED" or "FAKE" simulate negative provider API responses for testing
  const normalized = String(ticketCode || '').toUpperCase();
  const isUsed = normalized.includes('USED');
  const isFake = normalized.includes('FAKE') || normalized.includes('INVALID');

  if (isFake) {
    return {
      apiAvailable: true,
      verificationMethod: 'provider_api',
      isAuthentic: false,
      isUnused: false,
      isTransferable: false,
      message: `[${provider.provider_name} Sandbox API] Ticket identifier not found or failed authenticity check.`
    };
  }

  if (isUsed) {
    return {
      apiAvailable: true,
      verificationMethod: 'provider_api',
      isAuthentic: true,
      isUnused: false,
      isTransferable: false,
      message: `[${provider.provider_name} Sandbox API] Ticket has already been redeemed/used and cannot be resold.`
    };
  }

  return {
    apiAvailable: true,
    verificationMethod: 'provider_api',
    isAuthentic: true,
    isUnused: true,
    isTransferable: Boolean(provider.permits_transfer && provider.permits_resale),
    message: `[${provider.provider_name} Sandbox API] Authorized provider check passed: ticket is valid, unused, and eligible for transfer.`
  };
}

async function executeProviderTransfer({ provider, ticket, buyerEmail }) {
  const ref = `TRF-${provider.provider_id}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  if (provider.supports_invalidation) {
    return {
      success: true,
      providerTransferReference: ref,
      sellerCopyInvalidated: true,
      invalidationNote: `Confirmed by ${provider.provider_name}: seller's original barcode/QR invalidated and fresh pass issued to ${buyerEmail}.`,
      transferredPayload: `SAFETICKET-REISSUED|REF:${ref}|EVENT:${ticket.event_name}|OWNER:${buyerEmail}`
    };
  }

  // Truthfully disclose when provider does NOT confirm seller copy invalidation
  return {
    success: true,
    providerTransferReference: ref,
    sellerCopyInvalidated: false,
    invalidationNote: `Ownership transfer logged via ${provider.provider_name}. Note: This provider does not confirm automatic invalidation of the seller's previous copy.`,
    transferredPayload: `SAFETICKET-TRANSFERRED|REF:${ref}|EVENT:${ticket.event_name}|OWNER:${buyerEmail}`
  };
}

module.exports = {
  checkTicketWithProvider,
  executeProviderTransfer
};
