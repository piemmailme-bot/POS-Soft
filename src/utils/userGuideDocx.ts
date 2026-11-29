import {
  AlignmentType,
  Bookmark,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  InternalHyperlink,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { getGuideScreenshotBuffer, type GuideScreenshotKey } from './userGuideScreenshots.ts';

const COLOR_DARK = '0F172A';
const COLOR_ACCENT = '059669';
const COLOR_GOLD = 'B45309';
const COLOR_MUTED = '475569';
const COLOR_LIGHT_BG = 'F8FAFC';
const COLOR_ALT_BG = 'F1F5F9';
const COLOR_ACCENT_BG = 'ECFDF5';
const COLOR_BORDER = 'CBD5E1';

interface IndexEntry {
  secNo: string;
  group: string;
  title: string;
  bookmarkId: string;
  roleAccess: string;
}

const INDEX_ENTRIES: IndexEntry[] = [
  { secNo: '01', group: 'Access & Security', title: 'Sign-In Portal (Google Verification), User Roles & Reset Password', bookmarkId: 'sec_01', roleAccess: 'All Staff' },
  { secNo: '02', group: 'Navigation', title: 'Top Action Bar, Right Control Menu & 30-Min Idle Countdown', bookmarkId: 'sec_02', roleAccess: 'All Staff' },
  { secNo: '03', group: 'Top Bar · POS', title: 'Smart POS & Billing Terminal + Scan QR / Barcode Modal', bookmarkId: 'sec_03', roleAccess: 'All Cashiers' },
  { secNo: '04', group: 'Inventory & Barcodes', title: 'Product & Stock Catalog (Tabs, Filters & Every Row Button)', bookmarkId: 'sec_04', roleAccess: 'All Staff' },
  { secNo: '05', group: 'Inventory & Barcodes', title: 'Add New Product / Purchase Entry Modal (NA, Advance & Commission)', bookmarkId: 'sec_05', roleAccess: 'All Staff' },
  { secNo: '06', group: 'Inventory & Barcodes', title: 'Supplier / Company Master (Compact Table, Ledger & Pay / Advance)', bookmarkId: 'sec_06', roleAccess: 'All Staff' },
  { secNo: '07', group: 'Inventory & Barcodes', title: 'Weigh & Print Barcode (Loose Scale Station & Printed Registry)', bookmarkId: 'sec_07', roleAccess: 'All Staff' },
  { secNo: '08', group: 'Inventory & Barcodes', title: 'Print Barcodes & QR Stickers (A4-24/30, Thermal & Click-to-Skip)', bookmarkId: 'sec_08', roleAccess: 'All Staff' },
  { secNo: '09', group: 'Sales & Daily Ops', title: 'Day & Cashier Summary (KPIs, Day-wise, Cashier-wise & Ledger)', bookmarkId: 'sec_09', roleAccess: 'All Cashiers' },
  { secNo: '10', group: 'Sales & Daily Ops', title: 'Cash Drawer (Z-Report) — 5 Cards, ₹0 Counter & Multi-Day Archive', bookmarkId: 'sec_10', roleAccess: 'All Cashiers' },
  { secNo: '11', group: 'Sales & Daily Ops', title: 'Invoice Analytics Hub — 8 Metrics, Filters & Tax Invoice Modal', bookmarkId: 'sec_11', roleAccess: 'All Cashiers' },
  { secNo: '12', group: 'Accounts, Tax & Audit', title: 'Purchase & Sell Summary — 3 Sub-Tabs, UTILIZE, Excel & Print', bookmarkId: 'sec_12', roleAccess: 'Sr. / Mgr / Admin' },
  { secNo: '13', group: 'Accounts, Tax & Audit', title: 'Accounts & Balance Sheet — 4 Voucher Modals & All 9 Final Accounts Tabs', bookmarkId: 'sec_13', roleAccess: 'Sr. / Mgr / Admin' },
  { secNo: '14', group: 'Accounts, Tax & Audit', title: 'Fixed Asset Register — WDV Form, Live Preview & Asset Schedule', bookmarkId: 'sec_14', roleAccess: 'Sr. / Mgr / Admin' },
  { secNo: '15', group: 'Accounts, Tax & Audit', title: 'GST Analysis — PMT-06 Challan, GSTR-3B & GSTR-1 Table 12 HSN', bookmarkId: 'sec_15', roleAccess: 'Sr. / Mgr / Admin' },
  { secNo: '16', group: 'System & Security', title: 'Admin Center — 4-Mode Freeze & All 4 Admin Tabs (Staff, Policies, Audit, DB)', bookmarkId: 'sec_16', roleAccess: 'System Admin' },
  { secNo: '17', group: 'System & Security', title: 'Cloud Backup & Restore Modal — JSON/SQL Dumps & Auto-Snapshots', bookmarkId: 'sec_17', roleAccess: 'System Admin' },
  { secNo: '18', group: 'Operations', title: 'Daily Operational Checklist & Quick Troubleshooting Guide', bookmarkId: 'sec_18', roleAccess: 'All Staff' },
];

function heading1(text: string, bookmarkId?: string): Paragraph {
  const titleRun = new TextRun({
    text,
    bold: true,
    size: 27,
    color: COLOR_DARK,
    font: 'Calibri',
  });
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 260, after: 95 },
    border: { bottom: { color: COLOR_ACCENT, space: 4, style: BorderStyle.SINGLE, size: 8 } },
    children: bookmarkId ? [new Bookmark({ id: bookmarkId, children: [titleRun] })] : [titleRun],
  });
}

function heading2(text: string): Paragraph {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 170, after: 65 },
    children: [new TextRun({ text, bold: true, size: 22, color: COLOR_ACCENT, font: 'Calibri' })],
  });
}

function bodyPara(text: string, boldPrefix?: string): Paragraph {
  const runs: TextRun[] = [];
  if (boldPrefix) {
    runs.push(new TextRun({ text: boldPrefix, bold: true, size: 20, color: COLOR_DARK, font: 'Calibri' }));
  }
  runs.push(new TextRun({ text, size: 20, color: '1E293B', font: 'Calibri' }));
  return new Paragraph({ spacing: { before: 40, after: 75, line: 265 }, children: runs });
}

function bullet(text: string, boldPrefix?: string): Paragraph {
  const runs: TextRun[] = [new TextRun({ text: '•  ', bold: true, size: 20, color: COLOR_ACCENT, font: 'Calibri' })];
  if (boldPrefix) {
    runs.push(new TextRun({ text: boldPrefix, bold: true, size: 20, color: COLOR_DARK, font: 'Calibri' }));
  }
  runs.push(new TextRun({ text, size: 20, color: '1E293B', font: 'Calibri' }));
  return new Paragraph({ indent: { left: 320, hanging: 180 }, spacing: { before: 24, after: 44, line: 255 }, children: runs });
}

function backToIndexLink(): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.RIGHT,
    spacing: { before: 65, after: 100 },
    children: [
      new InternalHyperlink({
        anchor: 'toc_index',
        children: [new TextRun({ text: '↑ Back to Clickable Menu Index', bold: true, size: 17, color: COLOR_ACCENT, underline: {}, font: 'Calibri' })],
      }),
    ],
  });
}

function calloutBox(title: string, text: string, tone: 'green' | 'amber' = 'green'): Table {
  const borderCol = tone === 'amber' ? COLOR_GOLD : COLOR_ACCENT;
  const bgCol = tone === 'amber' ? 'FFFBEB' : COLOR_ACCENT_BG;
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: bgCol, type: ShadingType.CLEAR },
            borders: {
              left: { style: BorderStyle.SINGLE, size: 24, color: borderCol },
              top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              right: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
            },
            margins: { top: 90, bottom: 90, left: 150, right: 150 },
            children: [
              new Paragraph({
                spacing: { after: 30 },
                children: [new TextRun({ text: title, bold: true, size: 19, color: borderCol, font: 'Calibri' })],
              }),
              new Paragraph({
                spacing: { line: 250 },
                children: [new TextRun({ text, size: 18.5, color: COLOR_DARK, font: 'Calibri' })],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function dataTable(headers: string[], rows: string[][], colWidths?: number[]): Table {
  const headerRow = new TableRow({
    tableHeader: true,
    children: headers.map((h, idx) =>
      new TableCell({
        width: colWidths ? { size: colWidths[idx], type: WidthType.PERCENTAGE } : undefined,
        shading: { fill: COLOR_DARK, type: ShadingType.CLEAR },
        borders: {
          top: { style: BorderStyle.SINGLE, size: 6, color: COLOR_DARK },
          bottom: { style: BorderStyle.SINGLE, size: 6, color: COLOR_ACCENT },
          left: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
          right: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
        },
        margins: { top: 75, bottom: 75, left: 105, right: 105 },
        children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 18, color: 'FFFFFF', font: 'Calibri' })] })],
      })
    ),
  });

  const bodyRows = rows.map(
    (r, rIdx) =>
      new TableRow({
        children: r.map((cell, cIdx) =>
          new TableCell({
            width: colWidths ? { size: colWidths[cIdx], type: WidthType.PERCENTAGE } : undefined,
            shading: { fill: rIdx % 2 === 1 ? COLOR_ALT_BG : 'FFFFFF', type: ShadingType.CLEAR },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              left: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              right: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
            },
            margins: { top: 65, bottom: 65, left: 105, right: 105 },
            children: [
              new Paragraph({
                spacing: { line: 235 },
                children: [
                  new TextRun({
                    text: cell,
                    bold: cIdx === 0,
                    size: 18,
                    color: cIdx === 0 ? COLOR_DARK : '334155',
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          })
        ),
      })
  );

  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ...bodyRows] });
}

function screenshotFigure(
  key: GuideScreenshotKey,
  figureNo: number,
  title: string,
  arrowLegend: Array<[string, string]>
): Array<Paragraph | Table> {
  const buf = getGuideScreenshotBuffer(key);
  const blocks: Array<Paragraph | Table> = [];

  if (buf) {
    blocks.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 110, after: 45 },
        children: [
          new ImageRun({
            type: 'jpg',
            data: buf,
            transformation: { width: 585, height: 353 },
            altText: { title: `Figure ${figureNo}: ${title}`, description: title, name: key },
          }),
        ],
      })
    );
  }

  blocks.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 20, after: 75 },
      children: [
        new TextRun({ text: `Figure ${figureNo}: `, bold: true, size: 18, color: COLOR_ACCENT, font: 'Calibri' }),
        new TextRun({ text: title, italics: true, size: 18, color: COLOR_MUTED, font: 'Calibri' }),
      ],
    })
  );

  if (arrowLegend.length > 0) {
    blocks.push(dataTable(['Arrow #', 'Highlighted Element & Purpose'], arrowLegend, [14, 86]));
    blocks.push(new Paragraph({ spacing: { before: 40, after: 40 }, children: [] }));
  }

  return blocks;
}

