CREATE OR REPLACE FUNCTION public.finalize_paychangu_payment(
    p_payment_id UUID,
    p_provider_transaction_id TEXT,
    p_verified_charge_id TEXT,
    p_verified_amount NUMERIC,
    p_verified_currency TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_order public.orders%ROWTYPE;
    v_payment public.payments%ROWTYPE;
    v_expected_quantity INTEGER;
    v_active_quantity INTEGER;
    v_inventory RECORD;
    v_updated_rows INTEGER;
    v_transaction_id TEXT;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role' THEN
        RAISE EXCEPTION 'Service role required';
    END IF;

    IF p_payment_id IS NULL
       OR p_verified_charge_id IS NULL
       OR p_verified_amount IS NULL
       OR p_verified_currency IS NULL THEN
        RAISE EXCEPTION 'Verified payment details are required';
    END IF;

    SELECT o.*
    INTO v_order
    FROM public.orders AS o
    JOIN public.payments AS p ON p.order_id = o.id
    WHERE p.id = p_payment_id
    FOR UPDATE OF o;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment or order not found';
    END IF;

    SELECT p.*
    INTO v_payment
    FROM public.payments AS p
    WHERE p.id = p_payment_id
    FOR UPDATE;

    IF v_payment.provider <> 'paychangu' THEN
        RAISE EXCEPTION 'Unsupported payment provider';
    END IF;

    IF v_payment.status = 'succeeded' THEN
        RETURN pg_catalog.jsonb_build_object(
            'status', 'succeeded',
            'order_id', v_order.id,
            'already_finalized', TRUE
        );
    END IF;

    IF v_payment.status <> 'pending' THEN
        RAISE EXCEPTION 'Payment is not pending';
    END IF;

    IF p_verified_charge_id <> v_payment.provider_tx_ref THEN
        RAISE EXCEPTION 'Verified charge reference does not match the payment';
    END IF;

    IF p_verified_amount <> v_payment.amount
       OR pg_catalog.upper(pg_catalog.btrim(p_verified_currency))
          <> pg_catalog.upper(pg_catalog.btrim(v_payment.currency::TEXT)) THEN
        RAISE EXCEPTION 'Verified amount or currency does not match the payment';
    END IF;

    IF v_order.status <> 'pending_payment'
       OR v_order.expires_at <= pg_catalog.now() THEN
        RAISE EXCEPTION 'Order is no longer available for settlement';
    END IF;

    SELECT COALESCE(pg_catalog.sum(oi.quantity), 0)::INTEGER
    INTO v_expected_quantity
    FROM public.order_items AS oi
    WHERE oi.order_id = v_order.id;

    SELECT COALESCE(pg_catalog.sum(r.quantity), 0)::INTEGER
    INTO v_active_quantity
    FROM public.ticket_inventory_reservations AS r
    JOIN public.order_items AS oi ON oi.id = r.order_item_id
    WHERE oi.order_id = v_order.id
      AND r.status = 'active';

    IF v_expected_quantity = 0 OR v_active_quantity <> v_expected_quantity
       OR EXISTS (
           SELECT 1
           FROM public.order_items AS oi
           LEFT JOIN LATERAL (
               SELECT COALESCE(pg_catalog.sum(r.quantity), 0)::INTEGER AS quantity
               FROM public.ticket_inventory_reservations AS r
               WHERE r.order_item_id = oi.id
                 AND r.status = 'active'
           ) AS active_reservations ON TRUE
           WHERE oi.order_id = v_order.id
             AND active_reservations.quantity <> oi.quantity
       ) THEN
        RAISE EXCEPTION 'Active ticket reservations do not match the order';
    END IF;

    FOR v_inventory IN
        SELECT oi.ticket_type_id, pg_catalog.sum(r.quantity)::INTEGER AS quantity
        FROM public.order_items AS oi
        JOIN public.ticket_inventory_reservations AS r ON r.order_item_id = oi.id
        WHERE oi.order_id = v_order.id
          AND r.status = 'active'
        GROUP BY oi.ticket_type_id
        ORDER BY oi.ticket_type_id
    LOOP
        UPDATE public.event_ticket_types AS t
        SET quantity_reserved = t.quantity_reserved - v_inventory.quantity,
            quantity_sold = t.quantity_sold + v_inventory.quantity
        WHERE t.id = v_inventory.ticket_type_id
          AND t.quantity_reserved >= v_inventory.quantity;

        GET DIAGNOSTICS v_updated_rows = ROW_COUNT;
        IF v_updated_rows <> 1 THEN
            RAISE EXCEPTION 'Reserved ticket inventory is inconsistent';
        END IF;
    END LOOP;

    UPDATE public.ticket_inventory_reservations AS r
    SET status = 'consumed',
        consumed_at = pg_catalog.now()
    FROM public.order_items AS oi
    WHERE oi.id = r.order_item_id
      AND oi.order_id = v_order.id
      AND r.status = 'active';

    v_transaction_id := COALESCE(
        NULLIF(pg_catalog.btrim(p_provider_transaction_id), ''),
        v_payment.provider_tx_ref
    );

    UPDATE public.payments
    SET status = 'succeeded',
        provider_transaction_id = v_transaction_id,
        failure_reason = NULL,
        verified_at = pg_catalog.now()
    WHERE id = p_payment_id;

    UPDATE public.orders
    SET status = 'paid',
        paid_at = pg_catalog.now()
    WHERE id = v_order.id;

    RETURN pg_catalog.jsonb_build_object(
        'status', 'succeeded',
        'order_id', v_order.id,
        'already_finalized', FALSE
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.finalize_paychangu_payment(UUID, TEXT, TEXT, NUMERIC, TEXT)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_paychangu_payment(UUID, TEXT, TEXT, NUMERIC, TEXT)
TO service_role;

CREATE OR REPLACE FUNCTION public.extend_paychangu_checkout(p_payment_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
    v_order public.orders%ROWTYPE;
    v_payment public.payments%ROWTYPE;
    v_expires_at TIMESTAMPTZ;
BEGIN
    IF COALESCE(auth.role(), '') <> 'service_role' THEN
        RAISE EXCEPTION 'Service role required';
    END IF;

    SELECT o.*
    INTO v_order
    FROM public.orders AS o
    JOIN public.payments AS p ON p.order_id = o.id
    WHERE p.id = p_payment_id
    FOR UPDATE OF o;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment or order not found';
    END IF;

    SELECT p.*
    INTO v_payment
    FROM public.payments AS p
    WHERE p.id = p_payment_id
    FOR UPDATE;

    IF v_payment.provider <> 'paychangu'
       OR v_payment.status <> 'pending'
       OR v_order.status <> 'pending_payment'
       OR v_order.expires_at <= pg_catalog.now() THEN
        RAISE EXCEPTION 'Payment order is no longer available';
    END IF;

    v_expires_at := GREATEST(
        v_order.expires_at,
        pg_catalog.now() + INTERVAL '15 minutes'
    );

    UPDATE public.orders
    SET expires_at = v_expires_at
    WHERE id = v_order.id;

    UPDATE public.ticket_inventory_reservations AS r
    SET expires_at = v_expires_at
    FROM public.order_items AS oi
    WHERE oi.id = r.order_item_id
      AND oi.order_id = v_order.id
      AND r.status = 'active';

    RETURN pg_catalog.jsonb_build_object(
        'status', 'extended',
        'expires_at', v_expires_at
    );
END;
$function$;

REVOKE ALL ON FUNCTION public.extend_paychangu_checkout(UUID)
FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.extend_paychangu_checkout(UUID)
TO service_role;
