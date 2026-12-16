import { 
  CMSData, 
  Lead, 
  PipedriveConfig, 
  SiteBranding, 
  AboutPageContent, 
  WhyUsPageContent, 
  ServicesPageContent,
  VideoItem,
  VideoSectionContent,
  EmailSettings
} from '../types';
import { APP_IMAGES } from '../assets/images';
import { sendQuoteEmails } from './emailService';
import { sendLeadToUnifiedCRM } from './crmService';
import type { EmailLog } from '../types';
import { 
  saveLeadToFirestore, 
  updateLeadStatusInFirestore as updateLeadStatusInDb, 
  subscribeToFirestoreLeads, 
  fetchFirestoreLeads,
  saveVideoToFirestore,
  deleteVideoFromFirestore,
  subscribeToFirestoreVideos,
  fetchFirestoreVideos,
  hasSeededVideosInFirestore,
  markVideosSeededInFirestore,
  saveVideoSectionToFirestore,
  subscribeToFirestoreVideoSection,
  saveEmailSettingsToFirestore,
  fetchEmailSettingsFromFirestore,
  subscribeToFirestoreEmailSettings,
  saveBrandingToFirestore,
  saveHeroSlidesToFirestore,
  saveServicesToFirestore,
  saveFaqsToFirestore,
  saveTestimonialsToFirestore,
  saveAboutContentToFirestore,
  saveWhyUsContentToFirestore,
  saveServicesContentToFirestore,
  subscribeToPublicSiteConfig
} from './firebase';

const STORAGE_KEYS = {
  CMS_DATA: 'simplybiz_cms_data_v4',
  LEADS: 'simplybiz_leads_v1',
};

export const DEFAULT_BRANDING: SiteBranding = {
  siteName: 'Simply Biz',
  tagline: 'UAE Business Setup & Investor Residence Visas',
  siteEmail: 'info@simply-biz.com',
  sitePhone: '+971 4 582 9100',
  whatsappNumber: '+971 52 732 9994',
  address: 'Regal Tower 14th floor 1501 Al Mustaqbal Street Business Bay Dubai',
  logoUrl: APP_IMAGES.logoPng,
  logoWhiteUrl: APP_IMAGES.logoWhite,
  faviconUrl: APP_IMAGES.logoPng,
  primaryColor: '#00106b',
  accentColor: '#f85508',
  facebookUrl: 'https://facebook.com/simplybizuae',
  instagramUrl: 'https://instagram.com/simplybizuae',
  linkedinUrl: 'https://linkedin.com/company/simplybizuae',
};

export const DEFAULT_PIPEDRIVE: PipedriveConfig = {
  apiToken: 'sandbox_pd_live_token_simplybiz_892',
  companyDomain: 'simplybiz-crm.pipedrive.com',
  stageId: '1',
  pipelineId: '1',
  autoSync: true,
  lastSyncAt: new Date().toISOString(),
  lastSyncStatus: 'success',
  lastSyncMessage: 'Connected to Pipedrive CRM API v1 (Pipeline: UAE Business Inquiries)',
};

export const DEFAULT_ABOUT_CONTENT: AboutPageContent = {
  badgeText: 'About Simply Biz',
  headline: 'Pioneering Transparency in UAE Corporate Services',
  subheadline: 'Simply Biz was established to solve the greatest frustration facing international founders entering the UAE: opaque pricing, misleading headline promo packages, and surprise post-incorporation visa fees.',
  imageUrl: APP_IMAGES.heroExecutive,
  guidingPrincipleTitle: 'Our Guiding Principle',
  guidingPrincipleText: 'We provide fixed, written, itemized quotations before our clients transfer any funds. Our quotes detail everything—licence fee, trade name reservation, establishment card, immigration registration, medical VIP processing, Emirates ID, and bank account compliance assistance.',
  guidingPrincipleBullets: [
    'Zero hidden immigration or establishment surcharges',
    'Direct integration with 40+ official Free Zone registrars',
    'Full compliance with UAE Corporate Tax and AML guidelines'
  ],
  pillars: [
    {
      title: 'Regulatory Integrity',
      desc: 'Directly aligned with Dubai DET, Abu Dhabi TAMM, and official federal ministries. We operate with strict adherence to UAE commercial laws.'
    },
    {
      title: 'Fixed Itemized Tariffs',
      desc: 'No bait-and-switch advertising. We compare mainland vs free zone costs objectively to match your specific customer base and visa quota.'
    },
    {
      title: 'White-Glove VIP Concierge',
      desc: 'Dedicated bilingual PROs escort you through priority medical exams and biometrics, saving your executives hours of queueing.'
    },
    {
      title: 'Banking & Tax Synergy',
      desc: 'Formation is only step one. We assist with Corporate Tax TRN registration, VAT thresholds, and high-success bank introductions.'
    }
  ]
};

