import React from 'react';
import {
  CheckCircle2,
  Mail,
  Clock,
  MessageCircle,
  Home,
  ArrowRight,
  Phone,
  Globe,
  MapPin,
} from 'lucide-react';
import { PageRoute, QuoteSubmissionSummary, SiteBranding } from '../types';
import { SIMPLY_BIZ_BUSINESS_CARD } from '../services/pdfProposal';

interface ThankYouPageProps {
  branding: SiteBranding;
  submission: QuoteSubmissionSummary | null;
  onNavigate: (page: PageRoute) => void;
  onOpenQuoteModal: () => void;
}

export const ThankYouPage: React.FC<ThankYouPageProps> = ({
  branding: _branding,
  submission,
  onNavigate,
  onOpenQuoteModal,
}) => {
  const whatsappHref = `https://wa.me/${SIMPLY_BIZ_BUSINESS_CARD.whatsappDigits}?text=${encodeURIComponent(
    submission
      ? `Hello ${SIMPLY_BIZ_BUSINESS_CARD.fullName}, I just submitted inquiry #${submission.lead.id} (${submission.lead.jurisdiction}). I would like to discuss the next steps.`
      : `Hello ${SIMPLY_BIZ_BUSINESS_CARD.fullName}, I would like to inquire about UAE business setup with Simply Biz.`
  )}`;

  const firstName = submission?.lead.name.trim().split(/\s+/)[0] || '';
  const submittedTime = submission
    ? new Date(submission.lead.createdAt || Date.now()).toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : null;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="neo-box rounded-3xl overflow-hidden border border-white">
        <div className="h-2.5 w-full bg-gradient-to-r from-[#00106b] via-[#f85508] to-[#00106b]" />

        <div className="p-7 sm:p-10 space-y-7">
          {/* Header & Welcome Message */}
          <div className="text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl neo-inset mx-auto flex items-center justify-center bg-emerald-50">
              <CheckCircle2 className="w-9 h-9 text-emerald-600" />
            </div>

            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#00106b] tracking-tight">
              {submission ? `Thank You, ${firstName}!` : 'Thank You for Choosing Simply Biz'}
            </h1>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl mx-auto">
              Thank you for sharing your details with us. Your dedicated Senior Account Manager,{' '}
              <strong className="text-[#00106b]">Mr. {SIMPLY_BIZ_BUSINESS_CARD.fullName}</strong>, is
              reviewing your information and will reach out to you soon to discuss the next steps.
            </p>

            {submission && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1 text-xs">
                <div className="neo-inset px-3.5 py-2 rounded-xl font-mono font-bold text-[#00106b]">
                  Ref: {submission.lead.id}
                </div>
                {submittedTime && (
                  <div className="neo-inset px-3.5 py-2 rounded-xl font-semibold text-slate-600 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#f85508]" />
                    <span>{submittedTime}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Dedicated Senior Account Manager Contact Info (Integrated in Welcome Block) */}
          <div className="neo-inset rounded-2xl p-5 sm:p-6 bg-white/80 border border-slate-200/80 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200/70 pb-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#f85508]">
                  Dedicated {SIMPLY_BIZ_BUSINESS_CARD.role}
                </div>
                <div className="text-lg font-extrabold text-[#00106b]">
                  Mr. {SIMPLY_BIZ_BUSINESS_CARD.fullName}
                </div>
              </div>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#25D366] hover:bg-[#20bd5a] text-white shadow-sm transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp Now</span>
              </a>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm">
              <a
                href={SIMPLY_BIZ_BUSINESS_CARD.phoneHref}
                className="flex items-center gap-2.5 text-slate-700 hover:text-[#00106b] font-semibold"
              >
                <Phone className="w-4 h-4 text-[#f85508] shrink-0" />
                <span>{SIMPLY_BIZ_BUSINESS_CARD.phone}</span>
              </a>

              <a
                href={`mailto:${SIMPLY_BIZ_BUSINESS_CARD.email}`}
                className="flex items-center gap-2.5 text-slate-700 hover:text-[#00106b] font-semibold break-all"
              >
                <Mail className="w-4 h-4 text-[#f85508] shrink-0" />
                <span>{SIMPLY_BIZ_BUSINESS_CARD.email}</span>
              </a>

              <a
                href={SIMPLY_BIZ_BUSINESS_CARD.websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2.5 text-slate-700 hover:text-[#00106b] font-semibold"
              >
                <Globe className="w-4 h-4 text-[#f85508] shrink-0" />
                <span>{SIMPLY_BIZ_BUSINESS_CARD.website}</span>
              </a>

              <div className="flex items-start gap-2.5 text-slate-600 text-xs">
                <MapPin className="w-4 h-4 text-[#f85508] shrink-0 mt-0.5" />
                <span>{SIMPLY_BIZ_BUSINESS_CARD.address}</span>
              </div>
            </div>
          </div>

          {!submission && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={onOpenQuoteModal}
                className="neo-btn-orange px-6 py-3 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer shadow-md"
              >
                <span>Request Free Quote</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Simple Footer Navigation */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2 border-t border-slate-200/80">
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="neo-btn-neutral px-4 py-2 rounded-xl text-xs font-bold text-[#00106b] flex items-center gap-1.5 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>Back to Home</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('services')}
              className="neo-btn-neutral px-4 py-2 rounded-xl text-xs font-bold text-[#00106b] flex items-center gap-1.5 cursor-pointer"
            >
              <span>Explore Services</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
