import {
  Timestamp,
  doc,
  serverTimestamp,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import {
  SAAS_FLAT_PRICING_INR,
  type CurrencyCode,
  type GymClassCategory,
  type InquiryStatus,
  type LeadSource,
  type LeadStage,
  type MemberStatus,
  type SaasPaymentStatus,
  type SaasPlan,
  type SubscriptionStatus,
  type TenantFeatureFlags,
  type TenantStatus,
} from '../types/schema.js';
import {
  addDaysToIsoDate as addCalendarDays,
  formatLocalDateIso,
} from './gymOperations.js';

export interface DemoTenantSeed {
  id: string;
  name: string;
  slug: string;
  city: string;
  currency: CurrencyCode;
  saasPlan: SaasPlan;
  status: TenantStatus;
  subscriptionStatus: SubscriptionStatus;
  onboardingFeePaid: boolean;
  onboardingFeeInr: number;
  monthlyRateInr: number;
  customMonthlyRateInr: number | null;
  branchCountAllowed: number;
  trialOffsetDays: number;
  periodEndOffsetDays: number | null;
  gymUpiVpa: string;
  gymPayeeName: string;
  ownerUid: string;
  primaryColor: string;
  address: string;
  phone: string;
  stateCode: string;
  taxLabel: string;
  taxNumber: string | null;
  taxRate: number;
  whatsappTemplate: string;
  placeId: string;
  formattedAddress: string;
  lat: number;
  lng: number;
  geofenceRadiusMeters: number;
  geofenceAutoPrompt: boolean;
  checkOutPromptTemplate: string;
  operatingHours: string;
  noticeBoard: string;
  dailyCheckInLimit: number;
  classCancelCutoffMinutes: number;
  selfFreezeMaxDays: number;
  defaultPtSplitPct: number;
  hideTrainerPhone: boolean;
  cashfreeAutoPayEnabled: boolean;
  featureFlags: TenantFeatureFlags;
}

export interface DemoPlanSeed {
  id: string;
  tenantId: string;
  name: string;
  durationDays: number;
  price: number;
  currency: CurrencyCode;
  description: string;
  isActive: boolean;
}

export interface DemoMemberSeed {
  id: string;
  tenantId: string;
  uid: string | null;
  name: string;
  email: string;
  phone: string;
  planId: string;
  planName: string;
  status: MemberStatus;
  startOffsetDays: number;
  expiryOffsetDays: number;
  referralCode: string;
  leaderboardOptIn: boolean;
  locationConsentEnabled: boolean;
  waiverSigned: boolean;
  freezeUntilOffsetDays?: number;
  freezeDaysUsed?: number;
}

export interface DemoPaymentSeed {
  id: string;
  tenantId: string;
  memberId: string;
  memberName: string;
  planId: string;
  planName: string;
  amount: number;
  currency: CurrencyCode;
  method: 'UPI' | 'Cash' | 'Card';
  status: 'paid' | 'pending_verification';
  paidAtOffsetDays: number;
  invoiceNo: string;
  taxLabel: string;
  taxNumber: string | null;
  taxRate: number;
  gateway: string;
  gatewayPaymentId: string | null;
}

export interface DemoAttendanceSeed {
  id: string;
  tenantId: string;
  memberId: string;
  memberName: string;
  method: 'Geofence' | 'Manual';
  status: 'checked_in' | 'checked_out';
  minutesAgo: number;
  durationMinutes: number | null;
  distanceM: number;
  lat: number;
  lng: number;
  checkOutConfirmationStatus: 'pending' | 'confirmed' | null;
  checkInPromptMessage: string | null;
  checkOutPromptMessage: string | null;
}

export interface DemoLeadSeed {
  id: string;
  tenantId: string;
  name: string;
  phone: string;
  email: string;
  source: LeadSource;
  status: LeadStage;
  interestPlanId: string;
  interestPlanName: string;
  followUpOffsetDays: number;
  notes: string;
}

export interface DemoClassSeed {
  id: string;
  tenantId: string;
  title: string;
  category: GymClassCategory;
  instructorUid: string;
  instructorName: string;
  dayOffset: number;
  startTime: string;
  durationMin: number;
  capacity: number;
  bookedCount: number;
}

export interface DemoSaasPaymentSeed {
  id: string;
  orderId: string;
  tenantId: string;
  tenantName: string;
  ownerUid: string;
  ownerEmail: string;
  paymentType: 'onboarding_and_month_1' | 'monthly_renewal';
  amountInr: number;
  gateway: 'manual_upi' | 'cashfree';
  status: SaasPaymentStatus;
  utr: string | null;
  invoiceNo: string | null;
  rejectionReason: string | null;
}

export interface DemoInquirySeed {
  id: string;
  gymName: string;
  ownerName: string;
  city: string;
  phone: string;
  email: string;
  memberCountBand: string;
  notes: string;
  status: InquiryStatus;
}

export interface DemoSeedBundle {
  tenants: DemoTenantSeed[];
  plans: DemoPlanSeed[];
  members: DemoMemberSeed[];
  payments: DemoPaymentSeed[];
  attendance: DemoAttendanceSeed[];
  leads: DemoLeadSeed[];
  classes: DemoClassSeed[];
  saasPayments: DemoSaasPaymentSeed[];
  inquiries: DemoInquirySeed[];
}

export const DEMO_PRIMARY_TENANT_ID = 'ironforge-bengaluru';

export function buildDemoSeedBundle(
  superAdminUid: string,
  superAdminEmail = 'krishna0202thakur@gmail.com',
): DemoSeedBundle {
  const defaultFeatures: TenantFeatureFlags = {
    geofenceAttendance: true,
    aiCoach: true,
    erpFinance: true,
    posStore: true,
    biometricBridge: true,
    publicMicrosite: true,
    cashfreeAutoPay: true,
    multiBranch: true,
  };

  const tenants: DemoTenantSeed[] = [
    {
      id: DEMO_PRIMARY_TENANT_ID,
      name: 'IronForge Athletics',
      slug: 'ironforge-bengaluru',
      city: 'Bengaluru',
      currency: 'INR',
      saasPlan: 'pro',
      status: 'active',
      subscriptionStatus: 'active',
      onboardingFeePaid: true,
      onboardingFeeInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr,
      monthlyRateInr: SAAS_FLAT_PRICING_INR.monthlyFeeInr,
      customMonthlyRateInr: null,
      branchCountAllowed: 3,
      trialOffsetDays: -16,
      periodEndOffsetDays: 26,
      gymUpiVpa: 'ironforge.blr@icici',
      gymPayeeName: 'IronForge Athletics LLP',
      ownerUid: superAdminUid,
      primaryColor: '#82cb15',
      address: '27th Main Rd, HSR Layout Sector 1, Bengaluru 560102',
      phone: '+91 98450 11223',
      stateCode: '29-KA',
      taxLabel: 'GST',
      taxNumber: '29AABFI4829K1Z4',
      taxRate: 18,
      whatsappTemplate:
        'Hi {name}, your {plan} plan at {gym} expires on {expiry}. Renew via UPI at the desk or member portal to keep your streak alive!',
      placeId: 'ChIJdemoIronForgeBLR01',
      formattedAddress: '27th Main Rd, HSR Layout Sector 1, Bengaluru, Karnataka 560102',
      lat: 12.9121,
      lng: 77.6446,
      geofenceRadiusMeters: 150,
      geofenceAutoPrompt: true,
      checkOutPromptTemplate:
        'Hey {name}, looks like you stepped outside {gym}. Tap Confirm Check-Out to log your session duration!',
      operatingHours: 'Mon–Sat: 5:30 AM – 10:30 PM | Sun: 7:00 AM – 2:00 PM',
      noticeBoard:
        'Deadlift Saturday Clinic this weekend at 8:00 AM — reserve your spot in the Classes tab!',
      dailyCheckInLimit: 4,
      classCancelCutoffMinutes: 60,
      selfFreezeMaxDays: 30,
      defaultPtSplitPct: 60,
      hideTrainerPhone: false,
      cashfreeAutoPayEnabled: true,
      featureFlags: defaultFeatures,
    },
    {
      id: 'kinetic-mumbai',
      name: 'Kinetic Performance Club',
      slug: 'kinetic-mumbai',
      city: 'Mumbai',
      currency: 'INR',
      saasPlan: 'all_in_one',
      status: 'active',
      subscriptionStatus: 'trialing',
      onboardingFeePaid: false,
      onboardingFeeInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr,
      monthlyRateInr: SAAS_FLAT_PRICING_INR.monthlyFeeInr,
      customMonthlyRateInr: null,
      branchCountAllowed: 1,
      trialOffsetDays: 11,
      periodEndOffsetDays: null,
      gymUpiVpa: 'kinetic.bandra@hdfcbank',
      gymPayeeName: 'Kinetic Performance Studio',
      ownerUid: 'demo_owner_kinetic',
      primaryColor: '#0ea5e9',
      address: '16th Rd, Bandra West, Mumbai 400050',
      phone: '+91 98201 44556',
      stateCode: '27-MH',
      taxLabel: 'GST',
      taxNumber: '27AABCK8810M1Z9',
      taxRate: 18,
      whatsappTemplate:
        'Hey {name}, reminder from {gym}: your {plan} expires on {expiry}. Reply YES for instant renewal link!',
      placeId: 'ChIJdemoKineticBOM02',
      formattedAddress: '16th Rd, Pali Hill, Bandra West, Mumbai, Maharashtra 400050',
      lat: 19.0644,
      lng: 72.8321,
      geofenceRadiusMeters: 120,
      geofenceAutoPrompt: true,
      checkOutPromptTemplate:
        'Left {gym}, {name}? Confirm your check-out to save your workout duration.',
      operatingHours: 'Mon–Sun: 6:00 AM – 10:00 PM',
      noticeBoard: 'InBody 770 body composition scans open every Wednesday evening.',
      dailyCheckInLimit: 3,
      classCancelCutoffMinutes: 90,
      selfFreezeMaxDays: 21,
      defaultPtSplitPct: 55,
      hideTrainerPhone: false,
      cashfreeAutoPayEnabled: false,
      featureFlags: { ...defaultFeatures, multiBranch: false },
    },
    {
      id: 'apex-pune',
      name: 'Apex Barbell & Conditioning',
      slug: 'apex-pune',
      city: 'Pune',
      currency: 'INR',
      saasPlan: 'starter',
      status: 'suspended',
      subscriptionStatus: 'expired',
      onboardingFeePaid: false,
      onboardingFeeInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr,
      monthlyRateInr: SAAS_FLAT_PRICING_INR.monthlyFeeInr,
      customMonthlyRateInr: 1499,
      branchCountAllowed: 1,
      trialOffsetDays: -3,
      periodEndOffsetDays: null,
      gymUpiVpa: 'apex.kp@ybl',
      gymPayeeName: 'Apex Barbell Pune',
      ownerUid: 'demo_owner_apex',
      primaryColor: '#f59e0b',
      address: 'Lane 7, Koregaon Park, Pune 411001',
      phone: '+91 97654 22334',
      stateCode: '27-MH',
      taxLabel: 'GST',
      taxNumber: null,
      taxRate: 0,
      whatsappTemplate:
        'Hi {name}, your {plan} plan at {gym} expires on {expiry}. Visit reception to renew.',
      placeId: 'ChIJdemoApexPNQ03',
      formattedAddress: 'Lane 7, Koregaon Park, Pune, Maharashtra 411001',
      lat: 18.5362,
      lng: 73.894,
      geofenceRadiusMeters: 150,
      geofenceAutoPrompt: true,
      checkOutPromptTemplate: 'Looks like you stepped out of {gym}. Tap to confirm check-out.',
      operatingHours: 'Mon–Sat: 6:00 AM – 9:30 PM',
      noticeBoard: 'Subscription paused — renew Fixia GMS SaaS plan to unlock floor check-ins.',
      dailyCheckInLimit: 3,
      classCancelCutoffMinutes: 60,
      selfFreezeMaxDays: 14,
      defaultPtSplitPct: 50,
      hideTrainerPhone: true,
      cashfreeAutoPayEnabled: false,
      featureFlags: { ...defaultFeatures, erpFinance: false, posStore: false, multiBranch: false },
    },
  ];

  const plans: DemoPlanSeed[] = [
    {
      id: 'plan_if_monthly',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      name: 'Monthly Pro',
      durationDays: 30,
      price: 2499,
      currency: 'INR',
      description: 'Full strength floor, turf zone, and GPS geofence access.',
      isActive: true,
    },
    {
      id: 'plan_if_quarterly',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      name: 'Quarterly Transformation',
      durationDays: 90,
      price: 6499,
      currency: 'INR',
      description: '90-day floor + group classes + monthly coach check-in.',
      isActive: true,
    },
    {
      id: 'plan_if_annual',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      name: 'Annual Strength Pass',
      durationDays: 365,
      price: 19999,
      currency: 'INR',
      description: 'All-access 12 months with 30 freeze days and priority class booking.',
      isActive: true,
    },
    {
      id: 'plan_if_student',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      name: 'Student Off-Peak',
      durationDays: 30,
      price: 1699,
      currency: 'INR',
      description: 'Access from 10:00 AM to 4:00 PM Monday to Saturday.',
      isActive: true,
    },
    {
      id: 'plan_km_monthly',
      tenantId: 'kinetic-mumbai',
      name: 'Kinetic All-Access',
      durationDays: 30,
      price: 3499,
      currency: 'INR',
      description: 'Bandra studio strength + HIIT metabolic classes.',
      isActive: true,
    },
    {
      id: 'plan_km_quarterly',
      tenantId: 'kinetic-mumbai',
      name: 'Kinetic Quarter Club',
      durationDays: 90,
      price: 9299,
      currency: 'INR',
      description: '90-day unlimited studio pass with 2 InBody scans.',
      isActive: true,
    },
    {
      id: 'plan_ap_monthly',
      tenantId: 'apex-pune',
      name: 'Barbell Basic Monthly',
      durationDays: 30,
      price: 1999,
      currency: 'INR',
      description: 'Powerlifting platforms & Olympic lifting floor.',
      isActive: true,
    },
  ];

  const members: DemoMemberSeed[] = [
    {
      id: 'mem_if_demo_krishna',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      uid: superAdminUid,
      name: 'Krishna Thakur',
      email: superAdminEmail,
      phone: '9876501234',
      planId: 'plan_if_quarterly',
      planName: 'Quarterly Transformation',
      status: 'active',
      startOffsetDays: -32,
      expiryOffsetDays: 58,
      referralCode: 'IRON-KRISH1',
      leaderboardOptIn: true,
      locationConsentEnabled: true,
      waiverSigned: true,
    },
    {
      id: 'mem_if_ananya',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      uid: null,
      name: 'Ananya Deshmukh',
      email: 'ananya.d@example.com',
      phone: '9880112233',
      planId: 'plan_if_annual',
      planName: 'Annual Strength Pass',
      status: 'active',
      startOffsetDays: -90,
      expiryOffsetDays: 275,
      referralCode: 'IRON-ANAN2',
      leaderboardOptIn: true,
      locationConsentEnabled: true,
      waiverSigned: true,
    },
    {
      id: 'mem_if_rohan',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      uid: null,
      name: 'Rohan Malhotra',
      email: 'rohan.m@example.com',
      phone: '9845099887',
      planId: 'plan_if_monthly',
      planName: 'Monthly Pro',
      status: 'expiring',
      startOffsetDays: -27,
      expiryOffsetDays: 3,
      referralCode: 'IRON-ROHA3',
      leaderboardOptIn: true,
      locationConsentEnabled: true,
      waiverSigned: true,
    },
    {
      id: 'mem_if_meera',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      uid: null,
      name: 'Meera Nair',
      email: 'meera.nair@example.com',
      phone: '9900223344',
      planId: 'plan_if_quarterly',
      planName: 'Quarterly Transformation',
      status: 'expired',
      startOffsetDays: -93,
      expiryOffsetDays: -3,
      referralCode: 'IRON-MEER4',
      leaderboardOptIn: false,
      locationConsentEnabled: true,
      waiverSigned: true,
    },
    {
      id: 'mem_if_kabir',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      uid: null,
      name: 'Kabir Sengupta',
      email: 'kabir.s@example.com',
      phone: '9741255667',
      planId: 'plan_if_monthly',
      planName: 'Monthly Pro',
      status: 'paused',
      startOffsetDays: -18,
      expiryOffsetDays: 22,
      referralCode: 'IRON-KABI5',
      leaderboardOptIn: false,
      locationConsentEnabled: false,
      waiverSigned: true,
      freezeUntilOffsetDays: 10,
      freezeDaysUsed: 10,
    },
    {
      id: 'mem_km_tanya',
      tenantId: 'kinetic-mumbai',
      uid: null,
      name: 'Tanya Kapoor',
      email: 'tanya.k@example.com',
      phone: '9820411990',
      planId: 'plan_km_quarterly',
      planName: 'Kinetic Quarter Club',
      status: 'active',
      startOffsetDays: -14,
      expiryOffsetDays: 76,
      referralCode: 'KINE-TANY1',
      leaderboardOptIn: true,
      locationConsentEnabled: true,
      waiverSigned: true,
    },
    {
      id: 'mem_km_dev',
      tenantId: 'kinetic-mumbai',
      uid: null,
      name: 'Devansh Joshi',
      email: 'devansh.j@example.com',
      phone: '9819088776',
      planId: 'plan_km_monthly',
      planName: 'Kinetic All-Access',
      status: 'expiring',
      startOffsetDays: -26,
      expiryOffsetDays: 4,
      referralCode: 'KINE-DEVA2',
      leaderboardOptIn: true,
      locationConsentEnabled: true,
      waiverSigned: false,
    },
    {
      id: 'mem_ap_siddharth',
      tenantId: 'apex-pune',
      uid: null,
      name: 'Siddharth Kulkarni',
      email: 'sid.k@example.com',
      phone: '9822011224',
      planId: 'plan_ap_monthly',
      planName: 'Barbell Basic Monthly',
      status: 'expired',
      startOffsetDays: -35,
      expiryOffsetDays: -5,
      referralCode: 'APEX-SIDD1',
      leaderboardOptIn: false,
      locationConsentEnabled: false,
      waiverSigned: true,
    },
  ];

  const payments: DemoPaymentSeed[] = [
    {
      id: 'pay_if_01',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      memberId: 'mem_if_demo_krishna',
      memberName: 'Krishna Thakur',
      planId: 'plan_if_quarterly',
      planName: 'Quarterly Transformation',
      amount: 6499,
      currency: 'INR',
      method: 'UPI',
      status: 'paid',
      paidAtOffsetDays: -4,
      invoiceNo: 'INV-IF-2026-0101',
      taxLabel: 'GST',
      taxNumber: '29AABFI4829K1Z4',
      taxRate: 18,
      gateway: 'manual_upi',
      gatewayPaymentId: '412890334411',
    },
    {
      id: 'pay_if_02',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      memberId: 'mem_if_ananya',
      memberName: 'Ananya Deshmukh',
      planId: 'plan_if_annual',
      planName: 'Annual Strength Pass',
      amount: 19999,
      currency: 'INR',
      method: 'Card',
      status: 'paid',
      paidAtOffsetDays: -2,
      invoiceNo: 'INV-IF-2026-0102',
      taxLabel: 'GST',
      taxNumber: '29AABFI4829K1Z4',
      taxRate: 18,
      gateway: 'front_desk',
      gatewayPaymentId: null,
    },
    {
      id: 'pay_if_03',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      memberId: 'mem_if_rohan',
      memberName: 'Rohan Malhotra',
      planId: 'plan_if_monthly',
      planName: 'Monthly Pro',
      amount: 2499,
      currency: 'INR',
      method: 'UPI',
      status: 'pending_verification',
      paidAtOffsetDays: 0,
      invoiceNo: 'INV-IF-2026-0103',
      taxLabel: 'GST',
      taxNumber: '29AABFI4829K1Z4',
      taxRate: 18,
      gateway: 'member_upi',
      gatewayPaymentId: '432198765432',
    },
    {
      id: 'pay_km_01',
      tenantId: 'kinetic-mumbai',
      memberId: 'mem_km_tanya',
      memberName: 'Tanya Kapoor',
      planId: 'plan_km_quarterly',
      planName: 'Kinetic Quarter Club',
      amount: 9299,
      currency: 'INR',
      method: 'UPI',
      status: 'paid',
      paidAtOffsetDays: -1,
      invoiceNo: 'INV-KM-2026-0041',
      taxLabel: 'GST',
      taxNumber: '27AABCK8810M1Z9',
      taxRate: 18,
      gateway: 'manual_upi',
      gatewayPaymentId: '412009911223',
    },
  ];

  const attendance: DemoAttendanceSeed[] = [
    {
      id: 'att_if_live_1',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      memberId: 'mem_if_demo_krishna',
      memberName: 'Krishna Thakur',
      method: 'Geofence',
      status: 'checked_in',
      minutesAgo: 28,
      durationMinutes: null,
      distanceM: 18,
      lat: 12.9122,
      lng: 77.6447,
      checkOutConfirmationStatus: null,
      checkInPromptMessage: 'Auto checked-in at IronForge Athletics (18m inside gym boundary).',
      checkOutPromptMessage: null,
    },
    {
      id: 'att_if_live_2',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      memberId: 'mem_if_ananya',
      memberName: 'Ananya Deshmukh',
      method: 'Geofence',
      status: 'checked_in',
      minutesAgo: 44,
      durationMinutes: null,
      distanceM: 32,
      lat: 12.912,
      lng: 77.6444,
      checkOutConfirmationStatus: null,
      checkInPromptMessage: 'Auto checked-in at IronForge Athletics (32m inside gym boundary).',
      checkOutPromptMessage: null,
    },
    {
      id: 'att_if_out_pending',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      memberId: 'mem_if_rohan',
      memberName: 'Rohan Malhotra',
      method: 'Geofence',
      status: 'checked_out',
      minutesAgo: 185,
      durationMinutes: 64,
      distanceM: 210,
      lat: 12.9121,
      lng: 77.6446,
      checkOutConfirmationStatus: 'pending',
      checkInPromptMessage: 'Auto checked-in at IronForge Athletics.',
      checkOutPromptMessage:
        'Hey Rohan, looks like you stepped outside IronForge Athletics (210m away). Tap Confirm Check-Out to log your 64 min workout!',
    },
    {
      id: 'att_if_out_done',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      memberId: 'mem_if_meera',
      memberName: 'Meera Nair',
      method: 'Manual',
      status: 'checked_out',
      minutesAgo: 310,
      durationMinutes: 72,
      distanceM: 0,
      lat: 12.9121,
      lng: 77.6446,
      checkOutConfirmationStatus: 'confirmed',
      checkInPromptMessage: 'Desk check-in logged.',
      checkOutPromptMessage: 'Check-out confirmed after 72 mins.',
    },
  ];

  const leads: DemoLeadSeed[] = [
    {
      id: 'lead_if_01',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      name: 'Siddharth Rao',
      phone: '9845123490',
      email: 'siddharth.rao@example.com',
      source: 'Instagram',
      status: 'Trial Scheduled',
      interestPlanId: 'plan_if_quarterly',
      interestPlanName: 'Quarterly Transformation',
      followUpOffsetDays: 1,
      notes: 'Requested evening coach assessment at 6:30 PM.',
    },
    {
      id: 'lead_if_02',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      name: 'Neha Verma',
      phone: '9900881122',
      email: 'neha.verma@example.com',
      source: 'Walk-in',
      status: 'New Inquiry',
      interestPlanId: 'plan_if_monthly',
      interestPlanName: 'Monthly Pro',
      followUpOffsetDays: 0,
      notes: 'Asked about women strength batch & nutrition check-in.',
    },
    {
      id: 'lead_if_03',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      name: 'Arjun Menon',
      phone: '9740055441',
      email: 'arjun.menon@example.com',
      source: 'Referral',
      status: 'Follow-Up',
      interestPlanId: 'plan_if_annual',
      interestPlanName: 'Annual Strength Pass',
      followUpOffsetDays: 2,
      notes: 'Referred by Ananya Deshmukh — wants annual pricing details.',
    },
  ];

  const classes: DemoClassSeed[] = [
    {
      id: 'cls_if_strength',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      title: 'Barbell Strength & Hypertrophy',
      category: 'Strength',
      instructorUid: superAdminUid,
      instructorName: 'Coach Vikram Singh',
      dayOffset: 0,
      startTime: '18:30',
      durationMin: 60,
      capacity: 16,
      bookedCount: 11,
    },
    {
      id: 'cls_if_hiit_full',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      title: 'Metabolic Turf Conditioning (Full — Waitlist)',
      category: 'HIIT',
      instructorUid: superAdminUid,
      instructorName: 'Coach Riya Kapoor',
      dayOffset: 1,
      startTime: '07:00',
      durationMin: 45,
      capacity: 12,
      bookedCount: 12,
    },
    {
      id: 'cls_if_yoga',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      title: 'Mobility & Recovery Flow',
      category: 'Yoga',
      instructorUid: superAdminUid,
      instructorName: 'Coach Riya Kapoor',
      dayOffset: 1,
      startTime: '08:15',
      durationMin: 50,
      capacity: 18,
      bookedCount: 6,
    },
  ];

  const saasPayments: DemoSaasPaymentSeed[] = [
    {
      id: 'saas_if_paid_01',
      orderId: 'FX-ORD-IF-202601',
      tenantId: DEMO_PRIMARY_TENANT_ID,
      tenantName: 'IronForge Athletics',
      ownerUid: superAdminUid,
      ownerEmail: superAdminEmail,
      paymentType: 'onboarding_and_month_1',
      amountInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr + SAAS_FLAT_PRICING_INR.monthlyFeeInr,
      gateway: 'cashfree',
      status: 'paid',
      utr: 'CF8892019283',
      invoiceNo: 'FIXIA-2026-0081',
      rejectionReason: null,
    },
    {
      id: 'saas_km_pending_01',
      orderId: 'FX-ORD-KM-202602',
      tenantId: 'kinetic-mumbai',
      tenantName: 'Kinetic Performance Club',
      ownerUid: 'demo_owner_kinetic',
      ownerEmail: 'founder@kineticmumbai.in',
      paymentType: 'onboarding_and_month_1',
      amountInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr + SAAS_FLAT_PRICING_INR.monthlyFeeInr,
      gateway: 'manual_upi',
      status: 'pending_verification',
      utr: '432987651209',
      invoiceNo: null,
      rejectionReason: null,
    },
    {
      id: 'saas_ap_rejected_01',
      orderId: 'FX-ORD-AP-202603',
      tenantId: 'apex-pune',
      tenantName: 'Apex Barbell & Conditioning',
      ownerUid: 'demo_owner_apex',
      ownerEmail: 'rahul@apexpune.in',
      paymentType: 'onboarding_and_month_1',
      amountInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr + SAAS_FLAT_PRICING_INR.monthlyFeeInr,
      gateway: 'manual_upi',
      status: 'rejected',
      utr: '411000222333',
      invoiceNo: null,
      rejectionReason: 'UTR did not match bank statement — ask owner to re-verify.',
    },
  ];

  const inquiries: DemoInquirySeed[] = [
    {
      id: 'inq_demo_kochi',
      gymName: 'Vault Strength Studio',
      ownerName: 'Nikhil Menon',
      city: 'Kochi',
      phone: '+91 98470 55112',
      email: 'nikhil@vaultkochi.in',
      memberCountBand: '150-350 members',
      notes: 'Looking to migrate 220 active members from Excel and turn on GPS geofence check-ins.',
      status: 'new',
    },
    {
      id: 'inq_demo_hyd',
      gymName: 'Redline Functional Arena',
      ownerName: 'Priya Reddy',
      city: 'Hyderabad',
      phone: '+91 98490 77889',
      email: 'priya@redlinehyd.com',
      memberCountBand: '300+ members (2 branches)',
      notes: 'Needs PT revenue split tracking and GST invoices across Jubilee Hills & Madhapur.',
      status: 'contacted',
    },
  ];

  return {
    tenants,
    plans,
    members,
    payments,
    attendance,
    leads,
    classes,
    saasPayments,
    inquiries,
  };
}

export async function seedDemoWorkspaceInFirestore(
  db: Firestore,
  adminUid: string,
  adminEmail = 'krishna0202thakur@gmail.com',
): Promise<{ createdDocs: number; tenantIds: string[] }> {
  const now = new Date();
  const todayIso = formatLocalDateIso(now);
  const bundle = buildDemoSeedBundle(adminUid, adminEmail);

  const batch = writeBatch(db);
  const subBatch = writeBatch(db);
  let createdDocs = 0;

  // 1. Platform Billing Config
  batch.set(
    doc(db, 'platformConfig', 'billing'),
    {
      id: 'billing',
      merchantName: 'Fixia GMS',
      upiVpa: 'fixiagms@icici',
      upiPayeeName: 'Fixia GMS Technologies',
      enableManualUpi: true,
      enableCashfree: true,
      onboardingFeeInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr,
      monthlyFeeInr: SAAS_FLAT_PRICING_INR.monthlyFeeInr,
      supportEmail: 'support@fixia.in',
      supportPhone: '+91 70179 36338',
      registeredAddress: '27th Main Rd, HSR Layout Sector 1, Bengaluru 560102',
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  );
  createdDocs += 1;

  // 2. Tenants & Slugs (Batch 1) + Branches (Batch 2)
  for (const t of bundle.tenants) {
    const trialDate = new Date(now.getTime() + t.trialOffsetDays * 86400_000);
    const periodDate =
      t.periodEndOffsetDays !== null
        ? new Date(now.getTime() + t.periodEndOffsetDays * 86400_000)
        : null;

    batch.set(doc(db, 'tenants', t.id), {
      name: t.name,
      slug: t.slug,
      city: t.city,
      currency: t.currency,
      saasPlan: t.saasPlan,
      status: t.status,
      subscriptionStatus: t.subscriptionStatus,
      onboardingFeePaid: t.onboardingFeePaid,
      onboardingFeeInr: t.onboardingFeeInr,
      monthlyRateInr: t.monthlyRateInr,
      customMonthlyRateInr: t.customMonthlyRateInr,
      branchCountAllowed: t.branchCountAllowed,
      trialEndsAt: Timestamp.fromDate(trialDate),
      currentPeriodEnd: periodDate ? Timestamp.fromDate(periodDate) : null,
      lastPaymentAt: t.onboardingFeePaid ? Timestamp.fromDate(now) : null,
      gymUpiVpa: t.gymUpiVpa,
      gymPayeeName: t.gymPayeeName,
      ownerUid: t.ownerUid,
      primaryColor: t.primaryColor,
      address: t.address,
      phone: t.phone,
      stateCode: t.stateCode,
      taxLabel: t.taxLabel,
      taxNumber: t.taxNumber,
      taxRate: t.taxRate,
      whatsappTemplate: t.whatsappTemplate,
      placeId: t.placeId,
      formattedAddress: t.formattedAddress,
      lat: t.lat,
      lng: t.lng,
      locationUpdatedAt: now.toISOString(),
      geofenceRadiusMeters: t.geofenceRadiusMeters,
      geofenceAutoPrompt: t.geofenceAutoPrompt,
      checkOutPromptTemplate: t.checkOutPromptTemplate,
      operatingHours: t.operatingHours,
      noticeBoard: t.noticeBoard,
      dailyCheckInLimit: t.dailyCheckInLimit,
      classCancelCutoffMinutes: t.classCancelCutoffMinutes,
      selfFreezeMaxDays: t.selfFreezeMaxDays,
      defaultPtSplitPct: t.defaultPtSplitPct,
      hideTrainerPhone: t.hideTrainerPhone,
      featureFlags: t.featureFlags,
      cashfreeAutoPayEnabled: t.cashfreeAutoPayEnabled,
      createdAt: serverTimestamp(),
    });
    createdDocs += 1;

    batch.set(doc(db, 'tenantSlugs', t.slug), {
      tenantId: t.id,
      slug: t.slug,
      name: t.name,
      ownerUid: t.ownerUid,
      createdAt: serverTimestamp(),
    });
    createdDocs += 1;

    subBatch.set(doc(db, 'tenants', t.id, 'branches', `${t.id}_main`), {
      tenantId: t.id,
      name: `${t.name} — Main Club`,
      city: t.city,
      address: t.address,
      formattedAddress: t.formattedAddress,
      placeId: t.placeId,
      lat: t.lat,
      lng: t.lng,
      geofenceRadiusMeters: t.geofenceRadiusMeters,
      phone: t.phone,
      isDefault: true,
      createdAt: serverTimestamp(),
    });
    createdDocs += 1;
  }

  subBatch.set(doc(db, 'tenants', DEMO_PRIMARY_TENANT_ID, 'branches', 'ironforge_indiranagar'), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    name: 'IronForge — Indiranagar Studio',
    city: 'Bengaluru',
    address: '100 Feet Rd, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
    formattedAddress: '100 Feet Rd, Indiranagar, Bengaluru, Karnataka 560038',
    placeId: 'ChIJdemoIronForgeIND02',
    lat: 12.9719,
    lng: 77.6412,
    geofenceRadiusMeters: 120,
    phone: '+91 98450 99001',
    isDefault: false,
    createdAt: serverTimestamp(),
  });
  createdDocs += 1;

  // 3. Plans
  for (const p of bundle.plans) {
    subBatch.set(doc(db, 'tenants', p.tenantId, 'plans', p.id), {
      tenantId: p.tenantId,
      name: p.name,
      durationDays: p.durationDays,
      price: p.price,
      currency: p.currency,
      description: p.description,
      isActive: p.isActive,
      createdAt: serverTimestamp(),
    });
    createdDocs += 1;
  }

  // 4. Members + MemberLookups
  for (const m of bundle.members) {
    const startDate = addCalendarDays(todayIso, m.startOffsetDays);
    const expiryDate = addCalendarDays(todayIso, m.expiryOffsetDays);
    const freezeUntil =
      typeof m.freezeUntilOffsetDays === 'number'
        ? addCalendarDays(todayIso, m.freezeUntilOffsetDays)
        : null;

    subBatch.set(doc(db, 'tenants', m.tenantId, 'members', m.id), {
      tenantId: m.tenantId,
      uid: m.uid,
      name: m.name,
      email: m.email,
      phone: m.phone,
      planId: m.planId,
      planName: m.planName,
      status: m.status,
      startDate,
      expiryDate,
      qrCodeToken: null,
      lastReminderSentAt: m.status === 'expiring' ? todayIso : null,
      address: null,
      emergencyContact: null,
      referralCode: m.referralCode,
      referredByCode: null,
      leaderboardOptIn: m.leaderboardOptIn,
      locationConsentEnabled: m.locationConsentEnabled,
      parqCompletedAt: m.waiverSigned ? now.toISOString() : null,
      waiverSignedAt: m.waiverSigned ? now.toISOString() : null,
      waiverSignatureName: m.waiverSigned ? m.name : null,
      freezeUntil,
      freezeDaysUsed: m.freezeDaysUsed ?? 0,
      createdAt: serverTimestamp(),
    });
    createdDocs += 1;

    const cleanPhone = m.phone.replace(/\D/g, '').slice(-10);
    if (cleanPhone) {
      subBatch.set(doc(db, 'tenants', m.tenantId, 'memberLookups', `phone_${cleanPhone}`), {
        tenantId: m.tenantId,
        memberId: m.id,
        createdAt: serverTimestamp(),
      });
      createdDocs += 1;
    }
  }

  // 5. Payments
  for (const pay of bundle.payments) {
    const paidAtIso = new Date(now.getTime() + pay.paidAtOffsetDays * 86400_000).toISOString();
    const rate = pay.taxRate;
    const subtotal = rate > 0 ? Math.round((pay.amount / (1 + rate / 100)) * 100) / 100 : pay.amount;
    const taxAmount = Math.round((pay.amount - subtotal) * 100) / 100;

    subBatch.set(doc(db, 'tenants', pay.tenantId, 'payments', pay.id), {
      tenantId: pay.tenantId,
      memberId: pay.memberId,
      memberName: pay.memberName,
      planId: pay.planId,
      planName: pay.planName,
      amount: pay.amount,
      currency: pay.currency,
      method: pay.method,
      status: pay.status,
      paidAt: paidAtIso,
      invoiceNo: pay.invoiceNo,
      taxLabel: pay.taxLabel,
      taxNumber: pay.taxNumber,
      taxRate: rate,
      subtotal,
      taxAmount,
      gateway: pay.gateway,
      gatewayOrderId: `ORD_${pay.id}`,
      gatewayPaymentId: pay.gatewayPaymentId,
      createdAt: serverTimestamp(),
    });
    createdDocs += 1;
  }

  // 6. Geofence & Manual Attendance
  for (const a of bundle.attendance) {
    const checkInDate = new Date(now.getTime() - a.minutesAgo * 60_000);
    const checkOutDate =
      a.status === 'checked_out' && a.durationMinutes
        ? new Date(checkInDate.getTime() + a.durationMinutes * 60_000)
        : null;

    subBatch.set(doc(db, 'tenants', a.tenantId, 'attendance', a.id), {
      tenantId: a.tenantId,
      memberId: a.memberId,
      memberName: a.memberName,
      method: a.method,
      status: a.status,
      dateIso: todayIso,
      checkInTime: checkInDate.toISOString(),
      checkedInAt: Timestamp.fromDate(checkInDate),
      checkOutTime: checkOutDate ? checkOutDate.toISOString() : null,
      checkedOutAt: checkOutDate ? Timestamp.fromDate(checkOutDate) : null,
      durationMinutes: a.durationMinutes,
      checkInLat: a.lat,
      checkInLng: a.lng,
      checkInDistanceM: a.distanceM,
      checkOutLat: checkOutDate ? a.lat + 0.002 : null,
      checkOutLng: checkOutDate ? a.lng + 0.002 : null,
      checkOutDistanceM: checkOutDate ? a.distanceM : null,
      checkInPromptMessage: a.checkInPromptMessage,
      checkOutPromptMessage: a.checkOutPromptMessage,
      checkOutConfirmationStatus: a.checkOutConfirmationStatus,
      deviceId: 'geofence-web-v2',
      createdAt: serverTimestamp(),
    });
    createdDocs += 1;
  }

  // 7. Leads
  for (const lead of bundle.leads) {
    subBatch.set(doc(db, 'tenants', lead.tenantId, 'leads', lead.id), {
      tenantId: lead.tenantId,
      name: lead.name,
      phone: lead.phone,
      email: lead.email,
      source: lead.source,
      status: lead.status,
      interestPlanId: lead.interestPlanId,
      interestPlanName: lead.interestPlanName,
      followUpDate: addCalendarDays(todayIso, lead.followUpOffsetDays),
      notes: lead.notes,
      convertedMemberId: null,
      createdAt: serverTimestamp(),
    });
    createdDocs += 1;
  }

  // 8. Classes + Demo Booking
  for (const cls of bundle.classes) {
    subBatch.set(doc(db, 'tenants', cls.tenantId, 'classes', cls.id), {
      tenantId: cls.tenantId,
      title: cls.title,
      category: cls.category,
      instructorUid: cls.instructorUid,
      instructorName: cls.instructorName,
      dateIso: addCalendarDays(todayIso, cls.dayOffset),
      startTime: cls.startTime,
      durationMin: cls.durationMin,
      capacity: cls.capacity,
      bookedCount: cls.bookedCount,
      status: 'scheduled',
      createdAt: serverTimestamp(),
    });
    createdDocs += 1;
  }

  subBatch.set(doc(db, 'tenants', DEMO_PRIMARY_TENANT_ID, 'classBookings', `cls_if_strength_${adminUid}`), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    classId: 'cls_if_strength',
    classTitle: 'Barbell Strength & Hypertrophy',
    dateIso: todayIso,
    startTime: '18:30',
    memberId: 'mem_if_demo_krishna',
    memberUid: adminUid,
    memberName: 'Krishna Thakur',
    status: 'booked',
    createdAt: serverTimestamp(),
  });
  createdDocs += 1;

  // 9. Coach Workout Plan + Workout Log + Habits + Body Metrics + PT Sessions + PT Packs + Templates
  subBatch.set(doc(db, 'tenants', DEMO_PRIMARY_TENANT_ID, 'workouts', 'wk_if_krishna_1'), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    memberId: 'mem_if_demo_krishna',
    memberUid: adminUid,
    memberName: 'Krishna Thakur',
    assignedByUid: adminUid,
    planTitle: '4-Day Upper/Lower Lean Hypertrophy & Indian High-Protein Diet',
    dailyCalories: 2450,
    macros: { proteinG: 165, carbsG: 265, fatsG: 75 },
    workoutDays: [
      {
        dayLabel: 'Day 1 — Upper Push & Pull',
        focus: 'Chest, Back & Shoulders',
        exercises: [
          { name: 'Barbell Bench Press', sets: '4', reps: '6-8', rest: '120s', notes: 'Controlled 2s eccentric' },
          { name: 'Weighted Pull-Ups', sets: '4', reps: '8-10', rest: '90s', notes: 'Full scapular depression' },
          { name: 'Incline Dumbbell Press', sets: '3', reps: '10-12', rest: '75s', notes: '30-deg bench angle' },
          { name: 'Cable Face Pulls', sets: '3', reps: '15', rest: '60s', notes: 'External rotation focus' },
        ],
      },
      {
        dayLabel: 'Day 2 — Lower Strength',
        focus: 'Quads, Hamstrings & Core',
        exercises: [
          { name: 'High-Bar Back Squat', sets: '4', reps: '6-8', rest: '150s', notes: 'Brace core before descent' },
          { name: 'Romanian Deadlift', sets: '3', reps: '8-10', rest: '120s', notes: 'Hinge to mid-shin' },
          { name: 'Walking Lunges', sets: '3', reps: '12/leg', rest: '75s', notes: 'Keep torso upright' },
        ],
      },
    ],
    dietMeals: [
      {
        mealTime: 'Breakfast (8:30 AM)',
        title: 'Paneer Bhurji & Multigrain Toast',
        items: ['150g low-fat paneer', '2 multigrain toast', '1 cup black coffee'],
        calories: 560,
      },
      {
        mealTime: 'Lunch (1:30 PM)',
        title: 'High-Protein Rajma Rice Bowl',
        items: ['180g cooked rice', '150g rajma masala', '100g dahi + cucumber salad'],
        calories: 690,
      },
      {
        mealTime: 'Post-Workout & Dinner (8:00 PM)',
        title: 'Whey Shake + Soya & Dal Tiffin',
        items: ['1 scoop whey isolate', '150g grilled tofu/chicken', '2 phulkas + dal tadka'],
        calories: 820,
      },
    ],
    coachTips: [
      'Hit 8,500+ daily steps on non-lifting days for optimal recovery.',
      'Aim for 3.5L water intake with electrolytes pre-session.',
    ],
    goal: 'Body Recomp',
    experienceLevel: 'Intermediate',
    daysPerWeek: 4,
    dietPreference: 'Indian Vegetarian',
    isActive: true,
    createdAt: serverTimestamp(),
  });
  createdDocs += 1;

  subBatch.set(doc(db, 'tenants', DEMO_PRIMARY_TENANT_ID, 'workoutLogs', `wk_if_krishna_1_${todayIso}`), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    memberId: 'mem_if_demo_krishna',
    memberUid: adminUid,
    workoutId: 'wk_if_krishna_1',
    dateIso: todayIso,
    completedKeys: ['0_0', '0_1'],
    totalExercises: 7,
    updatedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  });
  createdDocs += 1;

  subBatch.set(doc(db, 'tenants', DEMO_PRIMARY_TENANT_ID, 'dailyHabits', `mem_if_demo_krishna_${todayIso}`), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    memberId: 'mem_if_demo_krishna',
    dateIso: todayIso,
    waterLitres: 3.0,
    stepsCount: 9200,
    sleepHours: 7.5,
    workoutDone: true,
    challengeName: '30-Day Consistency Streak',
    updatedAt: serverTimestamp(),
  });
  createdDocs += 1;

  subBatch.set(doc(db, 'tenants', DEMO_PRIMARY_TENANT_ID, 'bodyMetrics', 'bm_if_krishna_01'), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    memberId: 'mem_if_demo_krishna',
    memberName: 'Krishna Thakur',
    recordedByUid: adminUid,
    recordedAt: todayIso,
    weightKg: 74.5,
    bodyFatPct: 14.8,
    chestCm: 102,
    waistCm: 79,
    squat1RmKg: 135,
    bench1RmKg: 100,
    deadlift1RmKg: 165,
    notes: 'PR check week — clean bar speed on 100kg bench.',
    createdAt: serverTimestamp(),
  });
  createdDocs += 1;

  subBatch.set(doc(db, 'tenants', DEMO_PRIMARY_TENANT_ID, 'ptPacks', 'pack_if_ananya_12'), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    memberId: 'mem_if_ananya',
    memberName: 'Ananya Deshmukh',
    trainerUid: adminUid,
    trainerName: 'Coach Vikram Singh',
    packName: '12-Session Strength Pack',
    totalSessions: 12,
    remainingSessions: 8,
    priceInr: 14400,
    expiryDate: addCalendarDays(todayIso, 75),
    status: 'active',
    createdAt: serverTimestamp(),
  });
  createdDocs += 1;

  subBatch.set(doc(db, 'tenants', DEMO_PRIMARY_TENANT_ID, 'ptSessions', 'pt_if_01'), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    trainerUid: adminUid,
    trainerName: 'Coach Vikram Singh',
    memberId: 'mem_if_ananya',
    memberName: 'Ananya Deshmukh',
    sessionDate: todayIso,
    startTime: '17:30',
    durationMin: 60,
    focus: 'Squat Depth & Barbell Mechanics',
    sessionFee: 1200,
    trainerSplitPct: 60,
    packId: 'pack_if_ananya_12',
    notes: 'Pause squats at 70% 1RM + ankle mobility warm-up.',
    status: 'scheduled',
    createdAt: serverTimestamp(),
  });
  createdDocs += 1;

  subBatch.set(doc(db, 'tenants', DEMO_PRIMARY_TENANT_ID, 'ptSessions', 'pt_if_02'), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    trainerUid: adminUid,
    trainerName: 'Coach Vikram Singh',
    memberId: 'mem_if_demo_krishna',
    memberName: 'Krishna Thakur',
    sessionDate: addCalendarDays(todayIso, -1),
    startTime: '19:00',
    durationMin: 60,
    focus: 'Upper Body Hypertrophy & Pull-Up Progression',
    sessionFee: 1200,
    trainerSplitPct: 60,
    packId: null,
    notes: 'Completed all working sets cleanly.',
    status: 'completed',
    createdAt: serverTimestamp(),
  });
  createdDocs += 1;

  subBatch.set(doc(db, 'tenants', DEMO_PRIMARY_TENANT_ID, 'workoutTemplates', 'tpl_if_push_pull'), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    trainerUid: adminUid,
    title: '4-Day Linear Hypertrophy Template',
    goal: 'Muscle Gain',
    daysPerWeek: 4,
    summary: 'Upper/Lower split with progressive overload targets for intermediate members.',
    planPayloadJson: JSON.stringify({
      workoutDays: [
        {
          dayLabel: 'Day 1 — Upper Strength',
          focus: 'Chest & Upper Back',
          exercises: [
            { name: 'Bench Press', sets: '4', reps: '6-8', rest: '120s', notes: 'RPE 8' },
            { name: 'Barbell Row', sets: '4', reps: '8-10', rest: '90s', notes: 'Strict form' },
          ],
        },
      ],
    }),
    createdAt: serverTimestamp(),
  });
  createdDocs += 1;

  // 10. Staff Invites + Atomic Lookup Codes
  subBatch.set(doc(db, 'tenants', DEMO_PRIMARY_TENANT_ID, 'trainerInvites', 'inv_if_coach'), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    code: 'IRON-COACH-01',
    role: 'trainer',
    label: 'Senior Strength Coach',
    allowedEmail: null,
    isActive: true,
    usedByUid: null,
    usedAt: null,
    createdByUid: adminUid,
    createdAt: serverTimestamp(),
  });
  subBatch.set(doc(db, 'staffInviteCodes', 'IRON-COACH-01'), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    inviteId: 'inv_if_coach',
    role: 'trainer',
    allowedEmail: null,
    isActive: true,
    createdAt: serverTimestamp(),
  });
  createdDocs += 2;

  subBatch.set(doc(db, 'tenants', DEMO_PRIMARY_TENANT_ID, 'trainerInvites', 'inv_if_mgr'), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    code: 'IRON-MGR-01',
    role: 'manager',
    label: 'Front Desk Manager',
    allowedEmail: null,
    isActive: true,
    usedByUid: null,
    usedAt: null,
    createdByUid: adminUid,
    createdAt: serverTimestamp(),
  });
  subBatch.set(doc(db, 'staffInviteCodes', 'IRON-MGR-01'), {
    tenantId: DEMO_PRIMARY_TENANT_ID,
    inviteId: 'inv_if_mgr',
    role: 'manager',
    allowedEmail: null,
    isActive: true,
    createdAt: serverTimestamp(),
  });
  createdDocs += 2;

  // 11. SaaS Payments, Owner Claim Invites & Onboarding Inquiries
  for (const sp of bundle.saasPayments) {
    subBatch.set(doc(db, 'saasPayments', sp.id), {
      id: sp.id,
      orderId: sp.orderId,
      tenantId: sp.tenantId,
      tenantName: sp.tenantName,
      ownerUid: sp.ownerUid,
      ownerEmail: sp.ownerEmail,
      paymentType: sp.paymentType,
      amountInr: sp.amountInr,
      gateway: sp.gateway,
      status: sp.status,
      utr: sp.utr,
      gatewayPaymentId: sp.utr,
      paymentSessionId: null,
      checkoutUrl: null,
      invoiceNo: sp.invoiceNo,
      rejectionReason: sp.rejectionReason,
      submittedByUid: sp.ownerUid,
      verifiedBy: sp.status === 'paid' ? adminUid : null,
      submittedAt: sp.utr ? Timestamp.fromDate(now) : null,
      paidAt: sp.status === 'paid' ? Timestamp.fromDate(now) : null,
      expiresAt: Timestamp.fromDate(new Date(now.getTime() + 86400_000)),
      createdAt: serverTimestamp(),
    });
    createdDocs += 1;
  }

  subBatch.set(doc(db, 'ownerClaimInvites', 'CLAIM-APEX01'), {
    id: 'CLAIM-APEX01',
    code: 'CLAIM-APEX01',
    tenantId: 'apex-pune',
    tenantName: 'Apex Barbell & Conditioning',
    ownerEmail: 'rahul@apexpune.in',
    ownerName: 'Rahul Deshpande',
    status: 'pending',
    claimedByUid: null,
    claimedAt: null,
    createdByUid: adminUid,
    createdAt: serverTimestamp(),
  });
  createdDocs += 1;

  for (const inq of bundle.inquiries) {
    subBatch.set(doc(db, 'onboardingInquiries', inq.id), {
      id: inq.id,
      gymName: inq.gymName,
      ownerName: inq.ownerName,
      city: inq.city,
      phone: inq.phone,
      email: inq.email,
      memberCountBand: inq.memberCountBand,
      notes: inq.notes,
      status: inq.status,
      convertedTenantId: null,
      createdAt: serverTimestamp(),
    });
    createdDocs += 1;
  }

  await batch.commit();
  await subBatch.commit();

  return {
    createdDocs,
    tenantIds: bundle.tenants.map((t) => t.id),
  };
}