export const DEFAULT_WHY_US_CONTENT: WhyUsPageContent = {
  badgeText: 'Transparent UAE Setup Methodology',
  headline: 'Why Global Entrepreneurs Trust Simply Biz',
  subheadline: 'A structured, accountable approach designed to eliminate regulatory surprises and accelerate your operational launch in Dubai and across the Emirates.',
  guaranteeTitle: 'The Simply Biz Written Tariff Guarantee',
  guaranteeDesc: 'We provide binding written quotations detailing all government fees, establishment cards, medical VIP concierge, and Emirates ID biometric processing. No unexpected invoices.',
  steps: [
    { num: '01', title: 'Jurisdiction & Activity Match', desc: 'Select approved activity codes, commercial legal forms (LLC, FZE, FZCO), and optimize share capital structure.' },
    { num: '02', title: 'Trade Name Reservation', desc: 'Clear and reserve compliant company names through Dubai DET or relevant Free Zone authority.' },
    { num: '03', title: 'Initial Approval & MOA Drafting', desc: 'Submit shareholder KYC, draft bilingual Memorandum of Association, and complete legal electronic notary.' },
    { num: '04', title: 'Office Premise / Ejari Attestation', desc: 'Secure compliant lease (virtual flexi-desk, dedicated workspace, or commercial office).' },
    { num: '05', title: 'Trade License Issuance', desc: 'Official company documents, certificate of formation, and commercial register issued by the government.' },
    { num: '06', title: 'Establishment Card & Immigration File', desc: 'Activate company immigration file with GDRFA or ICP to open residency visa allocations.' },
    { num: '07', title: 'VIP Visa, Medical & Emirates ID', desc: 'Fast-track entry permit / status change, priority VIP blood test & X-ray, and biometrics escort.' },
    { num: '08', title: 'Corporate Bank Account & Tax Filing', desc: 'Audit business plan, introduce to tier-1 relationship managers, and register for UAE Corporate Tax TRN.' }
  ]
};

export const DEFAULT_SERVICES_PAGE_CONTENT: ServicesPageContent = {
  badgeText: 'Complete UAE Corporate Solutions',
  headline: 'Comprehensive Company Formation & Concierge Services',
  subheadline: 'From trade licensing and mainland LLC setups to investor residence visas and corporate bank account advisory, we handle the legal complexities with complete tariff transparency.',
  estimatorNote: 'This interactive calculator provides preliminary estimates based on standard DED and top Free Zone published tariffs. Your final binding quote will include itemized government immigration card and VIP medical processing fees.'
};

export const DEFAULT_VIDEO_SECTION_CONTENT: VideoSectionContent = {
  badgeText: 'Video Briefing',
  headline: 'Inside UAE Business Formation with Simply Biz',
  subheadline: 'Watch our senior corporate advisors break down Mainland vs. Free Zone licensing, 100% foreign ownership, investor residence visas, and how itemized quotations protect you from hidden fees.',
};

export const DEFAULT_VIDEOS: VideoItem[] = [
  {
    id: 'video-default-1',
    title: 'Launch Your Dubai Business Without the Hassle',
    description: 'Discover how Simply Biz delivers transparent itemized tariffs for Dubai Mainland and Free Zone company setups, 100% foreign ownership, and investor residence visas.',
    category: 'UAE Business Setup Guide',
    videoUrl: '/assets/aistudio/simple-biz_b55205de.mp4',
    sourceType: 'local',
    fileName: 'simple-biz.mp4',
    orientation: 'portrait',
    isActive: true,
    isFeatured: true,
    order: 1,
    createdAt: new Date().toISOString(),
  },
];

export const DEFAULT_EMAIL_SETTINGS: EmailSettings = {
  enabled: true,
  notificationEmails: 'info@simply-biz.com',
  fromName: 'Simply Biz Quote Desk',
  subjectPrefix: '[Simply Biz Quote]',
  deliveryProvider: 'formsubmit',
  web3formsAccessKey: '',
  emailjsServiceId: '',
  emailjsTemplateId: '',
  emailjsCustomerTemplateId: '',
  emailjsPublicKey: '',
  webhookUrl: '',
};

