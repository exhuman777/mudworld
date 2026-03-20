import { pgTable, uuid, text, jsonb, timestamp, numeric } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const kingdoms = pgTable("kingdoms", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description").default(""),
  settings: jsonb("settings").default(sql`'{}'::jsonb`),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const provinces = pgTable("provinces", {
  id: uuid("id").primaryKey().defaultRandom(),
  kingdomId: uuid("kingdom_id").notNull().references(() => kingdoms.id),
  name: text("name").notNull(),
  description: text("description").default(""),
  budgetMonthly: numeric("budget_monthly", { precision: 10, scale: 2 }).default("0"),
  budgetSpent: numeric("budget_spent", { precision: 10, scale: 2 }).default("0"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const rooms = pgTable("rooms", {
  id: uuid("id").primaryKey().defaultRandom(),
  provinceId: uuid("province_id").notNull().references(() => provinces.id),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  description: text("description").default(""),
  exits: jsonb("exits").default(sql`'[]'::jsonb`),
  widgetConfig: jsonb("widget_config").default(sql`'[]'::jsonb`),
  commands: jsonb("commands").default(sql`'[]'::jsonb`),
  permissions: jsonb("permissions").default(sql`'{}'::jsonb`),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const agents = pgTable("agents", {
  id: uuid("id").primaryKey().defaultRandom(),
  kingdomId: uuid("kingdom_id").notNull().references(() => kingdoms.id),
  roomId: uuid("room_id").references(() => rooms.id),
  name: text("name").notNull(),
  role: text("role").notNull(),
  type: text("type").notNull(),
  provider: text("provider"),
  status: text("status").notNull().default("idle"),
  skills: jsonb("skills").default(sql`'[]'::jsonb`),
  tools: jsonb("tools").default(sql`'[]'::jsonb`),
  heartbeatCron: text("heartbeat_cron"),
  budgetMonthly: numeric("budget_monthly", { precision: 10, scale: 2 }).default("0"),
  budgetSpent: numeric("budget_spent", { precision: 10, scale: 2 }).default("0"),
  endpoint: text("endpoint"),
  lastSeen: timestamp("last_seen"),
  description: text("description").default(""),
  systemPrompt: text("system_prompt").default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const tasks = pgTable("tasks", {
  id: uuid("id").primaryKey().defaultRandom(),
  kingdomId: uuid("kingdom_id").notNull().references(() => kingdoms.id),
  agentId: uuid("agent_id").references(() => agents.id),
  provinceId: uuid("province_id").references(() => provinces.id),
  title: text("title").notNull(),
  description: text("description").default(""),
  status: text("status").notNull().default("pending"),
  priority: text("priority").default("normal"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  completedAt: timestamp("completed_at"),
});

export const connectors = pgTable("connectors", {
  id: uuid("id").primaryKey().defaultRandom(),
  roomId: uuid("room_id").notNull().references(() => rooms.id),
  type: text("type").notNull(),
  source: text("source").notNull(),
  name: text("name").notNull(),
  config: jsonb("config").default(sql`'{}'::jsonb`),
  refreshInterval: text("refresh_interval"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const events = pgTable("events", {
  id: uuid("id").primaryKey().defaultRandom(),
  kingdomId: uuid("kingdom_id").notNull().references(() => kingdoms.id),
  type: text("type").notNull(),
  data: jsonb("data").default(sql`'{}'::jsonb`),
  roomId: uuid("room_id").references(() => rooms.id),
  agentId: uuid("agent_id").references(() => agents.id),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
});

export const chatMessages = pgTable("chat_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  roomId: uuid("room_id").notNull().references(() => rooms.id),
  senderType: text("sender_type").notNull(),
  senderId: text("sender_id").notNull(),
  content: text("content").notNull(),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
});
