import React, { useEffect, useState } from 'react';
import { 
  ShieldCheck, 
  Building, 
  FileCheck, 
  Activity, 
  Database, 
  Lock, 
  UserCheck, 
  AlertCircle,
  ExternalLink,
  RefreshCw
} from 'lucide-react';
import { AdminOverviewSection } from './AdminOverviewSection';
import { AdminOrganizerVerificationSection } from './AdminOrganizerVerificationSection';
import { AdminEventModerationSection } from './AdminEventModerationSection';
import { 
  AdminPlatformMetrics, 
  OrganizerApplication, 
  OrganizerReviewRecord, 
  EventReviewRecord, 
  OrganizerEvent,
  UserProfile,
} from '../../types';
import { isSupabaseConfigured, supabaseService } from '../../lib/supabase';
import { toAppCategoryId } from '../../data/categories';

const relation = (value: any) => Array.isArray(value) ? value[0] || {} : value || {};

const mapAdminEvent = (row: any): OrganizerEvent => {
  const venue = relation(row.venues);
  const category = relation(row.event_categories);
  const tiers = (row.event_ticket_types || []).map((tier: any) => ({
    id: String(tier.id),
    eventId: String(tier.event_id || row.id),
    name: tier.name || '',
    description: tier.description || '',
    priceMWK: Number(tier.price ?? tier.price_mwk ?? 0),
    currency: 'MWK' as const,
    totalQuantity: Number(tier.quantity_total ?? tier.quantity ?? 0),
    soldQuantity: Number(tier.quantity_sold ?? tier.sold_quantity ?? 0),
    reservedQuantity: Number(tier.quantity_reserved ?? tier.reserved_quantity ?? 0),
    minPerOrder: Number(tier.min_per_order || 1),
    maxPerOrder: Number(tier.max_per_order || 10),
    salesStartDate: String(tier.sales_start_at || tier.sales_start_date || '').slice(0, 10),
    salesEndDate: String(tier.sales_end_at || tier.sales_end_date || '').slice(0, 10),
    active: tier.is_active ?? tier.active ?? true
  }));
  const startsAt = row.starts_at ? new Date(row.starts_at) : null;
  const endsAt = row.ends_at ? new Date(row.ends_at) : null;
  const doorsAt = row.doors_open_at ? new Date(row.doors_open_at) : null;
  const eventStatus = ['draft', 'pending_approval', 'approved', 'published', 'rejected', 'cancelled'].includes(row.status)
    ? row.status
    : 'draft';

  return {
    id: String(row.id),
    organizationId: String(row.organizer_id || ''),
    title: row.title || '',
    tagline: row.short_description || row.tagline || '',
    description: row.description || '',
    category: ['music', 'cultural', 'theatre', 'nightlife', 'sports', 'conferences'].includes(category.slug || category.name || row.category)
      ? category.slug || category.name || row.category
      : 'music',
    city: venue.city || row.city || '',
    venueId: String(row.venue_id || venue.id || ''),
    venueName: venue.name || row.venue_name || '',
    startDate: startsAt && !Number.isNaN(startsAt.getTime())
      ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Blantyre' }).format(startsAt)
      : '',
    startTime: startsAt && !Number.isNaN(startsAt.getTime())
      ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Blantyre', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(startsAt)
      : '',
    endDate: endsAt && !Number.isNaN(endsAt.getTime())
      ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Blantyre' }).format(endsAt)
      : '',
    endTime: endsAt && !Number.isNaN(endsAt.getTime())
      ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Blantyre', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(endsAt)
      : '',
    doorsOpen: doorsAt && !Number.isNaN(doorsAt.getTime())
      ? new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Blantyre', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(doorsAt)
      : row.doors_open || '',
    ageRestriction: row.age_restriction ? `${row.age_restriction}+` : '',
    status: eventStatus,
    statusNotes: row.status_notes || row.review_feedback || '',
    image: row.cover_image_path || row.image_url || '',
    ticketsSold: tiers.reduce((sum: number, tier: any) => sum + tier.soldQuantity, 0),
    capacity: tiers.reduce((sum: number, tier: any) => sum + tier.totalQuantity, 0),
    grossRevenueMWK: 0,
    tiers,
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || ''
  };
};