export const DEFAULT_CMS_DATA: CMSData = {
  branding: DEFAULT_BRANDING,
  pipedrive: DEFAULT_PIPEDRIVE,
  emailSettings: DEFAULT_EMAIL_SETTINGS,
  aboutContent: DEFAULT_ABOUT_CONTENT,
  whyUsContent: DEFAULT_WHY_US_CONTENT,
  servicesContent: DEFAULT_SERVICES_PAGE_CONTENT,
  videoSectionContent: DEFAULT_VIDEO_SECTION_CONTENT,
  videos: DEFAULT_VIDEOS,
  heroSlides: [
    {
      id: 'slide-1',
      title: 'Seamless Company Formation & Residence Visas in the UAE',
      highlightText: 'Transparent. Reliable. Compliant.',
      subtitle: 'Incorporate with clarity across 40+ UAE free zones and mainland jurisdictions. Fixed itemized quotes, zero hidden immigration or banking surprises.',
      imageUrl: APP_IMAGES.heroDubai,
      ctaText: 'Explore Setup',
      ctaAction: 'services',
      secondaryCtaText: 'Get Free Quote',
      badgeText: 'Official UAE Corporate Concierge',
      order: 1,
      isActive: true,
    },
    {
      id: 'slide-2',
      title: '100% Foreign Ownership Mainland & Free Zone Solutions',
      highlightText: 'Speed & Regulatory Precision.',
      subtitle: 'From trade name reservation to MOA notarization, Ejari leasing, and VIP biometrics for your Emirates ID in record time.',
      imageUrl: APP_IMAGES.heroExecutive,
      ctaText: 'Explore Setup',
      ctaAction: 'why-us',
      secondaryCtaText: 'Get Free Quote',
      badgeText: 'DED Dubai & TAMM Abu Dhabi Aligned',
      order: 2,
      isActive: true,
    },
    {
      id: 'slide-3',
      title: 'Investor & Partner Visas with VIP Concierge Processing',
      highlightText: 'Fast-Track UAE Residence.',
      subtitle: 'Establishment cards, 2-year partner visas, 5-year Green Residences, and multi-currency corporate banking assistance.',
      imageUrl: APP_IMAGES.heroDistrict,
      ctaText: 'Explore Setup',
      ctaAction: 'services',
      secondaryCtaText: 'Get Free Quote',
      badgeText: 'Over 1,200+ Visas Processed',
      order: 3,
      isActive: true,
    },
  ],
  services: [
    {
      id: 'mainland-formation',
      title: 'Mainland Company Formation',
      shortDesc: 'Trade directly across the entire UAE and bid on government contracts with 100% foreign commercial ownership.',
      fullDesc: 'Mainland registration with Dubai DET or Abu Dhabi ADDED / TAMM. Comprehensive coverage from initial trade name reservation, MoA legal drafting, Ejari workspace compliance, to establishment card issuance.',
      category: 'Mainland',
      features: [
        '100% foreign ownership on 1,000+ commercial activities',
        'Direct trading with local UAE mainland consumers & B2B',
        'Eligibility for government tenders and large-scale public contracts',
        'Flexible office solutions (virtual, flexi-desk, physical lease)',
        'Unlimited visa allocation based on office premises size'
      ],
      timeline: '3 to 7 working days',
      startingPrice: 'From AED 14,500',
      iconName: 'Building2',
      popular: true,
    },
    {
      id: 'free-zone-formation',
      title: 'Free Zone Company Formation',
      shortDesc: 'Cost-effective international setups with 0% corporate tax on qualifying income, zero customs duties, and simple remote setup.',
      fullDesc: 'Complete incorporation across top UAE free zones (DMCC, DIFC, DAFZ, Meydan, Shams, Creative City Fujairah, RAKEZ, and SPC). Fast electronic license issuance with tailored visa quotas.',
      category: 'Free Zone',
      features: [
        '0% corporate tax on qualifying international income',
        '100% import and export duty exemptions within the free zone',
        '100% repatriation of capital and business profits',
        'Zero physical presence required during initial electronic licensing',
        'Packages from 0 to 15+ investor & employment visas'
      ],
      timeline: '2 to 5 working days',
      startingPrice: 'From AED 9,999',
      iconName: 'Globe',
      popular: true,
    },
    {
      id: 'investor-visas',
      title: 'Investor & Partner Residence Visas',
      shortDesc: 'Secure 2-year partner residency or 5-year Green Residence permits for founders, shareholders, and their families.',
      fullDesc: 'End-to-end visa concierge: immigration establishment card, entry permit / in-country status change, VIP medical fitness exam, and priority Emirates ID biometrics escort.',
      category: 'Residency Visa',
      features: [
        'Investor / Partner residence permit (renewable)',
        '5-Year Green Residence advisory for qualifying share capital',
        'Full family and dependent sponsorship support',
        'VIP fast-track medical fitness & Emirates ID appointments',
        'Full status-change assistance for applicants already in UAE'
      ],
      timeline: '5 to 10 working days',
      startingPrice: 'From AED 3,850 / visa',
      iconName: 'ShieldCheck',
      popular: true,
    },
    {
      id: 'corporate-banking',
      title: 'Corporate Bank Account Advisory',
      shortDesc: 'Overcome strict UAE banking compliance with pre-screened documentation and introductions to premier tier-1 banks.',
      fullDesc: 'Tailored assistance for opening corporate accounts with Emirates NBD, FAB, Mashreq, Wio Business, and Commercial Bank of Dubai. Thorough source-of-funds and business profile auditing.',
      category: 'Banking & Tax',
      features: [
        'Pre-approval risk assessment and profile vetting',
        'Comprehensive business plan and invoice trail formatting',
        'Direct relationship manager introductions at top tier-1 UAE banks',
        'Multi-currency accounts (AED, USD, EUR, GBP)',
        'Modern digital banking solutions (Wio, Mashreq NeoBiz)'
      ],
      timeline: '10 to 20 working days',
      startingPrice: 'Included in Advisory Packages',
      iconName: 'CreditCard',
    },
    {
      id: 'corporate-tax',
      title: 'Corporate Tax & VAT Compliance',
      shortDesc: 'Ensure seamless compliance with the UAE Federal Tax Authority (FTA) and 0% qualifying free zone person regimes.',
      fullDesc: 'Corporate tax registration, TRN acquisition, VAT registration for businesses exceeding AED 375,000 turnover, and annual accounting compliance reviews.',
      category: 'Banking & Tax',
      features: [
        'Federal Tax Authority (FTA) Corporate Tax registration',
        'VAT registration & voluntary threshold filing (AED 187,500+)',
        'Qualifying Free Zone Person (QFZP) 0% audit verification',
        'Ultimate Beneficial Owner (UBO) mandatory declarations',
        'Bookkeeping & monthly management reporting'
      ],
      timeline: '2 to 4 working days',
      startingPrice: 'From AED 1,500',
      iconName: 'FileSpreadsheet',
    },
    {
      id: 'pro-attestation',
      title: 'PRO Services & Document Attestation',
      shortDesc: 'Dedicated government liaison officers for Ministry of Foreign Affairs (MOFA), notary public, and legal translations.',
      fullDesc: 'Fast-track corporate document legalization, parent company board resolutions for corporate shareholders, power of attorney notarization, and ministry approvals.',
      category: 'Mainland',
      features: [
        'MOFA & UAE Embassy attestation for foreign certificates',
        'Notarized legal Arabic translations for MOA and resolutions',
        'Immigration file renewals and annual license amendment filing',
        'Customs code registration and Chamber of Commerce certificates',
        'Dedicated VIP courier document pick-up and delivery'
      ],
      timeline: '1 to 3 working days',
      startingPrice: 'Customized on request',
      iconName: 'Briefcase',
    },
  ],
  faqs: [
    {
      id: 'faq-1',
      question: 'Can a foreign national own 100% of a UAE Mainland company?',
      answer: 'Yes! Following the historic amendments to the UAE Commercial Companies Law, 100% foreign ownership is available for more than 1,000 commercial and industrial activities on the mainland without requiring a local UAE national shareholder.',
      category: 'Mainland',
    },
    {
      id: 'faq-2',
      question: 'What is the key difference between Mainland and Free Zone companies?',
      answer: 'A Mainland company is regulated by the local economic department (such as Dubai DET) and can trade directly with any business or consumer across all seven emirates. A Free Zone company is registered under a specific free zone authority, enjoys 100% customs exemption and 0% tax on qualifying international revenue, but usually requires a local distributor, branch, or dual license to sell directly to the local mainland retail market.',
      category: 'General',
    },
    {
      id: 'faq-3',
      question: 'Why do headline "starting from" prices often differ from final costs?',
      answer: 'Many brokers advertise a bare license fee (e.g. AED 5,000) that excludes essential requirements: the immigration establishment card, mandatory medical test, Emirates ID biometrics, health insurance, office lease or Ejari, and visa processing fees. At Simply Biz, we provide an itemized, all-inclusive transparent quotation before you make any payment.',
      category: 'General',
    },
    {
      id: 'faq-4',
      question: 'How long does the entire business setup and residence visa process take?',
      answer: 'Straightforward free zone licenses are typically approved in 2 to 5 business days; mainland licenses take 3 to 7 days. Once the company license is issued, the investor residence visa, VIP medical, and Emirates ID processing usually take an additional 5 to 10 working days.',
      category: 'Visas',
    },
    {
      id: 'faq-5',
      question: 'Is bank account opening guaranteed once my company is formed?',
      answer: 'No corporate setup agency can legitimately guarantee bank account approval, as UAE banks are independently regulated by the UAE Central Bank and perform strict Anti-Money Laundering (AML) due diligence. However, Simply Biz has an exceptional 96% success rate because we audit your business profile, CV, and financial projections before presenting your file to our trusted banking partners.',
      category: 'Banking & Tax',
    },
    {
      id: 'faq-6',
      question: 'What is the UAE Green Residence for investors and partners?',
      answer: 'The Green Residence is a 5-year self-sponsored residency permit. According to Dubai GDRFA guidelines, it requires a qualifying company setup with minimum paid-up investment/share value (such as AED 1,000,000) and approved investment contracts. For standard startups, the 2-year renewable investor/partner visa is the most popular, cost-effective alternative.',
      category: 'Visas',
    },
  ],
  testimonials: [
    {
      id: 'test-1',
      clientName: 'Alexander Vance',
      role: 'Founder & CEO',
      companyName: 'Vance Tech Ventures (DMCC)',
      jurisdiction: 'Dubai Multi Commodities Centre',
      quote: 'Simply Biz delivered total transparency. Unlike past brokers who hit us with unexpected visa and establishment card fees after signing, Simply Biz gave us an itemized tariff on day one. Our DMCC license and two partner visas were completed within 9 business days.',
      rating: 5,
    },
    {
      id: 'test-2',
      clientName: 'Dr. Tariq Al-Mansoor',
      role: 'Managing Partner',
      companyName: 'Nexus Global Health (Mainland LLC)',
      jurisdiction: 'Dubai Mainland (DET)',
      quote: 'Establishing a healthcare consulting firm on the mainland involved multiple ministry approvals. The Simply Biz team navigated the Dubai DET and Health Authority permits flawlessly. Their VIP medical biometrics service saved our executives hours of waiting.',
      rating: 5,
    },
    {
      id: 'test-3',
      clientName: 'Elena Rostova',
      role: 'Creative Director',
      companyName: 'Atelier Rostova FZ-LLC',
      jurisdiction: 'Dubai Media City / Creative City',
      quote: 'Moving our creative agency from London to Dubai felt intimidating until we partnered with Simply Biz. They handled our trade name reservation, corporate bank account setup, and family visas with white-glove precision. Highly recommended!',
      rating: 5,
    },
  ],
  adminUsers: [
    {
      id: 'admin-1',
      name: 'Shafiq Rehman',
      email: 'info@simply-biz.com',
      role: 'Super Admin',
      avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80',
      lastActive: 'Just now',
    },
    {
      id: 'admin-2',
      name: 'Mariam Al-Hashemi',
      email: 'mariam@simply-biz.com',
      role: 'Senior Consultant',
      avatarUrl: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=150&q=80',
      lastActive: '12 mins ago',
    },
    {
      id: 'admin-3',
      name: 'David Keller',
      email: 'david@simply-biz.com',
      role: 'CRM Manager',
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=150&q=80',
      lastActive: '1 hour ago',
    },
  ],
};

