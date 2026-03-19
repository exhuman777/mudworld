import type { WidgetData, WidgetDataProvider } from "./types.js";
import type { WidgetConfig } from "../shared/types.js";
import type { Database } from "../db/index.js";
import { createKanbanDb, createKanbanProvider } from "./data/kanban.js";
import { createAgentListDb, createAgentListProvider } from "./data/agent-list.js";
import { createFeedDb, createFeedProvider } from "./data/feed.js";
import { createStatDb, createStatCardProvider } from "./data/stat-card.js";

export class WidgetRegistry {
  private providers: Map<string, WidgetDataProvider> = new Map();

  constructor(db: Database) {
    this.providers.set("kanban", createKanbanProvider(createKanbanDb(db)));
    this.providers.set("agent-list", createAgentListProvider(createAgentListDb(db)));
    this.providers.set("feed", createFeedProvider(createFeedDb(db)));
    this.providers.set("stat-card", createStatCardProvider(createStatDb(db)));
  }

  registerWidget(type: string, provider: WidgetDataProvider): void {
    this.providers.set(type, provider);
  }

  async getWidgetData(widgetConfig: WidgetConfig, roomId: string): Promise<WidgetData> {
    const provider = this.providers.get(widgetConfig.type);
    if (!provider) {
      throw new Error(`No provider registered for widget type: ${widgetConfig.type}`);
    }
    return provider(roomId, widgetConfig.config ?? {});
  }

  async getRoomWidgets(roomId: string, widgetConfigs: WidgetConfig[]): Promise<WidgetData[]> {
    return Promise.all(widgetConfigs.map((wc) => this.getWidgetData(wc, roomId)));
  }
}
