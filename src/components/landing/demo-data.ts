import { Bus, Taxi, Train } from "@phosphor-icons/react";

/** Static content for the landing page's demo trip (Delhi → Udaipur), mirroring src/lib/demo.ts. */

export const DEMO_STOPS = [
  {
    id: "a",
    name: "Delhi",
    kind: "origin" as const,
    lat: 28.6139,
    lng: 77.209,
    arrivalMode: null,
  },
  {
    id: "b",
    name: "Jaipur",
    kind: "stop" as const,
    lat: 26.9124,
    lng: 75.7873,
    arrivalMode: "train" as const,
  },
  {
    id: "c",
    name: "Ajmer",
    kind: "stop" as const,
    lat: 26.4499,
    lng: 74.6399,
    arrivalMode: "cab" as const,
  },
  {
    id: "d",
    name: "Pushkar",
    kind: "stop" as const,
    lat: 26.4897,
    lng: 74.5511,
    arrivalMode: "cab" as const,
  },
  {
    id: "e",
    name: "Udaipur",
    kind: "destination" as const,
    lat: 24.5854,
    lng: 73.7125,
    arrivalMode: "bus" as const,
  },
];

export const TIMELINE: {
  id: string;
  name: string;
  when: string;
  stay: string;
  leg: string | null;
  mode: "train" | "cab" | "bus" | null;
  note: string;
  spent: string;
}[] = [
  {
    id: "a",
    name: "Delhi",
    when: "Fri 4 Dec",
    stay: "Start",
    leg: null,
    mode: null,
    note: "Meet at New Delhi station, 6 am",
    spent: "2,850 · Shatabdi tickets",
  },
  {
    id: "b",
    name: "Jaipur",
    when: "Fri 4 – Sun 6 Dec",
    stay: "2 nights",
    leg: "Train · 4h 25m · 281 km",
    mode: "train",
    note: "Hawa Mahal at sunrise, Amer Fort",
    spent: "14,200 · hotel, dinner, fort",
  },
  {
    id: "c",
    name: "Ajmer",
    when: "Sun 6 Dec",
    stay: "4h stop",
    leg: "Cab · 2h 30m · 135 km",
    mode: "cab",
    note: "Adhai Din Ka Jhonpra on the way",
    spent: "4,500 · cab, split by leg",
  },
  {
    id: "d",
    name: "Pushkar",
    when: "Sun 6 – Mon 7 Dec",
    stay: "1 night",
    leg: "Cab · 45m · 15 km",
    mode: "cab",
    note: "Neha joins here on Day 4",
    spent: "6,580 · homestay, scooters, thalis",
  },
  {
    id: "e",
    name: "Udaipur",
    when: "Tue 8 – Wed 9 Dec",
    stay: "2 nights",
    leg: "Bus · 6h · 280 km",
    mode: "bus",
    note: "Boat ride on Lake Pichola",
    spent: "Settled in 3 payments",
  },
];

export const MODE_ICON = { train: Train, cab: Taxi, bus: Bus };

export type Activity = { who: string; color: number; icon: "add" | "join" | "move" | "pay" | "mode"; text: string; detail: string };
export const ACTIVITY: Activity[] = [
  { who: "Karan", color: 2, icon: "add", text: "added Scooter rental", detail: "₹1,200 · split 4 ways" },
  { who: "Neha", color: 1, icon: "join", text: "joined the trip", detail: "from Day 4 · Pushkar" },
  { who: "Riya", color: 3, icon: "move", text: "moved Ajmer before Pushkar", detail: "route updated for everyone" },
  { who: "Neha", color: 1, icon: "add", text: "added Thalis at Sunset Café", detail: "₹1,680 · split 4 ways" },
  { who: "Riya", color: 3, icon: "pay", text: "paid Aman via UPI", detail: "₹500 · marked settled" },
  { who: "Karan", color: 2, icon: "mode", text: "switched Jaipur → Ajmer to cab", detail: "2h 30m · 135 km" },
  { who: "Riya", color: 3, icon: "add", text: "added Chai and malpua", detail: "₹100 · split 4 ways" },
];

export const UDAIPUR = DEMO_STOPS[4];