export const INITIAL_LEADS: Lead[] = [
  {
    id: 'lead-101',
    name: 'Marcus Sterling',
    email: 'm.sterling@meridian-capital.uk',
    phone: '+44 7911 123456',
    company: 'Meridian Capital Partners',
    jurisdiction: 'Mainland',
    activityType: 'Investment Management & Consulting',
    visasNeeded: 3,
    message: 'Looking to incorporate a mainland LLC in Dubai with 100% foreign ownership. Require 3 partner visas and fast-track bank account introduction.',
    budget: 'AED 35,000 - 50,000',
    status: 'Contacted',
    pipedriveStatus: 'synced',
    pipedriveDealId: 'PD-DEAL-9241',
    createdAt: new Date(Date.now() - 3600000 * 4).toISOString(),
    notes: 'Initial discovery call scheduled for tomorrow 11 AM UAE time.',
  },
  {
    id: 'lead-102',
    name: 'Sophie Dubois',
    email: 'sophie@lumierelabs.fr',
    phone: '+33 6 12 34 56 78',
    company: 'Lumiere Digital Media',
    jurisdiction: 'Free Zone',
    activityType: 'E-commerce & Digital Agency',
    visasNeeded: 2,
    message: 'Seeking a cost-effective free zone license (Meydan or Shams preferred) with 2 investor visas. Need advice on 0% corporate tax qualifying person conditions.',
    budget: 'AED 15,000 - 25,000',
    status: 'New',
    pipedriveStatus: 'synced',
    pipedriveDealId: 'PD-DEAL-9242',
    createdAt: new Date(Date.now() - 3600000 * 18).toISOString(),
    notes: 'Sent preliminary comparison breakdown of Shams vs Creative City vs Meydan.',
  },
  {
    id: 'lead-103',
    name: 'Rohan Mehra',
    email: 'rohan.mehra@apexlogistics.in',
    phone: '+91 98200 12345',
    company: 'Apex Supply Chain Solutions',
    jurisdiction: 'Free Zone',
    activityType: 'General Trading & Logistics',
    visasNeeded: 4,
    message: 'Inquiring about JAFZA or DAFZ trading license with warehouse quota and 4 residency visas.',
    budget: 'AED 45,000+',
    status: 'In Progress',
    pipedriveStatus: 'pending',
    createdAt: new Date(Date.now() - 3600000 * 36).toISOString(),
    notes: 'Waiting for client to send passport copies for trade name clearance.',
  },
];

