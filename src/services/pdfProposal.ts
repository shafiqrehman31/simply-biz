import { Lead, SiteBranding } from '../types';

export interface ProposalPdfLineItem {
  label: string;
  amountAed: number;
  note: string;
}

function toAscii(text: string): string {
  if (!text) return '';
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function pdfStr(text: string): string {
  return toAscii(text)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = toAscii(text);
  if (!clean) return [];
  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    if (!current) {
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current += ` ${word}`;
    } else {
      lines.push(current);
      current = word.length > maxChars ? word.slice(0, maxChars) : word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function getProposalLineItems(lead: Lead): {
  items: ProposalPdfLineItem[];
  totalAed: number;
} {
  const visas = Math.max(0, Number(lead.visasNeeded) || 0);
  const isMainland = lead.jurisdiction === 'Mainland';
  const isOffshore = lead.jurisdiction === 'Offshore';

  const licenseBase = isOffshore ? 11500 : isMainland ? 16500 : 12500;
  const activityFee = /trading|logistics|import|export/i.test(lead.activityType || '')
    ? 2500
    : 1500;
  const establishmentCard = visas > 0 && !isOffshore ? 2200 : 0;
  const visaCostTotal = !isOffshore ? visas * 3850 : 0;
  const conciergeFee = 2500;

  const items: ProposalPdfLineItem[] = [
    {
      label: `${lead.jurisdiction || 'UAE'} Trade License & Registration`,
      amountAed: licenseBase,
      note: isMainland
        ? 'Dubai DET / Mainland authority registration & MOA'
        : isOffshore
        ? 'International holding company incorporation'
        : 'Free Zone authority license & flexi-desk package',
    },
    {
      label: 'Business Activity & Trade Name Clearance',
      amountAed: activityFee,
      note: toAscii(lead.activityType || 'Standard commercial / consulting activity').slice(0, 48),
    },
  ];

  if (establishmentCard > 0) {
    items.push({
      label: 'Immigration Establishment Card (GDRFA / ICP)',
      amountAed: establishmentCard,
      note: 'Company immigration file activation for visa quotas',
    });
  }

  if (visaCostTotal > 0) {
    items.push({
      label: `UAE Residence Visas (${visas} x AED 3,850)`,
      amountAed: visaCostTotal,
      note: 'Entry permit, VIP medical test & Emirates ID biometrics',
    });
  }

  items.push({
    label: 'Dedicated PRO Concierge & Bank Pre-Vetting',
    amountAed: conciergeFee,
    note: 'End-to-end document typing, KYC & bank introduction',
  });

  const totalAed = items.reduce((sum, item) => sum + item.amountAed, 0);
  return { items, totalAed };
}

export function getProposalPdfFilename(lead: Lead): string {
  const safeId = String(lead.id || 'quote').replace(/[^a-zA-Z0-9_-]/g, '');
  return `Simply-Biz-Proposal-${safeId}.pdf`;
}

/**
 * Generates a valid PDF 1.4 itemized business setup proposal in memory (works in browser & Node).
 */
export function generateProposalPdfBytes(lead: Lead, branding: SiteBranding): Uint8Array {
  const pageWidth = 595; // A4 width in pt
  const pageHeight = 842; // A4 height in pt
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;

  const { items, totalAed } = getProposalLineItems(lead);
  const createdDate = new Date(lead.createdAt || Date.now()).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  const ops: string[] = [];
  const drawRect = (x: number, y: number, w: number, h: number, r: number, g: number, b: number) => {
    ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  };
  const drawStrokeRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    g: number,
    b: number,
    lw = 0.75
  ) => {
    ops.push(`${lw} w ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
    ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
  };
  const drawText = (
    text: string,
    x: number,
    y: number,
    font: 'F1' | 'F2',
    size: number,
    r: number,
    g: number,
    b: number
  ) => {
    ops.push('BT');
    ops.push(`/${font} ${size} Tf`);
    ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    ops.push(`1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`);
    ops.push(`(${pdfStr(text)}) Tj`);
    ops.push('ET');
  };

  // Navy brand header banner
  drawRect(0, pageHeight - 110, pageWidth, 110, 0.0, 0.063, 0.42);
  // Orange accent bar
  drawRect(0, pageHeight - 116, pageWidth, 6, 0.973, 0.333, 0.031);

  drawText('SIMPLY BIZ', margin, pageHeight - 46, 'F2', 22, 1, 1, 1);
  drawText(
    'UAE Business Setup & Corporate Concierge Services',
    margin,
    pageHeight - 65,
    'F1',
    10.5,
    0.85,
    0.89,
    0.96
  );
  drawText(
    'OFFICIAL ITEMIZED QUOTE PROPOSAL',
    margin,
    pageHeight - 88,
    'F2',
    12,
    0.973,
    0.333,
    0.031
  );

  // Right side header metadata
  drawText(`Proposal Ref: ${lead.id}`, pageWidth - margin - 165, pageHeight - 48, 'F2', 10, 1, 1, 1);
  drawText(`Date: ${createdDate}`, pageWidth - margin - 165, pageHeight - 64, 'F1', 9.5, 0.85, 0.89, 0.96);
  drawText('Validity: 14 Days', pageWidth - margin - 165, pageHeight - 79, 'F1', 9.5, 0.85, 0.89, 0.96);

  // Client Details Card
  let cursorY = pageHeight - 138;
  drawRect(margin, cursorY - 96, contentWidth, 96, 0.96, 0.97, 0.99);
  drawStrokeRect(margin, cursorY - 96, contentWidth, 96, 0.86, 0.89, 0.94, 0.8);

  drawText('PREPARED FOR', margin + 14, cursorY - 18, 'F2', 9, 0.973, 0.333, 0.031);
  drawText(lead.name || 'Valued Founder', margin + 14, cursorY - 36, 'F2', 13, 0.0, 0.063, 0.42);
  drawText(`Email: ${lead.email}`, margin + 14, cursorY - 53, 'F1', 9.5, 0.25, 0.31, 0.4);
  drawText(`Phone / WhatsApp: ${lead.phone}`, margin + 14, cursorY - 68, 'F1', 9.5, 0.25, 0.31, 0.4);
  drawText(
    `Company: ${lead.company || 'New UAE Venture'}`,
    margin + 14,
    cursorY - 83,
    'F1',
    9.5,
    0.25,
    0.31,
    0.4
  );

  // Right column in card: Setup Specs
  const midX = margin + contentWidth * 0.52;
  drawText('SETUP SPECIFICATIONS', midX, cursorY - 18, 'F2', 9, 0.973, 0.333, 0.031);
  drawText(
    `Jurisdiction: ${lead.jurisdiction || 'Undecided'}`,
    midX,
    cursorY - 36,
    'F2',
    10,
    0.0,
    0.063,
    0.42
  );
  drawText(
    `Visas Requested: ${lead.visasNeeded} Investor / Partner Visa(s)`,
    midX,
    cursorY - 53,
    'F1',
    9.5,
    0.25,
    0.31,
    0.4
  );
  drawText(
    `Activity: ${toAscii(lead.activityType || 'Corporate Setup').slice(0, 32)}`,
    midX,
    cursorY - 68,
    'F1',
    9.5,
    0.25,
    0.31,
    0.4
  );
  drawText(
    `Budget Target: ${lead.budget || 'Tailored Proposal'}`,
    midX,
    cursorY - 83,
    'F1',
    9.5,
    0.25,
    0.31,
    0.4
  );

  // Itemized Estimate Section
  cursorY -= 122;
  drawText('PRELIMINARY ITEMIZED TARIFF BREAKDOWN (AED)', margin, cursorY, 'F2', 11, 0.0, 0.063, 0.42);
  cursorY -= 12;

  // Table header
  drawRect(margin, cursorY - 24, contentWidth, 24, 0.0, 0.063, 0.42);
  drawText('Service Component & Scope', margin + 12, cursorY - 16, 'F2', 9.5, 1, 1, 1);
  drawText('Estimated Fee', pageWidth - margin - 92, cursorY - 16, 'F2', 9.5, 1, 1, 1);
  cursorY -= 24;

  // Table rows
  items.forEach((item, index) => {
    const rowH = 38;
    const bg = index % 2 === 0 ? 1 : 0.97;
    drawRect(margin, cursorY - rowH, contentWidth, rowH, bg, bg === 1 ? 1 : 0.98, bg === 1 ? 1 : 0.99);
    drawStrokeRect(margin, cursorY - rowH, contentWidth, rowH, 0.88, 0.91, 0.95, 0.5);

    drawText(item.label, margin + 12, cursorY - 15, 'F2', 9.5, 0.08, 0.12, 0.25);
    drawText(item.note, margin + 12, cursorY - 29, 'F1', 8.2, 0.42, 0.48, 0.56);
    drawText(
      `AED ${item.amountAed.toLocaleString()}`,
      pageWidth - margin - 92,
      cursorY - 20,
      'F2',
      9.5,
      0.0,
      0.063,
      0.42
    );
    cursorY -= rowH;
  });

  // Total Bar
  drawRect(margin, cursorY - 30, contentWidth, 30, 0.99, 0.95, 0.92);
  drawStrokeRect(margin, cursorY - 30, contentWidth, 30, 0.973, 0.333, 0.031, 0.9);
  drawText(
    'ESTIMATED TURNKEY SETUP TOTAL (Zero Hidden Fees)',
    margin + 12,
    cursorY - 19,
    'F2',
    10,
    0.0,
    0.063,
    0.42
  );
  drawText(
    `AED ${totalAed.toLocaleString()}`,
    pageWidth - margin - 92,
    cursorY - 19,
    'F2',
    11.5,
    0.973,
    0.333,
    0.031
  );
  cursorY -= 48;

  // Client Requirements if provided
  if (lead.message?.trim()) {
    drawText('SUBMITTED NOTES / REQUIREMENTS', margin, cursorY, 'F2', 9.5, 0.0, 0.063, 0.42);
    cursorY -= 14;
    const noteLines = wrapText(lead.message, 86).slice(0, 3);
    for (const line of noteLines) {
      drawText(line, margin, cursorY, 'F1', 9, 0.3, 0.36, 0.45);
      cursorY -= 13;
    }
    cursorY -= 10;
  }

  // What is included / Next Steps
  drawText('WHAT HAPPENS NEXT & GUARANTEED PROTECTIONS', margin, cursorY, 'F2', 10.5, 0.0, 0.063, 0.42);
  cursorY -= 16;
  const bullets = [
    '1. Authority & Activity Review: A Senior UAE Setup Advisor confirms exact DET / Free Zone fee schedules within 2 hours.',
    '2. Fixed Binding Quote: Written breakdown of government licensing, immigration card, medical VIP, and Emirates ID charges.',
    '3. 100% Foreign Ownership & Banking Support: KYC pre-vetting to maximize corporate bank account approval success.',
    '4. Zero Hidden Fee Guarantee: No surprise post-incorporation establishment or visa surcharges.',
  ];
  for (const b of bullets) {
    const wrapped = wrapText(b, 92);
    for (const line of wrapped) {
      drawText(line, margin + 4, cursorY, 'F1', 8.8, 0.27, 0.33, 0.42);
      cursorY -= 12.5;
    }
    cursorY -= 2;
  }

  // Disclaimer note above footer
  const footerTop = 78;
  drawText(
    'Note: Figures above are preliminary estimates based on standard UAE tariffs. Final statutory invoice depends on exact activity & authority.',
    margin,
    footerTop + 14,
    'F1',
    7.8,
    0.45,
    0.5,
    0.58
  );

  // Navy Footer
  drawRect(0, 0, pageWidth, footerTop, 0.0, 0.063, 0.42);
  drawText(
    branding.siteName || 'Simply Biz Corporate Services',
    margin,
    50,
    'F2',
    10,
    1,
    1,
    1
  );
  drawText(
    branding.address || 'Regal Tower 14th floor 1501 Al Mustaqbal Street Business Bay Dubai',
    margin,
    34,
    'F1',
    8.5,
    0.84,
    0.88,
    0.95
  );
  drawText(
    `Tel: ${branding.sitePhone || '+971 4 582 9100'}   |   WhatsApp: ${branding.whatsappNumber || '+971 52 732 9994'}   |   Email: ${branding.siteEmail || 'info@simply-biz.com'}`,
    margin,
    19,
    'F1',
    8.5,
    0.973,
    0.333,
    0.031
  );

  const streamContent = ops.join('\n');
  const encoder = new TextEncoder();
  const streamByteLen = encoder.encode(streamContent).length;

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamByteLen} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  const chunks: Uint8Array[] = [encoder.encode(header)];
  const offsets: number[] = [0];
  let byteOffset = chunks[0].length;

  for (const obj of objects) {
    offsets.push(byteOffset);
    const bytes = encoder.encode(obj);
    chunks.push(bytes);
    byteOffset += bytes.length;
  }

  const xrefOffset = byteOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(encoder.encode(xref + trailer));

  const totalBytes = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalBytes);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

export function generateProposalPdfBase64(lead: Lead, branding: SiteBranding): string {
  const bytes = generateProposalPdfBytes(lead, branding);
  return bytesToBase64(bytes);
}

function triggerPdfBlobDownload(bytes: Uint8Array, filename: string): void {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadProposalPdf(lead: Lead, branding: SiteBranding): void {
  const bytes = generateProposalPdfBytes(lead, branding);
  triggerPdfBlobDownload(bytes, getProposalPdfFilename(lead));
}

/**
 * Downloads the official Itemized PDF Proposal from the footer.
 * Uses the visitor's most recent submitted quote if present in sessionStorage,
 * otherwise generates a standard official Simply Biz Proposal PDF.
 */
export function downloadFooterProposalPdf(branding: SiteBranding): void {
  try {
    const raw = sessionStorage.getItem('simplybiz_last_quote_summary');
    if (raw) {
      const parsed = JSON.parse(raw) as { lead?: Lead };
      if (parsed?.lead?.id) {
        downloadProposalPdf(parsed.lead, branding);
        return;
      }
    }
  } catch {
    // Fall through to standard proposal PDF
  }

  const standardLead: Lead = {
    id: 'SB-PROPOSAL',
    name: 'Valued Founder',
    email: branding.siteEmail || 'info@simply-biz.com',
    phone: branding.whatsappNumber || '+971 52 732 9994',
    company: 'New UAE Enterprise',
    jurisdiction: 'Free Zone',
    activityType: 'Corporate / Consulting / Commercial',
    visasNeeded: 1,
    message: 'Standard official UAE business formation itemized proposal with 0 hidden fees.',
    budget: 'AED 5,999 - 9,999',
    status: 'New',
    pipedriveStatus: 'pending',
    createdAt: new Date().toISOString(),
  };

  const bytes = generateProposalPdfBytes(standardLead, branding);
  triggerPdfBlobDownload(bytes, 'Simply-Biz-Proposal.pdf');
}

/**
 * Generates an official UAE Business Setup & Residence Visa Guide PDF 1.4 document in memory.
 * Serves as an instant local fallback whenever the static PDF asset is unavailable on localhost.
 */
export function generateUaeGuidePdfBytes(branding: SiteBranding): Uint8Array {
  const pageWidth = 595;
  const pageHeight = 842;
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  const ops: string[] = [];

  const drawRect = (x: number, y: number, w: number, h: number, r: number, g: number, b: number) => {
    ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  };
  const drawStrokeRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    g: number,
    b: number,
    lw = 0.75
  ) => {
    ops.push(`${lw} w ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG`);
    ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`);
  };
  const drawText = (
    text: string,
    x: number,
    y: number,
    font: 'F1' | 'F2',
    size: number,
    r: number,
    g: number,
    b: number
  ) => {
    ops.push('BT');
    ops.push(`/${font} ${size} Tf`);
    ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    ops.push(`1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`);
    ops.push(`(${pdfStr(text)}) Tj`);
    ops.push('ET');
  };

  // Navy header + Orange accent bar
  drawRect(0, pageHeight - 106, pageWidth, 106, 0.0, 0.063, 0.42);
  drawRect(0, pageHeight - 112, pageWidth, 6, 0.973, 0.333, 0.031);

  drawText('SIMPLY BIZ', margin, pageHeight - 44, 'F2', 22, 1, 1, 1);
  drawText(
    'UAE BUSINESS VISA & COMPANY SETUP GUIDE',
    margin,
    pageHeight - 68,
    'F2',
    13,
    0.973,
    0.333,
    0.031
  );
  drawText(
    'Mainland LLC, Free Zones, Residence Visas & Corporate Banking Handbook',
    margin,
    pageHeight - 88,
    'F1',
    10,
    0.85,
    0.89,
    0.96
  );

  let cursorY = pageHeight - 138;

  const sections: Array<{ title: string; lines: string[] }> = [
    {
      title: '1. CHOOSING YOUR UAE JURISDICTION',
      lines: [
        '* Dubai Mainland (DET LLC): 100% foreign ownership across 1,000+ commercial and consultancy activities. Trade directly across all 7 Emirates and bid on government contracts.',
        '* UAE Free Zones (DMCC, Meydan, IFZA, Shams, RAKEZ): Fast remote formation (3-5 working days), 0% personal income tax, and flexible zero-visa or multi-visa packages.',
        '* Offshore Entities (JAFZA, RAK ICC): Ideal for holding assets, intellectual property, and international structuring without physical UAE office requirements.',
      ],
    },
    {
      title: '2. INVESTOR & PARTNER RESIDENCE VISA ROADMAP (5-10 DAYS)',
      lines: [
        'Step 1: Trade License Issuance & Immigration Establishment Card activation (GDRFA / ICP).',
        'Step 2: Electronic Entry Permit issued (in-country status change or travel entry).',
        'Step 3: VIP Medical Fitness Screening & Emirates ID Biometrics with dedicated concierge escort.',
        'Step 4: Digital Residence Visa Issuance (2-Year Renewable Investor or 5-Year Green Visa) + Family Sponsorship.',
      ],
    },
    {
      title: '3. INDICATIVE GOVERNMENT & PACKAGE SCHEDULES (AED)',
      lines: [
        '* Free Zone Trade License (0 Visas): From AED 9,999  |  With 1-2 Visas: From AED 16,500',
        '* Dubai Mainland LLC License: From AED 14,500 (plus registered office / Ejari lease)',
        '* Immigration Establishment Card: AED 2,200  |  Investor Visa (All-In): AED 3,850 per visa',
        '* Zero Hidden Fees Promise: Full itemized authority tariff delivered in writing before payment.',
      ],
    },
    {
      title: '4. CORPORATE BANKING & COMPLIANCE CHECKLIST',
      lines: [
        '* Required KYC: Valid passport copy, UAE residence visa & Emirates ID, 6-month personal bank statement, company profile, and sample client/supplier agreements.',
        '* Simply Biz Pre-Vetting: We audit your activity codes and source-of-funds dossier prior to bank introduction with Emirates NBD, FAB, Mashreq, CBD, and Wio Business.',
      ],
    },
  ];

  for (const section of sections) {
    const wrappedLines: string[] = [];
    for (const item of section.lines) {
      wrappedLines.push(...wrapText(item, 86));
    }
    const boxHeight = 32 + wrappedLines.length * 13.5 + 8;

    drawRect(margin, cursorY - boxHeight, contentWidth, boxHeight, 0.97, 0.98, 0.995);
    drawStrokeRect(margin, cursorY - boxHeight, contentWidth, boxHeight, 0.85, 0.89, 0.94, 0.75);
    drawRect(margin, cursorY - 24, contentWidth, 24, 0.0, 0.063, 0.42);
    drawText(section.title, margin + 12, cursorY - 16, 'F2', 9.5, 1, 1, 1);

    let textY = cursorY - 40;
    for (const line of wrappedLines) {
      drawText(line, margin + 12, textY, 'F1', 8.8, 0.2, 0.25, 0.35);
      textY -= 13.5;
    }

    cursorY -= boxHeight + 14;
  }

  // Footer
  const footerTop = 76;
  drawRect(0, 0, pageWidth, footerTop, 0.0, 0.063, 0.42);
  drawText(
    branding.siteName || 'Simply Biz Corporate Services',
    margin,
    49,
    'F2',
    10.5,
    1,
    1,
    1
  );
  drawText(
    branding.address || 'Regal Tower 14th floor 1501 Al Mustaqbal Street Business Bay Dubai',
    margin,
    34,
    'F1',
    8.5,
    0.85,
    0.89,
    0.96
  );
  drawText(
    `Tel: ${branding.sitePhone || '+971 4 582 9100'}   |   WhatsApp: ${branding.whatsappNumber || '+971 52 732 9994'}   |   Email: ${branding.siteEmail || 'info@simply-biz.com'}`,
    margin,
    19,
    'F1',
    8.5,
    0.973,
    0.333,
    0.031
  );

  const streamContent = ops.join('\n');
  const encoder = new TextEncoder();
  const streamByteLen = encoder.encode(streamContent).length;

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamByteLen} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  const chunks: Uint8Array[] = [encoder.encode(header)];
  const offsets: number[] = [0];
  let byteOffset = chunks[0].length;

  for (const obj of objects) {
    offsets.push(byteOffset);
    const bytes = encoder.encode(obj);
    chunks.push(bytes);
    byteOffset += bytes.length;
  }

  const xrefOffset = byteOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(encoder.encode(xref + trailer));

  const totalBytes = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalBytes);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

const GUIDE_PDF_URL = '/assets/aistudio/UAE_Business_Visa_and_Company_Setup_Guide_86ecdcad.pdf';
const GUIDE_PDF_FILENAME = 'Simply-Biz-UAE-Business-Setup-Guide.pdf';

export const BUSINESS_CARD_PDF_URL = '/assets/aistudio/Simply_Biz_Business_Card_9f10f41a.pdf';
export const BUSINESS_CARD_PDF_FILENAME = 'Simply-Biz-Business-Card.pdf';

export const COMPANY_PROFILE_PDF_URL = '/assets/aistudio/Siimply_Biz_Company_Profile__1__5083de67.pdf';
const COMPANY_PROFILE_PDF_FALLBACK_URL = '/assets/aistudio/Siimply_Biz_Company_Profile_5083de67.pdf';
export const COMPANY_PROFILE_PDF_FILENAME = 'Simply-Biz-Company-Profile.pdf';

export const SIMPLY_BIZ_BUSINESS_CARD = {
  fullName: 'Ali Dabran Jhanan',
  role: 'Senior Account Manager',
  phone: '+971 52 732 9994',
  phoneHref: 'tel:+971527329994',
  whatsappDigits: '971527329994',
  email: 'ali.dabran@simply-biz.com',
  website: 'www.simply-biz.com',
  websiteUrl: 'https://www.simply-biz.com',
  address: 'Regal Tower, 14th Floor, 1501, Al Mustaqbal Street, Business Bay, Dubai',
  pdfUrl: BUSINESS_CARD_PDF_URL,
  pdfFilename: BUSINESS_CARD_PDF_FILENAME,
} as const;

export const SIMPLY_BIZ_COMPANY_PROFILE = {
  title: 'Simply Biz Company Profile',
  subtitle: 'UAE Business Setup & Corporate Services',
  region: 'Dubai and across the United Arab Emirates',
  intro:
    'Simply Biz helps entrepreneurs, investors and businesses set up in Dubai and across the UAE. We guide you from choosing a business structure through to your licence, visa and corporate bank account application.',
  services: [
    {
      num: '01',
      title: 'Company Formation',
      desc: 'Business activity, legal structure, trade name and registration.',
    },
    {
      num: '02',
      title: 'Free Zone Licensing',
      desc: 'Choosing a suitable free zone and applying for your licence.',
    },
    {
      num: '03',
      title: 'Mainland Licensing',
      desc: 'Mainland trade licence applications and approvals.',
    },
    {
      num: '04',
      title: 'Investor Residence Visas',
      desc: 'Visa application, medical test and Emirates ID steps.',
    },
    {
      num: '05',
      title: 'Corporate Banking Advisory',
      desc: 'Choosing a bank and preparing your account application.',
    },
  ],
  whyChooseUs: [
    {
      title: 'One point of contact',
      desc: 'From your first consultation through to your licence.',
    },
    {
      title: 'Everything together',
      desc: 'Support with licensing, visas and banking in one place.',
    },
    {
      title: 'Clear guidance',
      desc: 'Steps, documents and fees explained before you apply.',
    },
    {
      title: 'Advice that fits',
      desc: 'Free zone or mainland, matched to your activity and goals.',
    },
    {
      title: 'Regular updates',
      desc: 'You know where your application stands.',
    },
  ],
  contact: {
    phone: '+971 52 732 9994',
    email: 'info@simply-biz.com',
    website: 'www.simply-biz.com',
    address: 'Regal Tower, 14th Floor, 1501, Al Mustaqbal Street, Business Bay, Dubai',
  },
  pdfUrl: COMPANY_PROFILE_PDF_URL,
  pdfFilename: COMPANY_PROFILE_PDF_FILENAME,
} as const;

async function fetchValidStaticPdfBytes(url: string): Promise<Uint8Array | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (bytes.length > 256) {
      const sig = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4]);
      if (sig === '%PDF-') {
        return bytes;
      }
    }
  } catch {
    // ignore fetch failure or timeout and use generated fallback
  } finally {
    clearTimeout(timer);
  }
  return null;
}

