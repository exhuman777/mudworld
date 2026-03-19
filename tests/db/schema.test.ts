import { describe, it, expect } from "vitest";
import * as schema from "../../src/db/schema.js";

describe("database schema", () => {
  it("exports all 8 tables", () => {
    expect(schema.kingdoms).toBeDefined();
    expect(schema.provinces).toBeDefined();
    expect(schema.rooms).toBeDefined();
    expect(schema.agents).toBeDefined();
    expect(schema.tasks).toBeDefined();
    expect(schema.connectors).toBeDefined();
    expect(schema.events).toBeDefined();
    expect(schema.chatMessages).toBeDefined();
  });

  it("kingdoms has expected columns", () => {
    const cols = Object.keys(schema.kingdoms);
    expect(cols).toContain("id");
    expect(cols).toContain("name");
    expect(cols).toContain("description");
    expect(cols).toContain("settings");
    expect(cols).toContain("createdAt");
  });

  it("provinces has expected columns", () => {
    const cols = Object.keys(schema.provinces);
    expect(cols).toContain("id");
    expect(cols).toContain("kingdomId");
    expect(cols).toContain("name");
    expect(cols).toContain("budgetMonthly");
    expect(cols).toContain("budgetSpent");
    expect(cols).toContain("createdAt");
  });

  it("rooms has expected columns", () => {
    const cols = Object.keys(schema.rooms);
    expect(cols).toContain("id");
    expect(cols).toContain("provinceId");
    expect(cols).toContain("name");
    expect(cols).toContain("slug");
    expect(cols).toContain("exits");
    expect(cols).toContain("widgetConfig");
    expect(cols).toContain("commands");
    expect(cols).toContain("permissions");
    expect(cols).toContain("createdAt");
  });

  it("agents has expected columns", () => {
    const cols = Object.keys(schema.agents);
    expect(cols).toContain("id");
    expect(cols).toContain("kingdomId");
    expect(cols).toContain("roomId");
    expect(cols).toContain("name");
    expect(cols).toContain("role");
    expect(cols).toContain("type");
    expect(cols).toContain("provider");
    expect(cols).toContain("status");
    expect(cols).toContain("skills");
    expect(cols).toContain("tools");
    expect(cols).toContain("heartbeatCron");
    expect(cols).toContain("budgetMonthly");
    expect(cols).toContain("budgetSpent");
    expect(cols).toContain("endpoint");
    expect(cols).toContain("lastSeen");
    expect(cols).toContain("createdAt");
  });

  it("tasks has expected columns", () => {
    const cols = Object.keys(schema.tasks);
    expect(cols).toContain("id");
    expect(cols).toContain("kingdomId");
    expect(cols).toContain("agentId");
    expect(cols).toContain("provinceId");
    expect(cols).toContain("title");
    expect(cols).toContain("status");
    expect(cols).toContain("priority");
    expect(cols).toContain("createdAt");
    expect(cols).toContain("completedAt");
  });

  it("connectors has expected columns", () => {
    const cols = Object.keys(schema.connectors);
    expect(cols).toContain("id");
    expect(cols).toContain("roomId");
    expect(cols).toContain("type");
    expect(cols).toContain("source");
    expect(cols).toContain("name");
    expect(cols).toContain("config");
    expect(cols).toContain("refreshInterval");
    expect(cols).toContain("createdAt");
  });

  it("events has expected columns", () => {
    const cols = Object.keys(schema.events);
    expect(cols).toContain("id");
    expect(cols).toContain("kingdomId");
    expect(cols).toContain("type");
    expect(cols).toContain("data");
    expect(cols).toContain("roomId");
    expect(cols).toContain("agentId");
    expect(cols).toContain("timestamp");
  });

  it("chatMessages has expected columns", () => {
    const cols = Object.keys(schema.chatMessages);
    expect(cols).toContain("id");
    expect(cols).toContain("roomId");
    expect(cols).toContain("senderType");
    expect(cols).toContain("senderId");
    expect(cols).toContain("content");
    expect(cols).toContain("timestamp");
  });
});
