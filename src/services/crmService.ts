import { Lead } from '../types';
import { getProposalLineItems } from './pdfProposal';

const DEFAULT_CRM_WEBHOOK_URL = 'https://leadscrm-one.vercel.app/api/webhooks/leads';
const FALLBACK_CRM_WEBHOOK_URL = 'https://leadscrm-one.vercel.app/api/webhooks/leads/simply-biz';
const DEFAULT_CRM_WEBHOOK_SECRET = 'vz_crm_2026_key_1985';

export interface UnifiedCrmSyncResult {
  success: boolean;
  message: string;
  leadRef?: string;
}

function safeSessionGet(key: string): string {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return '';
    return window.sessionStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function safeSessionSet(key: string, value: string): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return;
    window.sessionStorage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

/**
 * Persists Google Ads & UTM parameters across SPA navigation so leads retain attribution.
 */
export function captureTrackingParams(): void {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    const keys = ['gclid', 'utm_source', 'utm_medium', 'utm_campaign'] as const;
    keys.forEach((key) => {
      const value = params.get(key);
      if (value) {
        safeSessionSet(`crm_${key}`, value);
      }
    });
  } catch {
    // ignore URL parsing errors
  }
}

function formatFormLabel(source?: Lead['sourceForm'], explicitLabel?: string): string {
  if (explicitLabel && explicitLabel.trim()) return explicitLabel.trim();
  switch (source) {
    case 'home_quote_modal':
      return 'Request Your Free Quote Form';
    case 'contact_page':
      return 'Contact Page Quote Form';
    case 'chatbot':
      return 'Chatbot Consultation Form';
    default:
      return typeof document !== 'undefined'
        ? document.title || 'Simply Biz Quote Form'
        : 'Simply Biz Quote Form';
  }
}

function estimateDealValueAed(lead: Lead): number {
  const budgetText = (lead.budget || '').toLowerCase();
  if (budgetText.includes('60,000')) return 60000;
  if (budgetText.includes('30,000')) return 35000;
  if (budgetText.includes('14,500')) return 18500;
  if (budgetText.includes('9,999')) return 11500;
  if (budgetText.includes('5,999')) return 6999;

  try {
    const { totalAed } = getProposalLineItems(lead);
    if (totalAed > 0) return totalAed;
  } catch {
    // ignore estimator fallback errors
  }
  return lead.jurisdiction === 'Mainland' ? 14500 : 9999;
}

function buildCrmNotes(lead: Lead, formLabel: string): string {
  const parts: string[] = [
    `Form: ${formLabel}`,
    `Jurisdiction: ${lead.jurisdiction || 'Undecided'}`,
    `Activity: ${lead.activityType || 'Business Setup'}`,
    `Visas Needed: ${lead.visasNeeded ?? 0}`,
  ];
  if (lead.budget) parts.push(`Budget: ${lead.budget}`);
  if (lead.message) parts.push(`Message: ${lead.message}`);
  return parts.join(' | ');
}

/**
 * Dispatches any captured Simply Biz lead (Home Quote Modal, Contact Page, or Chatbot)
 * directly to the Emirates Unified CRM webhook (https://leadscrm-one.vercel.app).
 */
export async function sendLeadToUnifiedCRM(
  lead: Lead,
  options?: {
    formSource?: Lead['sourceForm'];
    formLabel?: string;
  }
): Promise<UnifiedCrmSyncResult> {
  const configuredUrl = (
    (import.meta.env.VITE_CRM_WEBHOOK_URL as string | undefined) || DEFAULT_CRM_WEBHOOK_URL
  ).trim();
  const crmSecret = (
    (import.meta.env.VITE_CRM_WEBHOOK_SECRET as string | undefined) || DEFAULT_CRM_WEBHOOK_SECRET
  ).trim();

  const source = options?.formSource || lead.sourceForm || 'website_form';
  const formLabel = formatFormLabel(source, options?.formLabel || lead.formLabel);
  const estimatedValue = estimateDealValueAed(lead);

  const payload = {
    entityId: 'simply-biz',
    sourceSite: 'simply-biz.com',
    leadRef: lead.id,
    trackingCode: lead.id,
    companyName: lead.company || '',
    contactName: lead.name,
    name: lead.name,
    fullName: lead.name,
    email: lead.email,
    phone: lead.phone,
    whatsappNumber: lead.phone,
    serviceType: lead.activityType || 'Business Setup',
    serviceInterest: lead.activityType || 'Business Setup',
    jurisdiction: lead.jurisdiction || 'Undecided',
    visasNeeded: lead.visasNeeded,
    visaCount: lead.visasNeeded,
    budget: lead.budget || '',
    dealValueAed: estimatedValue,
    estimatedValueAed: estimatedValue,
    notes: buildCrmNotes(lead, formLabel),
    message: lead.message || '',
    formName: source,
    formLabel,
    landingUrl:
      typeof window !== 'undefined' ? window.location.href : 'https://www.simply-biz.com/',
    referrer: typeof document !== 'undefined' ? document.referrer || 'Direct' : 'Direct',
    utm_source: safeSessionGet('crm_utm_source'),
    utm_medium: safeSessionGet('crm_utm_medium'),
    utm_campaign: safeSessionGet('crm_utm_campaign'),
    gclid: safeSessionGet('crm_gclid'),
  };

  if (typeof window !== 'undefined') {
    const win = window as unknown as { __sbCrmRecentKeys?: Record<string, number> };
    win.__sbCrmRecentKeys = win.__sbCrmRecentKeys || {};
    const now = Date.now();
    const emailPhoneKey = `${(lead.email || '').trim()}|${(lead.phone || '').trim()}`.toLowerCase();
    if (lead.id) win.__sbCrmRecentKeys[lead.id.toLowerCase()] = now;
    if (emailPhoneKey !== '|') win.__sbCrmRecentKeys[emailPhoneKey] = now;
  }

  const tryPost = async (targetUrl: string): Promise<Response> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      return await fetch(targetUrl, {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          'X-CRM-Webhook-Secret': crmSecret,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let response = await tryPost(configuredUrl);

    if (response.status === 404 && configuredUrl !== FALLBACK_CRM_WEBHOOK_URL) {
      response = await tryPost(FALLBACK_CRM_WEBHOOK_URL);
    }

    if (response.ok) {
      const data = await response.json().catch(() => ({}));
      return {
        success: true,
        message: 'Synced to LeadsCRM (simply-biz)',
        leadRef: data?.leadId || data?.id || lead.id,
      };
    }

    const errBody = await response.text().catch(() => '');
    return {
      success: false,
      message: `CRM webhook returned HTTP ${response.status}${errBody ? `: ${errBody.slice(0, 120)}` : ''}`,
    };
  } catch (err) {
    return {
      success: false,
      message: err instanceof Error ? err.message : 'Unable to reach CRM webhook.',
    };
  }
}