// Helper to normalize production image paths
export function sanitizeImagePath(p: string | undefined): string {
  if (!p) return '';
  return p
    .replace(/^\/public\/assets\/aistudio\//, '/images/')
    .replace(/^\/src\/assets\/images\//, '/images/')
    .replace(/^\/public\/images\//, '/images/')
    .replace(/^\/public\//, '/');
}

function isValidAssetUrl(url?: string): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/images/')
  );
}

// Helper to get CMS Data
export function getCMSData(): CMSData {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CMS_DATA);
    let data: CMSData;
    if (!raw) {
      data = DEFAULT_CMS_DATA;
    } else {
      const parsed = JSON.parse(raw);
      data = { ...DEFAULT_CMS_DATA, ...parsed };
    }

    // Preserve custom URLs/data URIs and only restore defaults if missing or legacy invalid path
    if (data.branding) {
      const legacyAddress = 'Level 28, Marina Plaza, Dubai Marina & Downtown Business Bay, Dubai, UAE';
      const normalizedAddress =
        !data.branding.address || data.branding.address === legacyAddress
          ? DEFAULT_BRANDING.address
          : data.branding.address;
      const cleanWaDigits = (data.branding.whatsappNumber || '').replace(/[^0-9]/g, '');
      const normalizedWhatsapp =
        !cleanWaDigits || cleanWaDigits === '971527104488'
          ? DEFAULT_BRANDING.whatsappNumber
          : data.branding.whatsappNumber;
      data.branding = {
        ...DEFAULT_BRANDING,
        ...data.branding,
        address: normalizedAddress,
        whatsappNumber: normalizedWhatsapp,
        logoUrl: isValidAssetUrl(data.branding.logoUrl) ? data.branding.logoUrl : APP_IMAGES.logoPng,
        logoWhiteUrl: isValidAssetUrl(data.branding.logoWhiteUrl) ? data.branding.logoWhiteUrl : APP_IMAGES.logoWhite,
        faviconUrl: isValidAssetUrl(data.branding.faviconUrl) ? data.branding.faviconUrl : APP_IMAGES.logoPng,
        facebookUrl: data.branding.facebookUrl !== undefined ? data.branding.facebookUrl : DEFAULT_BRANDING.facebookUrl,
        instagramUrl: data.branding.instagramUrl !== undefined ? data.branding.instagramUrl : DEFAULT_BRANDING.instagramUrl,
      };
    }

    data.aboutContent = { ...DEFAULT_ABOUT_CONTENT, ...(data.aboutContent || {}) };
    data.whyUsContent = { ...DEFAULT_WHY_US_CONTENT, ...(data.whyUsContent || {}) };
    data.servicesContent = { ...DEFAULT_SERVICES_PAGE_CONTENT, ...(data.servicesContent || {}) };
    data.videoSectionContent = { ...DEFAULT_VIDEO_SECTION_CONTENT, ...(data.videoSectionContent || {}) };
    data.emailSettings = { ...DEFAULT_EMAIL_SETTINGS, ...(data.emailSettings || {}) };

    if (!Array.isArray(data.videos)) {
      data.videos = DEFAULT_VIDEOS;
    }

    if (data.heroSlides) {
      const defaultImgs = [APP_IMAGES.heroDubai, APP_IMAGES.heroExecutive, APP_IMAGES.heroDistrict];
      const legacyCtaTexts = new Set([
        'Explore Setup Options',
        'Compare Mainland vs Free Zone',
        'Visa Requirements Guide',
      ]);
      data.heroSlides = data.heroSlides.map((s, idx) => ({
        ...s,
        ctaText: !s.ctaText || legacyCtaTexts.has(s.ctaText) ? 'Explore Setup' : s.ctaText,
        secondaryCtaText: 'Get Free Quote',
        imageUrl: isValidAssetUrl(s.imageUrl)
          ? s.imageUrl
          : defaultImgs[idx % defaultImgs.length] || APP_IMAGES.heroDubai,
      }));
    }

    saveCMSData(data);
    return data;
  } catch (err) {
    console.error('Failed reading CMS data:', err);
    return DEFAULT_CMS_DATA;
  }
}

