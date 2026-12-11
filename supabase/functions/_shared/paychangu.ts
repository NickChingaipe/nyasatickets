import { createClient } from 'npm:@supabase/supabase-js@2';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

export const jsonResponse = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });

export const createAdminClient = () => {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error('Supabase Edge Function environment is incomplete.');
  }
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  });
};

export const getAuthenticatedUser = async (request: Request) => {
  const authorization = request.headers.get('Authorization');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!authorization || !supabaseUrl || !anonKey) {
    throw new Error('Authentication is required.');
  }
  const client = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { autoRefreshToken: false, persistSession: false }
  });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error('Authentication is required.');
  return data.user;
};

export const getPayChanguSecret = () => {
  const secret = Deno.env.get('PAYCHANGU_SECRET_KEY');
  if (!secret) throw new Error('PayChangu is not configured on the server.');
  return secret;
};

export const getProviderError = (body: unknown, fallback: string) => {
  if (typeof body !== 'object' || body === null) return fallback;
  const data = body as Record<string, unknown>;
  if (typeof data.message === 'string') return data.message;
  if (typeof data.error === 'string') return data.error;

  const errors = data.errors;
  if (typeof errors === 'object' && errors !== null) {
    const messages = Object.entries(errors as Record<string, unknown>)
      .flatMap(([field, value]) => {
        const details = Array.isArray(value) ? value : [value];
        return details
          .filter((detail): detail is string => typeof detail === 'string')
          .map(detail => `${field}: ${detail}`);
      });
    if (messages.length) return messages.join('; ');
  }

  return fallback;
};