function buildClickableIndexTable(): Table {
  const headerRow = new TableRow({
    tableHeader: true,
    children: [
      { label: 'Ch.', width: 7 },
      { label: 'Menu Group', width: 22 },
      { label: 'Window / Module (Ctrl+Click to Jump)', width: 55 },
      { label: 'Access', width: 16 },
    ].map(
      (col) =>
        new TableCell({
          width: { size: col.width, type: WidthType.PERCENTAGE },
          shading: { fill: COLOR_DARK, type: ShadingType.CLEAR },
          borders: {
            top: { style: BorderStyle.SINGLE, size: 6, color: COLOR_DARK },
            bottom: { style: BorderStyle.SINGLE, size: 8, color: COLOR_ACCENT },
            left: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
            right: { style: BorderStyle.SINGLE, size: 4, color: '334155' },
          },
          margins: { top: 75, bottom: 75, left: 95, right: 95 },
          children: [new Paragraph({ children: [new TextRun({ text: col.label, bold: true, size: 17.5, color: 'FFFFFF', font: 'Calibri' })] })],
        })
    ),
  });

  const rows = INDEX_ENTRIES.map(
    (entry, idx) =>
      new TableRow({
        children: [
          new TableCell({
            width: { size: 7, type: WidthType.PERCENTAGE },
            shading: { fill: idx % 2 === 1 ? COLOR_ALT_BG : 'FFFFFF', type: ShadingType.CLEAR },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              left: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              right: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
            },
            margins: { top: 55, bottom: 55, left: 90, right: 90 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: entry.secNo, bold: true, size: 17.5, color: COLOR_ACCENT, font: 'Calibri' })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 22, type: WidthType.PERCENTAGE },
            shading: { fill: idx % 2 === 1 ? COLOR_ALT_BG : 'FFFFFF', type: ShadingType.CLEAR },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              left: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              right: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
            },
            margins: { top: 55, bottom: 55, left: 90, right: 90 },
            children: [new Paragraph({ children: [new TextRun({ text: entry.group, bold: true, size: 17, color: COLOR_MUTED, font: 'Calibri' })] })],
          }),
          new TableCell({
            width: { size: 55, type: WidthType.PERCENTAGE },
            shading: { fill: idx % 2 === 1 ? COLOR_ALT_BG : 'FFFFFF', type: ShadingType.CLEAR },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              left: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              right: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
            },
            margins: { top: 55, bottom: 55, left: 90, right: 90 },
            children: [
              new Paragraph({
                children: [
                  new InternalHyperlink({
                    anchor: entry.bookmarkId,
                    children: [new TextRun({ text: entry.title, bold: true, size: 18, color: '0369A1', underline: {}, font: 'Calibri' })],
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 16, type: WidthType.PERCENTAGE },
            shading: { fill: idx % 2 === 1 ? COLOR_ALT_BG : 'FFFFFF', type: ShadingType.CLEAR },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              left: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
              right: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
            },
            margins: { top: 55, bottom: 55, left: 90, right: 90 },
            children: [new Paragraph({ children: [new TextRun({ text: entry.roleAccess, bold: true, size: 17, color: COLOR_GOLD, font: 'Calibri' })] })],
          }),
        ],
      })
  );

  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ...rows] });
}