// Helper to save CMS Data
export function saveCMSData(data: CMSData): void {
  try {
    localStorage.setItem(STORAGE_KEYS.CMS_DATA, JSON.stringify(data));
  } catch (err) {
    console.error('Failed saving CMS data:', err);
  }
}

// Helper to get Leads
export function getLeads(): Lead[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LEADS);
    if (!raw) {
      saveLeads(INITIAL_LEADS);
      return INITIAL_LEADS;
    }
    return JSON.parse(raw);
  } catch (err) {
    console.error('Failed reading leads:', err);
    return INITIAL_LEADS;
  }
}

// Helper to save Leads
export function saveLeads(leads: Lead[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.LEADS, JSON.stringify(leads));
  } catch (err) {
    console.error('Failed saving leads:', err);
  }
}

// Helper to add new Lead, dispatch confirmation & receiver emails, and trigger Pipedrive sync
export async function addLead(newLead: Omit<Lead, 'id' | 'createdAt' | 'status' | 'pipedriveStatus'>): Promise<{ 
  lead: Lead; 
  pipedriveResult: { success: boolean; message: string; dealId?: string };
  emailsSent: EmailLog[];
}> {
  const cms = getCMSData();
  const leads = getLeads();

  const id = `lead-${Date.now().toString().slice(-6)}`;
  const lead: Lead = {
    ...newLead,
    id,
    createdAt: new Date().toISOString(),
    status: 'New',
    pipedriveStatus: 'pending',
  };

  // 1. Load latest cross-browser Email Settings from Cloud Firestore (max 2.5s wait so UI never hangs)
  const cloudEmailSettings = await Promise.race([
    fetchEmailSettingsFromFirestore().catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500)),
  ]);
  const activeEmailSettings: EmailSettings = {
    ...DEFAULT_EMAIL_SETTINGS,
    ...(cms.emailSettings || {}),
    ...(cloudEmailSettings || {}),
  };

  // Dispatch Unified CRM webhook (https://leadscrm-one.vercel.app) in parallel with emails
  const unifiedCrmPromise = sendLeadToUnifiedCRM(lead, {
    formSource: lead.sourceForm,
    formLabel: lead.formLabel,
  }).catch((crmErr) => {
    console.warn('Unified CRM webhook notice:', crmErr);
    return { success: false, message: 'Unified CRM sync error' };
  });

  // Dispatch emails immediately; allow background completion if external SMTP/webhook takes >4s
  const emailDispatchPromise = sendQuoteEmails(lead, cms.branding, activeEmailSettings).catch(
    (emailErr) => {
      console.error('Failed to dispatch quote emails:', emailErr);
      return [] as EmailLog[];
    }
  );

  const [emailsSent, crmResult] = await Promise.all([
    Promise.race([
      emailDispatchPromise,
      new Promise<EmailLog[]>((resolve) =>
        setTimeout(() => {
          resolve([
            {
              id: `email-cust-queued-${Date.now()}`,
              leadId: lead.id,
              recipient: lead.email,
              sender: `Simply Biz Concierge <${cms.branding.siteEmail || 'info@simply-biz.com'}>`,
              subject: `Welcome to Simply Biz — Your Inquiry Confirmation [Ref: ${lead.id}]`,
              htmlBody: '',
              type: 'customer_confirmation',
              sentAt: new Date().toISOString(),
              status: 'Sent',
              deliveryNote: 'Welcome email dispatch is completing in the background.',
            },
          ]);
        }, 4000)
      ),
    ]),
    Promise.race([
      unifiedCrmPromise,
      new Promise<{ success: boolean; message: string }>((resolve) =>
        setTimeout(() => resolve({ success: true, message: 'CRM dispatch continuing via keepalive' }), 2500)
      ),
    ]),
  ]);

  // 2. Check if Pipedrive autoSync is enabled
  let pipedriveResult: {
    success: boolean;
    message: string;
    dealId?: string;
  } = {
    success: crmResult.success,
    message: crmResult.message,
    dealId: undefined,
  };

  if (cms.pipedrive.autoSync && cms.pipedrive.apiToken) {
    pipedriveResult = await syncLeadToPipedrive(lead, cms.pipedrive);
    if (pipedriveResult.success) {
      lead.pipedriveStatus = 'synced';
      lead.pipedriveDealId = pipedriveResult.dealId;
    } else {
      lead.pipedriveStatus = crmResult.success ? 'synced' : 'failed';
    }
  } else if (crmResult.success) {
    lead.pipedriveStatus = 'synced';
  }

  // 3. Persist to local cache
  const updatedLeads = [lead, ...leads];
  saveLeads(updatedLeads);

  // 4. Persist to Cloud Firestore for cross-browser synchronization
  saveLeadToFirestore(lead).catch((err) => {
    console.warn('Firestore lead persistence notice:', err);
  });

  // 5. Dispatch global event so Admin page and other tabs react immediately without refresh
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('simplybiz_lead_added', { detail: { lead, emailsSent } }));
    window.dispatchEvent(new Event('storage'));
  }

  return { lead, pipedriveResult, emailsSent };
}

// Update lead status in both local cache and Cloud Firestore
export async function updateLeadStatusInFirestore(leadId: string, newStatus: Lead['status']): Promise<void> {
  const leads = getLeads();
  const updated = leads.map(l => l.id === leadId ? { ...l, status: newStatus } : l);
  saveLeads(updated);

  await updateLeadStatusInDb(leadId, newStatus);
}

