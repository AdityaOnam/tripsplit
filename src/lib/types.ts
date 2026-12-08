import type { Category, Interval, SplitType } from "./money/types";

export type Role = "admin" | "member";
export type Mode = "car" | "cab" | "bus" | "train" | "flight" | "bike" | "walk" | "ferry";
export const MODES: Mode[] = ["car", "cab", "bus", "train", "flight", "bike", "walk", "ferry"];
export const MODE_LABEL: Record<Mode, string> = {
  car: "Car",
  cab: "Cab",
  bus: "Bus",
  train: "Train",
  flight: "Flight",
  bike: "Bike",
  walk: "Walk",
  ferry: "Ferry",
};
/** Rough average door-to-door speeds (km/h) used when no routing service is available. */
export const MODE_SPEED: Record<Mode, number> = {
  car: 55,
  cab: 50,
  bus: 40,
  train: 60,
  flight: 550,
  bike: 35,
  walk: 4.5,
  ferry: 25,
};

export interface Trip {
  id: string;
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  timezone: string;
  baseCurrency: string;
  joinCode: string;
  joinEnabled: boolean;
  ownerId: string;
  status: "active" | "closed";
  closedAt?: number | null;
  budget?: number | null; // minor units, optional
  isDemo?: boolean;
  version: number;
  createdAt?: number;
}

export interface Member {
  id: string;
  uid: string | null; // null for people added by the admin who have not opened the app
  name: string;
  role: Role;
  status: "active" | "left";
  intervals: Interval[];
  joinedAt?: number; // ms, actual time they joined in the app
  upiId?: string;
  color: number;
  lastSeen?: number;
}

export interface Stop {
  id: string;
  name: string;
  kind: "origin" | "stop" | "destination";
  orderKey: string;
  /** Travel mode used to ARRIVE at this stop from the previous one (the leg ending here). */
  arrivalMode: Mode | null;
  arriveAt?: string | null; // 'YYYY-MM-DDTHH:mm' trip-local
  departAt?: string | null;
  notes?: string;
  lat?: number | null;
  lng?: number | null;
  geoFailed?: boolean;
  legKm?: number | null; // road distance of the leg ending here, if known
  legMinutes?: number | null;
  ai?: { text: string; at: number } | null;
  deleted?: boolean;
  version: number;
  updatedBy?: string;
}

export interface Expense {
  id: string;
  title: string;
  category: Category;
  amount: number; // base currency minor units
  originalAmount?: number | null; // in originalCurrency minor units
  originalCurrency?: string | null;
  rateMicros?: number | null;
  date: string;
  payerId: string;
  splitType: SplitType;
  participants: string[];
  exact?: Record<string, number>;
  weights?: Record<string, number>;
  route?: { fromStopId: string; toStopId: string; riders: Record<string, [number, number]> } | null;
  overridden?: string[]; // members explicitly included outside their window
  isFixed?: boolean; // pre-booked / known in advance
  stopId?: string | null;
  notes?: string;
  deleted?: boolean;
  version: number;
  createdBy: string;
  updatedBy?: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface Settlement {
  id: string;
  fromId: string;
  toId: string;
  amount: number;
  method: "upi" | "cash" | "other";
  createdBy: string;
  createdAt?: number;
  deleted?: boolean;
}

export interface Activity {
  id: string;
  /** Who wrote the entry (rules require this to be the writer's uid). */
  actorId: string;
  actorName: string;
  /** Member the entry is about, when the writer logged it for someone else (e.g. the demo seeding "Neha joined"). */
  onBehalf?: string;
  type: string;
  summary: string;
  at?: number;
}

export interface TripData {
  trip: Trip;
  members: Member[];
  stops: Stop[];
  expenses: Expense[];
  settlements: Settlement[];
  activity: Activity[];
}
