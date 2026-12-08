// Pure data shapes used by the deterministic money engine.
// All amounts are integer minor units (paise for INR) in the trip's base currency.
// All dates are 'YYYY-MM-DD' strings in the trip's timezone.

export type MemberId = string;

/** Inclusive presence window. `to === null` means still on the trip. */
export interface Interval {
  from: string;
  to: string | null;
}

export interface MemberLite {
  id: MemberId;
  name: string;
  intervals: Interval[];
}

export type SplitType = "equal" | "exact" | "shares" | "route";

export type Category =
  | "stay"
  | "food"
  | "transport"
  | "activities"
  | "shopping"
  | "other";

export const CATEGORIES: Category[] = [
  "stay",
  "food",
  "transport",
  "activities",
  "shopping",
  "other",
];

export interface ExpenseLite {
  id: string;
  title?: string;
  /** Amount in base-currency minor units. */
  amount: number;
  date: string;
  payerId: MemberId;
  category: Category;
  splitType: SplitType;
  participants: MemberId[];
  /** For 'exact' and 'route' splits: minor units per member (must sum to amount). */
  exact?: Record<MemberId, number>;
  /** For 'shares' splits: integer weight per member. */
  weights?: Record<MemberId, number>;
  stopId?: string | null;
  deleted?: boolean;
}

export interface SettlementLite {
  id?: string;
  fromId: MemberId;
  toId: MemberId;
  amount: number;
  deleted?: boolean;
}

export interface Transfer {
  from: MemberId;
  to: MemberId;
  amount: number;
}
