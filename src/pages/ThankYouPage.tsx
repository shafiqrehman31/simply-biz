import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Mail,
  FileText,
  Clock,
  ShieldCheck,
  MessageCircle,
  Home,
  ArrowRight,
  Eye,
  Building2,
  Phone,
  Globe,
  MapPin,
  Briefcase,
} from 'lucide-react';
import { PageRoute, QuoteSubmissionSummary, SiteBranding } from '../types';
import {
  downloadProposalPdf,
  downloadCompanyProfilePdf,
  downloadBusinessCardPdf,
  downloadUaeSetupGuidePdf,
  getProposalLineItems,
  SIMPLY_BIZ_BUSINESS_CARD,
  SIMPLY_BIZ_COMPANY_PROFILE,
} from '../services/pdfProposal';
import { SIMPLY_BIZ_LOGO_WHITE } from '../assets/images';

interface ThankYouPageProps {
  branding: SiteBranding;
  submission: QuoteSubmissionSummary | null;
  onNavigate: (page: PageRoute) => void;
  onOpenQuoteModal: () => void;
}

export const ThankYouPage: React.FC<ThankYouPageProps> = ({
  branding,
  submission,
  onNavigate,
  onOpenQuoteModal,
}) => {
  const [showEmailPreview, setShowEmailPreview] = useState(false);

  const logoWhiteSrc = branding.logoWhiteUrl?.trim() ? branding.logoWhiteUrl : SIMPLY_BIZ_LOGO_WHITE;
  const whatsappHref = `https://wa.me/${SIMPLY_BIZ_BUSINESS_CARD.whatsappDigits}?text=${encodeURIComponent(
    submission
      ? `Hello ${SIMPLY_BIZ_BUSINESS_CARD.fullName}, I just submitted inquiry #${submission.lead.id} (${submission.lead.jurisdiction}). I would like to review my setup.`
      : `Hello ${SIMPLY_BIZ_BUSINESS_CARD.fullName}, I would like to inquire about UAE business setup with Simply Biz.`
  )}`;

  const renderBusinessCardSection = () => (
    <div className="neo-box rounded-3xl overflow-hidden border border-white">
      <div className="bg-[#00106b] text-white p-7 sm:p-10 relative overflow-hidden">
        {/* Subtle decorative arc inspired by the official Business Card PDF */}
        <div
          aria-hidden="true"
          className="hidden lg:block absolute top-1/2 left-[47%] -translate-y-1/2 w-56 h-72 rounded-full border-r-2 border-[#f85508]/70 pointer-events-none"
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
          {/* Left Side: Brand + Name & Role */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center gap-3">
              {logoWhiteSrc ? (
                <img
                  src={logoWhiteSrc}
                  alt={branding.siteName || 'Simply Biz'}
                  className="h-12 sm:h-14 w-auto object-contain object-left"
                />
              ) : (
                <span className="text-2xl font-extrabold tracking-tight text-white">
                  Simply<span className="text-[#f85508]">Biz</span>
                </span>
              )}
            </div>

            <div className="pt-1">
              <div className="text-[11px] font-bold uppercase tracking-widest text-[#fdba74] mb-1.5">
                Your Senior Account Manager
              </div>
              <h2 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight uppercase leading-tight text-white">
                {SIMPLY_BIZ_BUSINESS_CARD.fullName}
              </h2>
              <p className="text-sm sm:text-base font-medium text-slate-200 tracking-wide mt-1">
                {SIMPLY_BIZ_BUSINESS_CARD.role}
              </p>
            </div>

            <div className="flex items-start gap-2.5 text-xs text-slate-300 pt-1 max-w-md">
              <MapPin className="w-4 h-4 text-[#f85508] shrink-0 mt-0.5" />
              <span>{SIMPLY_BIZ_BUSINESS_CARD.address}</span>
            </div>
          </div>

          {/* Right Side: Orange Icon Contact Rows matching the Business Card PDF */}
          <div className="lg:col-span-6 space-y-4">
            <a
              href={SIMPLY_BIZ_BUSINESS_CARD.phoneHref}
              className="flex items-center gap-4 p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors group"
            >
              <span className="w-11 h-11 rounded-full bg-[#f85508] text-white flex items-center justify-center shrink-0 shadow-md group-hover:scale-105 transition-transform">
                <Phone className="w-5 h-5" />
              </span>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
                  Direct Phone &amp; WhatsApp
                </div>
                <div className="text-base sm:text-lg font-bold text-white">
                  {SIMPLY_BIZ_BUSINESS_CARD.phone}
                </div>
              </div>
            </a>

            <a
              href={`mailto:${SIMPLY_BIZ_BUSINESS_CARD.email}`}
              className="flex items-center gap-4 p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors group"
            >
              <span className="w-11 h-11 rounded-full bg-[#f85508] text-white flex items-center justify-center shrink-0 shadow-md group-hover:scale-105 transition-transform">
                <Mail className="w-5 h-5" />
              </span>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
                  Direct Email
                </div>
                <div className="text-base sm:text-lg font-bold text-white break-all">
                  {SIMPLY_BIZ_BUSINESS_CARD.email}
                </div>
              </div>
            </a>

            <a
              href={SIMPLY_BIZ_BUSINESS_CARD.websiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-4 p-3 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors group"
            >
              <span className="w-11 h-11 rounded-full bg-[#f85508] text-white flex items-center justify-center shrink-0 shadow-md group-hover:scale-105 transition-transform">
                <Globe className="w-5 h-5" />
              </span>
              <div>
                <div className="text-[11px] uppercase tracking-wider text-slate-300 font-semibold">
                  Official Website
                </div>
                <div className="text-base sm:text-lg font-bold text-white">
                  {SIMPLY_BIZ_BUSINESS_CARD.website}
                </div>
              </div>
            </a>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar on Business Card */}
      <div className="bg-white/90 px-6 py-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80">
        <div className="text-xs font-semibold text-slate-600 flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-[#f85508]" />
          <span>Save {SIMPLY_BIZ_BUSINESS_CARD.fullName}&apos;s direct contact card or chat now</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void downloadBusinessCardPdf()}
            className="neo-btn-neutral px-4 py-2 rounded-xl text-xs font-bold text-[#00106b] flex items-center gap-2 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#f85508]" />
            <span>Download Business Card (PDF)</span>
          </button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-xl text-xs font-bold bg-[#25D366] hover:bg-[#20bd5a] text-white flex items-center gap-2 shadow-sm transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp {SIMPLY_BIZ_BUSINESS_CARD.phone}</span>
          </a>
        </div>
      </div>
    </div>
  );

  if (!submission) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
        <div className="neo-box rounded-3xl p-8 sm:p-10 border border-white text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl neo-inset mx-auto flex items-center justify-center bg-emerald-50">
            <CheckCircle2 className="w-9 h-9 text-emerald-600" />
          </div>
          <div className="space-y-2 max-w-xl mx-auto">
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#00106b] tracking-tight">
              Thank You for Choosing Simply Biz
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Submit your setup request to receive an instant welcome email with our Company Profile PDF and your personalized UAE setup quotation.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onOpenQuoteModal}
              className="neo-btn-orange px-6 py-3 rounded-xl text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <span>Request Free Quote</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void downloadCompanyProfilePdf(branding)}
              className="neo-btn-neutral px-6 py-3 rounded-xl text-sm font-bold text-[#00106b] flex items-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4 text-[#f85508]" />
              <span>Download Company Profile (PDF)</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('home')}
              className="text-xs font-bold text-slate-500 hover:text-[#00106b] px-4 py-2 cursor-pointer"
            >
              Back to Home
            </button>
          </div>
        </div>

        {renderBusinessCardSection()}
      </div>
    );
  }

  const { lead } = submission;
  const { items, totalAed } = getProposalLineItems(lead);
  const firstName = lead.name.trim().split(/\s+/)[0] || lead.name;
  const submittedTime = new Date(lead.createdAt || Date.now()).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const emailBadgeText =
    submission.customerEmailStatus === 'Delivered'
      ? 'Welcome Email + Company Profile.pdf Sent'
      : submission.customerEmailStatus === 'Failed'
      ? 'PDFs Ready Below'
      : 'Welcome Email Prepared';

  const emailBadgeClass =
    submission.customerEmailStatus === 'Delivered'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
      : submission.customerEmailStatus === 'Failed'
      ? 'bg-amber-100 text-amber-800 border-amber-200'
      : 'bg-blue-100 text-[#00106b] border-blue-200';

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      {/* 1. Welcome & Confirmation Hero */}
      <div className="neo-box rounded-3xl overflow-hidden border border-white">
        <div className="h-2.5 w-full bg-gradient-to-r from-[#00106b] via-[#f85508] to-[#00106b]" />
        <div className="p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
          <div className="space-y-4 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold uppercase tracking-wider">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Welcome to Simply Biz • Request Confirmed</span>
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#00106b] tracking-tight leading-tight">
              Thank You, {firstName}!
            </h1>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Welcome to <strong className="text-[#00106b]">Simply Biz</strong>. Your UAE business setup request has been registered, and we have sent an instant welcome notification with our <strong className="text-[#00106b]">Simply Biz Company Profile.pdf</strong> and personalized proposal for <strong className="text-[#00106b]">{lead.email}</strong>.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
              <div className="neo-inset px-3.5 py-2 rounded-xl font-mono font-bold text-[#00106b]">
                Ref: {lead.id}
              </div>
              <div className="neo-inset px-3.5 py-2 rounded-xl font-semibold text-slate-600 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#f85508]" />
                <span>Submitted: {submittedTime}</span>
              </div>
              <div className={`px-3.5 py-2 rounded-xl font-bold border ${emailBadgeClass}`}>
                {emailBadgeText}
              </div>
            </div>
          </div>

          {/* Primary PDF Action Panel */}
          <div className="neo-inset rounded-2xl p-5 sm:p-6 bg-white/85 border border-slate-200/80 lg:w-80 shrink-0 space-y-3">
            <div className="flex items-center gap-2.5 text-[#00106b] font-extrabold text-sm">
              <FileText className="w-5 h-5 text-[#f85508]" />
              <span>Your Welcome &amp; Setup Documents</span>
            </div>

            <button
              type="button"
              onClick={() => void downloadCompanyProfilePdf(branding)}
              className="w-full neo-btn-orange py-3.5 px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md"
            >
              <Download className="w-4 h-4" />
              <span>Download Company Profile (PDF)</span>
            </button>

            <button
              type="button"
              onClick={() => downloadProposalPdf(lead, branding)}
              className="w-full neo-btn-primary py-3 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download Itemized PDF Proposal</span>
            </button>

            <button
              type="button"
              onClick={() => void downloadUaeSetupGuidePdf(branding)}
              className="w-full neo-btn-neutral py-2.5 px-4 rounded-xl text-xs font-bold text-[#00106b] flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#f85508]" />
              <span>UAE Visa &amp; Setup Guide (PDF)</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. Senior Account Manager Business Card (Extracted from Simply Biz Business Card PDF) */}
      {renderBusinessCardSection()}

      {/* 3. Itemized Estimate, Company Overview & Instant Email Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Itemized Estimate Table + Email Preview */}
        <div className="lg:col-span-7 space-y-6">
          <div className="neo-box rounded-3xl p-6 sm:p-8 border border-white space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-xl font-extrabold text-[#00106b]">
                  Preliminary Itemized Cost Breakdown
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lead.jurisdiction} Setup · {lead.visasNeeded} Visa(s) · {lead.activityType}
                </p>
              </div>
              <span className="px-3 py-1 rounded-xl bg-orange-100 text-[#f85508] text-xs font-extrabold">
                Zero Hidden Fees
              </span>
            </div>

            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#00106b] text-white">
                    <th className="py-3 px-4 font-bold">Component</th>
                    <th className="py-3 px-4 font-bold text-right">Est. Fee (AED)</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr
                      key={item.label}
                      className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/80'}
                    >
                      <td className="py-3 px-4 border-b border-slate-100">
                        <div className="font-bold text-slate-800">{item.label}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{item.note}</div>
                      </td>
                      <td className="py-3 px-4 border-b border-slate-100 text-right font-bold text-[#00106b] whitespace-nowrap">
                        AED {item.amountAed.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[#fff7f3]">
                    <td className="py-3.5 px-4 font-extrabold text-[#00106b]">
                      Estimated Turnkey Total
                    </td>
                    <td className="py-3.5 px-4 text-right font-black text-base text-[#f85508] whitespace-nowrap">
                      AED {totalAed.toLocaleString()}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {submission.customerEmailHtml && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowEmailPreview((prev) => !prev)}
                  className="neo-btn-neutral w-full py-2.5 px-4 rounded-xl text-xs font-bold text-[#00106b] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Eye className="w-4 h-4 text-[#f85508]" />
                  <span>
                    {showEmailPreview
                      ? 'Hide Welcome Email Preview'
                      : 'Preview Welcome Email Sent With Company Profile PDF'}
                  </span>
                </button>

                {showEmailPreview && (
                  <div className="mt-3 p-3 rounded-2xl neo-inset bg-white border border-slate-200">
                    <iframe
                      srcDoc={submission.customerEmailHtml}
                      title="Welcome Email Notification Preview"
                      className="w-full h-96 border-0 rounded-xl"
                    />
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Services Overview from Company Profile PDF */}
          <div className="neo-box rounded-3xl p-6 sm:p-8 border border-white space-y-4">
            <h3 className="text-lg font-extrabold text-[#00106b]">
              What Simply Biz Delivers For You
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {SIMPLY_BIZ_COMPANY_PROFILE.intro}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {SIMPLY_BIZ_COMPANY_PROFILE.services.map((srv) => (
                <div
                  key={srv.num}
                  className="neo-inset rounded-2xl p-3.5 bg-white/80 border border-slate-100 flex items-start gap-3"
                >
                  <span className="w-8 h-8 rounded-xl bg-[#00106b] text-white font-black text-xs flex items-center justify-center shrink-0">
                    {srv.num}
                  </span>
                  <div>
                    <div className="text-xs font-extrabold text-[#00106b]">{srv.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                      {srv.desc}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Email Dispatch Status & Next Steps */}
        <div className="lg:col-span-5 space-y-6">
          <div className="neo-box rounded-3xl p-6 sm:p-7 border border-white space-y-4">
            <h3 className="text-lg font-extrabold text-[#00106b]">
              Instant Email Notification Status
            </h3>

            <div className="space-y-3 text-xs">
              <div className="neo-inset rounded-xl p-3.5 bg-emerald-50/70 border border-emerald-200 space-y-1">
                <div className="flex items-center justify-between font-bold text-emerald-900">
                  <span className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Welcome Email + Company Profile PDF</span>
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900">
                    {submission.customerEmailStatus}
                  </span>
                </div>
                <div className="text-slate-600 pl-6">
                  Recipient: <strong className="text-slate-800">{lead.email}</strong>
                </div>
                {submission.customerEmailNote && (
                  <div className="text-[11px] text-slate-500 pl-6 leading-relaxed">
                    {submission.customerEmailNote}
                  </div>
                )}
              </div>

              <div className="neo-inset rounded-xl p-3.5 bg-blue-50/70 border border-blue-200 flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-[#00106b]">
                  <Building2 className="w-4 h-4 text-[#00106b] shrink-0" />
                  <span>Advisory Desk &amp; CRM Synced</span>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-200 text-[#00106b] font-bold">
                  {submission.adminEmailStatus}
                </span>
              </div>
            </div>
          </div>

          <div className="neo-box rounded-3xl p-6 sm:p-7 border border-white space-y-4">
            <div className="flex items-center gap-2 text-[#00106b] font-extrabold text-lg">
              <ShieldCheck className="w-5 h-5 text-[#f85508]" />
              <span>Why Founders Choose Simply Biz</span>
            </div>
            <ul className="space-y-3 text-xs sm:text-sm text-slate-600">
              {SIMPLY_BIZ_COMPANY_PROFILE.whyChooseUs.map((point, idx) => (
                <li key={point.title} className="flex gap-3">
                  <span className="w-6 h-6 rounded-lg bg-[#00106b] text-white font-bold text-xs flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span>
                    <strong className="text-[#00106b]">{point.title}:</strong> {point.desc}
                  </span>
                </li>
              ))}
            </ul>

            <div className="pt-2 space-y-3">
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3.5 px-4 rounded-xl text-xs sm:text-sm font-bold bg-[#00106b] hover:bg-[#001a9e] text-white flex items-center justify-center gap-2 shadow-md transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#f85508]" />
                <span>Chat With {SIMPLY_BIZ_BUSINESS_CARD.fullName}</span>
              </a>

              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('home')}
                  className="neo-btn-neutral py-2.5 px-3 rounded-xl text-xs font-bold text-[#00106b] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5" />
                  <span>Back Home</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('services')}
                  className="neo-btn-neutral py-2.5 px-3 rounded-xl text-xs font-bold text-[#00106b] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>Explore Services</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
