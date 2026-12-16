import type { GameEvent } from "./gameMotion";
export type Space = {
  name: string;
  type: string;
  group?: string;
  price?: number;
  color?: string;
  icon?: string;
  amount?: number;
  rents?: number[];
  buildCost?: number;
};
export type Player = {
  id: string;
  name: string;
  token: string;
  cash: number;
  position: number;
  properties: number[];
  connected: boolean;
  color?: string;
  account?: boolean;
  jailed?: boolean;
  jailTurns?: number;
  getOutCards?: number;
  bankrupt?: boolean;
  quit?: boolean;
};
export type TradeStatus = "accepted" | "rejected" | "withdrawn" | "canceled" | "countered";
export const tradeStatusLabel: Record<TradeStatus, string> = {
  accepted: "Accepted",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  canceled: "Canceled",
  countered: "Countered",
};

export type TradeAction = "accept_trade" | "reject_trade" | "cancel_trade" | "counter";
export type Trade = {
  id?: string;
  fromId: string;
  toId: string;
  offerCash: number;
  requestCash: number;
  offerProperties: number[];
  requestProperties: number[];
  private?: boolean;
  status?: TradeStatus;
};
export type Debt = {
  payerId: string;
  creditorId?: string | null;
  amount: number;
  reason: string;
  reconnectDeadline?: number;
};
export type ThemeId = "companies" | "f1" | "places";
export const THEMES: {
  id: ThemeId;
  name: string;
  title: string;
  description: string;
  icon: string;
  singular: string;
}[] = [
  {
    id: "companies",
    name: "Companies",
    title: "WORLD TOUR",
    description: "Global brands. Big deals.",
    icon: "◆",
    singular: "company",
  },
  {
    id: "f1",
    name: "F1 Circuits",
    title: "GRAND PRIX",
    description: "Own the circuits. Rule the grid.",
    icon: "🏁",
    singular: "circuit",
  },
  {
    id: "places",
    name: "World Places",
    title: "WORLD ATLAS",
    description: "Great cities. Your next destination.",
    icon: "🌍",
    singular: "place",
  },
];
export const GROUP_COLORS: Record<string, string> = {
  brown: "#995137",
  "light-blue": "#27b7e0",
  pink: "#e747a3",
  orange: "#f18b24",
  red: "#e3474e",
  yellow: "#f2c327",
  green: "#21a575",
  "dark-blue": "#4369da",
};
export type BoardCard = {
  id: string;
  deck: "chance" | "chest";
  playerId: string;
  space: number;
  description: string;
  deadline: number | null;
  closingAt?: number;
};
export type Room = {
  theme?: ThemeId;
  settings?: { startingCash: number; turnSeconds: number };
  turnDeadline?: number | null;
  revealAt?: number;
  deals?: Trade[];
  lastEvent?: GameEvent;
  pendingSpace?: number | null;
  pendingCard?: BoardCard | null;
  code: string;
  status: "lobby" | "playing" | "finished";
  hostId: string;
  players: Player[];
  turn: number;
  phase: string;
  currentPlayerId?: string | null;
  dice?: number[] | null;
  lastAction?: string;
  auction?: {
    id?: string;
    space: number;
    highBid: number;
    highBidder: string | null;
    openingBid: number;
    deadline: number;
    duration: number;
    bidders: string[];
  } | null;
  pendingTrade?: Trade | null;
  debt?: Debt | null;
  log: string[];
  lastActionPlayerId?: string;
  logPlayerIds?: { ids: string[] }[];
  logTradeIds?: (string | null)[] | null;
  owned?: Record<string, string>;
  deedSales?: Record<string, { buyerId: string; amount: number }>;
  rentQuotes?: Record<string, number>;
  builtGroupsThisTurn?: string[];
  buildings?: Record<string, number>;
  mortgaged?: number[];
  board?: Space[];
};

export type Profile = {
  stats: {
    gamesPlayed: number;
    wins: number;
    propertiesBought: number;
    rentCollected: number;
    turnsPlayed: number;
  };
  matches: { code: string; name: string; status: string; theme: string }[];
};