export async function buildUserGuideBuffer(): Promise<Buffer> {
  const doc = new Document({
    creator: 'Deganga CADPFSCS Ltd',
    title: 'Deganga CADPFSCS Ltd — Complete Illustrated Menu & Button-by-Button User Guide',
    description:
      'Complete illustrated operations manual covering every menu, sub-window, modal, and button inside the Deganga CADPFSCS Ltd Cooperative POS, Inventory, GST & Indian Final Accounts System.',
    sections: [
      {
        properties: {
          page: { margin: { top: 820, bottom: 820, left: 820, right: 820 } },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: 'Deganga CADPFSCS Ltd  |  Complete Illustrated Menu & Button-by-Button User Guide (18 Screens)',
                    size: 16,
                    color: COLOR_MUTED,
                    font: 'Calibri',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: 'Deganga CADPFSCS Ltd · Village: Berachampa, Dist. North 24 Parganas · Page ', size: 16, color: COLOR_MUTED, font: 'Calibri' }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: COLOR_DARK, bold: true, font: 'Calibri' }),
                  new TextRun({ text: ' of ', size: 16, color: COLOR_MUTED, font: 'Calibri' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: COLOR_DARK, bold: true, font: 'Calibri' }),
                ],
              }),
            ],
          }),
        },
        children: [
          // =========================================================================
          // COVER PAGE
          // =========================================================================
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 700, after: 140 },
            children: [new TextRun({ text: 'COMPLETE ILLUSTRATED OPERATIONS & BUTTON-BY-BUTTON MANUAL', bold: true, size: 22, color: COLOR_ACCENT, font: 'Calibri' })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 80, after: 140 },
            children: [new TextRun({ text: 'Deganga CADPFSCS Ltd', bold: true, size: 54, color: COLOR_DARK, font: 'Calibri' })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 40, after: 280 },
            children: [new TextRun({ text: 'Cooperative POS, Inventory, GST & Indian Standard Final Accounts System', size: 25, color: COLOR_MUTED, font: 'Calibri' })],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    shading: { fill: COLOR_LIGHT_BG, type: ShadingType.CLEAR },
                    borders: {
                      top: { style: BorderStyle.SINGLE, size: 12, color: COLOR_ACCENT },
                      bottom: { style: BorderStyle.SINGLE, size: 12, color: COLOR_ACCENT },
                      left: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER },
                      right: { style: BorderStyle.SINGLE, size: 6, color: COLOR_BORDER },
                    },
                    margins: { top: 180, bottom: 180, left: 220, right: 220 },
                    children: [
                      bodyPara('Village: Berachampa, Dist. North 24 Parganas, West Bengal', 'Society Address: '),
                      bodyPara('18/24pgs(n) dt. 15/10/1976  |  GSTIN: 19AAAAD9763A1ZS', 'Registration & GST: '),
                      bodyPara('Every Top Bar Button, Every Right Control Menu Item, All 18 Arrow-Marked Window Screenshots, and Every Inside Button / Popup View Explained in Full Detail', 'Manual Coverage: '),
                      bodyPara('PostgreSQL Cloud Database (Supabase) with 2-Step Google + Staff Verification, Role-Based Access, 30-Min Idle Auto-Logout & Daily Snapshots', 'Platform Architecture: '),
                    ],
                  }),
                ],
              }),
            ],
          }),
          new Paragraph({ spacing: { before: 280, after: 80 }, children: [] }),
          calloutBox(
            'How to Use This Manual (18 Full-Window Arrow Guides)',
            'Every single menu item in the Right Control Menu and Top Bar has its own dedicated chapter with: (1) exact menu path & role permission, (2) a real screenshot of the window marked with numbered colored arrows, and (3) a complete Button-by-Button Click Guide explaining exactly which popup, tab, or screen opens when you click any button inside that window.',
            'green'
          ),

          // =========================================================================
          // CLICKABLE MASTER INDEX PAGE
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 80, after: 110 },
            border: { bottom: { color: COLOR_ACCENT, space: 4, style: BorderStyle.SINGLE, size: 10 } },
            children: [
              new Bookmark({
                id: 'toc_index',
                children: [new TextRun({ text: 'COMPLETE MENU & WINDOW INDEX (CLICK TO JUMP)', bold: true, size: 28, color: COLOR_DARK, font: 'Calibri' })],
              }),
            ],
          }),
          bodyPara('Hold Ctrl + Click (or Cmd + Click on Mac) on any blue chapter link below to jump straight to that window. Use "↑ Back to Clickable Menu Index" at the bottom of any chapter to return here.'),
          buildClickableIndexTable(),

          // =========================================================================
          // CHAPTER 01: SIGN-IN PORTAL (2-STEP GOOGLE + CREDENTIALS) & RESET PASSWORD
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('01. Sign-In Portal (Google Verification), User Roles & Reset Password', 'sec_01'),
          calloutBox(
            '2-Step Security Gate & Menu Access',
            'Opens automatically before login. Staff must first complete Step 1 ("Continue with Google" using a strictly allowlisted Gmail account configured in ALLOWED_LOGIN_EMAILS), which unlocks Step 2 (Cashier/Admin ID & Password). Unauthorized Gmail accounts are blocked immediately with a red alert banner and helpline contact (7602496460). Reset Password is also accessible anytime after login via Control Menu → System & Security → Reset Password.',
            'green'
          ),
          ...screenshotFigure('01_login_portal', 1, '2-Step Sign-In Portal with Portal Switcher, Supabase Google Verification, Credentials & User Guide', [
            ['Arrow 1', 'Portal Switcher (Cashier / Admin) — toggles between Cashier / Staff Register Sign-In and Administrator Portal.'],
            ['Arrow 2', 'Step 1 · Authorized Google Account ("Continue with Google") — verifies your Gmail identity via Supabase OAuth before Step 2 can unlock.'],
            ['Arrow 3', 'Step 2 · Cashier / Admin Credentials & Unlock Button — Staff/Admin Login ID, Password/PIN, Remember Autofill checkbox, and the Unlock Register button (remains locked until Step 1 Google verification succeeds).'],
            ['Arrow 4', 'Reset Password Button — opens the Self-Service Reset Password modal (see Figure 2 below).'],
            ['Arrow 5', 'User Guide (.docx) Link — downloads this complete Word manual anytime before signing in, beside Support (7602496460).'],
          ]),
          heading2('1.1 Every Button Inside the Sign-In Window (What Opens When You Click)'),
          dataTable(
            ['Button / Control', 'What Opens / Happens When Clicked'],
            [
              ['Cashier / Admin Portal Tabs', 'Switches between Counter Staff Sign-In ("Open POS Register") and System Administrator Portal ("Administrator Login") and remembers your last used Login ID per mode.'],
              ['Continue with Google (Step 1)', 'Redirects (or opens a secure browser tab when previewed inside an embedded frame) to Google Sign-In via Supabase Auth. Automatically checks your signed-in Gmail against the server-side ALLOWED_LOGIN_EMAILS allowlist and unlocks Step 2 upon approval.'],
              ['Switch Button (Green Verified Chip)', 'Appears beside your verified Gmail address after Step 1 passes; signs out of the current Google session so another authorized staff member can verify their Google account.'],
              ['Try Another Google Account / Connect 7602496460', 'Shown inside the red "Restricted Google Account Access" alert if an unauthorized Gmail attempts to log in; clears the rejected session and lets you pick an authorized Gmail or dial support (7602496460).'],
              ['Cashier ID / Administrator ID & Password / PIN', 'Step 2 credential inputs. Type your assigned Staff Code / Login ID (e.g., subrata, priya, admin) and Password/PIN.'],
              ['Eye Icon (Show/Hide Password)', 'Temporarily reveals or masks typed password characters so staff can check for typos.'],
              ['Remember Login ID & Password Checkbox', 'When ticked, securely saves your Login ID and Password locally per mode/staff member for quick 1-click autofill on this counter terminal.'],
              ['Unlock Register & Start Billing / Unlock Administrator Console', 'Locked ("Continue with Google Above to Unlock") until Step 1 shows Verified. Once unlocked, validates both your live Google token and your Staff ID/Password on the server, creates a session token, and opens the Smart POS workspace.'],
              ['Active Cashier Staff Cards / Autofill Login (Admin)', 'Quick-fill tiles beneath the Cashier form (or the "Autofill Login" button in Admin mode) populate your Login ID, Counter, and saved Password in a single click.'],
              ['Reset Password Link', 'Opens the "Reset Existing Password" modal (Figure 2 below) to update any Cashier or Admin password after verifying the current password.'],
              ['User Guide (.docx) Link', 'Immediately downloads Deganga_CADPFSCS_User_Guide.docx to your computer.'],
            ],
            [30, 70]
          ),
          heading2('1.2 Authorized Google Email Access & Role-Based Access Control (RBAC)'),
          bodyPara(
            'Access to the Sign-In portal is protected by a server-enforced Gmail allowlist (ALLOWED_LOGIN_EMAILS, pre-configured with Society/Developer emails such as piemmailme@gmail.com and cadpfscsltd@gmail.com). To grant access to additional Gmail accounts on the live site, the System Admin updates ALLOWED_LOGIN_EMAILS (comma-separated, under both Production and Preview scopes) in Vercel Project Settings → Environment Variables and triggers a redeploy.',
            'Authorized Google Email Gate: '
          ),
          dataTable(
            ['User Role', 'Visible Control Menu Sections & Permissions'],
            [
              ['POS Cashier', 'Top Bar (Smart POS, Scan QR, Refresh), Inventory & Barcodes (View/Add/Fill/Weigh/Print Barcodes), Sales & Daily Ops (Day & Cashier Summary, Cash Drawer Z-Report, Invoice Analytics), User Guide & Reset Password. Cannot view Accounts/GST/Admin or delete products.'],
              ['Senior Cashier / Society Manager', 'All POS Cashier menus PLUS the entire "Accounts, Tax & Audit" group (Purchase & Sell Summary, Accounts & Balance Sheet, Fixed Asset Register, GST Analysis).'],
              ['System Admin', 'Full access to ALL 16 Control Menu items including "Admin Center", "Cloud Backup & Restore", Product Edit/Delete, Archive Z-Report Delete, and 4-Mode Transaction Freeze controls.'],
            ],
            [26, 74]
          ),
          heading2('1.3 Self-Service Reset Password Window (Control Menu → Reset Password)'),
          ...screenshotFigure('18_reset_password', 2, 'Reset Existing Password Modal (Accessible from Sign-In Screen or Right Control Menu)', [
            ['Arrow 1', 'Account Type Switcher — toggle between Cashier / User accounts and Administrator accounts.'],
            ['Arrow 2', 'Verification & New Credential Fields — Existing Password/PIN + New Password (min 4 chars) + Confirm New Password.'],
            ['Arrow 3', 'Update Password Button — verifies current credential and saves the new password directly to the Cloud Database.'],
          ]),
          dataTable(
            ['Button / Control Inside Reset Password Modal', 'What Opens / Happens When Clicked'],
            [
              ['Cashier / User vs Administrator Toggle', 'Filters the account dropdown to either counter staff accounts or system administrator accounts.'],
              ['Account Dropdown & Login ID Field', 'Selects the exact staff account (or lets you type a Staff Code / Login ID manually).'],
              ['Eye Icons (3 fields)', 'Shows or hides Existing Password, New Password, and Confirm Password individually.'],
              ['Update Password Button', 'Validates the current password against the Cloud Database, confirms the new password matches and differs from the old one, saves immediately, and displays a green confirmation banner.'],
              ['Cancel / Done / X Button', 'Closes the Reset Password popup and returns to the previous screen without losing work.'],
            ],
            [32, 68]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 02: TOP BAR, RIGHT CONTROL MENU & 30-MIN IDLE TIMER
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('02. Top Action Bar, Right Control Menu & 30-Min Idle Countdown', 'sec_02'),
          calloutBox('Always Visible After Sign-In', 'The Top Action Bar sits across the top of every screen, and the dark Right Control Menu stays pinned on the right edge (collapsible to icons on desktop, slide-over drawer on mobile/tablet).', 'green'),
          heading2('2.1 Complete Top Action Bar Button Reference'),
          dataTable(
            ['Top Bar Item / Button', 'What View Opens / What Happens When Clicked'],
            [
              ['Cloud Storage Active Badge (Top Left)', 'Live connection indicator confirming PostgreSQL Cloud Database sync is active alongside Society Village & District.'],
              ['Live Date, Clock & Active Staff Badge', 'Shows current IST date/time, logged-in staff name, Staff Code, and Role badge.'],
              ['Smart POS & Billing Button (with Cart Badge)', 'Switches the main area directly to the Smart POS Billing Terminal (Chapter 03). The green badge displays the live count of items currently in the active cart.'],
              ['Scan QR / Barcode Button', 'Opens the full-screen Product Barcode & QR Reader Modal (Chapter 03.2) for rapid USB barcode gun scanning or touch tap billing.'],
              ['Refresh Button', 'Immediately re-fetches all live products, stock levels, sales ledger, purchases, suppliers, vouchers, GST challans, and Z-Reports from the Cloud Database.'],
              ['Menu Button (Mobile/Tablet Only)', 'Slides open the Right Control Menu drawer on smaller screens.'],
            ],
            [32, 68]
          ),
          heading2('2.2 Complete Right Control Menu — Every Single Item & What Opens'),
          dataTable(
            ['Control Menu Group & Item', 'Exact Window / Modal That Opens When Clicked'],
            [
              ['Collapse / Expand Icon (Top Right of Sidebar)', 'Toggles the Right Control Menu between full labeled mode (228 px) and compact icon-only mode (58 px) to maximize screen space.'],
              ['INVENTORY → Product & Stock Catalog (Badge)', 'Opens Chapter 04: Full Product Catalog, Stock/Expiry filters, Bulk Import, Add/Fill Product, and Purchase History tab. Amber badge shows current low-stock count.'],
              ['INVENTORY → Supplier / Company Master', 'Opens Chapter 06: Compact Supplier Table showing Payable Dues, Available Advance, Ledger Drawer & Pay/Advance entry.'],
              ['INVENTORY → Weigh & Print Barcode', 'Opens Chapter 07 Popup: Loose Item Weighing Station & Printed Packets Registry for generating weight-specific stickers.'],
              ['INVENTORY → Print Barcodes', 'Opens Chapter 08 Popup: Bulk Product Barcode & QR Sticker Sheet Designer (A4 24-up, A4 30-up, Thermal Roll, Shelf Cards).'],
              ['SALES & OPS → Day & Cashier Summary', 'Opens Chapter 09: Today KPI banner, Day-wise table, Cashier-wise collection table, and filterable Detailed Transaction Ledger.'],
              ['SALES & OPS → Cash Drawer (Z-Report)', 'Opens Chapter 10: 5-card Cash Drawer Settlement, Note/Coin Denomination Counter (defaults to ₹0), and Multi-Day Archived Closings.'],
              ['SALES & OPS → Invoice Analytics', 'Opens Chapter 11: 8-metric financial header, Invoice Search/Date/Mode filters, and full GST Tax Invoice reprint modal.'],
              ['ACCOUNTS & TAX → Purchase & Sell Summary', 'Opens Chapter 12: 3 sub-tabs (Product Profit Summary, Separate Purchase Transactions, GST Credit Statement), UTILIZE stock, Excel & Print.'],
              ['ACCOUNTS & TAX → Accounts & Balance Sheet', 'Opens Chapter 13: 4 Voucher Entry Modals + all 9 Indian Standard Final Accounts tabs (Trading, P&L, Cash Book, Balance Sheet, Trial Balance, etc.).'],
              ['ACCOUNTS & TAX → Fixed Asset Register', 'Opens Chapter 14: Statutory WDV Fixed Asset Entry Form, 4 Asset KPI cards, live depreciation preview, and printable asset schedule.'],
              ['ACCOUNTS & TAX → GST Analysis', 'Opens Chapter 15: PMT-06 Govt Challan logging, 4 GST KPI cards, GSTR-3B, GSTR-1 Table 12 HSN, B2B/B2C & Purchase ITC tabs.'],
              ['SYSTEM → Admin Center (Admin Only)', 'Opens Chapter 16: 4-Mode Transaction Freeze bar + 4 Admin Tabs (Staff Management, Store Policies, Audit Logs, Database Tables).'],
              ['SYSTEM → Cloud Backup & Restore (Admin Only)', 'Opens Chapter 17 Popup: Live table row counters, Download JSON/SQL dumps, Save Server Snapshot, Upload & Restore, and Auto-Snapshots list.'],
              ['SYSTEM → User Guide (.docx)', 'Downloads this complete 18-screenshot Word Operations Manual directly to your device.'],
              ['SYSTEM → Reset Password', 'Opens the Password Reset popup to change your password securely in the Cloud Database.'],
              ['BOTTOM BAR → Log Out + 30:00 Countdown', 'Log Out immediately locks the terminal and returns to the Sign-In screen. The 30:00 timer counts down live during inactivity (Green > 5m, Amber ≤ 5m, Pulsing Red ≤ 1m), resets to 30:00 on any click/keypress/menu tap, and auto-logs out at 00:00.'],
            ],
            [36, 64]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 03: SMART POS & BILLING + SCAN QR MODAL
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('03. Smart POS & Billing Terminal + Scan QR / Barcode Modal', 'sec_03'),
          calloutBox('Menu Path & Access', 'Top Action Bar → Smart POS & Billing (or Top Action Bar → Scan QR / Barcode). Accessible to all Cashiers, Managers & Admins.', 'green'),
          ...screenshotFigure('02_pos_workspace', 3, 'Smart POS & Billing Terminal with Top Action Bar, Cart Checkout & Right Control Menu', [
            ['Arrow 1', 'Top Action Bar — Smart POS & Billing (live cart count), Scan QR / Barcode modal, and Cloud Refresh button.'],
            ['Arrow 2', 'Search / Barcode Input (F2) & Direct Scale — scan barcodes, filter catalog, or open Direct Loose Weighing without barcode.'],
            ['Arrow 3', 'Active Bill Cart & Checkout Buttons — UPI (F8), Cash (F9), Split Payment, and Member Credit (Udhaar).'],
            ['Arrow 4', 'Right Control Menu — organized into Inventory & Barcodes, Sales & Daily Ops, Accounts/Tax, and System & Security.'],
            ['Arrow 5', 'Bottom Session Bar — Red Log Out button next to the live 30:00 Auto-Logout Idle Countdown badge.'],
          ]),
          heading2('3.1 Every Button Inside Smart POS & Billing (What Opens When You Click)'),
          dataTable(
            ['Button / Control Inside POS Window', 'What View Opens / What Happens When Clicked'],
            [
              ['Search / Barcode Input Box (F2)', 'Focuses instant product search by name, category, HSN, or USB barcode scan (including loose packet barcodes like BASE-500G).'],
              ['Category Filter Pills & Sale Type Tabs (All / Standard / Loose)', 'Filters the product grid instantly by category (Fertilizer, Pesticide, Seeds, etc.) or switches between packed and loose weighed items.'],
              ['Direct Scale Button (Header) or Scale Icon on Product Card', 'Opens the "Direct Loose Measuring & Selling Station (Without Barcode)" modal — select item, enter GM/KG/ML/LTR weight, auto-calculates price, and adds directly to cart.'],
              ['Product Card Click', 'Adds 1 unit to the Active Sales Bill with a confirmation beep (or opens quick loose weight selector popup if it is a KG/LTR loose item). Out-of-stock or expired items show clear warnings.'],
              ['Cart Quantity (- / + / Number) & Trash Icon', 'Adjusts line quantity live (recalculating Taxable Base, CGST, SGST, and Ceiling Round-Off) or removes that item from the cart.'],
              ['Hold Button (Parked Bills)', 'Saves the current cart temporarily as a "Held Bill" so you can bill the next farmer immediately; a Held Bills pill lets you Resume or Discard parked carts anytime.'],
              ['Clear Cart Button', 'Empties all items from the current bill after confirmation.'],
              ['Customer / Member Selector & Discount (₹ or %)', 'Links the bill to a walk-in farmer or registered Society Member (auto-applying Member Discount % if configured) or applies a manual ₹ / % bill discount before GST.'],
              ['Pay UPI (F8) / Pay Cash (F9) / Split / Member Credit Buttons', 'Opens the Checkout Payment Modal: UPI displays the Society dynamic QR code + optional UTR field; Cash calculates tendered cash & change due; Split divides bill between Cash + UPI; Member Credit posts to Member Udhaar ledger. Confirming saves to Cloud DB, deducts stock, and opens the Printable GST Tax Invoice Modal (80mm Thermal / A4 Print).'],
            ],
            [33, 67]
          ),
          heading2('3.2 Scan QR / Barcode Modal (Top Bar → Scan QR / Barcode)'),
          ...screenshotFigure('03_qr_scanner_modal', 4, 'Product Barcode & QR Reader Modal with Instant Tap Grid & Live Bill Checkout', [
            ['Arrow 1', 'Barcode / Name Input + Scan / Add Button — point a USB scanner or type any barcode/product name and press Enter.'],
            ['Arrow 2', 'Database Products Quick-Tap Grid — click any matching product card to beep and add 1 unit immediately (shows green "in bill" badge).'],
            ['Arrow 3', 'Live Bill Panel — adjust Qty (-/+), remove items, toggle ₹/% Discount, see Net Payable (Rounded), and click Return to POS or Proceed to Pay.'],
            ['Arrow 4', 'Close Button (or Esc) — closes the scanner overlay while keeping all scanned items safely inside your POS cart.'],
          ]),
          dataTable(
            ['Button Inside Scan QR / Barcode Modal', 'What Opens / Happens When Clicked'],
            [
              ['Scan / Add Button (or Enter Key)', 'Parses standard barcodes AND loose weighed packet barcodes (detecting already-sold packets to prevent double-billing), plays scanner beep, and adds to cart.'],
              ['Product Tile Click', 'Instantly adds 1 unit of that product to the right-side "Added Items in Bill" list.'],
              ['Cart - / + / Trash Buttons', 'Increases, decreases, or deletes items without leaving the scanner window.'],
              ['Discount Toggle (₹ / %) & Input', 'Applies a bill-level rupees or percentage discount and recalculates Base, Output GST, and Rounded Total live.'],
              ['Return to POS Button', 'Closes the scanner modal and takes you back to the main Smart POS screen with your cart preserved.'],
              ['Proceed to Pay → Button', 'Closes the scanner modal and immediately launches the Payment Checkout Modal so you can collect Cash/UPI and print the receipt in one step.'],
            ],
            [32, 68]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 04: PRODUCT & STOCK CATALOG
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('04. Product & Stock Catalog (Tabs, Filters & Every Row Button)', 'sec_04'),
          calloutBox('Menu Path & Access', 'Right Control Menu → INVENTORY & BARCODES → Product & Stock Catalog. All staff can view, add & restock; Edit & Delete actions require System Admin.', 'green'),
          ...screenshotFigure('04_inventory_catalog', 5, 'Product & Stock Catalog Showing Action Toolbar, Alert Filter Chips & Row Controls', [
            ['Arrow 1', '+ Add New Product — opens the Mandatory Purchase & New Product Entry Modal (detailed in Chapter 05).'],
            ['Arrow 2', 'Fill / Add Existing Stock — opens the Restock Modal for adding fresh purchase batches to an existing product.'],
            ['Arrow 3', 'Stock & Expiry Alert Filters — one-click pills for All, Low Stock, Out of Stock, Exp ≤60d, Exp ≤30d, and Expired.'],
            ['Arrow 4', 'Catalog Table & Row Actions — HSN, Batch, Expiry, Prices (Excl/Incl GST), Stock & per-row action buttons.'],
          ]),
          heading2('4.1 Every Button Inside Product & Stock Catalog (What Opens When You Click)'),
          dataTable(
            ['Button / Tab Inside Catalog Window', 'What View Opens / What Happens When Clicked'],
            [
              ['Bulk Excel Import Button (Admin)', 'Opens the Bulk Excel / CSV Import Modal: download sample template, upload an Excel/CSV sheet of products, preview validated rows, and import all products in bulk to Cloud DB.'],
              ['Suppliers Button', 'Jumps directly to the Supplier / Company Master screen (Chapter 06).'],
              ['Print Barcodes Button', 'Opens the Product Barcode & QR Sticker Printing Center (Chapter 08) pre-loaded with all in-stock items.'],
              ['Fill / Add Existing Stock Button', 'Opens the Fill Existing Product Modal: pick an existing item, enter new stock qty, batch/expiry, Supplier (or NA), Payment Mode (Bank/Cash/Credit/Advance), and optional Company Commission.'],
              ['+ Add New Product Button', 'Opens the Add New Product & Purchase Entry Modal (Chapter 05) with auto-generated barcode, pricing/GST calculator, and 1-click NA buttons.'],
              ['Sub-Tab: Product Catalog vs Purchase History', 'Switches between the live Stock Inventory table and the chronological Purchase Transactions History table (with Export CSV button).'],
              ['Alert Filter Chips (All / Low Stock / Out / Exp 60d / Exp 30d / Expired)', 'Instantly narrows the product list to items needing reorder or near-expiry clearance.'],
              ['Row Quick Buttons: -1 (Admin), +5, +20', 'Rapidly adjusts stock by -1, +5, or +20 units (positive fills are recorded as purchase transactions in Cloud DB).'],
              ['Row Fill Icon (Package Plus)', 'Opens the Fill Existing Stock Modal pre-selected for that exact product.'],
              ['Row Barcode Icon', 'Opens the Barcode Printing Center pre-selected with ONLY that product so you can print stickers for it immediately.'],
              ['Row QR Icon', 'Opens the Product QR Shelf Card Modal displaying a scannable shelf price & QR card ready to print.'],
              ['Row Edit Icon (Pencil — Admin Only)', 'Opens the Product Form Modal in Edit Mode so Admin can update name, HSN, prices, GST %, min stock, batch, or expiry.'],
              ['Row Delete Icon (Trash — Admin Only)', 'Opens a Red Confirmation Modal showing product details before permanently deleting the item from the Cloud Database.'],
            ],
            [34, 66]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 05: ADD NEW PRODUCT / PURCHASE ENTRY MODAL
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('05. Add New Product / Purchase Entry Modal (NA, Advance & Commission)', 'sec_05'),
          calloutBox('Menu Path & Access', 'Product & Stock Catalog → + Add New Product (or Fill / Add Existing Stock for restocks). Enforces zero-blank audit discipline on every purchase.', 'green'),
          ...screenshotFigure('05_purchase_modal', 6, 'Add New Product Modal Showing 1-Click NA Buttons, Supplier Advance, Commission & Checklist', [
            ['Arrow 1', '1-Click "NA" Buttons — sit beside HSN/SAC, Batch No., Expiry Date, Supplier Bill/Chalan No. & Remarks for fast entry when a detail is not applicable.'],
            ['Arrow 2', 'Supplier, Advance, Dues & Commission Section — live Available Advance, Sundry Creditors Due, Settlement Mode & Company Commission/Rebate toggle.'],
            ['Arrow 3', 'Live Missing-Fields Checklist — amber banner listing any remaining empty required fields so you know exactly what is left.'],
            ['Arrow 4', '+ Save Product & Record Purchase Button — stays safely disabled until every required field is filled (or marked NA), then saves both Product + Purchase + Accounts ledger.'],
          ]),
          heading2('5.1 Every Control & Button Inside the Purchase Entry Modal'),
          dataTable(
            ['Button / Control Inside Modal', 'What View Opens / What Happens When Clicked'],
            [
              ['Category Selector + "+ New Category" / "Edit Name" / "Re-select & Refresh"', 'Links the product to a category; "+ New Category" opens an inline input to create a new category in Cloud DB; "Edit Name" renames the active category.'],
              ['Product Name Search / "+ Create New Product"', 'Searches existing catalog items to prevent duplicates; clicking "+ Create New Product" confirms creating a fresh SKU and unlocks all fields below.'],
              ['Barcode "Regenerate" Button', 'Auto-generates a fresh unique 12-digit cooperative barcode (manual typing is locked to prevent duplicate barcode collisions).'],
              ['Pricing & GST Fields (Buy Cost WD GST, Selling WD GST, GST %, Selling WT GST)', 'Auto-calculates Selling Price Including GST, CGST %, and SGST % live in the green breakdown bar as you type.'],
              ['1-Click "NA" Quick-Fill Buttons (5 places)', 'Fills "NA" in one click for HSN/SAC Code, Batch Number, Expiry Date, Supplier Bill/Chalan No., or Supplier Remarks without disabling mandatory validation.'],
              ['Supplier Dropdown + "+ New Supplier" Button', 'Choose a registered Supplier/Wholesaler (or "NA — Not Applicable / General Cash Purchase"). Clicking "+ New Supplier" opens the Supplier Creation Modal right on top without losing your form!'],
              ['Live Available Advance & Sundry Creditors Cards', 'Automatically display the selected supplier’s current unused Advance balance and current Payable Due balance.'],
              ['Purchase Settlement Mode Selector', 'Choose how the purchase is paid: Paid via Bank/NEFT/UPI (Default), Paid via Cash Drawer, On Credit (Sundry Creditors), or Adjust Against Supplier Advance (auto-deducts from Advance first, remainder to Credit).'],
              ['Company Commission / Rebate Toggle (No Commission / % of Base / Fixed ₹)', 'Optionally records wholesale company commission/rebate; posts automatically to Other Income in P&L and reduces Cash/Bank/Supplier Payable depending on Commission Mode.'],
              ['+ Save Product & Record Purchase / Cancel', 'Saves product stock, purchase transaction, supplier ledger update, and accounting entries simultaneously to Cloud DB (or Cancel discards changes).'],
            ],
            [35, 65]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 06: SUPPLIER / COMPANY MASTER
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('06. Supplier / Company Master (Compact Table, Ledger & Pay / Advance)', 'sec_06'),
          calloutBox('Menu Path & Access', 'Right Control Menu → INVENTORY & BARCODES → Supplier / Company Master (also reachable via the Suppliers button inside Product Catalog).', 'green'),
          ...screenshotFigure('06_suppliers_master', 7, 'Supplier / Company Master Showing Compact No-Scroll 8-Column Layout & Action Buttons', [
            ['Arrow 1', '+ Add New Supplier / Company Button — opens the Supplier Registration Modal (Name, Category, Contact, Phone, GSTIN, PAN, Opening Payable or Opening Advance).'],
            ['Arrow 2', 'Compact No-Scroll Table — fits completely on screen without horizontal scrolling, displaying Supplier Code, Contact, GSTIN, Purchases, Paid/Adv, Payable Due, and Available Advance.'],
            ['Arrow 3', 'Per-Row Action Buttons — Ledger, Pay / Advance, Edit, Active/Inactive Status Toggle, and Delete (Admin).'],
          ]),
          heading2('6.1 Every Button Inside Supplier Master (What Opens When You Click)'),
          dataTable(
            ['Button / Control Inside Supplier Master', 'What View Opens / What Happens When Clicked'],
            [
              ['Refresh Button', 'Reloads all supplier master records, purchase bills, and payment vouchers from Cloud DB.'],
              ['+ Add New Supplier / Company Button', 'Opens the Supplier Form Modal: enter Supplier Code (auto-suggested SUP-000X), Company Name, Category (Wholesaler/Distributor/Manufacturer), Contact Person, Phone, Address, State, PIN, GSTIN, PAN, and Opening Balance (select either Payable Due or Advance Paid to Supplier).'],
              ['Search Box & Status Filter Pills (All / Active / Inactive)', 'Filters suppliers live by name, code, phone, GSTIN, or active status.'],
              ['Row Button: Ledger (Eye / File Icon)', 'Opens the Full Supplier Profile & Ledger Drawer showing complete summary KPIs (Total Purchases, Total Paid, Net Payable Due, Available Advance), filterable History Tabs (All / Purchases / Payments & Advances), and printable ledger history.'],
              ['Row Button: Pay / Advance (Wallet / Rupee Icon)', 'Opens the Supplier Ledger Drawer with the "Record Payment / Advance to Supplier" form expanded — enter amount, date, Payment Mode (Bank/NEFT/UPI or Cash), Payment Type (Credit Bill Payback or Advance Payment), and remarks; updates Balance Sheet & Cash/Bank Book instantly.'],
              ['Row Button: Edit (Pencil Icon)', 'Opens the Supplier Form Modal pre-filled with that supplier’s details so you can update phone, GSTIN, address, or opening balance.'],
              ['Row Button: Active / Inactive Toggle', 'Temporarily deactivates or reactivates a supplier without erasing any historical purchase bills or ledgers.'],
              ['Row Button: Delete (Trash Icon — Admin)', 'Opens a Delete Confirmation popup before removing a supplier record.'],
            ],
            [33, 67]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 07: WEIGH & PRINT BARCODE (LOOSE SCALE STATION)
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('07. Weigh & Print Barcode (Loose Scale Station & Printed Registry)', 'sec_07'),
          calloutBox('Menu Path & Access', 'Right Control Menu → INVENTORY & BARCODES → Weigh & Print Barcode. Ideal for pre-packing loose rice, dal, mustard oil, seeds, or loose fertilizer into barcoded packets.', 'green'),
          ...screenshotFigure('07_weigh_print_barcode', 8, 'Loose Item Weighing & Package Barcode Registry Modal', [
            ['Arrow 1', 'Top Mode Switcher — toggle between "Scale & Measure" (weigh & create new barcodes) and "Printed Packets Registry" (view/reprint/manage all saved loose packets).'],
            ['Arrow 2', 'Product Selector & Weight Controls — pick any KG/LTR/GM/ML product, tap quick presets (50g, 100g, 250g, 500g, 1 KG) or type custom weight, and choose packet count.'],
            ['Arrow 3', 'Live Unique Barcode Sticker Preview — shows real-time society header, item name, net weight badge, unique CODE128 barcode (prevents duplicate scanning), and calculated pack price.'],
            ['Arrow 4', 'SAVE & Proceed Button — registers packet(s) in Cloud DB (stock is deducted ONLY when scanned & sold at POS!) and prompts "Print Now" or "Print Later".'],
          ]),
          heading2('7.1 Every Button Inside Weigh & Print Barcode (What Opens When You Click)'),
          dataTable(
            ['Button / Tab Inside Weigh & Print Modal', 'What View Opens / What Happens When Clicked'],
            [
              ['Tab 1: Scale & Measure', 'Displays the 2-column weighing workspace: product list + weight controls on the left, live barcode sticker preview on the right.'],
              ['Tab 2: Printed Packets Registry (with Unsold Count)', 'Switches to the searchable registry of every generated loose barcode packet, with status filters (ALL / UNSOLD / SOLD), multi-select checkboxes, "Batch Print Selected Stickers" button, and Delete button for unused labels.'],
              ['Quick Preset Buttons (50 / 100 / 250 / 500 GM/ML / 1 KG/L) & Reset', 'Sets measured weight in one tap and recalculates packet price immediately from the product’s per-KG/LTR rate.'],
              ['Number of Packets (- / +)', 'Generates multiple unique serialized barcodes in one batch (e.g., pack 10 bags of 500g rice at once, each with its own unique barcode ID).'],
              ['SAVE & Proceed Button', 'Saves all generated loose packets to Cloud DB and opens a choice prompt: "Print Now" (launches thermal/A4 sticker print sheet immediately) or "Print Later" (keeps them in the Printed Packets Registry for batch printing).'],
              ['Close Button (Top & Bottom)', 'Closes the weighing station modal and returns to the active workspace.'],
            ],
            [34, 66]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 08: PRINT BARCODES & QR STICKERS
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('08. Print Barcodes & QR Stickers (A4-24/30, Thermal & Click-to-Skip)', 'sec_08'),
          calloutBox('Menu Path & Access', 'Right Control Menu → INVENTORY & BARCODES → Print Barcodes (or click the Barcode icon on any single product row in Catalog).', 'green'),
          ...screenshotFigure('08_print_barcodes', 9, 'Product Barcode & QR Sticker Printing Center with Live Click-to-Skip Preview', [
            ['Arrow 1', 'View Switcher — toggle between "Sheet Preview & Click-to-Skip" and "Product Selection List (choose products & copy counts)".'],
            ['Arrow 2', 'Format & Sticker Element Controls — choose A4 24-up, A4 30-up, Thermal Roll, or Shelf Card; toggle 1D Barcode, QR Code, Society Header, Price, Batch & Skip Leading Used Slots.'],
            ['Arrow 3', 'Live Sticker Grid — click the red "✕ Skip" button on any individual sticker to omit it (and optionally leave its slot blank for partially used sticker paper!).'],
            ['Arrow 4', 'Print Barcodes Now Button (Top & Bottom) — opens a crisp, margin-calibrated print dialog ready for your laser or thermal barcode printer.'],
          ]),
          heading2('8.1 Every Button Inside Print Barcodes Center (What Opens When You Click)'),
          dataTable(
            ['Button / Control Inside Print Barcodes Modal', 'What View Opens / What Happens When Clicked'],
            [
              ['Tab: Sheet Preview & Click-to-Skip', 'Shows the exact visual layout of stickers as they will print on your sheet, with live Active vs Skipped counters.'],
              ['Tab: Product Selection List', 'Switches to a searchable checklist of all in-stock products where you can tick/untick items and set custom copy counts per product.'],
              ['Format Dropdown (A4 24-up / A4 30-up / Thermal Roll / Shelf Card)', 'Resizes and reflows all stickers to match standard 24-label A4 sheets, 30-label A4 sheets, continuous thermal rolls, or large display shelf cards.'],
              ['Batch Actions: Include All / Skip All / Copies (1x, 2x, 5x)', 'Quickly includes all items, clears all items, or sets every selected product to 1, 2, or 5 copies in one click.'],
              ['Element Checkboxes (1D Barcode, QR Code, Society Header, Price, Batch)', 'Shows or hides each visual component on every sticker in real time.'],
              ['Preserve Blank Slot + Skip First N Used Slots (- / +)', 'If you already peeled 4 stickers off an A4 sheet yesterday, set "Skip first: 4 used slots" so printing starts cleanly at slot #5 without wasting paper!'],
              ['Red "✕ Skip" / Green "Restore" Button on Each Card', 'Toggles printing on or off for that single sticker slot directly on the preview grid.'],
              ['Print N Labels / Print N Barcodes Now', 'Triggers clean browser print output containing ONLY the sticker grid (all UI buttons and menus are automatically hidden during printing).'],
              ['Cancel / Close Button', 'Exits the barcode printing center back to your previous screen.'],
            ],
            [35, 65]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 09: DAY & CASHIER SUMMARY
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('09. Day & Cashier Summary (KPIs, Day-wise, Cashier-wise & Ledger)', 'sec_09'),
          calloutBox('Menu Path & Access', 'Right Control Menu → SALES & DAILY OPS → Day & Cashier Summary. Accessible to all Cashiers, Managers & Admins.', 'green'),
          ...screenshotFigure('09_day_cashier_summary', 10, 'Day & Cashier Summary Showing Live Performance Banner, Breakdown Tables & Detailed Ledger', [
            ['Arrow 1', 'Export CSV Button — downloads the complete sales ledger as an Excel-compatible CSV file.'],
            ['Arrow 2', 'Day-wise Summary Card — lists every working day with Total Turnover, UPI, Cash, Date Range filter, and a 1-click "Filter" button.'],
            ['Arrow 3', 'Cashier-wise Summary Card — shows each staff member’s individual sales total, UPI, Cash, Date Range filter, and "Filter" button.'],
            ['Arrow 4', 'Detailed Transaction Ledger — filterable item-level table with Quick Date pills, Barcode/Loose filter, and clickable Invoice Action icon to reprint receipts.'],
          ]),
          heading2('9.1 Every Button Inside Day & Cashier Summary (What Opens When You Click)'),
          dataTable(
            ['Button / Control Inside Day & Cashier Summary', 'What View Opens / What Happens When Clicked'],
            [
              ['Top Export CSV Button', 'Exports the entire sales ledger (with invoice numbers, customer names, GST split, payment mode, and cashier) to a downloadable .csv spreadsheet.'],
              ['Day-wise Date Range Inputs & Row "Filter" Button', 'Filters working days by custom start/end date; clicking "Filter" on any date row automatically filters the Detailed Transaction Ledger below to that exact day.'],
              ['Cashier-wise Date Range Inputs & Row "Filter" Button', 'Compares collections per cashier across any date range; clicking "Filter" on a cashier row isolates only that cashier’s bills in the ledger below.'],
              ['Ledger Quick Filter Buttons (All Transactions / Today / Date Range)', 'Switches the ledger table between Today’s priority view, All Transactions, or custom Start–End dates.'],
              ['Mode Filter Pills (All Modes / Barcode / Loose)', 'Isolates standard barcoded item sales vs direct loose scale sales.'],
              ['Ledger Export CSV (N) & Reset Filters Buttons', 'Exports ONLY the currently filtered rows to CSV, or resets all active date/cashier/search filters in one click.'],
              ['Row Action Icon (Green Receipt Button)', 'Opens the full GST Tax Invoice & Receipt Preview Modal for that invoice so you can inspect line items, GST breakdown, and reprint (80mm Thermal or A4).'],
            ],
            [34, 66]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 10: CASH DRAWER (Z-REPORT) & MULTI-DAY ARCHIVE
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('10. Cash Drawer (Z-Report) — 5 Cards, ₹0 Counter & Multi-Day Archive', 'sec_10'),
          calloutBox('Menu Path & Access', 'Right Control Menu → SALES & DAILY OPS → Cash Drawer (Z-Report). View, reconcile, save, and review today or ANY previous day’s closing snapshot.', 'green'),
          ...screenshotFigure('10_cash_drawer_zreport', 11, 'Cash Drawer & Daily Z-Report Settlement with 5 Live Cards, ₹0 Counter & Saved Archive', [
            ['Arrow 1', 'Date Picker & Today Shortcut — switch to today or any past date to view that day’s exact sales, inflows/outflows, and closing status.'],
            ['Arrow 2', 'Save Daily Z-Report & Print Z-Report — saves your verified count + exact notes/coins to Cloud DB or prints a signed audit copy.'],
            ['Arrow 3', '5th Card: Cash Should Be Available in Drawer — live net physical cash formula: Total Cash Transaction + Cash Inflows − Cash Outflows.'],
            ['Arrow 4', 'Cash Denomination Counter (Defaults to ₹0) — ₹500 to ₹1 note/coin boxes and Opening Float ALWAYS start at ₹0 until the cashier enters actual physical counts.'],
            ['Arrow 5', 'Archived Daily Z-Report Closings — permanent multi-day history table with Date Filter, View snapshot modal, Load into register, and Delete (Admin).'],
          ]),
          heading2('10.1 Exact 5-Card Cash Reconciliation Formulas'),
          dataTable(
            ['Overview Card', 'Exact Calculation Formula'],
            [
              ['1. Expected vs Counted Cash', 'Counted Physical Cash − Cash Should Be Available in Drawer. Shows Exact Match (₹0.00), Cash Excess (+), or Cash Shortage (−).'],
              ['2. Cash Inflows & Outflows', 'Live daily Cash Vouchers (Other Income / Member Receipts) as +Inflows, minus Cash Expenses, Cash Purchases, Refunds & Contra Bank Deposits as −Outflows.'],
              ['3. UPI & Member Credit', 'Total non-cash digital UPI payments and Member Credit bills settled on that date (kept separate from physical drawer cash).'],
              ['4. Total Cash Transaction', 'Sale Cash Collected + Opening Float Cash (before subtracting daily cash expenses/outflows).'],
              ['5. Cash Should Be Available in Drawer', 'Total Cash Transaction + Cash Inflows − Cash Outflows = exact physical currency that should be sitting in the cash box at day-end.'],
            ],
            [33, 67]
          ),
          heading2('10.2 Every Button Inside Cash Drawer (Z-Report) — What Opens When You Click'),
          dataTable(
            ['Button / Control Inside Cash Drawer Window', 'What View Opens / What Happens When Clicked'],
            [
              ['Date Picker Input & "Today" Button', 'Recalculates all 5 live cards for whichever date you choose. Clicking "Today" jumps straight back to today’s business date.'],
              ['Save Daily Z-Report Button', 'Saves a permanent audited snapshot (including Float, Cash Sales, Inflows, Outflows, Expected Drawer Cash, Counted Cash, Variance, and exact note/coin denomination counts) to the Cloud Database so you can check it tomorrow or any future day.'],
              ['Print Z-Report Button', 'Opens a formatted, signature-ready Z-Report print sheet showing all 5 metrics, note/coin breakdown, and Cashier/Manager sign-off lines.'],
              ['Opening Cash Float Input (₹)', 'Starts at ₹0 always; enter opening petty cash placed in the drawer at shift start (if any).'],
              ['Denomination Boxes (₹500, ₹200, ₹100, ₹50, ₹20, ₹10, ₹5, ₹2, ₹1) & Reset to ₹0', 'Every denomination defaults to 0 until typed. Entering note/coin counts calculates Counted Physical Cash and live Variance automatically. "Reset" zeroes all counts cleanly.'],
              ['Archive Date Filter & Clear Button', 'Filters the "Archived Daily Z-Report Closings" table at the bottom to locate any specific previous day’s closing in one click.'],
              ['Archive Row Button: View (Eye Icon)', 'Opens the Saved Z-Report Snapshot Modal displaying that historical day’s full breakdown (Float, Cash Sales, Inflows, Outflows, Expected, Counted, Variance, Remarks) AND the exact saved note/coin counts (e.g., 1 × ₹500, 1 × ₹200...).'],
              ['Archive Row Button: Load (Rotate Icon)', 'Reloads that archived closing’s date, float, notes, and note/coin counts directly into the main Z-Report screen so you can inspect or reprint it immediately.'],
              ['Archive Row Button: Delete (Trash — Admin)', 'Removes an erroneous or duplicate Z-Report closing after confirmation.'],
            ],
            [34, 66]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 11: INVOICE ANALYTICS HUB
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('11. Invoice Analytics Hub — 8 Metrics, Filters & Tax Invoice Modal', 'sec_11'),
          calloutBox('Menu Path & Access', 'Right Control Menu → SALES & DAILY OPS → Invoice Analytics. Displays every completed GST bill grouped cleanly by Invoice Number.', 'green'),
          ...screenshotFigure('11_invoice_analytics', 12, 'Invoice Analytics Hub with 8-Metric Financial Strip, Filter Bar & Inspect Invoice Button', [
            ['Arrow 1', 'Refresh Cloud Data & Export All Data — syncs latest cloud bills or downloads the complete invoice ledger to CSV.'],
            ['Arrow 2', '8-Metric Financial Strip — live Totals for Rounded Turnover, Excl.-GST Base, CGST, SGST, Total GST, Discounts Allowed, Round-Off Adj., and Invoice Count.'],
            ['Arrow 3', 'Search, Date & Mode Filter Bar — search by Invoice No., Customer/Member, or Cashier; pick a date; filter by ALL / UPI / CASH.'],
            ['Arrow 4', 'INSPECT Button (Per Invoice Row) — opens the full printable GST Tax Invoice Modal for that bill.'],
          ]),
          heading2('11.1 Every Button Inside Invoice Analytics Hub (What Opens When You Click)'),
          dataTable(
            ['Button / Control Inside Invoice Analytics', 'What View Opens / What Happens When Clicked'],
            [
              ['Refresh Cloud Data Button', 'Pulls the latest sales and invoice records live from the PostgreSQL Cloud Database.'],
              ['Export All Data Button', 'Downloads all invoices with GST and payment mode columns into an Excel-ready CSV file.'],
              ['Search Box + Date Picker + Mode Pills (ALL / UPI / CASH)', 'Updates BOTH the 8-metric summary strip at the top and the invoice list below in real time as you filter.'],
              ['INSPECT Button (Dark Button on Each Row)', 'Opens the Complete GST Tax Invoice & Receipt Modal displaying Society GSTIN, Invoice No., Date, Cashier, itemized HSN/Qty/Base/CGST/SGST table, Round-Off, Tendered/Change or UPI UTR, with buttons to Print 80mm Thermal Receipt or Print A4 Tax Invoice.'],
            ],
            [34, 66]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 12: PURCHASE & SELL SUMMARY
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('12. Purchase & Sell Summary — 3 Sub-Tabs, UTILIZE, Excel & Print', 'sec_12'),
          calloutBox('Menu Path & Access', 'Right Control Menu → ACCOUNTS, TAX & AUDIT → Purchase & Sell Summary. Accessible to Senior Cashier, Society Manager & System Admin.', 'green'),
          ...screenshotFigure('12_purchase_sell_summary', 13, 'Purchase & Sell Summary Showing Sub-Tabs, Filter Bar, Profit Table & Export Buttons', [
            ['Arrow 1', '3 Sub-Tabs + Search, Category, View, Date & Sort Filters — switch between Product Profit Summary, Separate Purchase Transactions, and GST Credit/Refund Statement.'],
            ['Arrow 2', 'Product Purchase vs. Sell Table — compares Purchased Stock, Purchase Cost (Incl/Excl GST), GST Paid vs Received, Sales Revenue, Profit Till Now & UTILIZE button.'],
            ['Arrow 3', 'DOWNLOAD EXCEL & PRINT SUMMARY Buttons — sits inside the dark Grand Totals footer for 1-click Excel export or print-ready audit sheet.'],
          ]),
          heading2('12.1 Every Button & Sub-Tab Inside Purchase & Sell Summary'),
          dataTable(
            ['Button / Tab Inside Purchase & Sell Summary', 'What View Opens / What Happens When Clicked'],
            [
              ['Sub-Tab 1: Product Purchase & Profit Summary', 'Shows product-by-product comparison of total purchased quantity/value, GST Paid (Input ITC), GST Received (Output Tax), Sales Revenue, and Net Profit Till Now.'],
              ['Sub-Tab 2: Separate Purchase Transactions (N)', 'Switches to the full bill-by-bill Purchase Register showing Purchase Date, Supplier Name, Bill/Chalan No., Payment Mode (Bank/Cash/Credit/Advance), Commission/Rebate, and Export CSV button.'],
              ['Sub-Tab 3: GST Credit / Refund Statement', 'Displays product-wise Input GST Paid vs Output GST Collected and highlights refundable/net GST credit balance.'],
              ['Filter Bar (Search, Category, View Mode, Date Preset/Custom, Sort)', 'Filters all table rows and updates the dark Grand Totals bar at the bottom dynamically.'],
              ['Row Action Button: UTILIZE (Green Button)', 'Opens the Stock Utilization / Internal Consumption Modal to record non-sale stock usage (e.g., damaged bags, society demonstration plots, or internal transfer) while maintaining exact stock & audit records.'],
              ['DOWNLOAD EXCEL Button', 'Downloads the active Purchase & Sell Summary table as a clean spreadsheet (.csv/.xls compatible) with totals.'],
              ['PRINT SUMMARY Button', 'Opens a formatted landscape print preview of the Purchase & Sell Summary with Society header and grand totals.'],
            ],
            [35, 65]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 13: ACCOUNTS & BALANCE SHEET
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('13. Accounts & Balance Sheet — 4 Voucher Modals & All 9 Final Accounts Tabs', 'sec_13'),
          calloutBox('Menu Path & Access', 'Right Control Menu → ACCOUNTS, TAX & AUDIT → Accounts & Balance Sheet. Built strictly to Indian Accounting Standards (GAAP) with guaranteed ₹0.00 Balance Sheet variance.', 'green'),
          ...screenshotFigure('13_accounts_balance_sheet', 14, 'Indian Standard Final Accounts Showing Voucher Toolbar, All 9 Statement Tabs & Zero-Variance Footing', [
            ['Arrow 1', 'Action Toolbar — + Record Expense, + Record Other Income, Pay Supplier (Credit Payback), Contra / Member Receipt, Sync Live Data, Export CSV, Print & Print All.'],
            ['Arrow 2', '9 Indian Accounting Statement Tabs — All Final Accounts + Trading A/c, P&L A/c, Cash & Bank Book, Balance Sheet, Trial Balance, Vouchers, Suppliers & Members, Returns & Fixed Assets.'],
            ['Arrow 3', 'Balance Sheet Footing KPI Card — live proof of double-entry equilibrium: "✓ Assets = Liabilities + Capital (Exact)" (₹0.00 variance).'],
          ]),
          heading2('13.1 Top Voucher & Print Buttons (What Popup / Action Opens When Clicked)'),
          dataTable(
            ['Top Button Inside Accounts & Balance Sheet', 'What Popup / Action Opens When Clicked'],
            [
              ['+ Record Expense (Salary / Rent) [Red]', 'Opens the Expense Voucher Modal: choose category (Staff Salary, Godown Rent, Electricity, Freight, Tea/Misc), Payment Mode (Cash or Bank/UPI), amount, date & narration. Posts directly to P&L Debit + Cash/Bank Credit.'],
              ['+ Record Other Income [Green]', 'Opens the Other Income Voucher Modal: log society misc income, subsidy, interest, or rebates (Cash or Bank/UPI). Posts to P&L Credit + Cash/Bank Debit.'],
              ['Pay Supplier (Credit Payback) [Amber]', 'Opens the Supplier Payment Voucher Modal: choose supplier with Sundry Creditor dues, payment mode (Cash or Bank/UPI), and amount. Reduces Sundry Creditors & Cash/Bank simultaneously.'],
              ['Contra / Member Receipt [Blue]', 'Opens the Contra & Member Receipt Modal: record Cash-to-Bank Deposits, Bank-to-Cash Withdrawals (Contra entries), or Farmer Member Udhaar Credit Receipts.'],
              ['Sync Live Data / Export CSV / Print / Print All', 'Sync refreshes all accounting tables; Export CSV downloads financial figures; Print prints the currently open tab; Print All generates a complete multi-page Indian Final Accounts audit bundle (Trading + P&L + Cash Book + Balance Sheet + Trial Balance).'],
              ['Day Wise vs Date Range Wise + Opening Cash/Bank + Reset', 'Toggles statements between a single Business Date (with Today / Yesterday shortcuts) or a custom Date Range (e.g., full Financial Year), and lets you configure Opening Cash & Opening Bank balances.'],
            ],
            [35, 65]
          ),
          heading2('13.2 All 9 Indian Accounting Statement Tabs (What View Opens on Each Tab)'),
          dataTable(
            ['Statement Tab', 'Exact Accounting View Displayed Inside That Tab'],
            [
              ['All Final Accounts', 'Combined master audit view rendering Trading A/c, Profit & Loss A/c, Cash & Bank Book, Balance Sheet, and Trial Balance sequentially on one page.'],
              ['1. Trading Account', 'Standard T-Format Indian Trading A/c: Opening Stock + Net Purchases + Direct Expenses (Dr) vs Net Sales Excl. GST + Closing Stock (Cr) → Gross Profit / Gross Loss.'],
              ['2. Profit & Loss A/c', 'Indirect Expenses (Salaries, Rent, Misc Vouchers, Fixed Asset Depreciation) vs Gross Profit + Other Income & Company Commissions → Net Profit / Net Loss transferred to Balance Sheet.'],
              ['3. Cash & Bank Book', 'Double-Column Indian Cash & Bank Book showing every Receipt (Dr) and Payment (Cr) in side-by-side Cash and Bank/UPI columns with Opening & Closing Cash/Bank balances.'],
              ['4. Balance Sheet', 'Horizontal Indian Balance Sheet: Capital & Liabilities (Share Capital, Reserves, Net Profit, Sundry Creditors, Output GST Payable) = Assets (Net Fixed Assets, Closing Stock, Cash in Hand, Bank Balance, Supplier Advances, Member Receivables, Input GST ITC) with exact ₹0.00 Variance check.'],
              ['5. Trial Balance', 'Complete Debit vs Credit Trial Balance across every active ledger head verifying Total Debits = Total Credits.'],
              ['6. Ledger Vouchers (N)', 'Chronological register of all manually entered Expense, Income, Contra, Supplier Payment, and Member Receipt vouchers with filter & delete controls.'],
              ['7. Suppliers & Members (N)', 'Consolidated Sundry Creditors (Suppliers Payable & Advance) and Sundry Debtors (Member Credit/Udhaar) party schedules.'],
              ['8. Credit/Debit Returns (N)', 'Sales Return (Credit Notes) and Purchase Return (Debit Notes) entry form and audit register.'],
              ['9. Fixed Assets & Depr. (N)', 'Embedded WDV Depreciation schedule linked live to the Fixed Asset Register (Chapter 14).'],
            ],
            [28, 72]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 14: FIXED ASSET REGISTER
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('14. Fixed Asset Register — WDV Form, Live Preview & Asset Schedule', 'sec_14'),
          calloutBox('Menu Path & Access', 'Right Control Menu → ACCOUNTS, TAX & AUDIT → Fixed Asset Register. Directly feeds Period Depreciation into P&L A/c and Net Block into Balance Sheet.', 'green'),
          ...screenshotFigure('14_fixed_asset_register', 15, 'Fixed Asset & Statutory WDV Depreciation Register with KPI Cards & Live Calculation Form', [
            ['Arrow 1', 'Top Action Buttons — </> SQL Table schema modal, Sync from Cloud DB, Export CSV, and Print Asset Schedule.'],
            ['Arrow 2', '4 Asset Valuation KPI Cards — Registered Assets count, Gross Block (Cost), Period Depreciation, and Closing Net Block (flows straight to Balance Sheet).'],
            ['Arrow 3', 'Add / Edit Fixed Asset Entry Form — auto-suggested Asset Code (FA-2026-000X), Category with statutory default WDV % rate, Funding Source, live WDV preview bar, Clear Form & Save button.'],
          ]),
          heading2('14.1 Every Button Inside Fixed Asset Register (What Opens When You Click)'),
          dataTable(
            ['Button / Control Inside Fixed Asset Register', 'What View Opens / What Happens When Clicked'],
            [
              ['</> SQL Table Button', 'Opens a reference modal showing the database table definition for public.fixed_assets with a 1-click Copy button.'],
              ['Sync / CSV / Print Buttons (Top Right)', 'Sync refreshes assets from Cloud DB; CSV exports the full statutory fixed asset & depreciation schedule; Print produces a formal printable Fixed Asset Schedule.'],
              ['Asset Category Dropdown & Quick Rate Pills (5% / 10% / 15% / 40%)', 'Selecting a category (Equipment 15%, Computer/POS 40%, Furniture 10%, Building 5%, Electrical 15%, Vehicle 15%) automatically sets the Income Tax Act WDV depreciation % rate.'],
              ['Payment / Funding Source Selector', 'Choose Opening Balance / Society Capital (does not reduce today’s cash), Bank/UPI Purchase, or Cash Purchase — automatically keeping the Balance Sheet in exact ₹0.00 balance!'],
              ['Clear Form & + Save Asset to Database', 'Clear Form resets all inputs; Save writes the asset directly to the Cloud Database and refreshes KPI cards & Balance Sheet immediately.'],
              ['Schedule Filter Bar (Search, Category, Funding Mode) & Row Edit / Delete', 'Filters the Statutory Fixed Assets Schedule table below; clicking Edit loads that asset back into the form for updates; Delete opens a confirmation dialog before removing the record.'],
            ],
            [35, 65]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 15: GST ANALYSIS & PMT-06 CHALLAN
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('15. GST Analysis — PMT-06 Challan, GSTR-3B & GSTR-1 Table 12 HSN', 'sec_15'),
          calloutBox('Menu Path & Access', 'Right Control Menu → ACCOUNTS, TAX & AUDIT → GST Analysis. Prepares ready-to-file GSTR-3B and GSTR-1 HSN statements for Society GSTIN 19AAAAD9763A1ZS.', 'green'),
          ...screenshotFigure('15_gst_analysis', 16, 'GST Compliance Hub Showing PMT-06 Challan Button, 4 KPI Cards & GSTR-1 HSN Tabs', [
            ['Arrow 1', 'Record Govt GST Payment Button — opens the PMT-06 Challan Entry Modal to log monthly GST paid to the Government portal.'],
            ['Arrow 2', '4 Live GST KPI Cards — Output GST Collected (Sales), Input GST Credit / ITC (Purchases), Net GST Payable / Credit, and Govt GST Paid (Challans).'],
            ['Arrow 3', 'GST Filing Report Tabs — switch between GSTR-3B Summary, GSTR-1 Table 12 HSN Summary, B2B Invoices, B2C Summary, Purchase ITC Register & Govt Challan Ledger.'],
          ]),
          heading2('15.1 Every Button & Tab Inside GST Analysis (What Opens When You Click)'),
          dataTable(
            ['Button / Tab Inside GST Analysis Window', 'What View Opens / What Happens When Clicked'],
            [
              ['Record Govt GST Payment (PMT-06) Button', 'Opens the Govt GST Challan Modal: enter Tax Period (Month/Year), Challan / CPIN No., Payment Date, CGST Paid, SGST Paid, Interest/Late Fee, and Payment Mode (Bank/Cash). Saves to Cloud DB and updates Net Payable & Cash/Bank Book.'],
              ['Period / Date Range Selector & Refresh / Export / Print', 'Filters all GST calculations by Month, Quarter, Financial Year, or custom Date Range; Export CSV downloads filing-ready sheets; Print generates an auditor-ready GST statement.'],
              ['Tab: GSTR-3B Summary', 'Shows Outward Taxable Supplies (Table 3.1), Eligible Input Tax Credit (Table 4), and Net CGST/SGST Liability payable in cash vs ITC set-off.'],
              ['Tab: GSTR-1 HSN (Table 12)', 'Groups every item sold by 8-digit HSN/SAC code showing Total Quantity, UQC, Taxable Value, Rate %, CGST, SGST, and Total Tax — ready to upload directly into GSTR-1 Table 12!'],
              ['Tab: B2B & B2C Breakdown', 'Separates sales to GST-registered buyers (B2B) from retail walk-in farmer sales (B2C) by tax slab (0%, 5%, 12%, 18%, 28%).'],
              ['Tab: Purchase ITC Register & Govt Challan Ledger', 'Lists all Supplier Purchase bills contributing Input Tax Credit (with supplier GSTIN & Bill No.) and all recorded PMT-06 Government Challan receipts.'],
            ],
            [35, 65]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 16: ADMIN CENTER & SECURITY POLICIES
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('16. Admin Center — 4-Mode Freeze & All 4 Admin Tabs (Staff, Policies, Audit, DB)', 'sec_16'),
          calloutBox('Menu Path & Access', 'Right Control Menu → SYSTEM & SECURITY → Admin Center. Strictly restricted to System Admin accounts.', 'amber'),
          ...screenshotFigure('16_admin_center', 17, 'Admin Control Center Showing 4-Mode Transaction Freeze Bar & 4 Management Tabs', [
            ['Arrow 1', '4-Mode Transaction Freeze Bar — instantly switches all counters across the cooperative between Stop Transaction, Only Cash, Only UPI, and Both (Normal).'],
            ['Arrow 2', '4 Admin Management Tabs — Cashier Staff Management, Store & Billing Policies, Security & Audit Logs, and Database Tables viewer.'],
            ['Arrow 3', 'Cloud Backup & Restore Link (Right Sidebar) — launches the full Backup & Disaster Recovery modal (Chapter 17).'],
          ]),
          heading2('16.1 Every Button & Tab Inside Admin Center (What Opens When You Click)'),
          dataTable(
            ['Button / Tab Inside Admin Center', 'What View Opens / What Happens When Clicked'],
            [
              ['Freeze Mode: Stop Transaction (Red)', 'Immediately pauses ALL POS sales, purchases, and stock adjustments across every counter (ideal during physical stock audit or year-end closing). Displays a red alert banner across the top bar.'],
              ['Freeze Mode: Only Cash / Only UPI', 'Restricts checkout to Cash-only (e.g., if bank UPI server is down) or UPI-only (e.g., during cash box handover), automatically hiding the disabled payment button at POS.'],
              ['Freeze Mode: Both (Normal Green)', 'Restores full Cash, UPI, Split, and Purchase operations across all counters.'],
              ['Tab 1: Cashier Staff Management', 'Lists all staff accounts with buttons to: "+ Add New Staff / Cashier" (opens creation modal with Name, Login ID, Staff Code, Role, Counter & Password), "Reset Password" (opens quick Admin reset modal), "Activate / Deactivate" toggle, and "Delete Staff".'],
              ['Tab 2: Store & Billing Policies', 'Configures Society UPI ID, Member Discount %, Strict 12-Digit UPI UTR enforcement toggle, Allow Credit Sales toggle, Opening Cash/Bank balances, Share Capital & Reserve Fund — with "Save Policies" button.'],
              ['Tab 3: Security & Audit Logs', 'Displays a tamper-evident chronological audit trail of logins, sales, stock edits, price changes, password resets, Z-Report closings, and transaction freeze toggles with search & CSV export.'],
              ['Tab 4: Database Tables', 'Opens the live Read-Only Database Table Viewer where System Admin can inspect raw rows across every Cloud Database table (products, sales_ledger, purchases, parties, vouchers, fixed_assets, drawer_closings, cashiers, audit_logs).'],
            ],
            [34, 66]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 17: CLOUD BACKUP & RESTORE MODAL
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('17. Cloud Backup & Restore Modal — JSON/SQL Dumps & Auto-Snapshots', 'sec_17'),
          calloutBox('Menu Path & Access', 'Right Control Menu → SYSTEM & SECURITY → Cloud Backup & Restore. System Admin only.', 'green'),
          ...screenshotFigure('17_cloud_backup', 18, 'Database Backup & Cloud Storage Modal Showing Live Row Counts, Export Buttons & Auto-Snapshots', [
            ['Arrow 1', 'Download JSON Backup & Download SQL Dump — exports 100% of all society tables to your local computer/pen-drive in either JSON or PostgreSQL SQL format.'],
            ['Arrow 2', 'Save Server Snapshot — creates an immediate timestamped restore point stored safely on the server.'],
            ['Arrow 3', 'Choose Backup File (.json) — lets you upload any previously downloaded .json backup file to preview row counts and restore the entire Cloud Database.'],
            ['Arrow 4', 'Saved Server Snapshots List — shows daily auto-snapshots with per-row Download, Restore, and Delete buttons.'],
          ]),
          heading2('17.1 Every Button Inside Cloud Backup & Restore (What Opens When You Click)'),
          dataTable(
            ['Button Inside Cloud Backup & Restore Modal', 'What View Opens / What Happens When Clicked'],
            [
              ['Sync Now Button (Top Status Banner)', 'Tests the live PostgreSQL Cloud Database connection and refreshes all 6 live record count tiles (Products, Sales Rows, Purchases, Vouchers, Parties, Staff/Logs).'],
              ['Download JSON Backup Button (Green)', 'Generates and downloads Deganga_CADPFSCS_DB_Backup_YYYY-MM-DD.json containing every table in the society database.'],
              ['Download SQL Dump Button (Blue)', 'Generates and downloads a complete PostgreSQL .sql restore script for archival storage or external SQL tools.'],
              ['Save Server Snapshot Button', 'Immediately saves a named recovery snapshot onto the server and adds it to the "Saved Server Snapshots" list below.'],
              ['Choose Backup File Button (Amber)', 'Opens your computer’s file picker to select a .json backup file, shows a Confirmation Box displaying exact record counts inside that file, and restores all tables to Cloud DB upon confirmation.'],
              ['Snapshot Row: Download / Restore / Delete', 'Download saves that server snapshot locally; Restore opens an inline confirmation banner to roll back the Cloud Database to that exact point in time; Delete (Trash) removes old snapshots to free space.'],
              ['Close Button (Bottom / Top X)', 'Closes the Cloud Backup modal and returns to your active screen.'],
            ],
            [34, 66]
          ),
          backToIndexLink(),

          // =========================================================================
          // CHAPTER 18: DAILY CHECKLIST & TROUBLESHOOTING
          // =========================================================================
          new Paragraph({ children: [new PageBreak()] }),
          heading1('18. Daily Operational Checklist & Quick Troubleshooting Guide', 'sec_18'),
          heading2('18.1 Recommended Daily Cooperative Store Routine'),
          bullet('Verify the green "Cloud Storage Active" dot at the top-left of the Top Bar before starting morning billing.', 'Opening Shift: '),
          bullet('Check the amber badge next to Product & Stock Catalog for low-stock items and review the Exp ≤30d filter weekly.', 'Stock & Expiry Check: '),
          bullet('Enter all incoming wholesale bills using "+ Add New Product" or "Fill / Add Existing Stock". Use the 1-click "NA" button for non-applicable fields and select the exact Settlement Mode (Bank/Cash/Credit/Advance).', 'Purchase Discipline: '),
          bullet('Record any counter tea, freight, salary, or bank deposit immediately inside Accounts & Balance Sheet → + Record Expense or Contra so Cash Drawer Outflows stay 100% accurate.', 'Voucher Discipline: '),
          bullet('At closing time, open Cash Drawer (Z-Report), enter your Opening Float (if any) and actual physical notes/coins from ₹0, verify "Expected vs Counted Cash" against "Cash Should Be Available in Drawer", click Save Daily Z-Report, and click Print Z-Report.', 'Day-End Closing: '),
          bullet('Download a local JSON backup weekly via Cloud Backup & Restore → Download JSON Backup onto a society USB drive or secretary PC.', 'Weekly Backup: '),

          heading2('18.2 Quick Troubleshooting Reference'),
          dataTable(
            ['Issue / Question', 'Cause & Instant Solution'],
            [
              ['"Restricted Google Account Access — Not Authorized" appears at Sign-In', 'The Gmail chosen in Step 1 is not on the server allowlist (ALLOWED_LOGIN_EMAILS). Click "Try Another Google Account" and sign in with an authorized society email, or contact Admin/Support (7602496460) to add that email to ALLOWED_LOGIN_EMAILS in Vercel Environment Variables.'],
              ['"Continue with Google Above to Unlock" button stays locked / greyed out', 'Complete Step 1 by clicking "Continue with Google" first. If Google Sign-In opens in a new browser tab, finish picking your Gmail there and switch back — Step 2 unlocks automatically once verified.'],
              ['Save button is disabled in Add Product / Restock modal', 'Check the amber "Fill required (or NA)" banner right above the Save button. Either fill the listed field or click its "NA" button — Save unlocks immediately.'],
              ['Session logged out automatically', 'Built-in 30-minute inactivity security lock triggered when the bottom-right countdown reached 00:00. Sign back in normally — all saved data is safe in the Cloud Database.'],
              ['Cash Drawer shows ₹0 in all denomination boxes', 'By design, Opening Float and Note/Coin boxes always start at ₹0 until the cashier types physical cash counts.'],
              ['How do I view yesterday’s or last week’s Z-Report?', 'Open Cash Drawer (Z-Report) → scroll to "Archived Daily Z-Report Closings" → filter by date → click View (to see breakdown + saved notes/coins) or Load (to reopen and print).'],
              ['POS Cash or UPI button is disabled / red banner shown', 'System Admin activated a Transaction Freeze mode. Admin can open Admin Center → click "Both" to restore normal billing immediately.'],
              ['Numbers look different on two counter computers', 'Click the blue "Refresh" button on the Top Action Bar to pull the latest real-time figures from the PostgreSQL Cloud Database.'],
            ],
            [36, 64]
          ),
          backToIndexLink(),
        ],
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}
