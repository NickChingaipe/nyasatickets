import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { toDatabaseCategorySlug } from '../data/categories';
import { resolveUserRole } from './roles';

const SUPABASE_URL = import.meta.env.SUPABASE_URL || '';
const PUBLISHABLE_KEY = import.meta.env.PUBLISHABLE_KEY || '';

// Check if valid client credentials are provided
export const isSupabaseConfigured = Boolean(
  SUPABASE_URL &&
  PUBLISHABLE_KEY &&
  PUBLISHABLE_KEY.length > 20
);

// Instantiate Supabase client safely with persistence
let client: SupabaseClient | null = null;

export const getSupabaseClient = (): SupabaseClient => {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
  if (!client) {
    client = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
    });
  }
  return client;
};

const toTimestamp = (date: unknown, time: unknown): string | null => {
  if (!date) return null;
  const dateText = String(date);
  const timeText = String(time || '00:00');
  const timestamp = new Date(`${dateText}T${timeText}`);
  return Number.isNaN(timestamp.getTime()) ? null : timestamp.toISOString();
};

const parseAgeRestriction = (value: unknown): number | null => {
  const match = String(value || '').match(/\d+/);
  return match ? Number(match[0]) : null;
};

const getErrorMessage = (error: unknown, fallback: string): string => {
  if (error instanceof Error) return error.message;
  if (
    typeof error === 'object'
    && error !== null
    && 'message' in error
    && typeof error.message === 'string'
  ) {
    return error.message;
  }
  return fallback;
};

const getFunctionErrorMessage = async (error: unknown, fallback: string): Promise<string> => {
  if (typeof error === 'object' && error !== null && 'context' in error) {
    const context = error.context;
    if (context instanceof Response) {
      try {
        const body = await context.clone().json();
        if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
          return body.error;
        }
        if (typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string') {
          return body.message;
        }
      } catch {
        // Fall back to the Supabase Functions error when the response is not JSON.
      }
    }
  }
  return getErrorMessage(error, fallback);
};

/**
 * Service methods mapped directly to the actual Supabase database schema & RPC functions
 */
