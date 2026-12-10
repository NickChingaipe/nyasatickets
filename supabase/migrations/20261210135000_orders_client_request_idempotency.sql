ALTER TABLE public.orders
ADD COLUMN IF NOT EXISTS client_request_id UUID;

CREATE UNIQUE INDEX IF NOT EXISTS orders_customer_client_request_id_uidx
ON public.orders (customer_id, client_request_id)
WHERE client_request_id IS NOT NULL;