const mapAdminApplication = (row: any): OrganizerApplication => ({
  id: String(row.id),
  organizationName: row.display_name || '',
  legalName: row.legal_name || '',
  organizationType: row.organizer_type || '',
  registrationNumber: row.registration_number || '',
  email: row.contact_email || '',
  phone: row.contact_phone || '',
  physicalAddress: row.address || '',
  city: row.city || '',
  website: row.website || '',
  socialLinks: row.social_links || {},
  description: row.description || '',
  documents: (row.documents || []).map((document: any) => {
    const sizeBytes = Number(document.file_size_bytes || 0);
    return {
      id: String(document.id),
      name: document.original_filename || 'Uploaded document',
      size: `${Math.ceil(sizeBytes / 1024)} KB`,
      sizeBytes,
      type: document.mime_type || 'Document',
      documentType: document.document_type || 'national_id',
      uploadedAt: document.uploaded_at || '',
      fileUrl: document.signed_url || undefined,
      documentError: document.signed_url_error || undefined
    };
  }),
  status: row.status || 'submitted',
  submittedAt: row.submitted_at || row.created_at || '',
  reviewedAt: row.reviewed_at || undefined,
  reviewFeedback: row.admin_notes || row.review_feedback || undefined,
  reviewedBy: row.reviewed_by || undefined
});