export const supabaseService = {
  // Identity & Auth
  async getCurrentSession() {
    if (!isSupabaseConfigured) return null;
    try {
      const { data, error } = await getSupabaseClient().auth.getSession();
      if (error) throw error;
      return data.session;
    } catch (err) {
      console.warn('Supabase getSession error:', err);
      return null;
    }
  },

  async signOut() {
    if (!isSupabaseConfigured) return { success: false, error: 'Supabase is not configured.' };
    try {
      const { error } = await getSupabaseClient().auth.signOut();
      if (error) throw error;
      return { success: true };
    } catch (err) {
      console.warn('Supabase signOut error:', err);
      return { success: false, error: err instanceof Error ? err.message : 'Sign out failed.' };
    }
  },

  async getProfile(userId: string) {
    if (!isSupabaseConfigured) return null;
    try {
      const { data, error } = await getSupabaseClient()
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();
      if (error) throw error;
      return data;
    } catch (err) {
      console.warn('Supabase getProfile error:', err);
      return null;
    }
  },

  async getUserRole(userId: string) {
    if (!isSupabaseConfigured) return null;
    try {
      const client = getSupabaseClient();
      const { data, error } = await client
        .from('user_roles')
        .select('role')
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;

      const { data: membership, error: membershipError } = await client
        .from('organizer_members')
        .select('id')
        .eq('user_id', userId)
        .eq('status', 'active')
        .in('role', ['owner', 'admin', 'event_manager'])
        .limit(1)
        .maybeSingle();
      if (membershipError) throw membershipError;
      return resolveUserRole(data?.role, Boolean(membership));
    } catch (err) {
      console.warn('Supabase getUserRole error:', err);
      return null;
    }
  },

  async updateProfile(userId: string, updates: {
    full_name: string;
    phone: string;
    city: string;
    bio: string;
    notification_email: boolean;
    notification_sms: boolean;
    saved_event_ids: string[];
    preferred_payment: 'airtel_money' | 'tnm_mpamba' | 'card';
  }) {
    if (!isSupabaseConfigured) return { success: false, error: 'Supabase is not configured.' };
    try {
      const client = getSupabaseClient();
      const { data: authData, error: authError } = await client.auth.getUser();
      if (authError) throw authError;
      if (!authData.user || authData.user.id !== userId) {
        throw new Error('You can only update your own profile.');
      }
      const { error: metadataError } = await client.auth.updateUser({
        data: {
          full_name: updates.full_name,
          phone: updates.phone,
          city: updates.city,
          bio: updates.bio,
          notification_email: updates.notification_email,
          notification_sms: updates.notification_sms,
          saved_event_ids: updates.saved_event_ids,
          preferred_payment: updates.preferred_payment
        }
      });
      if (metadataError) throw metadataError;
      const { error } = await client
        .from('profiles')
        .upsert({
          id: userId,
          display_name: updates.full_name,
          phone: updates.phone
        }, { onConflict: 'id' });
      if (error) throw error;
      return { success: true };
    } catch (err) {
      console.warn('Supabase updateProfile error:', err);
      return { success: false, error: err instanceof Error ? err.message : 'Profile update failed.' };
    }
  },

  async updateAuthEmail(email: string) {
    if (!isSupabaseConfigured) return { success: false, error: 'Supabase is not configured.' };
    try {
      const { data, error } = await getSupabaseClient().auth.updateUser({ email });
      if (error) throw error;
      return { success: true, email: data.user.email };
    } catch (err) {
      console.warn('Supabase update email error:', err);
      return { success: false, error: err instanceof Error ? err.message : 'Email update failed.' };
    }
  },

  async changePassword(password: string) {
    if (!isSupabaseConfigured) return { success: false, error: 'Supabase is not configured.' };
    try {
      const { error } = await getSupabaseClient().auth.updateUser({ password });
      if (error) throw error;
      return { success: true };
    } catch (err) {
      console.warn('Supabase password update error:', err);
      return { success: false, error: err instanceof Error ? err.message : 'Password update failed.' };
    }
  },

  async requestPasswordReset(email: string) {
    if (!isSupabaseConfigured) return { success: false, error: 'Supabase is not configured.' };
    try {
      const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin
      });
      if (error) throw error;
      return { success: true };
    } catch (err) {
      console.warn('Password reset request error:', err);
      return { success: false, error: err instanceof Error ? err.message : 'Could not send a password reset link.' };
    }
  },

  async fetchCustomerOrders(userId: string) {
    if (!isSupabaseConfigured) return { success: false, data: null, error: 'Supabase is not configured.' };
    try {
      const { data, error } = await getSupabaseClient()
        .from('orders')
        .select('*, events(*, venues(*)), order_items(*), payments(id, status, created_at)')
        .eq('customer_id', userId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return { success: true, data, error: null };
    } catch (err) {
      console.warn('Supabase fetchCustomerOrders error:', err);
      return { success: false, data: null, error: err instanceof Error ? err.message : 'Could not load orders.' };
    }
  },

  // Events RPCs
  async fetchEvents() {
    if (!isSupabaseConfigured) return null;
    try {
      const { data, error } = await getSupabaseClient()
        .from('events')
        .select(`
          *,
          venues (*),
          event_categories (*),
          event_ticket_types (*)
        `)
        .eq('status', 'published')
        .order('starts_at', { ascending: true });
      if (error) throw error;
      return data;
    } catch (err) {
      console.warn('Supabase fetchEvents error:', err);
      return null;
    }
  },

  async fetchOrganizerEvents(userId: string) {
    if (!isSupabaseConfigured) return { success: false, data: null, error: 'Supabase is not configured.' };
    try {
      const { data, error } = await getSupabaseClient()
        .from('events')
        .select('*, venues(*), event_categories(*), event_ticket_types(*)')
        .eq('organizer_id', userId)
        .order('starts_at', { ascending: true });
      if (error) throw error;
      return { success: true, data, error: null };
    } catch (err) {
      console.warn('Supabase fetchOrganizerEvents error:', err);
      return { success: false, data: null, error: err instanceof Error ? err.message : 'Could not load organizer events.' };
    }
  },

  async fetchOrganizerVenues(userId: string) {
    if (!isSupabaseConfigured) return { success: false, data: null, error: 'Supabase is not configured.' };
    try {
      const { data, error } = await getSupabaseClient()
        .from('venues')
        .select('*')
        .eq('organizer_id', userId)
        .order('name', { ascending: true });
      if (error) throw error;
      return { success: true, data, error: null };
    } catch (err) {
      console.warn('Supabase fetchOrganizerVenues error:', err);
      return { success: false, data: null, error: err instanceof Error ? err.message : 'Could not load venues.' };
    }
  },

  async fetchOrganizerApplication() {
    if (!isSupabaseConfigured) return { success: false, data: null, error: 'Supabase is not configured.' };
    try {
      const client = getSupabaseClient();
      const { data: authData, error: authError } = await client.auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error('Sign in to load your organizer application.');

      const { data, error } = await client
        .from('organizer_applications')
        .select('*')
        .eq('applicant_id', authData.user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      const { data: documentRows, error: documentsError } = data?.id
        ? await client.from('organizer_documents').select('*').eq('application_id', data.id).order('uploaded_at', { ascending: false })
        : { data: [], error: null };
      if (documentsError) throw documentsError;
      const documents = (documentRows || []).map(document => ({
        id: String(document.id),
        name: document.original_filename || 'Uploaded document',
        size: `${Math.ceil(Number(document.file_size_bytes || 0) / 1024)} KB`,
        sizeBytes: Number(document.file_size_bytes || 0),
        type: document.mime_type || 'Document',
        documentType: document.document_type,
        uploadedAt: document.uploaded_at || '',
        fileUrl: document.storage_path
      }));
      return { success: true, data: data ? { ...data, documents } : { status: 'draft', documents }, error: null };
    } catch (err) {
      console.warn('Supabase fetchOrganizerApplication error:', err);
      return { success: false, data: null, error: err instanceof Error ? err.message : 'Could not load organizer application.' };
    }
  },

  async submitOrganizerApplication(application: {
    application_id?: string;
    display_name: string;
    legal_name: string;
    organizer_type: string;
    registration_number: string | null;
    contact_email: string;
    contact_phone: string;
    address: string | null;
    website: string | null;
    social_links: {
      instagram?: string;
      facebook?: string;
      twitter?: string;
    };
    description: string | null;
    documents: {
      id: string;
      document_type?: string;
      storage_path: string;
      original_filename: string;
      mime_type: string;
      file_size_bytes: number;
    }[];
  }) {
    if (!isSupabaseConfigured) return { success: false, error: 'Supabase is not configured.' };
    try {
      const requiredFields = [
        ['display name', application.display_name],
        ['legal name', application.legal_name],
        ['organizer type', application.organizer_type],
        ['contact email', application.contact_email],
        ['contact phone', application.contact_phone]
      ] as const;
      const missingField = requiredFields.find(([, value]) => !value.trim());
      if (missingField) throw new Error(`Please provide the ${missingField[0]}.`);

      const { data: authData, error: authError } = await getSupabaseClient().auth.getUser();
      if (authError) throw authError;
      if (!authData.user) throw new Error('Sign in before submitting an organizer application.');

      const client = getSupabaseClient();
      const values = {
        applicant_id: authData.user.id,
        display_name: application.display_name.trim(),
        legal_name: application.legal_name.trim(),
        organizer_type: application.organizer_type.trim(),
        registration_number: application.registration_number?.trim() || null,
        contact_email: application.contact_email.trim(),
        contact_phone: application.contact_phone.trim(),
        address: application.address?.trim() || null,
        website: application.website?.trim() || null,
        social_links: application.social_links || {},
        description: application.description?.trim() || null,
        status: 'submitted',
        reviewed_by: null,
        reviewed_at: null,
        admin_notes: null
      };

      const saveExistingApplication = async (existing: any) => {
        if (existing.status === 'approved') {
          throw new Error('Your organizer application has already been approved.');
        }
        if (existing.status === 'under_review') return existing;

        const isResubmission = existing.status === 'rejected';
        const { data: updatedApplication, error: updateError } = await client
          .from('organizer_applications')
          .update({
            ...values,
            submitted_at: isResubmission
              ? new Date().toISOString()
              : existing.submitted_at || existing.created_at
          })
          .eq('id', existing.id)
          .eq('applicant_id', authData.user.id)
          .select('*')
          .single();
        if (updateError) throw updateError;
        return updatedApplication;
      };

      let data: any;
      if (application.application_id) {
        const { data: existing, error: existingError } = await client
          .from('organizer_applications')
          .select('*')
          .eq('id', application.application_id)
          .eq('applicant_id', authData.user.id)
          .single();
        if (existingError) throw existingError;
        data = await saveExistingApplication(existing);
      } else {
        const { data: existing, error: existingError } = await client
          .from('organizer_applications')
          .select('*')
          .eq('applicant_id', authData.user.id)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (existingError) throw existingError;

        if (existing) {
          data = await saveExistingApplication(existing);
        } else {
          const { data: insertedApplication, error: insertError } = await client
            .from('organizer_applications')
            .insert({ ...values, submitted_at: new Date().toISOString() })
            .select('*')
            .single();
          if (insertError?.code === '23505') {
            const { data: concurrentApplication, error: retryError } = await client
              .from('organizer_applications')
              .select('*')
              .eq('applicant_id', authData.user.id)
              .order('created_at', { ascending: false })
              .limit(1)
              .maybeSingle();
            if (retryError) throw retryError;
            if (!concurrentApplication) throw insertError;
            data = await saveExistingApplication(concurrentApplication);
          } else {
            if (insertError) throw insertError;
            data = insertedApplication;
          }
        }
      }

      const pendingDocuments = application.documents
        .filter(document => document.id === document.storage_path);
      const { data: existingDocuments, error: existingDocumentsError } = await client
        .from('organizer_documents')
        .select('storage_path')
        .eq('application_id', data.id);
      if (existingDocumentsError) throw existingDocumentsError;
      const existingStoragePaths = new Set((existingDocuments || []).map(document => document.storage_path));
      const documentRows = pendingDocuments
        .filter(document => !existingStoragePaths.has(document.storage_path))
        .map(document => ({
          application_id: data.id,
          document_type: document.document_type || 'national_id',
          storage_path: document.storage_path,
          original_filename: document.original_filename,
          mime_type: document.mime_type || null,
          file_size_bytes: document.file_size_bytes || null
        }));
      let savedDocuments: any[] = [];
      if (documentRows.length) {
        const { data: insertedDocuments, error: documentsError } = await client
          .from('organizer_documents')
          .insert(documentRows)
          .select('*');
        if (documentsError) throw documentsError;
        savedDocuments = insertedDocuments || [];
      }
      const documents = application.documents.map(document => {
        const savedDocument = savedDocuments.find(saved => saved.storage_path === document.storage_path);
        return savedDocument ? { ...document, id: String(savedDocument.id) } : document;
      });
      return { success: true, data: { ...data, documents } };
    } catch (err) {
      console.warn('Supabase submitOrganizerApplication error:', err);
      return { success: false, error: getErrorMessage(err, 'Could not submit organizer application.') };
    }
  },

  async uploadOrganizerEventImage(userId: string, file: File) {
    if (!isSupabaseConfigured) return { success: false, error: 'Supabase is not configured.' };
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      return { success: false, error: 'Choose a JPEG, PNG, or WebP image.' };
    }
    if (file.size > 5 * 1024 * 1024) {
      return { success: false, error: 'Event images must be 5 MB or smaller.' };
    }
    try {
      const client = getSupabaseClient();
      const { data: authData, error: authError } = await client.auth.getUser();
      if (authError) throw authError;
      if (!authData.user || authData.user.id !== userId) {
        throw new Error('Sign in with the organizer account to upload event images.');
      }

      const filename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const path = `${userId}/${crypto.randomUUID()}-${filename}`;
      const { data, error } = await client.storage
        .from('event-images')
        .upload(path, file, {
          upsert: false,
          contentType: file.type,
          cacheControl: '3600'
        });
      if (error) throw error;
      const { data: publicUrl } = client.storage.from('event-images').getPublicUrl(data.path);
      return { success: true, path: data.path, url: publicUrl.publicUrl };
    } catch (err) {
      console.warn('Supabase uploadOrganizerEventImage error:', err);
      return { success: false, error: err instanceof Error ? err.message : 'Event image upload failed.' };
    }
  },

  async uploadOrganizerDocument(userId: string, file: File) {
    if (!isSupabaseConfigured) return { success: false, error: 'Supabase is not configured.' };
    try {
      const path = `${userId}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const { data, error } = await getSupabaseClient()
        .storage
        .from('organizer-documents')
        .upload(path, file, { upsert: false, contentType: file.type || undefined });
      if (error) throw error;
      return { success: true, path: data.path };
    } catch (err) {
      console.warn('Supabase uploadOrganizerDocument error:', err);
      return { success: false, error: err instanceof Error ? err.message : 'Document upload failed.' };
    }
  },

  async deleteOrganizerDocument(userId: string, path: string) {
    if (!isSupabaseConfigured) return { success: false, error: 'Supabase is not configured.' };
    if (!path.startsWith(`${userId}/`)) return { success: false, error: 'Invalid document path.' };
    try {
      const { error } = await getSupabaseClient()
        .storage
        .from('organizer-documents')
        .remove([path]);
      if (error) throw error;
      const { error: documentError } = await getSupabaseClient()
        .from('organizer_documents')
        .delete()
        .eq('storage_path', path);
      if (documentError) throw documentError;
      return { success: true };
    } catch (err) {
      console.warn('Supabase deleteOrganizerDocument error:', err);
      return { success: false, error: err instanceof Error ? err.message : 'Document deletion failed.' };
    }
  },

  async createOrganizerVenue(userId: string, venue: Record<string, unknown>) {
    if (!isSupabaseConfigured) return { success: false, data: null, error: 'Supabase is not configured.' };
    try {
      const { data, error } = await getSupabaseClient()
        .from('venues')
        .insert({
          organizer_id: userId,
          name: venue.name,
          city: venue.city,
          address: venue.address || null,
          capacity: venue.capacity || null
        })
        .select('*')
        .single();
      if (error) throw error;
      return { success: true, data, error: null };
    } catch (err) {
      console.warn('Supabase createOrganizerVenue error:', err);
      return { success: false, data: null, error: err instanceof Error ? err.message : 'Could not save venue.' };
    }
  },

  async createOrganizerEvent(userId: string, event: Record<string, any>) {
    if (!isSupabaseConfigured) return { success: false, data: null, error: 'Supabase is not configured.' };
    try {
      const { tiers, ...eventFields } = event;
      const categoryQuery = await getSupabaseClient()
        .from('event_categories')
        .select('id')
        .eq('slug', toDatabaseCategorySlug(String(eventFields.category || '')))
        .maybeSingle();
      if (categoryQuery.error) throw categoryQuery.error;
      if (!categoryQuery.data) throw new Error('The selected event category is not configured in Supabase.');
      const startAt = toTimestamp(eventFields.start_date, eventFields.start_time);
      const endAt = toTimestamp(eventFields.end_date, eventFields.end_time);
      if (!startAt || !endAt) throw new Error('Event start and end dates are required.');
      const eventSlug = `${String(eventFields.title || 'event')
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')}-${crypto.randomUUID().slice(0, 8)}`;
      const eventRow = {
        organizer_id: userId,
        created_by: userId,
        category_id: categoryQuery.data?.id || null,
        title: eventFields.title,
        slug: eventSlug,
        short_description: eventFields.tagline || null,
        description: eventFields.description || null,
        cover_image_path: eventFields.image_url || null,
        venue_id: eventFields.venue_id || null,
        starts_at: startAt,
        ends_at: endAt,
        doors_open_at: toTimestamp(eventFields.start_date, eventFields.doors_open),
        age_restriction: parseAgeRestriction(eventFields.age_restriction),
        terms_and_conditions: Array.isArray(eventFields.terms_and_conditions)
          ? eventFields.terms_and_conditions.join('\n')
          : eventFields.terms_and_conditions || null,
        status: 'draft'
      };
      const { data: createdEvent, error } = await getSupabaseClient()
        .from('events')
        .insert(eventRow)
        .select('*')
        .single();
      if (error) throw error;
      const tierRows = (tiers || []).map((tier: Record<string, any>) => ({
        event_id: createdEvent.id,
        name: tier.name,
        description: tier.description,
        price: tier.priceMWK,
        quantity_total: tier.totalQuantity,
        min_per_order: tier.minPerOrder,
        max_per_order: tier.maxPerOrder,
        sales_start_at: toTimestamp(tier.salesStartDate, '00:00'),
        sales_end_at: toTimestamp(tier.salesEndDate, '23:59'),
        is_active: tier.active
      }));
      if (tierRows.length) {
        const { error: tierError } = await getSupabaseClient().from('event_ticket_types').insert(tierRows);
        if (tierError) throw tierError;
      }
      return { success: true, data: createdEvent, error: null };
    } catch (err) {
      console.warn('Supabase createOrganizerEvent error:', err);
      return { success: false, data: null, error: err instanceof Error ? err.message : 'Could not create event.' };
    }
  },

  async updateOrganizerEvent(eventId: string, updates: Record<string, unknown>) {
    if (!isSupabaseConfigured) return { success: false, error: 'Supabase is not configured.' };
    try {
      const eventFields = updates as Record<string, any>;
      const startAt = toTimestamp(eventFields.start_date, eventFields.start_time);
      const endAt = toTimestamp(eventFields.end_date, eventFields.end_time);
      const categoryQuery = await getSupabaseClient()
        .from('event_categories')
        .select('id')
        .eq('slug', toDatabaseCategorySlug(String(eventFields.category || '')))
        .maybeSingle();
      if (categoryQuery.error) throw categoryQuery.error;
      if (!categoryQuery.data) throw new Error('The selected event category is not configured in Supabase.');
      const values = {
        category_id: categoryQuery.data?.id || null,
        title: eventFields.title,
        short_description: eventFields.tagline || null,
        description: eventFields.description || null,
        venue_id: eventFields.venue_id || null,
        starts_at: startAt,
        ends_at: endAt,
        doors_open_at: toTimestamp(eventFields.start_date, eventFields.doors_open),
        age_restriction: parseAgeRestriction(eventFields.age_restriction),
        cover_image_path: eventFields.image_url || null
      };
      const { error } = await getSupabaseClient().from('events').update(values).eq('id', eventId);
      if (error) throw error;
      return { success: true };
    } catch (err) {
      console.warn('Supabase updateOrganizerEvent error:', err);
      return { success: false, error: err instanceof Error ? err.message : 'Could not update event.' };
    }
  },

  async saveOrganizerTicketTier(tier: Record<string, any>) {
    if (!isSupabaseConfigured) return { success: false, data: null, error: 'Supabase is not configured.' };
    try {
      const values = {
        event_id: tier.eventId,
        name: tier.name,
        description: tier.description,
        price: tier.priceMWK,
        quantity_total: tier.totalQuantity,
        min_per_order: tier.minPerOrder,
        max_per_order: tier.maxPerOrder,
        sales_start_at: toTimestamp(tier.salesStartDate, '00:00'),
        sales_end_at: toTimestamp(tier.salesEndDate, '23:59'),
        is_active: tier.active
      };
      const query = tier.id
        ? getSupabaseClient().from('event_ticket_types').update(values).eq('id', tier.id)
        : getSupabaseClient().from('event_ticket_types').insert(values);
      const { data, error } = await query.select('*').single();
      if (error) throw error;
      return { success: true, data, error: null };
    } catch (err) {
      console.warn('Supabase saveOrganizerTicketTier error:', err);
      return { success: false, data: null, error: err instanceof Error ? err.message : 'Could not save ticket tier.' };
    }
  },

  async setOrganizerTicketTierActive(tierId: string, active: boolean) {
    if (!isSupabaseConfigured) return { success: false, error: 'Supabase is not configured.' };
    try {
      const { error } = await getSupabaseClient().from('event_ticket_types').update({ is_active: active }).eq('id', tierId);
      if (error) throw error;
      return { success: true };
    } catch (err) {
      console.warn('Supabase setOrganizerTicketTierActive error:', err);
      return { success: false, error: err instanceof Error ? err.message : 'Could not update ticket availability.' };
    }
  },

  async fetchOrganizerAttendees(userId: string) {
    if (!isSupabaseConfigured) return { success: false, data: null, error: 'Supabase is not configured.' };
    try {
      const { data, error } = await getSupabaseClient()
        .from('orders')
        .select('*, events!inner(id, title, organizer_id), order_items(*)')
        .eq('events.organizer_id', userId)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return { success: true, data, error: null };
    } catch (err) {
      console.warn('Supabase fetchOrganizerAttendees error:', err);
      return { success: false, data: null, error: err instanceof Error ? err.message : 'Could not load attendees.' };
    }
  },

  async fetchOrganizerStaff(userId: string) {
    if (!isSupabaseConfigured) return { success: false, data: null, error: 'Supabase is not configured.' };
    try {
      const client = getSupabaseClient();
      const { data: events, error: eventsError } = await client
        .from('events')
        .select('id')
        .eq('organizer_id', userId);
      if (eventsError) throw eventsError;

      const eventIds = (events || []).map(event => String(event.id));
      if (!eventIds.length) return { success: true, data: [], error: null };

      const { data, error } = await client
        .from('event_staff')
        .select('*, events(title)')
        .in('event_id', eventIds)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return { success: true, data, error: null };
    } catch (err) {
      console.warn('Supabase fetchOrganizerStaff error:', err);
      return { success: false, data: null, error: err instanceof Error ? err.message : 'Could not load event staff.' };
    }
  },

  async fetchAdminDashboard() {
    if (!isSupabaseConfigured) return { success: false, data: null, error: 'Supabase is not configured.' };
    try {
      const client = getSupabaseClient();
      const [
        profilesResult,
        organizersResult,
        eventsResult,
        applicationsResult,
        ordersResult,
        eventReviewsResult,
        applicationReviewsResult
      ] = await Promise.all([
        client.from('profiles').select('id', { count: 'exact', head: true }),
        client.from('organizers').select('id', { count: 'exact', head: true }),
        client.from('events')
          .select('*, venues(*), event_categories(*), event_ticket_types(*)')
          .order('created_at', { ascending: false }),
        client.from('organizer_applications').select('*').order('created_at', { ascending: false }),
        client.from('orders').select('total, status').in('status', ['confirmed', 'paid']),
        client.from('event_reviews').select('*').order('created_at', { ascending: false }),
        client.from('organizer_application_reviews').select('*').order('created_at', { ascending: false })
      ]);
      const queryError = profilesResult.error || organizersResult.error || eventsResult.error
        || applicationsResult.error || ordersResult.error || eventReviewsResult.error || applicationReviewsResult.error;
      if (queryError) throw queryError;

      const events = eventsResult.data || [];
      const applications = applicationsResult.data || [];
      const applicationIds = applications.map(application => application.id);
      const { data: documentRows, error: documentsError } = applicationIds.length
        ? await client.from('organizer_documents').select('*').in('application_id', applicationIds)
        : { data: [], error: null };
      if (documentsError) throw documentsError;
      const documentsWithUrls = await Promise.all((documentRows || []).map(async document => {
        const { data, error } = await client.storage
          .from('organizer-documents')
          .createSignedUrl(document.storage_path, 300);
        return {
          ...document,
          signed_url: error ? null : data.signedUrl,
          signed_url_error: error?.message || null
        };
      }));
      const documentsByApplication = new Map<string, typeof documentsWithUrls>();
      documentsWithUrls.forEach(document => {
        const applicationId = String(document.application_id);
        const existing = documentsByApplication.get(applicationId) || [];
        existing.push(document);
        documentsByApplication.set(applicationId, existing);
      });
      const applicationsWithDocuments = applications.map(application => ({
        ...application,
        documents: documentsByApplication.get(String(application.id)) || []
      }));
      const grossTicketSalesMWK = (ordersResult.data || []).reduce((total, order) => (
        order.status === 'confirmed' || order.status === 'paid'
          ? total + Number(order.total || 0)
          : total
      ), 0);

      return {
        success: true,
        data: {
          metrics: {
            totalCustomers: profilesResult.count || 0,
            totalOrganizers: organizersResult.count || 0,
            totalEvents: events.length,
            publishedEvents: events.filter(event => event.status === 'published').length,
            pendingEventApprovals: events.filter(event => event.status === 'pending_approval').length,
            pendingOrganizers: applications.filter(application => (
              application.status === 'submitted' || application.status === 'under_review'
            )).length,
            grossTicketSalesMWK
          },
          events,
          applications: applicationsWithDocuments,
          eventReviews: eventReviewsResult.data || [],
          applicationReviews: applicationReviewsResult.data || []
        },
        error: null
      };
    } catch (err) {
      console.warn('Supabase fetchAdminDashboard error:', err);
      return {
        success: false,
        data: null,
        error: err instanceof Error ? err.message : 'Could not load admin dashboard.'
      };
    }
  },

  async inviteOrganizerStaff(userId: string, staff: Record<string, any>) {
    if (!isSupabaseConfigured) return { success: false, data: null, error: 'Supabase is not configured.' };
    try {
      const { data, error } = await getSupabaseClient()
        .from('event_staff')
        .insert({
          event_id: staff.assignedEventId,
          name: staff.name,
          email: staff.email,
          phone: staff.phone,
          role: staff.role,
          status: 'invited'
        })
        .select('*')
        .single();
      if (error) throw error;
      return { success: true, data, error: null };
    } catch (err) {
      console.warn('Supabase inviteOrganizerStaff error:', err);
      return { success: false, data: null, error: err instanceof Error ? err.message : 'Could not invite staff member.' };
    }
  },

  async submitEventForReview(eventId: string) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }
    try {
      const { data, error } = await getSupabaseClient().rpc('submit_event_for_review', {
        event_id: eventId
      });
      if (error) throw error;
      return { success: true, data };
    } catch (err: any) {
      console.warn('submit_event_for_review error:', err);
      return { success: false, error: err.message };
    }
  },

  async reviewEvent(eventId: string, status: 'approved' | 'rejected', feedback?: string) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }
    try {
      const { data, error } = await getSupabaseClient().rpc('review_event', {
        event_id: eventId,
        review_status: status,
        review_feedback: feedback || ''
      });
      if (error) throw error;
      return { success: true, data };
    } catch (err: any) {
      console.warn('review_event error:', err);
      return { success: false, error: err.message };
    }
  },

  async publishEvent(eventId: string) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }
    try {
      const { data, error } = await getSupabaseClient().rpc('publish_event', {
        event_id: eventId
      });
      if (error) throw error;
      return { success: true, data };
    } catch (err: any) {
      console.warn('publish_event error:', err);
      return { success: false, error: err.message };
    }
  },

  // Organizers & Application RPCs
  async reviewOrganizerApplication(applicationId: string, status: 'approved' | 'rejected', feedback?: string) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }
    try {
      const { data, error } = await getSupabaseClient().rpc('review_organizer_application', {
        application_id: applicationId,
        review_status: status,
        review_feedback: feedback || ''
      });
      if (error) throw error;
      return { success: true, data };
    } catch (err: any) {
      console.warn('review_organizer_application error:', err);
      return { success: false, error: err.message };
    }
  },

  // Orders and Inventory RPCs
  async createTicketOrder(params: {
    eventId: string;
    items: Array<{ ticketTypeId: string; quantity: number }>;
    requestId: string;
  }) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }
    try {
      const { data, error } = await getSupabaseClient().rpc('create_ticket_order', {
        p_event_id: params.eventId,
        p_items: params.items.map(item => ({
          ticket_type_id: item.ticketTypeId,
          quantity: item.quantity
        })),
        p_request_id: params.requestId
      });
      if (error) throw error;
      return { success: true, data };
    } catch (err: any) {
      console.warn('create_ticket_order error:', err);
      return { success: false, error: err.message };
    }
  },

  async createPaymentAttempt(orderId: string) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }
    try {
      const { data, error } = await getSupabaseClient().rpc('create_payment_attempt', {
        p_order_id: orderId
      });
      if (error) throw error;
      return { success: true, data };
    } catch (err: any) {
      console.warn('create_payment_attempt error:', err);
      return { success: false, error: err.message };
    }
  },

  async initiatePaychanguPayment(params: {
    paymentId: string;
    operator: 'airtel' | 'mpamba';
    phone: string;
    email: string;
    fullName: string;
  }) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }
    try {
      const { data, error } = await getSupabaseClient().functions.invoke('paychangu-initiate', {
        body: params
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return { success: true, data };
    } catch (err) {
      console.warn('PayChangu initiation error:', err);
      return { success: false, error: await getFunctionErrorMessage(err, 'Could not start the mobile-money prompt.') };
    }
  },

  async verifyPaychanguPayment(paymentId: string) {
    if (!isSupabaseConfigured) {
      return { success: false, error: 'Supabase is not configured.' };
    }
    try {
      const { data, error } = await getSupabaseClient().functions.invoke('paychangu-status', {
        body: { paymentId }
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return { success: true, data };
    } catch (err) {
      console.warn('PayChangu verification error:', err);
      return { success: false, error: await getFunctionErrorMessage(err, 'Could not verify the mobile-money payment.') };
    }
  }
};
