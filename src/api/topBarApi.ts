import { ADMIN_BASE, apiClient } from "./client";

export type TopBarIcon = "OFFER" | "DELIVERY" | "RETURNS" | "SECURE";

export interface TopBarLine {
  icon: TopBarIcon;
  text: string;
}

const URL = `${ADMIN_BASE}/home-cms/top-bar`;

export const getTopBar = () => apiClient.get<TopBarLine[]>(URL);

/** Replaces every line, in this order. An empty list goes back to the shop's standard ones. */
export const saveTopBar = (lines: TopBarLine[]) => apiClient.put<TopBarLine[]>(URL, lines);
