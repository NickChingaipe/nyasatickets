import {
  createAdminClient,
  getAuthenticatedUser,
  getPayChanguSecret,
  getProviderError,
  jsonResponse
} from '../_shared/paychangu.ts';

const operatorReferences = {
  airtel: '20be6c20-adeb-4b5b-a7ba-0769820df4fb',
  mpamba: '27494cb5-ba9e-437f-a114-4e7a7686bcca'
} as const;

const normalizeMalawiMobile = (value: string) => {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('265')) digits = digits.slice(3);
  else if (digits.startsWith('0')) digits = digits.slice(1);
  return /^\d{9}$/.test(digits) ? digits : null;
};

const parseBody = async (request: Request) => {
  try {
    return await request.json() as Record<string, unknown>;
  } catch {
    return null;
  }
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return jsonResponse({}, 200);
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);

  try {
    const user = await getAuthenticatedUser(request);
    const body = await parseBody(request);
    if (!body || typeof body.paymentId !== 'string'
      || (body.operator !== 'airtel' && body.operator !== 'mpamba')
      || typeof body.phone !== 'string'
      || typeof body.email !== 'string'
      || typeof body.fullName !== 'string') {
      return jsonResponse({ error: 'A payment, operator, phone, email, and full name are required.' }, 400);
    }

    const mobile = normalizeMalawiMobile(body.phone);
    if (!mobile) return jsonResponse({ error: 'Enter a valid Malawi mobile number.' }, 400);
    if (!body.email.includes('@')) return jsonResponse({ error: 'Enter a valid email address.' }, 400);
    const names = body.fullName.trim().split(/\s+/).filter(Boolean);
    if (!names.length) return jsonResponse({ error: 'Enter your full name.' }, 400);
    const firstName = names[0];
    const lastName = names.slice(1).join(' ') || firstName;
    const secret = getPayChanguSecret();

    const admin = createAdminClient();
    const { data: payment, error: paymentError } = await admin
      .from('payments')
      .select('id, order_id, provider, provider_tx_ref, status, amount, currency, provider_metadata')
      .eq('id', body.paymentId)
      .maybeSingle();
    if (paymentError) throw paymentError;
    if (!payment || payment.provider !== 'paychangu') {
      return jsonResponse({ error: 'Payment attempt not found.' }, 404);
    }

    const { data: order, error: orderError } = await admin
      .from('orders')
      .select('id, customer_id, status, expires_at')
      .eq('id', payment.order_id)
      .maybeSingle();
    if (orderError) throw orderError;
    if (!order || order.customer_id !== user.id) {
      return jsonResponse({ error: 'You are not authorised to pay for this order.' }, 403);
    }
    if (payment.status !== 'pending' || order.status !== 'pending_payment'
      || new Date(order.expires_at).getTime() <= Date.now()) {
      return jsonResponse({ error: 'This order is no longer awaiting payment.' }, 409);
    }
    if (String(payment.currency).trim().toUpperCase() !== 'MWK') {
      return jsonResponse({ error: 'Airtel Money and TNM Mpamba payments require MWK orders.' }, 400);
    }
    if (!Number.isInteger(Number(payment.amount)) || Number(payment.amount) <= 0) {
      return jsonResponse({ error: 'The order amount is not supported for mobile money.' }, 400);
    }

    const { data: claim, error: claimError } = await admin.rpc('claim_paychangu_checkout', {
      p_payment_id: payment.id
    });
    if (claimError) throw claimError;
    if (claim?.result === 'in_progress') {
      return jsonResponse({
        status: 'pending',
        paymentId: payment.id,
        expiresAt: order.expires_at
      });
    }
    if (claim?.result !== 'claimed') {
      return jsonResponse({ error: 'PayChangu could not claim this payment attempt.' }, 409);
    }

    const { data: extension, error: extendError } = await admin.rpc('extend_paychangu_checkout', {
      p_payment_id: payment.id
    });
    if (extendError) throw extendError;

    const providerResponse = await fetch('https://api.paychangu.com/mobile-money/payments/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        mobile,
        mobile_money_operator_ref_id: operatorReferences[body.operator],
        amount: Number(payment.amount),
        charge_id: payment.provider_tx_ref,
        email: body.email.trim(),
        first_name: firstName,
        last_name: lastName
      })
    });
    const providerBody: unknown = await providerResponse.json().catch(() => null);

    if (!providerResponse.ok) {
      const error = getProviderError(providerBody, 'PayChangu could not start the mobile-money prompt.');
      if (providerResponse.status >= 400 && providerResponse.status < 500) {
        const { error: updateError } = await admin
          .from('payments')
          .update({ status: 'failed', failure_reason: error.slice(0, 500) })
          .eq('id', payment.id)
          .eq('status', 'pending');
        if (updateError) throw updateError;
      }
      return jsonResponse({ error }, providerResponse.status >= 500 ? 502 : 400);
    }

    const responseData = typeof providerBody === 'object' && providerBody !== null
      ? providerBody as Record<string, unknown>
      : {};
    const oldMetadata = typeof payment.provider_metadata === 'object' && payment.provider_metadata !== null
      ? payment.provider_metadata as Record<string, unknown>
      : {};
    const { error: metadataError } = await admin
      .from('payments')
      .update({
        provider_metadata: {
          ...oldMetadata,
          mobile_money_operator: body.operator,
          initiation_status: String(responseData.status ?? 'accepted'),
          initiation_message: typeof responseData.message === 'string' ? responseData.message : null
        }
      })
      .eq('id', payment.id)
      .eq('status', 'pending');
    if (metadataError) throw metadataError;

    return jsonResponse({
      status: 'pending',
      paymentId: payment.id,
      expiresAt: extension?.expires_at ?? order.expires_at
    });
  } catch (error) {
    console.error('PayChangu initiation error:', error instanceof Error ? error.message : 'Unknown error');
    return jsonResponse({
      error: error instanceof Error ? error.message : 'Could not start the mobile-money payment.'
    }, 500);
  }
});
