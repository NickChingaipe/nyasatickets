import {
  createAdminClient,
  getAuthenticatedUser,
  getPayChanguSecret,
  getProviderError,
  jsonResponse
} from '../_shared/paychangu.ts';

const parseBody = async (request: Request) => {
  try {
    return await request.json() as Record<string, unknown>;
  } catch {
    return null;
  }
};

const asObject = (value: unknown) =>
  typeof value === 'object' && value !== null
    ? value as Record<string, unknown>
    : {};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return jsonResponse({}, 200);
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    const user = await getAuthenticatedUser(request);
    const body = await parseBody(request);
    if (!body || typeof body.paymentId !== 'string') {
      return jsonResponse({ error: 'A payment ID is required.' }, 400);
    }

    const admin = createAdminClient();
    const { data: payment, error: paymentError } = await admin
      .from('payments')
      .select('id, order_id, provider, provider_tx_ref, status, amount, currency')
      .eq('id', body.paymentId)
      .maybeSingle();
    if (paymentError) throw paymentError;
    if (!payment || payment.provider !== 'paychangu') {
      return jsonResponse({ error: 'Payment attempt not found.' }, 404);
    }

    const { data: order, error: orderError } = await admin
      .from('orders')
      .select('id, customer_id')
      .eq('id', payment.order_id)
      .maybeSingle();
    if (orderError) throw orderError;
    if (!order || order.customer_id !== user.id) {
      return jsonResponse({ error: 'You are not authorised to view this payment.' }, 403);
    }
    if (payment.status !== 'pending') {
      return jsonResponse({ status: payment.status, paymentId: payment.id });
    }

    const providerResponse = await fetch(
      `https://api.paychangu.com/mobile-money/payments/${encodeURIComponent(payment.provider_tx_ref)}/verify`,
      { headers: { Authorization: `Bearer ${getPayChanguSecret()}` } }
    );
    const providerBody: unknown = await providerResponse.json().catch(() => null);
    if (!providerResponse.ok) {
      return jsonResponse({
        error: getProviderError(providerBody, 'Could not verify the payment with PayChangu.')
      }, 502);
    }

    const root = asObject(providerBody);
    const verified = asObject(root.data);
    const providerStatus = String(
      verified.status ?? verified.payment_status ?? verified.transaction_status ?? ''
    ).toLowerCase();

    if (['success', 'successful', 'paid'].includes(providerStatus)) {
      const amount = Number(verified.amount ?? verified.charge_amount);
      const currency = String(verified.currency ?? '').trim().toUpperCase();
      const chargeId = verified.charge_id ?? verified.chargeId;
      if (!Number.isFinite(amount) || amount !== Number(payment.amount)
        || currency !== String(payment.currency).trim().toUpperCase()
        || chargeId == null
        || String(chargeId) !== payment.provider_tx_ref) {
        return jsonResponse({ error: 'PayChangu verification details do not match this order.' }, 409);
      }

      const transactionId = String(
        verified.transaction_id ?? verified.transactionId ?? payment.provider_tx_ref
      );
      const { data: settled, error: settleError } = await admin.rpc('finalize_paychangu_payment', {
        p_payment_id: payment.id,
        p_provider_transaction_id: transactionId,
        p_verified_charge_id: String(chargeId),
        p_verified_amount: amount,
        p_verified_currency: currency
      });
      if (settleError) throw settleError;
      return jsonResponse({ status: settled?.status ?? 'succeeded', paymentId: payment.id });
    }

    if (['failed', 'failure', 'cancelled', 'canceled', 'rejected'].includes(providerStatus)) {
      const terminalStatus = ['cancelled', 'canceled'].includes(providerStatus) ? 'cancelled' : 'failed';
      const { error: updateError } = await admin
        .from('payments')
        .update({
          status: terminalStatus,
          failure_reason: `PayChangu status: ${providerStatus}`.slice(0, 500)
        })
        .eq('id', payment.id)
        .eq('status', 'pending');
      if (updateError) throw updateError;
      return jsonResponse({ status: terminalStatus, paymentId: payment.id });
    }

    return jsonResponse({
      status: 'pending',
      providerStatus: providerStatus || 'unrecognized',
      paymentId: payment.id
    });
  } catch (error) {
    console.error('PayChangu verification error:', error instanceof Error ? error.message : 'Unknown error');
    return jsonResponse({
      error: error instanceof Error ? error.message : 'Could not verify the mobile-money payment.'
    }, 500);
  }
});
