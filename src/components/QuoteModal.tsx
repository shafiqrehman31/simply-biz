import React, { useState, useEffect } from 'react';
import { SiteBranding, JurisdictionType, QuoteSubmissionSummary } from '../types';
import { addLead } from '../services/storage';
import { getProposalPdfFilename } from '../services/pdfProposal';
import { 
  X, 
  Send, 
  Sparkles, 
  ShieldCheck,
} from 'lucide-react';

const LAST_SUBMISSION_SESSION_KEY = 'simplybiz_last_quote_summary';

interface QuoteModalProps {
  isOpen: boolean;
  onClose: () => void;
  branding: SiteBranding;
  initialService?: string;
  onQuoteSubmitted?: (summary: QuoteSubmissionSummary) => void;
}

export const QuoteModal: React.FC<QuoteModalProps> = ({
  isOpen,
  onClose,
  branding: _branding,
  initialService,
  onQuoteSubmitted,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [company, setCompany] = useState('');
  const [jurisdiction, setJurisdiction] = useState<JurisdictionType>('Undecided');
  const [activityType, setActivityType] = useState('Consulting & Tech');
  const [visasNeeded, setVisasNeeded] = useState<number>(1);
  const [budget, setBudget] = useState('AED 5,999 - 9,999');
  const [message, setMessage] = useState(
    initialService ? `Inquiring about ${initialService} package and residence visas.` : ''
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialService) {
      setMessage(`Inquiring about ${initialService} package and residence visas.`);
    }
  }, [isOpen, initialService]);

  // Close on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !phone.trim()) {
      setFormError('Please provide your full name, email address, and phone number.');
      return;
    }

    setFormError(null);
    setIsSubmitting(true);
    try {
      const res = await addLead({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        company: company.trim() || undefined,
        jurisdiction,
        activityType,
        visasNeeded,
        budget,
        message: message.trim(),
        sourceForm: 'home_quote_modal',
        formLabel: 'Request Your Free Quote Form',
      });

      const customerEmailLog = res.emailsSent.find((em) => em.type === 'customer_confirmation');
      const adminEmailLog = res.emailsSent.find((em) => em.type === 'admin_notification');

      const summary: QuoteSubmissionSummary = {
        lead: res.lead,
        customerEmailHtml: customerEmailLog?.htmlBody,
        customerEmailStatus: customerEmailLog?.status || 'Sent',
        customerEmailNote: customerEmailLog?.deliveryNote,
        adminEmailStatus: adminEmailLog?.status || 'Sent',
        pipedriveSynced: res.lead.pipedriveStatus === 'synced',
        pipedriveDealId: res.lead.pipedriveDealId ? String(res.lead.pipedriveDealId) : undefined,
        pdfFilename: getProposalPdfFilename(res.lead),
      };

      try {
        sessionStorage.setItem(LAST_SUBMISSION_SESSION_KEY, JSON.stringify(summary));
      } catch {
        // ignore storage quota errors
      }

      setName('');
      setEmail('');
      setPhone('');
      setCompany('');
      setMessage('');

      if (onQuoteSubmitted) {
        onQuoteSubmitted(summary);
      } else {
        window.dispatchEvent(new CustomEvent('simplybiz_quote_submitted', { detail: summary }));
        onClose();
        window.location.hash = 'thank-you';
      }
    } catch (err) {
      console.error('Failed to submit quote inquiry:', err);
      setFormError('Unable to submit your quote right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetAndClose = () => {
    setFormError(null);
    setName('');
    setEmail('');
    setPhone('');
    setCompany('');
    setMessage('');
    onClose();
  };

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleResetAndClose();
      }}
    >
      <div className="neo-box rounded-3xl max-w-xl w-full bg-[#f0f4f8] border border-white my-8 shadow-2xl relative overflow-hidden transition-all animate-in fade-in zoom-in-95 duration-200">
        
        {/* Top Accent Strip */}
        <div className="h-2 w-full bg-gradient-to-r from-[#00106b] via-[#f85508] to-[#00106b]" />

        {/* Header */}
        <div className="p-6 sm:p-8 pb-4 flex items-start justify-between border-b border-slate-200/80">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-orange-100 text-[#f85508] text-[10px] font-extrabold uppercase tracking-wider mb-2">
              <Sparkles className="w-3 h-3" />
              <span>Free Itemized Proposal</span>
            </div>
            <h2 className="text-2xl font-extrabold text-[#00106b] tracking-tight">
              Request Your Free Quote
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Guaranteed official cost breakdown with 0 hidden fees. Confirmation is sent to your email immediately.
            </p>
          </div>

          <button
            onClick={handleResetAndClose}
            className="p-2 rounded-xl neo-box-sm text-slate-500 hover:text-slate-800 transition-colors cursor-pointer shrink-0 ml-4"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Area */}
        <div className="p-6 sm:p-8 pt-6 max-h-[80vh] overflow-y-auto">
          <form onSubmit={handleSubmit} className="space-y-4">
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Your Full Name <span className="text-[#f85508]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Michael Davies"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00106b]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Work Email <span className="text-[#f85508]">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    placeholder="name@company.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00106b]"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">
                    Itemized proposal will be sent here
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Phone / WhatsApp <span className="text-[#f85508]">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+971 50 123 4567"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00106b]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Company / Trade Name
                  </label>
                  <input
                    type="text"
                    placeholder="Proposed venture name"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#00106b]"
                  />
                </div>
              </div>

              {/* Jurisdiction & Visas */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Target Jurisdiction
                  </label>
                  <select
                    value={jurisdiction}
                    onChange={(e) => setJurisdiction(e.target.value as JurisdictionType)}
                    className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 focus:outline-none"
                  >
                    <option value="Undecided">Undecided (Need Recommendation)</option>
                    <option value="Free Zone">Free Zone (DMCC, Meydan, Shams, DIFC)</option>
                    <option value="Mainland">Mainland LLC (100% Foreign Owned)</option>
                    <option value="Offshore">Offshore Holding Entity</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Visas Needed
                  </label>
                  <select
                    value={visasNeeded}
                    onChange={(e) => setVisasNeeded(Number(e.target.value))}
                    className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 focus:outline-none"
                  >
                    <option value={0}>0 Visas (Trade License Only)</option>
                    <option value={1}>1 Investor / Partner Visa</option>
                    <option value={2}>2 Visas</option>
                    <option value={3}>3 Visas</option>
                    <option value={4}>4 Visas</option>
                    <option value={5}>5+ Visas (Corporate Office)</option>
                  </select>
                </div>
              </div>

              {/* Activity & Budget */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Business Sector
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. IT Consulting, Trading, E-commerce"
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value)}
                    className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Estimated Budget
                  </label>
                  <select
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-xs font-semibold text-slate-800 focus:outline-none"
                  >
                    <option value="AED 5,999 - 9,999">AED 5,999 - 9,999 (Starter Free Zone)</option>
                    <option value="AED 9,999 - 14,500">AED 9,999 - 14,500 (Free Zone + Visa / Mainland)</option>
                    <option value="AED 14,500 - 30,000">AED 14,500 - 30,000 (Mainland LLC / Multi-Visa)</option>
                    <option value="AED 30,000 - 60,000">AED 30,000 - 60,000 (Corporate &amp; Dedicated Office)</option>
                    <option value="AED 60,000+">AED 60,000+ (Enterprise Setup &amp; Private Office)</option>
                  </select>
                </div>
              </div>

              {/* Additional notes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Specific Requirements or Questions
                </label>
                <textarea
                  rows={2}
                  placeholder="Need corporate bank account assistance, urgency, etc..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full neo-inset rounded-xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none"
                />
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                  {formError}
                </div>
              )}

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full neo-btn-orange py-3.5 rounded-xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer shadow-lg disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span>Generating & Sending Quote...</span>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Get Free Itemized Quote (Instant Email)</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500 pt-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Zero spam guarantee. Itemized government tariff provided.</span>
              </div>
            </form>
        </div>

      </div>
    </div>
  );
};
