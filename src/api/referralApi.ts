import { ADMIN_BASE, apiClient, type PageResp } from "./client";

export interface ReferralSettings {
  pointsPerReferral: number;
  pointValueInRupees: number;
  minimumOrderValue: number;
  maximumRedemptionPercentage: number;
  rewardHoldDays: number;
  pointsExpiryMonths: number;
  minimumRedemptionPoints: number;
}

/** One saved version. Every change makes a new one; `active` marks the one in force. */
export interface ReferralSettingsVersion extends ReferralSettings {
  version: number;
  enabled: boolean;
  active: boolean;
  changedBy: string | null;
  createdAt: string;
}

/** PENDING: no order yet. QUALIFIED: delivered, points waiting out the hold. */
export type ReferralStatus = "PENDING" | "QUALIFIED" | "REWARDED" | "REJECTED";

export interface ReferralPerson {
  userId: number;
  name: string | null;
  email: string | null;
}

export interface ReferralRow {
  id: number;
  status: ReferralStatus;
  code: string;
  referrer: ReferralPerson;
  friend: ReferralPerson;
  signedUpAt: string;
  orderId: string | null;
  orderAmount: number | null;
  points: number | null;
  dueAt: string | null;
}

export interface ReferralTotals {
  signedUp: number;
  waitingForOrder: number;
  pointsOnTheWay: number;
  rewarded: number;
  closed: number;
  pointsDue: number;
  pointsGiven: number;
  pointsUsed: number;
  pointsHeld: number;
}

const CONFIG = `${ADMIN_BASE}/referral-config`;
const REFERRALS = `${ADMIN_BASE}/referrals`;

/** Newest first; empty when the program has never been set up. */
export const getReferralSettings = () => apiClient.get<ReferralSettingsVersion[]>(`${CONFIG}/versions`);

/**
 * `basedOnVersion` is the version on screen, null for the first save. The
 * server refuses when somebody else has saved a newer one since.
 */
export const saveReferralSettings = (settings: ReferralSettings, basedOnVersion: number | null) =>
  apiClient.post<ReferralSettingsVersion>(CONFIG, { ...settings, basedOnVersion });

export const switchReferrals = (enabled: boolean, basedOnVersion: number) =>
  apiClient.put<ReferralSettingsVersion>(`${CONFIG}/enabled`, { enabled, basedOnVersion });

export const getReferralTotals = () => apiClient.get<ReferralTotals>(`${REFERRALS}/totals`);

export const getReferrals = (params: { status: ReferralStatus | "ALL"; q?: string; page: number; size: number }) =>
  apiClient.get<PageResp<ReferralRow>>(REFERRALS, { params });
