import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import enMessages from '../../../../../messages/en.json';
import viMessages from '../../../../../messages/vi.json';
import type {
  FeePlanDTO,
  ParentChildTuitionBundleDTO,
  TuitionChargeDetailDTO,
  TuitionChargeSummaryDTO,
  TutorBankAccountDTO,
  TutorFinanceAnalyticsBundleDTO,
} from '@/modules/tuition/contracts/tuition-contract';
import type { ParentLinkedChildSummaryDTO } from '@/modules/parents/contracts/parent-contract';

vi.mock('server-only', () => ({}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => '/vi/tutor/tuition',
}));

vi.mock('@/modules/tuition/actions', () => ({
  upsertFeePlanAction: vi.fn(),
  createManualChargeAction: vi.fn(),
  generateCompletedLessonChargesAction: vi.fn(),
  adjustTuitionChargeAction: vi.fn(),
  recordTutorPaymentAction: vi.fn(),
  reverseTuitionPaymentAction: vi.fn(),
  submitParentPaymentProofAction: vi.fn(),
  confirmParentPaymentAction: vi.fn(),
  upsertTutorBankAccountAction: vi.fn(),
  deleteTutorBankAccountAction: vi.fn(),
  createTuitionInquiryAction: vi.fn(),
  resolveTuitionInquiryAction: vi.fn(),
}));

import { formatTuitionMoney } from './_components/tuition-utils';
import { TutorTuitionClient } from './tutor-tuition-client';
import { TutorChargeDetailClient } from './charges/[chargeId]/tutor-charge-detail-client';
import { ReceiptPrintClient } from './receipts/[paymentId]/receipt-print-client';
import { ParentTuitionClient } from '../../parent/tuition/parent-tuition-client';
import { ParentSidebar } from '@/components/parent/parent-sidebar';

function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}

const SAMPLE_PLANS: FeePlanDTO[] = [
  {
    id: 'fp_01',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    enrollmentId: null,
    studentProfileId: null,
    studentName: null,
    scope: 'CLASS',
    billingModel: 'PER_SESSION',
    currencyCode: 'VND',
    currencyExponent: 0,
    unitRateMinor: 250000,
    packageSessionsCount: null,
    discountPercent: 10,
    discountFixedMinor: 0,
    absencePolicy: 'WAIVE_EXCUSED_AND_MAKEUP',
    defaultDueDayOfMonth: 5,
    notes: null,
    isActive: true,
    history: [],
    updatedAt: '2026-12-01T00:00:00.000Z',
  },
];

