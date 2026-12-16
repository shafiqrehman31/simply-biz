/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { PageRoute, CMSData, QuoteSubmissionSummary } from './types';
import {
  getCMSData,
  saveCMSData,
  subscribeToVideos,
  subscribeToPublicCMS,
} from './services/storage';
import { captureTrackingParams } from './services/crmService';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { FloatingActions } from './components/FloatingActions';
import { QuoteModal } from './components/QuoteModal';
import { WhatsAppChatbot } from './components/WhatsAppChatbot';
import { HomePage } from './pages/HomePage';
import { AboutPage } from './pages/AboutPage';
import { ServicesPage } from './pages/ServicesPage';
import { WhyChooseUsPage } from './pages/WhyChooseUsPage';
import { ContactPage } from './pages/ContactPage';
import { ThankYouPage } from './pages/ThankYouPage';
import { AdminPage } from './pages/AdminPage';
import { TermsPage } from './pages/TermsPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { RefundPage } from './pages/RefundPage';
import { DisclaimerPage } from './pages/DisclaimerPage';

const LAST_SUBMISSION_SESSION_KEY = 'simplybiz_last_quote_summary';

export default function App() {
  const [cmsData, setCmsData] = useState<CMSData>(getCMSData());
  const [currentPage, setCurrentPage] = useState<PageRoute>('home');
  const [initialInterest, setInitialInterest] = useState<{
    serviceTitle?: string;
    details?: string;
  } | undefined>(undefined);

  // Global modals state & last submission summary
  const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
  const [quoteServiceInitial, setQuoteServiceInitial] = useState<string | undefined>(undefined);
  const [isWhatsAppChatbotOpen, setIsWhatsAppChatbotOpen] = useState(false);
  const [lastSubmission, setLastSubmission] = useState<QuoteSubmissionSummary | null>(() => {
    try {
      const raw = sessionStorage.getItem(LAST_SUBMISSION_SESSION_KEY);
      return raw ? (JSON.parse(raw) as QuoteSubmissionSummary) : null;
    } catch {
      return null;
    }
  });

  // Sync route with URL hash or pathname (/admin or #admin) on load and navigation
  useEffect(() => {
    const syncRouteFromLocation = () => {
      const hash = window.location.hash.replace('#', '').toLowerCase() as PageRoute;
      const pathRoute = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase() as PageRoute;
      const validRoutes: PageRoute[] = [
        'home', 'about', 'services', 'why-us', 'contact', 'thank-you', 'admin',
        'terms', 'privacy', 'refund', 'disclaimer'
      ];
      const target = validRoutes.includes(hash) ? hash : validRoutes.includes(pathRoute) ? pathRoute : null;
      if (target) {
        if (target === 'thank-you') {
          try {
            const raw = sessionStorage.getItem(LAST_SUBMISSION_SESSION_KEY);
            if (raw) {
              setLastSubmission(JSON.parse(raw) as QuoteSubmissionSummary);
            }
          } catch {
            // ignore
          }
        }
        setCurrentPage(target);
      }
    };

    const handleGlobalQuoteEvent = (event: Event) => {
      const customEvent = event as CustomEvent<QuoteSubmissionSummary>;
      if (customEvent.detail) {
        handleQuoteSubmitted(customEvent.detail);
      }
    };

    captureTrackingParams();
    syncRouteFromLocation();
    window.addEventListener('hashchange', syncRouteFromLocation);
    window.addEventListener('popstate', syncRouteFromLocation);
    window.addEventListener('simplybiz_quote_submitted', handleGlobalQuoteEvent);
    return () => {
      window.removeEventListener('hashchange', syncRouteFromLocation);
      window.removeEventListener('popstate', syncRouteFromLocation);
      window.removeEventListener('simplybiz_quote_submitted', handleGlobalQuoteEvent);
    };
  }, []);

  // Sync videos and all public CMS settings/content in real time across all browsers via Firestore
  useEffect(() => {
    const unsubVideos = subscribeToVideos((syncedVideos) => {
      setCmsData((prev) => ({
        ...prev,
        videos: syncedVideos,
      }));
    });

    const unsubPublicCms = subscribeToPublicCMS((patch) => {
      setCmsData((prev) => ({
        ...prev,
        ...patch,
      }));
    });

    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === 'simplybiz_cms_data_v4') {
        setCmsData(getCMSData());
      }
    };
    window.addEventListener('storage', handleStorageSync);

    return () => {
      unsubVideos();
      unsubPublicCms();
      window.removeEventListener('storage', handleStorageSync);
    };
  }, []);

  // Reflect Admin branding favicon & title updates on the live document
  useEffect(() => {
    if (cmsData.branding?.faviconUrl) {
      const link = document.querySelector<HTMLLinkElement>("link[rel*='icon']");
      if (link && link.href !== cmsData.branding.faviconUrl) {
        link.href = cmsData.branding.faviconUrl;
      }
    }
    if (cmsData.branding?.siteName) {
      document.title = cmsData.branding.tagline
        ? `${cmsData.branding.siteName} | ${cmsData.branding.tagline}`
        : cmsData.branding.siteName;
    }
  }, [cmsData.branding?.faviconUrl, cmsData.branding?.siteName, cmsData.branding?.tagline]);

  const handleNavigate = (page: PageRoute) => {
    setCurrentPage(page);
    window.location.hash = page;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectServiceForQuote = (serviceTitle: string, details: string) => {
    setInitialInterest({ serviceTitle, details });
    setQuoteServiceInitial(serviceTitle);
    setIsQuoteModalOpen(true);
  };

  const handleOpenQuoteModal = (service?: string) => {
    setQuoteServiceInitial(service);
    setIsQuoteModalOpen(true);
  };

  const handleQuoteSubmitted = (summary: QuoteSubmissionSummary) => {
    setLastSubmission(summary);
    try {
      sessionStorage.setItem(LAST_SUBMISSION_SESSION_KEY, JSON.stringify(summary));
    } catch {
      // ignore storage quota errors
    }
    setIsQuoteModalOpen(false);
    setIsWhatsAppChatbotOpen(false);
    handleNavigate('thank-you');
  };

  const handleUpdateCMS = (updated: CMSData) => {
    setCmsData(updated);
    saveCMSData(updated);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f0f4f8] text-[#1e293b]">
      {/* Top Navigation Bar */}
      <Navbar
        currentPage={currentPage}
        onNavigate={handleNavigate}
        branding={cmsData.branding}
        onOpenQuoteModal={() => handleOpenQuoteModal()}
      />

      {/* Main Multi-Page Content Area */}
      <main className="flex-1">
        {currentPage === 'home' && (
          <HomePage
            cmsData={cmsData}
            onNavigate={handleNavigate}
            onOpenQuoteModal={() => handleOpenQuoteModal()}
            onOpenWhatsAppChatbot={() => setIsWhatsAppChatbotOpen(true)}
          />
        )}

        {currentPage === 'about' && (
          <AboutPage
            onNavigate={handleNavigate}
            branding={cmsData.branding}
            aboutContent={cmsData.aboutContent}
          />
        )}

        {currentPage === 'services' && (
          <ServicesPage
            services={cmsData.services}
            onNavigate={handleNavigate}
            onSelectServiceForQuote={handleSelectServiceForQuote}
            pageContent={cmsData.servicesContent}
          />
        )}

        {currentPage === 'why-us' && (
          <WhyChooseUsPage
            onNavigate={handleNavigate}
            whyUsContent={cmsData.whyUsContent}
          />
        )}

        {currentPage === 'contact' && (
          <ContactPage
            branding={cmsData.branding}
            onNavigate={handleNavigate}
            initialInterest={initialInterest}
            onQuoteSubmitted={handleQuoteSubmitted}
          />
        )}

        {currentPage === 'thank-you' && (
          <ThankYouPage
            branding={cmsData.branding}
            submission={lastSubmission}
            onNavigate={handleNavigate}
            onOpenQuoteModal={() => handleOpenQuoteModal()}
          />
        )}

        {currentPage === 'admin' && (
          <AdminPage
            cmsData={cmsData}
            onUpdateCMS={handleUpdateCMS}
            onNavigate={handleNavigate}
          />
        )}

        {currentPage === 'terms' && (
          <TermsPage onNavigate={handleNavigate} />
        )}

        {currentPage === 'privacy' && (
          <PrivacyPage onNavigate={handleNavigate} />
        )}

        {currentPage === 'refund' && (
          <RefundPage onNavigate={handleNavigate} />
        )}

        {currentPage === 'disclaimer' && (
          <DisclaimerPage onNavigate={handleNavigate} />
        )}
      </main>

      {/* Floating Bottom-to-Top Tab & Floating WhatsApp Concierge Chatbot */}
      <FloatingActions 
        branding={cmsData.branding}
        onToggleWhatsAppChatbot={() => setIsWhatsAppChatbotOpen(prev => !prev)}
        isChatbotOpen={isWhatsAppChatbotOpen}
      />

      {/* Interactive WhatsApp Chatbot Widget */}
      <WhatsAppChatbot
        isOpen={isWhatsAppChatbotOpen}
        onClose={() => setIsWhatsAppChatbotOpen(false)}
        branding={cmsData.branding}
        onOpenQuoteModal={() => {
          setIsWhatsAppChatbotOpen(false);
          setIsQuoteModalOpen(true);
        }}
        onQuoteSubmitted={handleQuoteSubmitted}
      />

      {/* Itemized Free Quote Request Modal with Instant Email Dispatching */}
      <QuoteModal
        isOpen={isQuoteModalOpen}
        onClose={() => setIsQuoteModalOpen(false)}
        branding={cmsData.branding}
        initialService={quoteServiceInitial}
        onQuoteSubmitted={handleQuoteSubmitted}
      />

      {/* Footer with branding, contacts, and legal policy pages */}
      <Footer
        onNavigate={handleNavigate}
        branding={cmsData.branding}
      />
    </div>
  );
}