const formatTimestamp = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat('en-MW', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

interface AdminPortalViewProps {
  currentUser: UserProfile;
  onSwitchToAdminRole?: () => void;
  onShowToast: (message: string) => void;
}

export type AdminTab = 'overview' | 'organizers' | 'events';

export const AdminPortalView: React.FC<AdminPortalViewProps> = ({
  currentUser,
  onSwitchToAdminRole,
  onShowToast
}) => {
  const [currentTab, setCurrentTab] = useState<AdminTab>('overview');
  
  // Data State
  const [metrics, setMetrics] = useState<AdminPlatformMetrics>({
    totalCustomers: 0,
    totalOrganizers: 0,
    totalEvents: 0,
    publishedEvents: 0,
    pendingEventApprovals: 0,
    pendingOrganizers: 0,
    grossTicketSalesMWK: 0
  });
  const [applications, setApplications] = useState<OrganizerApplication[]>([]);
  const [organizerReviewHistory, setOrganizerReviewHistory] = useState<OrganizerReviewRecord[]>([]);
  const [moderationEvents, setModerationEvents] = useState<OrganizerEvent[]>([]);
  const [eventReviewHistory, setEventReviewHistory] = useState<EventReviewRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<any[]>([]);
  const [dashboardLoadError, setDashboardLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshIndex, setRefreshIndex] = useState(0);

  const isAdminUser = currentUser.role === 'admin' || currentUser.role === 'super_admin' || currentUser.isAdmin;

  useEffect(() => {
    if (!isAdminUser) return;
    let active = true;
    const loadDashboard = async () => {
      setIsLoading(true);
      const result = await supabaseService.fetchAdminDashboard();
      if (!active) return;
      if (!result.success || !result.data) {
        setDashboardLoadError(result.error || 'Could not load admin dashboard.');
        setIsLoading(false);
        return;
      }

      const events = result.data.events || [];
      const applications = result.data.applications || [];
      const eventById = new Map(events.map((event: any) => [String(event.id), event]));
      const applicationById = new Map(applications.map((application: any) => [String(application.id), application]));
      setMetrics(result.data.metrics);
      setModerationEvents(events.map(mapAdminEvent));
      setApplications(applications.map(mapAdminApplication));
      setEventReviewHistory((result.data.eventReviews || [])
        .filter((review: any) => ['approved', 'rejected'].includes(String(review.new_status).toLowerCase()))
        .map((review: any) => {
          const event = eventById.get(String(review.event_id));
          return {
            id: String(review.id),
            eventId: String(review.event_id),
            eventTitle: event?.title || '',
            organizerName: event?.organizer_name || '',
            reviewerName: 'Administrator',
            status: String(review.new_status).toLowerCase() === 'approved' ? 'approved' : 'rejected',
            reason: review.notes || '',
            reviewedAt: formatTimestamp(review.created_at || '')
          };
        }));
      setOrganizerReviewHistory((result.data.applicationReviews || [])
        .filter((review: any) => ['approved', 'rejected'].includes(String(review.new_status).toLowerCase()))
        .map((review: any) => {
          const application = applicationById.get(String(review.application_id));
          return {
            id: String(review.id),
            applicationId: String(review.application_id),
            organizationName: application?.display_name || '',
            reviewerName: 'Administrator',
            status: String(review.new_status).toLowerCase() === 'approved' ? 'approved' : 'rejected',
            reason: review.notes || '',
            reviewedAt: formatTimestamp(review.created_at || '')
          };
        }));
      setActivityLogs([
        ...events.map((row: any) => ({
          id: `event-${row.id}`,
          title: 'Event record',
          description: row.title || 'An event record changed.',
          timestamp: formatTimestamp(row.updated_at || row.created_at || ''),
          type: 'event',
          date: new Date(row.updated_at || row.created_at || 0).getTime()
        })),
        ...applications.map((row: any) => ({
          id: `application-${row.id}`,
          title: 'Organizer application record',
          description: row.display_name || 'An organizer application changed.',
          timestamp: formatTimestamp(row.updated_at || row.created_at || ''),
          type: 'organizer',
          date: new Date(row.updated_at || row.created_at || 0).getTime()
        }))
      ].sort((a, b) => b.date - a.date).slice(0, 8));
      setDashboardLoadError(null);
      setIsLoading(false);
    };
    void loadDashboard();
    return () => { active = false; };
  }, [isAdminUser, refreshIndex]);

  // Handle Application Approval
  const handleApproveApplication = (applicationId: string, notes?: string) => {
    setApplications(prev => prev.map(app => {
      if (app.id === applicationId) {
        return {
          ...app,
          status: 'approved',
          reviewedAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          reviewFeedback: notes || ''
        };
      }
      return app;
    }));
    setRefreshIndex(index => index + 1);
    onShowToast('Organizer application approved.');
  };

  // Handle Application Rejection
  const handleRejectApplication = (applicationId: string, reason: string) => {
    setApplications(prev => prev.map(app => {
      if (app.id === applicationId) {
        return {
          ...app,
          status: 'rejected',
          reviewedAt: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
          reviewFeedback: reason
        };
      }
      return app;
    }));
    setRefreshIndex(index => index + 1);
    onShowToast('Organizer application rejected.');
  };

  // Handle Event Approval & Publishing
  const handleApproveEvent = (eventId: string, notes?: string) => {
    setModerationEvents(prev => prev.map(evt => {
      if (evt.id === eventId) {
        return {
          ...evt,
          status: 'published',
          statusNotes: notes || ''
        };
      }
      return evt;
    }));

    setRefreshIndex(index => index + 1);
    onShowToast('Event approved and published.');
  };

  // Handle Event Rejection
  const handleRejectEvent = (eventId: string, reason: string) => {
    setModerationEvents(prev => prev.map(evt => {
      if (evt.id === eventId) {
        return {
          ...evt,
          status: 'rejected',
          statusNotes: reason
        };
      }
      return evt;
    }));

    setRefreshIndex(index => index + 1);
    onShowToast('Event rejected.');
  };

  // If user is not admin, show permission gate
  if (!isAdminUser) {
    return (
      <div className="max-w-2xl mx-auto py-16 px-4 text-center space-y-6">
        <div className="w-16 h-16 rounded-3xl bg-[#3e347d]/30 border border-[#8b7bff]/40 flex items-center justify-center text-[#8b7bff] mx-auto shadow-2xl">
          <Lock className="w-8 h-8" />
        </div>

        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-rose-950/80 text-rose-300 border border-rose-800">
            <AlertCircle className="w-3.5 h-3.5" />
            Restricted Administration Area
          </div>
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-white">
            Authorised Access Only
          </h2>
          <p className="text-xs sm:text-sm text-[#ab9ab5] max-w-lg mx-auto">
            You are currently signed in as <strong className="text-white">{currentUser.name}</strong> ({currentUser.role}). Access to platform moderation, organiser verification, and financial telemetry requires elevated credentials enforced by Supabase security function <code className="text-[#8b7bff] font-mono">private.has_role('admin')</code>.
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#190a1e] border border-[#381643] text-left max-w-md mx-auto space-y-2 text-xs">
          <div className="flex items-center justify-between text-[#8c7a95]">
            <span>Required Backend Role:</span>
            <span className="font-mono text-white font-bold">admin | super_admin</span>
          </div>
          <div className="flex items-center justify-between text-[#8c7a95]">
            <span>Supabase Instance:</span>
            <span className="font-mono text-[#a78bfa] text-[11px] truncate max-w-[200px]">
              {isSupabaseConfigured ? 'Configured' : 'Not configured'}
            </span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {dashboardLoadError && (
        <p role="alert" className="rounded-xl border border-rose-800 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
          Admin data could not be loaded from Supabase: {dashboardLoadError}
        </p>
      )}
      {isLoading && (
        <p role="status" className="rounded-xl border border-[#381643] bg-[#170a1c] px-4 py-3 text-sm text-[#cbbbd3]">
          Loading platform data from Supabase...
        </p>
      )}
      {/* Top Admin Navigation & Backend Health Ribbon */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-2xl bg-[#170a1c] border border-[#34143d]">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#3e347d] to-[#4a044e] flex items-center justify-center text-white border border-[#6255b7]/40 shadow-md">
            <ShieldCheck className="w-5 h-5 text-[#8b7bff]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-display font-bold text-white">
                NyasaTickets Administration
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-950 text-rose-300 border border-rose-800">
                {currentUser.role}
              </span>
            </div>
            <p className="text-xs text-[#9d8ba6]">
              Logged in as <strong className="text-white">{currentUser.name}</strong> • Lilongwe HQ Authority
            </p>
          </div>
        </div>

        {/* Backend Status Chip */}
        <div className="flex items-center gap-3 shrink-0 self-start md:self-auto">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#1d0b23] border border-[#3c1747] text-xs">
            <Database className="w-3.5 h-3.5 text-[#c084fc]" />
            <span className="text-[#a491ae]">Supabase:</span>
            <span className="flex items-center gap-1.5 font-mono text-white text-[11px]">
              <span className={`w-2 h-2 rounded-full ${isSupabaseConfigured ? 'bg-emerald-400' : 'bg-amber-400'} animate-pulse`} />
              {isSupabaseConfigured ? 'Configured' : 'Not configured'}
            </span>
          </div>
        </div>
      </div>

      {/* Admin Tab Switcher */}
      <div className="flex items-center gap-2 border-b border-[#2d1237] pb-2 overflow-x-auto">
        <button
          onClick={() => setCurrentTab('overview')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer shrink-0 ${
            currentTab === 'overview'
              ? 'bg-[#3e347d] text-white shadow-md border border-[#6255b7]/40'
              : 'text-[#9c89a7] hover:text-white hover:bg-[#1a0a20]'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Platform Overview</span>
        </button>

        <button
          onClick={() => setCurrentTab('organizers')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer shrink-0 ${
            currentTab === 'organizers'
              ? 'bg-[#3e347d] text-white shadow-md border border-[#6255b7]/40'
              : 'text-[#9c89a7] hover:text-white hover:bg-[#1a0a20]'
          }`}
        >
          <Building className="w-4 h-4" />
          <span>Organiser Verification</span>
          {metrics.pendingOrganizers > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-[#8b7bff] text-white font-mono">
              {metrics.pendingOrganizers}
            </span>
          )}
        </button>

        <button
          onClick={() => setCurrentTab('events')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all cursor-pointer shrink-0 ${
            currentTab === 'events'
              ? 'bg-[#3e347d] text-white shadow-md border border-[#6255b7]/40'
              : 'text-[#9c89a7] hover:text-white hover:bg-[#1a0a20]'
          }`}
        >
          <FileCheck className="w-4 h-4" />
          <span>Event Moderation</span>
          {metrics.pendingEventApprovals > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-[#8b7bff] text-white font-mono">
              {metrics.pendingEventApprovals}
            </span>
          )}
        </button>
      </div>

      {/* Tab Panels */}
      {currentTab === 'overview' && (
        <AdminOverviewSection
          metrics={metrics}
          recentActivity={activityLogs}
          onNavigateToTab={(tab) => setCurrentTab(tab)}
        />
      )}

      {currentTab === 'organizers' && (
        <AdminOrganizerVerificationSection
          applications={applications}
          reviewHistory={organizerReviewHistory}
          onApproveApplication={handleApproveApplication}
          onRejectApplication={handleRejectApplication}
        />
      )}

      {currentTab === 'events' && (
        <AdminEventModerationSection
          events={moderationEvents}
          eventReviewHistory={eventReviewHistory}
          onApproveEvent={handleApproveEvent}
          onRejectEvent={handleRejectEvent}
        />
      )}
    </div>
  );
};