/**
 * Generates an official Simply Biz Company Profile PDF 1.4 document in memory as a fallback
 * if the static Company Profile PDF is unavailable on localhost.
 */
export function generateCompanyProfilePdfBytes(branding?: SiteBranding): Uint8Array {
  const pageWidth = 595;
  const pageHeight = 842;
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;
  const ops: string[] = [];

  const drawRect = (x: number, y: number, w: number, h: number, r: number, g: number, b: number) => {
    ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  };
  const drawText = (
    text: string,
    x: number,
    y: number,
    font: 'F1' | 'F2',
    size: number,
    r: number,
    g: number,
    b: number
  ) => {
    ops.push('BT');
    ops.push(`/${font} ${size} Tf`);
    ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    ops.push(`1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`);
    ops.push(`(${pdfStr(text)}) Tj`);
    ops.push('ET');
  };

  drawRect(0, pageHeight - 125, pageWidth, 125, 0.0, 0.063, 0.42);
  drawRect(pageWidth - 36, pageHeight - 125, 36, 125, 0.973, 0.333, 0.031);
  drawText('SIMPLY BIZ  |  COMPANY PROFILE', margin, pageHeight - 46, 'F2', 20, 1, 1, 1);
  drawText(SIMPLY_BIZ_COMPANY_PROFILE.subtitle, margin, pageHeight - 72, 'F2', 11.5, 0.973, 0.333, 0.031);
  drawText(SIMPLY_BIZ_COMPANY_PROFILE.region, margin, pageHeight - 92, 'F1', 10, 0.85, 0.89, 0.96);

  let cursorY = pageHeight - 150;
  drawText('WHAT WE DO', margin, cursorY, 'F2', 11, 0.0, 0.063, 0.42);
  cursorY -= 16;
  for (const line of wrapText(SIMPLY_BIZ_COMPANY_PROFILE.intro, 88)) {
    drawText(line, margin, cursorY, 'F1', 9.5, 0.22, 0.28, 0.38);
    cursorY -= 14;
  }
  cursorY -= 8;

  for (const item of SIMPLY_BIZ_COMPANY_PROFILE.services) {
    drawRect(margin, cursorY - 36, contentWidth, 36, 0.95, 0.96, 0.985);
    drawRect(margin, cursorY - 36, 36, 36, 0.0, 0.063, 0.42);
    drawText(item.num, margin + 10, cursorY - 22, 'F2', 11, 1, 1, 1);
    drawText(item.title, margin + 48, cursorY - 14, 'F2', 10, 0.0, 0.063, 0.42);
    drawText(item.desc, margin + 48, cursorY - 28, 'F1', 8.8, 0.28, 0.34, 0.44);
    cursorY -= 44;
  }

  cursorY -= 10;
  drawText('WHY CHOOSE SIMPLY BIZ', margin, cursorY, 'F2', 11, 0.0, 0.063, 0.42);
  cursorY -= 16;
  for (const item of SIMPLY_BIZ_COMPANY_PROFILE.whyChooseUs) {
    drawText(`* ${item.title}: ${item.desc}`, margin + 6, cursorY, 'F1', 9.2, 0.22, 0.28, 0.38);
    cursorY -= 15;
  }

  const footerTop = 86;
  drawRect(0, 0, pageWidth, footerTop, 0.0, 0.063, 0.42);
  drawText(
    `Telephone: ${SIMPLY_BIZ_COMPANY_PROFILE.contact.phone}   |   Email: ${branding?.siteEmail || SIMPLY_BIZ_COMPANY_PROFILE.contact.email}`,
    margin,
    54,
    'F2',
    9.5,
    1,
    1,
    1
  );
  drawText(
    `Website: ${SIMPLY_BIZ_COMPANY_PROFILE.contact.website}`,
    margin,
    38,
    'F1',
    9,
    0.973,
    0.333,
    0.031
  );
  drawText(
    `Address: ${SIMPLY_BIZ_COMPANY_PROFILE.contact.address}`,
    margin,
    22,
    'F1',
    8.5,
    0.85,
    0.89,
    0.96
  );

  const streamContent = ops.join('\n');
  const encoder = new TextEncoder();
  const streamByteLen = encoder.encode(streamContent).length;
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamByteLen} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  const header = '%PDF-1.4\n';
  const chunks: Uint8Array[] = [encoder.encode(header)];
  const offsets: number[] = [0];
  let byteOffset = chunks[0].length;
  for (const obj of objects) {
    offsets.push(byteOffset);
    const bytes = encoder.encode(obj);
    chunks.push(bytes);
    byteOffset += bytes.length;
  }
  const xrefOffset = byteOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(encoder.encode(xref + trailer));

  const totalBytes = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalBytes);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/**
 * Generates an official Simply Biz Business Card PDF 1.4 document in memory as a fallback.
 */