const SAMPLE_CHARGES: TuitionChargeSummaryDTO[] = [
  {
    id: 'chg_01',
    chargeCode: 'CHG-202612-001',
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    enrollmentId: 'enr_01',
    studentProfileId: 'stu_01',
    studentName: 'Bé Minh Anh',
    billingMonth: '2026-12',
    title: 'Học phí tháng 12/2026',
    source: 'AUTO_COMPLETED_LESSONS',
    currencyCode: 'VND',
    currencyExponent: 0,
    amountDueMinor: 1800000,
    confirmedPaidMinor: 900000,
    pendingConfirmationMinor: 900000,
    outstandingBalanceMinor: 900000,
    dueDate: '2026-12-10',
    status: 'PARTIALLY_PAID',
    openInquiryCount: 1,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
];

const SAMPLE_BANKS: TutorBankAccountDTO[] = [
  {
    id: 'bnk_01',
    bankBin: '970436',
    bankShortName: 'Vietcombank',
    accountNumber: '0123456789',
    accountHolderName: 'NGUYEN MINH CO',
    isDefault: true,
    createdAt: '2026-12-01T00:00:00.000Z',
  },
];

const SAMPLE_ANALYTICS: TutorFinanceAnalyticsBundleDTO = {
  window: 'MONTH',
  currencyCode: 'VND',
  totalChargedMinor: 3600000,
  totalCollectedMinor: 1800000,
  totalOutstandingMinor: 1800000,
  totalOverdueMinor: 0,
  pendingConfirmationCount: 1,
  openInquiriesCount: 1,
  totalTaughtHours: 12,
  effectiveHourlyRevenueMinor: 150000,
  projectedNextMonthRevenueMinor: 4000000,
  growthSeries: [
    {
      periodLabel: '2026-11',
      chargedMinor: 2000000,
      collectedMinor: 2000000,
      outstandingMinor: 0,
    },
    {
      periodLabel: '2026-12',
      chargedMinor: 3600000,
      collectedMinor: 1800000,
      outstandingMinor: 1800000,
    },
  ],
  byClass: [
    {
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      currencyCode: 'VND',
      chargedMinor: 3600000,
      collectedMinor: 1800000,
      outstandingMinor: 1800000,
      overdueMinor: 0,
      taughtHours: 12,
      effectiveHourlyRateMinor: 150000,
    },
  ],
  byStudent: [
    {
      enrollmentId: 'enr_01',
      studentProfileId: 'stu_01',
      studentName: 'Bé Minh Anh',
      classId: 'cls_01',
      className: 'IELTS Intensive 6.5+',
      currencyCode: 'VND',
      totalChargedMinor: 1800000,
      totalCollectedMinor: 900000,
      outstandingBalanceMinor: 900000,
      overdueChargesCount: 0,
    },
  ],
};

const SAMPLE_CHARGE_DETAIL: TuitionChargeDetailDTO = {
  ...SAMPLE_CHARGES[0],
  description: '8 completed sessions minus 10% discount',
  breakdown: {
    billingModel: 'PER_SESSION',
    unitRateMinor: 250000,
    billableSessionsCount: 8,
    billableHours: 12,
    excusedWaivedCount: 1,
    makeupSessionsCount: 1,
    subtotalMinor: 2000000,
    discountPercent: 10,
    discountMinor: 200000,
    adjustmentMinor: 0,
    finalAmountMinor: 1800000,
    includedLessonIds: ['les_01'],
    notes: null,
  },
  adjustments: [],
  payments: [
    {
      id: 'pay_01',
      receiptNumber: 'RCP-202612-0001',
      chargeId: 'chg_01',
      kind: 'PAYMENT',
      reversesPaymentId: null,
      isReversed: false,
      method: 'CASH',
      confirmationStatus: 'CONFIRMED',
      currencyCode: 'VND',
      currencyExponent: 0,
      amountMinor: 900000,
      paidAt: '2026-12-02T10:00:00.000Z',
      referenceNote: 'Paid in class',
      proofAttachment: null,
      enteredByUserId: 'usr_tutor',
      enteredByRole: 'TUTOR',
      confirmedByUserId: 'usr_tutor',
      confirmedAt: '2026-12-02T10:00:00.000Z',
      rejectionReason: null,
      createdAt: '2026-12-02T10:00:00.000Z',
    },
    {
      id: 'pay_02',
      receiptNumber: 'RCP-202612-0002',
      chargeId: 'chg_01',
      kind: 'PAYMENT',
      reversesPaymentId: null,
      isReversed: false,
      method: 'BANK_TRANSFER',
      confirmationStatus: 'PENDING_CONFIRMATION',
      currencyCode: 'VND',
      currencyExponent: 0,
      amountMinor: 900000,
      paidAt: '2026-12-03T10:00:00.000Z',
      referenceNote: 'VCB transfer',
      proofAttachment: null,
      enteredByUserId: 'usr_parent',
      enteredByRole: 'PARENT',
      confirmedByUserId: null,
      confirmedAt: null,
      rejectionReason: null,
      createdAt: '2026-12-03T10:00:00.000Z',
    },
  ],
  inquiries: [
    {
      id: 'inq_01',
      chargeId: 'chg_01',
      enrollmentId: 'enr_01',
      studentName: 'Bé Minh Anh',
      className: 'IELTS Intensive 6.5+',
      parentUserId: 'usr_parent',
      parentName: 'Chị Lan',
      message: 'Xin hỏi buổi ngày 05/12 có tính phí không ạ?',
      status: 'OPEN',
      tutorResponse: null,
      resolvedAt: null,
      createdAt: '2026-12-03T09:00:00.000Z',
    },
  ],
  vietQr: {
    bankBin: '970436',
    bankShortName: 'Vietcombank',
    accountNumber: '0123456789',
    accountHolderName: 'NGUYEN MINH CO',
    amountMinor: 900000,
    transferContent: 'TYPUS CHG-202612-001',
    qrImageUrl:
      'https://img.vietqr.io/image/970436-0123456789-compact2.png?amount=900000',
  },
};

const SAMPLE_PARENT_CHILDREN: ParentLinkedChildSummaryDTO[] = [
  {
    parentLinkId: 'lnk_01',
    enrollmentId: 'enr_01',
    studentProfileId: 'stu_01',
    studentName: 'Bé Minh Anh',
    gradeLevel: 'Grade 8',
    hasStudentAccount: false,
    classId: 'cls_01',
    className: 'IELTS Intensive 6.5+',
    subjectCode: 'ENGLISH',
    tutorId: 'tut_01',
    tutorName: 'Cô Minh',
    tutorHeadline: null,
    relationshipLabel: 'Mẹ',
    attendanceRatePercent: 95,
    homeworkCompletionRatePercent: 90,
    averagePublishedScorePercent: 86,
    upcomingLessonsCount: 2,
    unreadReportsCount: 0,
  },
];

const SAMPLE_PARENT_BUNDLE: ParentChildTuitionBundleDTO = {
  parentLinkId: 'lnk_01',
  enrollmentId: 'enr_01',
  studentProfileId: 'stu_01',
  studentName: 'Bé Minh Anh',
  classId: 'cls_01',
  className: 'IELTS Intensive 6.5+',
  tutorName: 'Cô Minh',
  currencyCode: 'VND',
  totalChargedMinor: 1800000,
  totalPaidMinor: 900000,
  outstandingBalanceMinor: 900000,
  overdueChargesCount: 0,
  charges: [SAMPLE_CHARGE_DETAIL],
};

describe('Task 08 Tuition & Finance UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps 100% i18n parity for tuition namespace between vi.json and en.json', () => {
    const enKeys = collectKeys(enMessages.tuition as Record<string, unknown>);
    const viKeys = collectKeys(viMessages.tuition as Record<string, unknown>);
    expect(enKeys.sort()).toEqual(viKeys.sort());
  });

  it('formats VND (0 decimals) and USD (2 decimals from minor cents) accurately', () => {
    const vnd = formatTuitionMoney(250000, 'VND', 'en');
    expect(vnd).toContain('250,000');
    const usd = formatTuitionMoney(12550, 'USD', 'en');
    expect(usd).toContain('125.50');
  });

  it('renders TutorTuitionClient in EN & VI with billing sheet, export link, and analytics KPIs', () => {
    const enHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <TutorTuitionClient
          locale="en"
          initialCharges={SAMPLE_CHARGES}
          initialFeePlans={SAMPLE_PLANS}
          initialBankAccounts={SAMPLE_BANKS}
          initialAnalytics={SAMPLE_ANALYTICS}
          enrollments={[]}
          classes={[{ id: 'cls_01', name: 'IELTS Intensive 6.5+' }]}
        />
      </NextIntlClientProvider>,
    );

    expect(enHtml).toContain('Tuition, Billing &amp; Finance Analytics');
    expect(enHtml).toContain('Bé Minh Anh');
    expect(enHtml).toContain('Partially Paid');
    expect(enHtml).toContain('href="/api/v1/tuition/export"');

    const viHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="vi"
        timeZone="Asia/Ho_Chi_Minh"
        messages={viMessages}
      >
        <TutorTuitionClient
          locale="vi"
          initialCharges={SAMPLE_CHARGES}
          initialFeePlans={SAMPLE_PLANS}
          initialBankAccounts={SAMPLE_BANKS}
          initialAnalytics={SAMPLE_ANALYTICS}
          enrollments={[]}
          classes={[{ id: 'cls_01', name: 'IELTS Intensive 6.5+' }]}
        />
      </NextIntlClientProvider>,
    );

    expect(viHtml).toContain('Học phí, Thu chi &amp; Tăng trưởng doanh thu');
    expect(viHtml).toContain('Đóng một phần');
  });

  it('renders TutorChargeDetailClient and ReceiptPrintClient with breakdown, VietQR, proof confirm, and PDF receipt', () => {
    const detailHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <TutorChargeDetailClient
          locale="en"
          initialDetail={SAMPLE_CHARGE_DETAIL}
        />
      </NextIntlClientProvider>,
    );

    expect(detailHtml).toContain('CHG-202612-001');
    expect(detailHtml).toContain('Calculation Breakdown (08-028)');
    expect(detailHtml).toContain('Confirm Transfer');
    expect(detailHtml).toContain('Reverse Payment');
    expect(detailHtml).toContain('TYPUS CHG-202612-001');
    expect(detailHtml).toContain('Xin hỏi buổi ngày 05/12 có tính phí không ạ?');

    const receiptHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <ReceiptPrintClient
          locale="en"
          charge={SAMPLE_CHARGE_DETAIL}
          payment={SAMPLE_CHARGE_DETAIL.payments[0]}
        />
      </NextIntlClientProvider>,
    );
    expect(receiptHtml).toContain('OFFICIAL TUITION PAYMENT RECEIPT');
    expect(receiptHtml).toContain('RCP-202612-0001');
  });

  it('renders ParentTuitionClient and ParentSidebar tuition route cleanly', () => {
    const parentHtml = renderToStaticMarkup(
      <NextIntlClientProvider
        locale="en"
        timeZone="Asia/Ho_Chi_Minh"
        messages={enMessages}
      >
        <ParentTuitionClient
          locale="en"
          bundle={SAMPLE_PARENT_BUNDLE}
          allChildren={SAMPLE_PARENT_CHILDREN}
        />
      </NextIntlClientProvider>,
    );

    expect(parentHtml).toContain('Child Tuition, Invoices &amp; Receipts');
    expect(parentHtml).toContain('Pay via VietQR Bank Transfer');
    expect(parentHtml).toContain('Upload Bank Transfer Proof (08-025)');
    expect(parentHtml).toContain('RCP-202612-0001');
    expect(parentHtml).toContain('Request Charge Review / Fee Inquiry (08-033)');

    const sidebarHtml = renderToStaticMarkup(
      <ParentSidebar locale="en" basePath="/en/parent" />,
    );
    expect(sidebarHtml).toContain('href="/en/parent/tuition"');
  });
});