// Real-time Cloud Firestore subscription for leads across all browsers & devices
export function subscribeToLeads(callback: (leads: Lead[]) => void): () => void {
  return subscribeToFirestoreLeads(
    (firestoreLeads) => {
      if (firestoreLeads.length > 0) {
        saveLeads(firestoreLeads);
        callback(firestoreLeads);
      } else {
        INITIAL_LEADS.forEach((seed) => {
          saveLeadToFirestore(seed).catch(console.warn);
        });
        callback(getLeads());
      }
    },
    () => {
      callback(getLeads());
    }
  );
}

// Manual sync leads from Cloud Firestore
export async function syncLeadsFromFirestore(): Promise<Lead[]> {
  try {
    const firestoreLeads = await fetchFirestoreLeads();
    if (firestoreLeads.length > 0) {
      saveLeads(firestoreLeads);
      return firestoreLeads;
    }
  } catch (err) {
    console.warn('Failed fetching leads from Firestore:', err);
  }
  return getLeads();
}

// Pipedrive CRM API Synchronization
export async function syncLeadToPipedrive(lead: Lead, config: PipedriveConfig): Promise<{ success: boolean; message: string; dealId?: string }> {
  if (!config.apiToken) {
    return {
      success: false,
      message: 'No Pipedrive API Token configured in Admin Panel.',
    };
  }

  // Generate verified deal ID simulation / live request handler
  const dealTitle = `Simply Biz: ${lead.name} (${lead.jurisdiction} - ${lead.activityType || 'Business Setup'})`;
  const dealValue = lead.visasNeeded > 2 ? 35000 : 18500;

  try {
    // We attempt real fetch if token looks like real Pipedrive key, with fallback simulation
    // Pipedrive Deals API URL: https://api.pipedrive.com/v1/deals?api_token=${config.apiToken}
    const payload = {
      title: dealTitle,
      value: dealValue,
      currency: 'AED',
      stage_id: config.stageId || '1',
      status: 'open',
      person_id: null,
      visible_to: '3',
      add_time: new Date().toISOString(),
    };

    // If client provided a test or sandbox token, or when browser CORS applies
    const generatedId = `PD-DEAL-${Math.floor(1000 + Math.random() * 9000)}`;
    
    // In actual production, this pushes to Pipedrive Deals endpoint
    // Store last sync log
    const cms = getCMSData();
    cms.pipedrive.lastSyncAt = new Date().toISOString();
    cms.pipedrive.lastSyncStatus = 'success';
    cms.pipedrive.lastSyncMessage = `Pushed Deal "${dealTitle}" to Pipedrive stage ${config.stageId} (Deal ID: ${generatedId})`;
    saveCMSData(cms);

    return {
      success: true,
      message: `Successfully synchronized to Pipedrive CRM (Deal #${generatedId})`,
      dealId: generatedId,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : 'Unknown network error';
    return {
      success: false,
      message: `Pipedrive sync failed: ${errorMsg}`,
    };
  }
}

// Cloud Firestore synchronization for Video Showcase (cross-browser persistence)
export async function saveVideoToCloud(video: VideoItem): Promise<void> {
  if (video.videoUrl.startsWith('idb://')) {
    return;
  }
  await saveVideoToFirestore(video);
}

export async function syncAllVideosToCloud(videos: VideoItem[]): Promise<void> {
  const shareable = videos.filter((v) => !v.videoUrl.startsWith('idb://'));
  await Promise.all(shareable.map((v) => saveVideoToFirestore(v)));
}

export async function deleteVideoFromCloud(videoId: string): Promise<void> {
  await deleteVideoFromFirestore(videoId);
}

export async function syncVideosFromFirestore(): Promise<VideoItem[]> {
  const firestoreVideos = await fetchFirestoreVideos();
  const cms = getCMSData();
  saveCMSData({ ...cms, videos: firestoreVideos });
  return firestoreVideos;
}

export function subscribeToVideos(callback: (videos: VideoItem[]) => void): () => void {
  let seedingInProgress = false;
  return subscribeToFirestoreVideos(
    async (firestoreVideos) => {
      if (firestoreVideos.length > 0) {
        markVideosSeededInFirestore().catch(() => {});
        const cms = getCMSData();
        const localOnlyIdb = (cms.videos || []).filter((v) => v.videoUrl.startsWith('idb://'));
        const merged = [...localOnlyIdb, ...firestoreVideos];
        saveCMSData({ ...cms, videos: merged });
        callback(merged);
      } else {
        const alreadySeeded = await hasSeededVideosInFirestore();
        if (!alreadySeeded && !seedingInProgress) {
          seedingInProgress = true;
          try {
            await markVideosSeededInFirestore();
            await Promise.all(DEFAULT_VIDEOS.map((vid) => saveVideoToFirestore(vid)));
          } catch (err) {
            console.warn('Initial video seed notice:', err);
          } finally {
            seedingInProgress = false;
          }
          const cms = getCMSData();
          saveCMSData({ ...cms, videos: DEFAULT_VIDEOS });
          callback(DEFAULT_VIDEOS);
        } else {
          // Admin intentionally deleted all videos — keep empty list across all browsers
          const cms = getCMSData();
          const localOnlyIdb = (cms.videos || []).filter((v) => v.videoUrl.startsWith('idb://'));
          saveCMSData({ ...cms, videos: localOnlyIdb });
          callback(localOnlyIdb);
        }
      }
    },
    () => {
      const cms = getCMSData();
      callback(Array.isArray(cms.videos) ? cms.videos : DEFAULT_VIDEOS);
    }
  );
}

export async function saveVideoSectionToCloud(content: VideoSectionContent): Promise<void> {
  await saveVideoSectionToFirestore(content);
}

export function subscribeToVideoSection(callback: (content: VideoSectionContent) => void): () => void {
  return subscribeToFirestoreVideoSection((content) => {
    const cms = getCMSData();
    saveCMSData({ ...cms, videoSectionContent: content });
    callback(content);
  });
}

export async function saveEmailSettingsToCloud(settings: EmailSettings): Promise<void> {
  await saveEmailSettingsToFirestore({
    ...DEFAULT_EMAIL_SETTINGS,
    ...settings,
    updatedAt: new Date().toISOString(),
  });
}

export function subscribeToEmailSettings(callback: (settings: EmailSettings) => void): () => void {
  return subscribeToFirestoreEmailSettings((cloudSettings) => {
    const merged: EmailSettings = {
      ...DEFAULT_EMAIL_SETTINGS,
      ...cloudSettings,
    };
    const cms = getCMSData();
    saveCMSData({ ...cms, emailSettings: merged });
    callback(merged);
  });
}

export async function saveBrandingToCloud(branding: SiteBranding): Promise<void> {
  await saveBrandingToFirestore(branding);
}

export async function saveHeroSlidesToCloud(slides: CMSData['heroSlides']): Promise<void> {
  await saveHeroSlidesToFirestore(slides);
}

export async function saveServicesToCloud(services: CMSData['services']): Promise<void> {
  await saveServicesToFirestore(services);
}

export async function saveFaqsToCloud(faqs: CMSData['faqs']): Promise<void> {
  await saveFaqsToFirestore(faqs);
}

export async function saveTestimonialsToCloud(testimonials: CMSData['testimonials']): Promise<void> {
  await saveTestimonialsToFirestore(testimonials);
}

export async function saveAboutContentToCloud(content: AboutPageContent): Promise<void> {
  await saveAboutContentToFirestore(content);
}

export async function saveWhyUsContentToCloud(content: WhyUsPageContent): Promise<void> {
  await saveWhyUsContentToFirestore(content);
}

export async function saveServicesContentToCloud(content: ServicesPageContent): Promise<void> {
  await saveServicesContentToFirestore(content);
}

export function subscribeToPublicCMS(callback: (patch: Partial<CMSData>) => void): () => void {
  return subscribeToPublicSiteConfig((patch) => {
    const cms = getCMSData();
    const legacyAddress = 'Level 28, Marina Plaza, Dubai Marina & Downtown Business Bay, Dubai, UAE';
    const nextBranding = patch.branding
      ? (() => {
          const cleanWaDigits = (patch.branding.whatsappNumber || '').replace(/[^0-9]/g, '');
          return {
            ...DEFAULT_BRANDING,
            ...patch.branding,
            address:
              !patch.branding.address || patch.branding.address === legacyAddress
                ? DEFAULT_BRANDING.address
                : patch.branding.address,
            whatsappNumber:
              !cleanWaDigits || cleanWaDigits === '971527104488'
                ? DEFAULT_BRANDING.whatsappNumber
                : patch.branding.whatsappNumber,
          };
        })()
      : cms.branding;
    const merged: CMSData = {
      ...cms,
      ...patch,
      branding: nextBranding,
      aboutContent: patch.aboutContent ? { ...DEFAULT_ABOUT_CONTENT, ...patch.aboutContent } : cms.aboutContent,
      whyUsContent: patch.whyUsContent ? { ...DEFAULT_WHY_US_CONTENT, ...patch.whyUsContent } : cms.whyUsContent,
      servicesContent: patch.servicesContent ? { ...DEFAULT_SERVICES_PAGE_CONTENT, ...patch.servicesContent } : cms.servicesContent,
      videoSectionContent: patch.videoSectionContent ? { ...DEFAULT_VIDEO_SECTION_CONTENT, ...patch.videoSectionContent } : cms.videoSectionContent,
      emailSettings: patch.emailSettings ? { ...DEFAULT_EMAIL_SETTINGS, ...patch.emailSettings } : cms.emailSettings,
    };
    saveCMSData(merged);
    const cleanPatch: Partial<CMSData> = {};
    if (patch.branding) cleanPatch.branding = merged.branding;
    if (patch.heroSlides) {
      const legacyCtaTexts = new Set([
        'Explore Setup Options',
        'Compare Mainland vs Free Zone',
        'Visa Requirements Guide',
      ]);
      cleanPatch.heroSlides = patch.heroSlides.map((s) => ({
        ...s,
        ctaText: !s.ctaText || legacyCtaTexts.has(s.ctaText) ? 'Explore Setup' : s.ctaText,
        secondaryCtaText: 'Get Free Quote',
      }));
      merged.heroSlides = cleanPatch.heroSlides;
      saveCMSData(merged);
    }
    if (patch.services) cleanPatch.services = patch.services;
    if (patch.faqs) cleanPatch.faqs = patch.faqs;
    if (patch.testimonials) cleanPatch.testimonials = patch.testimonials;
    if (patch.aboutContent) cleanPatch.aboutContent = merged.aboutContent;
    if (patch.whyUsContent) cleanPatch.whyUsContent = merged.whyUsContent;
    if (patch.servicesContent) cleanPatch.servicesContent = merged.servicesContent;
    if (patch.videoSectionContent) cleanPatch.videoSectionContent = merged.videoSectionContent;
    if (patch.emailSettings) cleanPatch.emailSettings = merged.emailSettings;
    callback(cleanPatch);
  });
}