export function generateBusinessCardPdfBytes(): Uint8Array {
  const pageWidth = 595;
  const pageHeight = 340;
  const ops: string[] = [];

  const drawRect = (x: number, y: number, w: number, h: number, r: number, g: number, b: number) => {
    ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    ops.push(`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`);
  };
  const drawText = (
    text: string,
    x: number,
    y: number,
    font: 'F1' | 'F2',
    size: number,
    r: number,
    g: number,
    b: number
  ) => {
    ops.push('BT');
    ops.push(`/${font} ${size} Tf`);
    ops.push(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg`);
    ops.push(`1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm`);
    ops.push(`(${pdfStr(text)}) Tj`);
    ops.push('ET');
  };

  drawRect(0, 0, pageWidth, pageHeight, 0.0, 0.063, 0.42);
  drawRect(292, 62, 3, 216, 0.973, 0.333, 0.031);
  drawText('SIMPLY BIZ', 48, 275, 'F2', 14, 0.973, 0.333, 0.031);
  drawText('ALI DABRAN', 48, 200, 'F2', 24, 1, 1, 1);
  drawText('JHANAN', 48, 170, 'F2', 24, 1, 1, 1);
  drawText(SIMPLY_BIZ_BUSINESS_CARD.role, 48, 138, 'F1', 13, 0.85, 0.89, 0.96);

  drawText(`Phone: ${SIMPLY_BIZ_BUSINESS_CARD.phone}`, 325, 224, 'F2', 12, 1, 1, 1);
  drawText(`Email: ${SIMPLY_BIZ_BUSINESS_CARD.email}`, 325, 174, 'F1', 12, 1, 1, 1);
  drawText(`Web: ${SIMPLY_BIZ_BUSINESS_CARD.website}`, 325, 124, 'F1', 12, 0.973, 0.333, 0.031);
  drawText(SIMPLY_BIZ_BUSINESS_CARD.address, 48, 34, 'F1', 8.8, 0.8, 0.85, 0.94);

  const streamContent = ops.join('\n');
  const encoder = new TextEncoder();
  const streamByteLen = encoder.encode(streamContent).length;
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n`,
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamByteLen} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];
  const header = '%PDF-1.4\n';
  const chunks: Uint8Array[] = [encoder.encode(header)];
  const offsets: number[] = [0];
  let byteOffset = chunks[0].length;
  for (const obj of objects) {
    offsets.push(byteOffset);
    const bytes = encoder.encode(obj);
    chunks.push(bytes);
    byteOffset += bytes.length;
  }
  const xrefOffset = byteOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(encoder.encode(xref + trailer));
  const totalBytes = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(totalBytes);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  return out;
}

