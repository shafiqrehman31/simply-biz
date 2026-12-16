import React, { useState, useEffect, useRef } from 'react';
import { SiteBranding, QuoteSubmissionSummary, JurisdictionType } from '../types';
import { addLead } from '../services/storage';
import { getProposalPdfFilename } from '../services/pdfProposal';
import {
  X,
  Send,
  CheckCheck,
  Phone,
  ExternalLink,
  Building2,
  Briefcase,
  Mail,
  User,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';

interface WhatsAppChatbotProps {
  isOpen: boolean;
  onClose: () => void;
  branding: SiteBranding;
  onOpenQuoteModal: () => void;
  onQuoteSubmitted?: (summary: QuoteSubmissionSummary) => void;
}

type OfficePreference = 'Free Zone' | 'Mainland' | 'Undecided';

interface InquiryFormValues {
  name: string;
  email: string;
  phone: string;
  activityType: string;
  officePreference: OfficePreference;
}

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  time: string;
  options?: { label: string; action: string }[];
  showInquiryForm?: boolean;
  submittedInquiry?: InquiryFormValues & { refId: string };
}

const LAST_SUBMISSION_SESSION_KEY = 'simplybiz_last_quote_summary';

export const WhatsAppChatbot: React.FC<WhatsAppChatbotProps> = ({
  isOpen,
  onClose,
  branding,
  onOpenQuoteModal,
  onQuoteSubmitted,
}) => {
  const rawWa = branding.whatsappNumber || '+971 52 732 9994';
  const waDigitsRaw = rawWa.replace(/[^0-9]/g, '');
  const cleanPhone = !waDigitsRaw || waDigitsRaw === '971527104488' ? '971527329994' : waDigitsRaw;
  const displayPhone = waDigitsRaw === '971527104488' ? '+971 52 732 9994' : rawWa;

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'msg-1',
      sender: 'bot',
      text: 'Marhaba! 👋 Welcome to Simply Biz UAE Corporate Concierge.\n\nI am Sara, your UAE business setup advisor. How can I assist you with your company formation, residence visas, or corporate banking today?',
      time: 'Just now',
      options: [
        { label: '🏢 Free Zone vs Mainland', action: 'fz_vs_mainland' },
        { label: '💼 Request Custom Proposal', action: 'price_inquiry' },
        { label: '🛂 Investor & Partner Visas', action: 'visas_info' },
        { label: '🏦 Corporate Bank Accounts', action: 'banking_info' },
        { label: `💬 WhatsApp (${displayPhone})`, action: 'external_whatsapp' },
      ],
    },
  ]);

  const [inputMessage, setInputMessage] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [lastCapturedSummary, setLastCapturedSummary] = useState<QuoteSubmissionSummary | null>(null);

  // Structured inquiry card state
  const [formValues, setFormValues] = useState<InquiryFormValues>({
    name: '',
    email: '',
    phone: '',
    activityType: '',
    officePreference: 'Free Zone',
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (isOpen) {
      scrollToBottom();
      setTimeout(() => inputRef.current?.focus(), 200);
    }
  }, [isOpen, messages, isTyping]);

  const getCurrentTime = () => {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const openOfficialWhatsApp = () => {
    const waUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(
      'Hello Simply Biz Team, I am chatting on your website and would like to speak with an incorporation advisor.'
    )}`;
    window.open(waUrl, '_blank');
  };

  const appendPriceInquiryCard = () => {
    setFormError(null);
    setMessages((prev) => [
      ...prev,
      {
        id: `bot-${Date.now()}`,
        sender: 'bot',
        text: 'Every UAE business setup is customized based on your license type, business activity, and office preference.\n\nPlease share your details below and our Senior Account Manager will prepare a tailored proposal for you:',
        time: getCurrentTime(),
        showInquiryForm: true,
      },
    ]);
  };

  const handleInquiryFormSubmit = async (msgId: string, e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formValues.name.trim();
    const trimmedEmail = formValues.email.trim();
    const trimmedPhone = formValues.phone.trim();
    const trimmedActivity = formValues.activityType.trim();

    if (!trimmedName || !trimmedEmail || !trimmedPhone || !trimmedActivity) {
      setFormError('Please fill in your name, email, phone number, and business activity.');
      return;
    }

    setFormError(null);
    setIsSubmittingForm(true);

    try {
      const jurisdictionValue: JurisdictionType = formValues.officePreference;
      const officeLabel =
        formValues.officePreference === 'Free Zone'
          ? 'Free Zone Office'
          : formValues.officePreference === 'Mainland'
          ? 'Mainland Office'
          : 'Open to Free Zone or Mainland recommendation';

      const res = await addLead({
        name: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone,
        jurisdiction: jurisdictionValue,
        activityType: trimmedActivity,
        visasNeeded: 1,
        budget: 'Tailored Consultation',
        message: `Chatbot Proposal Request — Office Preference: ${officeLabel}`,
        sourceForm: 'chatbot',
        formLabel: 'Chatbot Consultation Form',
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

      setLastCapturedSummary(summary);

      const submittedSnapshot: InquiryFormValues & { refId: string } = {
        name: trimmedName,
        email: trimmedEmail,
        phone: trimmedPhone,
        activityType: trimmedActivity,
        officePreference: formValues.officePreference,
        refId: res.lead.id,
      };

      setMessages((prev) => [
        ...prev.map((m) =>
          m.id === msgId
            ? { ...m, showInquiryForm: false, submittedInquiry: submittedSnapshot }
            : m
        ),
        {
          id: `bot-${Date.now()}`,
          sender: 'bot',
          text: `Thank you, ${trimmedName}! Your details have been received (Ref: #${res.lead.id}).\n\nOur Senior Account Manager, Mr. Ali Dabran Jhanan, is reviewing your requirements and will contact you shortly.`,
          time: getCurrentTime(),
          options: [
            { label: '✨ View Thank You Page', action: 'view_thank_you' },
            { label: `💬 WhatsApp (${displayPhone})`, action: 'external_whatsapp' },
          ],
        },
      ]);

      setFormValues({
        name: '',
        email: '',
        phone: '',
        activityType: '',
        officePreference: 'Free Zone',
      });
    } catch (err) {
      console.error('Failed to submit chatbot inquiry:', err);
      setFormError('Could not submit right now. Please try again.');
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const handleSendMessage = (textToSend?: string) => {
    const text = (textToSend || inputMessage).trim();
    if (!text) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text,
      time: getCurrentTime(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInputMessage('');
    setIsTyping(true);

    setTimeout(() => {
      handleBotResponse(text);
      setIsTyping(false);
    }, 550);
  };

  const handleBotResponse = (userText: string) => {
    const lower = userText.toLowerCase();

    // Any pricing, cost, fee, package, or quote inquiry opens the structured 5-field form with NO prices shown
    if (
      lower.includes('price') ||
      lower.includes('cost') ||
      lower.includes('fee') ||
      lower.includes('how much') ||
      lower.includes('budget') ||
      lower.includes('rate') ||
      lower.includes('charge') ||
      lower.includes('package') ||
      lower.includes('quote') ||
      lower.includes('proposal') ||
      lower === 'price_inquiry'
    ) {
      appendPriceInquiryCard();
      return;
    }

    if (lower.includes('free zone') || lower.includes('mainland') || lower.includes('difference') || lower === 'fz_vs_mainland') {
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          sender: 'bot',
          text: `Here is how UAE Free Zone & Mainland options compare:\n\n• **Free Zone Company**: Ideal for 100% foreign ownership, international operations, and streamlined remote incorporation across 40+ UAE free zones.\n\n• **Mainland LLC**: Designed for direct trading anywhere across the UAE local market, retail storefronts, and eligibility for government contracts with 100% foreign ownership.\n\nWould you like our advisor to recommend the right option for your activity?`,
          time: getCurrentTime(),
          options: [
            { label: '💼 Share Details for Recommendation', action: 'price_inquiry' },
            { label: '🛂 Investor & Partner Visas', action: 'visas_info' },
          ],
        },
      ]);
      return;
    }

    if (lower.includes('visa') || lower.includes('residence') || lower.includes('emirates id') || lower === 'visas_info') {
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          sender: 'bot',
          text: `🛂 **UAE Investor & Residence Visas**:\n\n• **2-Year Investor / Partner Visa**: Issued through your UAE company with family and dependent sponsorship eligibility.\n• **5-Year Green Residence**: Available for qualifying investors and business executives.\n• **VIP Concierge**: Priority medical fitness, Emirates ID biometrics escort, and end-to-end PRO handling.\n\nShare your setup details below to get started:`,
          time: getCurrentTime(),
          options: [
            { label: '💼 Share My Details', action: 'price_inquiry' },
            { label: `💬 WhatsApp (${displayPhone})`, action: 'external_whatsapp' },
          ],
        },
      ]);
      return;
    }

    if (lower.includes('bank') || lower.includes('account') || lower === 'banking_info') {
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          sender: 'bot',
          text: `🏦 **Corporate Bank Account Advisory**:\n\nWe guide you through opening multi-currency corporate accounts (AED, USD, EUR, GBP) with leading UAE banks including Emirates NBD, FAB, Mashreq, CBD, and Wio Business.\n\nOur compliance team prepares your business profile and KYC documentation prior to bank introduction.`,
          time: getCurrentTime(),
          options: [
            { label: '💼 Share Setup & Banking Details', action: 'price_inquiry' },
            { label: `💬 WhatsApp (${displayPhone})`, action: 'external_whatsapp' },
          ],
        },
      ]);
      return;
    }

    if (lower.includes('whatsapp') || lower.includes('human') || lower.includes('call') || lower === 'external_whatsapp') {
      openOfficialWhatsApp();
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          sender: 'bot',
          text: `Opening our official WhatsApp channel (${displayPhone}) now. Our senior consultant is ready to assist you directly.`,
          time: getCurrentTime(),
        },
      ]);
      return;
    }

    // Default helpful response
    setMessages((prev) => [
      ...prev,
      {
        id: `bot-${Date.now()}`,
        sender: 'bot',
        text: `Thank you for reaching out! I can help you choose between Free Zone and Mainland licensing, arrange residence visas, or prepare a tailored company setup plan.\n\nWould you like to share your details for a personalized consultation or chat directly on WhatsApp?`,
        time: getCurrentTime(),
        options: [
          { label: '💼 Share My Setup Details', action: 'price_inquiry' },
          { label: `💬 Direct WhatsApp (${displayPhone})`, action: 'external_whatsapp' },
          { label: '🏢 Free Zone vs Mainland', action: 'fz_vs_mainland' },
        ],
      },
    ]);
  };

  const handleOptionClick = (option: { label: string; action: string }) => {
    if (option.action === 'view_thank_you' && lastCapturedSummary) {
      window.dispatchEvent(new CustomEvent('simplybiz_quote_submitted', { detail: lastCapturedSummary }));
      if (onQuoteSubmitted) {
        onQuoteSubmitted(lastCapturedSummary);
      } else {
        onClose();
        window.location.hash = 'thank-you';
      }
      return;
    }

    if (option.action === 'price_inquiry') {
      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        sender: 'user',
        text: option.label,
        time: getCurrentTime(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsTyping(true);
      setTimeout(() => {
        appendPriceInquiryCard();
        setIsTyping(false);
      }, 450);
      return;
    }

    if (option.action === 'external_whatsapp') {
      openOfficialWhatsApp();
      return;
    }

    if (option.action === 'open_quote_modal') {
      onOpenQuoteModal();
      return;
    }

    handleSendMessage(option.label);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 w-[94vw] sm:w-[420px] max-w-[430px] h-[610px] max-h-[86vh] flex flex-col rounded-3xl overflow-hidden shadow-2xl border border-white/60 bg-[#fff7f3] transition-all animate-in fade-in slide-in-from-bottom-6 duration-200">
      {/* Chatbot Header */}
      <div className="bg-[#f85508] text-white p-3.5 sm:p-4 flex items-center justify-between shadow-md shrink-0">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-10 h-10 rounded-full bg-white text-[#00106b] flex items-center justify-center font-extrabold text-sm shadow-inner">
              S
            </div>
            <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-400 border-2 border-[#f85508] rounded-full" />
          </div>

          <div>
            <div className="flex items-center gap-1.5 font-bold text-sm leading-tight">
              <span>Sara</span>
              <span
                className="w-3.5 h-3.5 rounded-full bg-white text-[#f85508] flex items-center justify-center text-[9px] font-black"
                title="Verified UAE Business Advisor"
              >
                ✓
              </span>
            </div>
            <div className="text-[11px] text-orange-50 flex items-center gap-1 mt-0.5">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
              <span>Online • Setup Advisor</span>
            </div>
          </div>
        </div>

        {/* Top Control Buttons */}
        <div className="flex items-center gap-2">
          <a
            href={`https://wa.me/${cleanPhone}`}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            title={`WhatsApp ${displayPhone}`}
          >
            <ExternalLink className="w-4 h-4" />
          </a>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
            aria-label="Close Chat"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Chat Body */}
      <div
        className="flex-1 p-3.5 sm:p-4 overflow-y-auto space-y-3"
        style={{
          backgroundImage: `radial-gradient(rgba(248, 85, 8, 0.14) 0.75px, transparent 0.75px)`,
          backgroundSize: '16px 16px',
        }}
      >
        {messages.map((msg) => {
          const isUser = msg.sender === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-2xl p-3 text-xs sm:text-[13px] leading-relaxed shadow-xs relative ${
                  isUser
                    ? 'bg-[#d9fdd3] text-slate-800 rounded-tr-xs'
                    : 'bg-white text-slate-800 rounded-tl-xs border border-slate-100'
                }`}
              >
                <div className="whitespace-pre-wrap">{msg.text}</div>
                <div
                  className={`text-[9px] mt-1.5 flex items-center gap-1 ${
                    isUser ? 'text-emerald-700 justify-end' : 'text-slate-400 justify-end'
                  }`}
                >
                  <span>{msg.time}</span>
                  {isUser && <CheckCheck className="w-3.5 h-3.5 text-blue-500" />}
                </div>
              </div>

              {/* Presentable In-Chat Inquiry Form Card */}
              {msg.showInquiryForm && (
                <form
                  onSubmit={(e) => void handleInquiryFormSubmit(msg.id, e)}
                  className="mt-2.5 w-full rounded-2xl overflow-hidden bg-white border border-orange-200/80 shadow-md"
                >
                  <div className="bg-gradient-to-r from-[#00106b] to-[#001a9e] px-3.5 py-2.5 flex items-center justify-between text-white">
                    <div className="flex items-center gap-2 text-xs font-extrabold tracking-wide">
                      <Sparkles className="w-3.5 h-3.5 text-[#f85508]" />
                      <span>Personalized Setup Inquiry</span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-white/15 text-orange-100">
                      Quick 30s Form
                    </span>
                  </div>

                  <div className="p-3.5 space-y-2.5 text-xs">
                    {/* Your Name */}
                    <div>
                      <label className="block text-[11px] font-bold text-[#00106b] mb-1">
                        Your Name <span className="text-[#f85508]">*</span>
                      </label>
                      <div className="relative">
                        <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          placeholder="Full name"
                          value={formValues.name}
                          onChange={(e) => setFormValues((prev) => ({ ...prev, name: e.target.value }))}
                          className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#f85508]/50 focus:bg-white"
                        />
                      </div>
                    </div>

                    {/* Email & Phone */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-[#00106b] mb-1">
                          Email Address <span className="text-[#f85508]">*</span>
                        </label>
                        <div className="relative">
                          <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="email"
                            required
                            placeholder="name@company.com"
                            value={formValues.email}
                            onChange={(e) => setFormValues((prev) => ({ ...prev, email: e.target.value }))}
                            className="w-full pl-8 pr-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#f85508]/50 focus:bg-white"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#00106b] mb-1">
                          Phone Number <span className="text-[#f85508]">*</span>
                        </label>
                        <div className="relative">
                          <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="tel"
                            required
                            placeholder="+971 50 123 4567"
                            value={formValues.phone}
                            onChange={(e) => setFormValues((prev) => ({ ...prev, phone: e.target.value }))}
                            className="w-full pl-8 pr-2.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#f85508]/50 focus:bg-white"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Business Type / Activity */}
                    <div>
                      <label className="block text-[11px] font-bold text-[#00106b] mb-1">
                        Business Type / Activity <span className="text-[#f85508]">*</span>
                      </label>
                      <div className="relative">
                        <Briefcase className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          placeholder="e.g. IT Consulting, Trading, E-commerce"
                          value={formValues.activityType}
                          onChange={(e) =>
                            setFormValues((prev) => ({ ...prev, activityType: e.target.value }))
                          }
                          className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#f85508]/50 focus:bg-white"
                        />
                      </div>
                    </div>

                    {/* Free Zone or Mainland Office Preference */}
                    <div>
                      <label className="flex items-center gap-1.5 text-[11px] font-bold text-[#00106b] mb-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#f85508]" />
                        <span>Free Zone or Mainland Office Preference</span>
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(
                          [
                            { value: 'Free Zone', label: 'Free Zone' },
                            { value: 'Mainland', label: 'Mainland' },
                            { value: 'Undecided', label: 'Need Advice' },
                          ] as const
                        ).map((opt) => {
                          const active = formValues.officePreference === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                setFormValues((prev) => ({ ...prev, officePreference: opt.value }))
                              }
                              className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                                active
                                  ? 'bg-[#00106b] text-white border-[#00106b] shadow-xs'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-[#00106b]/40'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {formError && (
                      <div className="p-2 rounded-xl bg-red-50 border border-red-200 text-[11px] font-semibold text-red-700">
                        {formError}
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={isSubmittingForm}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#f85508] hover:bg-[#e04a06] text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {isSubmittingForm ? (
                        <span>Submitting Details...</span>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>Submit Details for Consultation</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {/* Submitted Summary Receipt Card */}
              {msg.submittedInquiry && (
                <div className="mt-2.5 w-full rounded-2xl overflow-hidden bg-white border border-emerald-200 shadow-sm">
                  <div className="bg-emerald-50 px-3.5 py-2 border-b border-emerald-100 flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-emerald-800 text-xs font-extrabold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Details Submitted</span>
                    </div>
                    <span className="font-mono text-[10px] font-bold text-emerald-700">
                      #{msg.submittedInquiry.refId}
                    </span>
                  </div>
                  <div className="p-3 space-y-1.5 text-[11px] text-slate-700">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400 font-semibold">Name:</span>
                      <span className="font-bold text-[#00106b] text-right">{msg.submittedInquiry.name}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400 font-semibold">Email:</span>
                      <span className="font-semibold text-right break-all">{msg.submittedInquiry.email}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400 font-semibold">Phone:</span>
                      <span className="font-semibold text-right">{msg.submittedInquiry.phone}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400 font-semibold">Activity:</span>
                      <span className="font-semibold text-right">{msg.submittedInquiry.activityType}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400 font-semibold">Office Preference:</span>
                      <span className="font-bold text-[#f85508] text-right">
                        {msg.submittedInquiry.officePreference === 'Undecided'
                          ? 'Advisory Requested'
                          : `${msg.submittedInquiry.officePreference} Office`}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Action Chips */}
              {msg.options && msg.options.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2 max-w-[94%]">
                  {msg.options.map((opt, i) => (
                    <button
                      key={i}
                      onClick={() => handleOptionClick(opt)}
                      className="text-[11px] font-bold px-2.5 py-1.5 rounded-xl bg-white text-[#00106b] hover:bg-[#00106b] hover:text-white border border-slate-200 shadow-xs transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {/* Typing indicator */}
        {isTyping && (
          <div className="flex items-center gap-1 bg-white p-2.5 rounded-2xl rounded-tl-xs shadow-xs w-20">
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" />
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce delay-150" />
            <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce delay-300" />
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Footer / Input Bar */}
      <div className="bg-[#f0f2f5] p-2.5 sm:p-3 border-t border-slate-200 flex items-center gap-2 shrink-0">
        <input
          ref={inputRef}
          type="text"
          value={inputMessage}
          onChange={(e) => setInputMessage(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSendMessage();
          }}
          placeholder="Ask about Free Zone, Mainland, or Visas..."
          className="flex-1 bg-white rounded-2xl px-3.5 py-2.5 text-xs text-slate-800 focus:outline-none border border-slate-200 shadow-xs"
        />

        <button
          onClick={() => handleSendMessage()}
          disabled={!inputMessage.trim()}
          className="w-9 h-9 rounded-full bg-[#f85508] hover:bg-[#d94805] text-white flex items-center justify-center transition-colors disabled:opacity-40 cursor-pointer shadow-sm shrink-0"
          aria-label="Send message"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