/**
 * Loads the official Simply Biz Company Profile PDF (static uploaded file with verified %PDF header,
 * or built-in PDF fallback) as a Base64 attachment payload for email notifications.
 */
export async function fetchCompanyProfileAttachment(
  branding?: SiteBranding
): Promise<{ filename: string; contentBase64: string; contentType: string }> {
  const staticBytes =
    (await fetchValidStaticPdfBytes(COMPANY_PROFILE_PDF_URL)) ||
    (await fetchValidStaticPdfBytes(COMPANY_PROFILE_PDF_FALLBACK_URL));
  const bytes = staticBytes || generateCompanyProfilePdfBytes(branding);
  return {
    filename: COMPANY_PROFILE_PDF_FILENAME,
    contentBase64: bytesToBase64(bytes),
    contentType: 'application/pdf',
  };
}

export async function downloadCompanyProfilePdf(branding?: SiteBranding): Promise<void> {
  const staticBytes =
    (await fetchValidStaticPdfBytes(COMPANY_PROFILE_PDF_URL)) ||
    (await fetchValidStaticPdfBytes(COMPANY_PROFILE_PDF_FALLBACK_URL));
  const bytes = staticBytes || generateCompanyProfilePdfBytes(branding);
  triggerPdfBlobDownload(bytes, COMPANY_PROFILE_PDF_FILENAME);
}

export async function downloadBusinessCardPdf(): Promise<void> {
  const staticBytes = await fetchValidStaticPdfBytes(BUSINESS_CARD_PDF_URL);
  const bytes = staticBytes || generateBusinessCardPdfBytes();
  triggerPdfBlobDownload(bytes, BUSINESS_CARD_PDF_FILENAME);
}

/**
 * Downloads the official UAE Setup Guide PDF safely.
 * Validates the fetched response actually begins with "%PDF-" (prevents saving Vite SPA index.html as .pdf on localhost)
 * and falls back to the built-in PDF generator if needed.
 */
export async function downloadUaeSetupGuidePdf(branding: SiteBranding): Promise<void> {
  const staticBytes = await fetchValidStaticPdfBytes(GUIDE_PDF_URL);
  if (staticBytes) {
    triggerPdfBlobDownload(staticBytes, GUIDE_PDF_FILENAME);
    return;
  }

  const fallbackBytes = generateUaeGuidePdfBytes(branding);
  triggerPdfBlobDownload(fallbackBytes, GUIDE_PDF_FILENAME);
}
