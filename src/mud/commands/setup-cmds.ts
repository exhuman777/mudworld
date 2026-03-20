import { eq } from "drizzle-orm";
import { provinces, rooms, agents } from "../../db/schema.js";
import type { Database } from "../../db/index.js";
import type { Bus } from "../../event-bus.js";
import type { CommandDef } from "../types.js";
import {
  successMsg,
  errorMsg,
  amber,
  dim,
  cyan,
  boldAmber,
  panel,
  table,
  kvList,
  colorStatus,
} from "../display.js";

// ---------------------------------------------------------------------------
// Predefined kingdom templates
// ---------------------------------------------------------------------------

interface RoomTemplate {
  name: string;
  slug: string;
  description: string;
  widgets: { name: string; type: string }[];
}

interface AgentTemplate {
  name: string;
  role: string;
  room: string; // slug reference
  description: string;
}

interface SetupTemplate {
  name: string;
  description: string;
  province: string;
  rooms: RoomTemplate[];
  agents: AgentTemplate[];
}

const TEMPLATES: Record<string, SetupTemplate> = {
  content: {
    name: "Content Team",
    description: "Content production pipeline with writer, editor, and publishing rooms.",
    province: "Content",
    rooms: [
      {
        name: "Writers Den",
        slug: "writers-den",
        description: "Drafts are born here. Quiet, focused, amber-lit.",
        widgets: [{ name: "Task Board", type: "kanban" }],
      },
      {
        name: "Review Desk",
        slug: "review-desk",
        description: "Every word gets scrutinized. Quality over speed.",
        widgets: [{ name: "Review Queue", type: "kanban" }],
      },
      {
        name: "Publishing",
        slug: "publishing",
        description: "Final stop before the world sees it.",
        widgets: [{ name: "Published", type: "feed" }],
      },
    ],
    agents: [
      { name: "Writer", role: "copywriter", room: "writers-den", description: "Drafts content -- threads, posts, articles." },
      { name: "Editor", role: "editor", room: "review-desk", description: "Reviews and polishes all drafts." },
      { name: "Publisher", role: "distributor", room: "publishing", description: "Formats and distributes final content." },
    ],
  },

  devops: {
    name: "DevOps Station",
    description: "Infrastructure monitoring and deployment pipeline.",
    province: "Infrastructure",
    rooms: [
      {
        name: "Control Panel",
        slug: "control-panel",
        description: "System metrics, process scans, uptime monitors.",
        widgets: [{ name: "Uptime", type: "stat-card" }, { name: "Processes", type: "agent-list" }],
      },
      {
        name: "Deploy Bay",
        slug: "deploy-bay",
        description: "CI/CD logs scroll endlessly. Green means go.",
        widgets: [{ name: "Build Log", type: "log-stream" }],
      },
    ],
    agents: [
      { name: "Watchdog", role: "monitor", room: "control-panel", description: "Monitors processes, CPU, memory. Alerts on anomalies." },
      { name: "Deployer", role: "ci-cd", room: "deploy-bay", description: "Handles builds, tests, and deployments." },
    ],
  },

  research: {
    name: "Research Hub",
    description: "Intelligence gathering with data feeds and analysis.",
    province: "Intelligence",
    rooms: [
      {
        name: "Signal Room",
        slug: "signal-room",
        description: "Data feeds from every source converge here.",
        widgets: [{ name: "Feed", type: "feed" }],
      },
      {
        name: "Deep Dive",
        slug: "deep-dive",
        description: "Long-form analysis. No interruptions.",
        widgets: [{ name: "Notes", type: "kanban" }],
      },
      {
        name: "Briefing Room",
        slug: "briefing-room",
        description: "Summaries and reports for the king.",
        widgets: [{ name: "Reports", type: "feed" }],
      },
    ],
    agents: [
      { name: "Scout", role: "researcher", room: "signal-room", description: "Scans sources, flags signals, filters noise." },
      { name: "Analyst", role: "analyst", room: "deep-dive", description: "Deep analysis on flagged signals." },
    ],
  },

  trading: {
    name: "Trading Desk",
    description: "Market operations with research, execution, and risk rooms.",
    province: "Trading",
    rooms: [
      {
        name: "Alpha Lab",
        slug: "alpha-lab",
        description: "Where alpha is found. Market data and models.",
        widgets: [{ name: "Markets", type: "feed" }, { name: "Stats", type: "stat-card" }],
      },
      {
        name: "Execution Floor",
        slug: "execution-floor",
        description: "Orders go out. Fills come in.",
        widgets: [{ name: "Order Book", type: "kanban" }],
      },
      {
        name: "Risk Office",
        slug: "risk-office",
        description: "Position sizing. Drawdown limits. The adult in the room.",
        widgets: [{ name: "Risk Metrics", type: "stat-card" }],
      },
    ],
    agents: [
      { name: "Scout", role: "market-research", room: "alpha-lab", description: "Scans markets for mispriced contracts." },
      { name: "Executor", role: "trader", room: "execution-floor", description: "Places and manages trades." },
      { name: "RiskGuard", role: "risk-manager", room: "risk-office", description: "Monitors exposure and enforces limits." },
    ],
  },

  library: {
    name: "Knowledge Base",
    description: "Organized second brain with filing and retrieval agents.",
    province: "Library",
    rooms: [
      {
        name: "Inbox",
        slug: "inbox",
        description: "Where new material arrives. Unsorted, unread.",
        widgets: [{ name: "Incoming", type: "feed" }],
      },
      {
        name: "Archives",
        slug: "archives",
        description: "Everything filed, tagged, searchable.",
        widgets: [{ name: "Index", type: "kanban" }],
      },
      {
        name: "Reading List",
        slug: "reading-list",
        description: "Queued for review. Prioritized.",
        widgets: [{ name: "Queue", type: "feed" }],
      },
    ],
    agents: [
      { name: "Librarian", role: "organizer", room: "inbox", description: "Sorts incoming material into Archives by topic." },
    ],
  },
};

// ---------------------------------------------------------------------------
// setupCommand
// ---------------------------------------------------------------------------
export function setupCommand(db: Database, bus: Bus): CommandDef {
  return {
    name: "setup",
    description: "Create a pre-built province with rooms and agents.",
    usage: "setup <template> | setup list",
    handler: async (session, args) => {
      const [templateName] = args;

      if (!templateName || templateName === "list") {
        const cols = [
          { header: "TEMPLATE", width: 12 },
          { header: "DESCRIPTION", width: 50 },
          { header: "ROOMS" },
          { header: "AGENTS" },
        ];
        const rows = Object.entries(TEMPLATES).map(([key, t]) => [
          amber(key),
          t.description,
          String(t.rooms.length),
          String(t.agents.length),
        ]);
        return { success: true, output: panel("AVAILABLE SETUPS", table(cols, rows)) };
      }

      const template = TEMPLATES[templateName.toLowerCase()];
      if (!template) {
        const available = Object.keys(TEMPLATES).join(", ");
        return { success: false, output: errorMsg(`Unknown template: ${templateName}. Available: ${available}`) };
      }

      try {
        // Create province
        const [province] = await db
          .insert(provinces)
          .values({ kingdomId: session.kingdomId, name: template.province })
          .returning();

        // Create rooms
        const roomIds: Record<string, string> = {};
        for (const roomTpl of template.rooms) {
          const [room] = await db
            .insert(rooms)
            .values({
              provinceId: province.id,
              name: roomTpl.name,
              slug: roomTpl.slug,
              description: roomTpl.description,
              widgetConfig: roomTpl.widgets,
            })
            .returning();
          roomIds[roomTpl.slug] = room.id;
        }

        // Wire exits: each room connects to the next, and back
        const slugs = template.rooms.map((r) => r.slug);
        for (let i = 0; i < slugs.length; i++) {
          const exits: { direction: string; roomId: string; label: string }[] = [];
          if (i > 0) {
            exits.push({
              direction: "west",
              roomId: roomIds[slugs[i - 1]],
              label: template.rooms[i - 1].name,
            });
          }
          if (i < slugs.length - 1) {
            exits.push({
              direction: "east",
              roomId: roomIds[slugs[i + 1]],
              label: template.rooms[i + 1].name,
            });
          }
          await db
            .update(rooms)
            .set({ exits })
            .where(eq(rooms.id, roomIds[slugs[i]]));
        }

        // Create agents and station them
        const createdAgents: string[] = [];
        for (const agentTpl of template.agents) {
          const roomId = roomIds[agentTpl.room] ?? null;
          await db
            .insert(agents)
            .values({
              kingdomId: session.kingdomId,
              name: agentTpl.name,
              role: agentTpl.role,
              type: "internal",
              status: "idle",
              roomId,
              description: agentTpl.description,
            })
            .returning();
          createdAgents.push(agentTpl.name);
        }

        bus.emit("room:created", { roomId: "", provinceId: province.id });

        const lines: string[] = [];
        lines.push(successMsg(`Setup ${amber(template.name)} complete`));
        lines.push("");
        lines.push(`  ${dim("Province:")} ${amber(template.province)}`);
        lines.push(`  ${dim("Rooms:")}    ${template.rooms.map((r) => amber(r.name)).join(", ")}`);
        lines.push(`  ${dim("Agents:")}   ${createdAgents.map((n) => cyan(n)).join(", ")}`);
        lines.push("");
        lines.push(dim(`  Walk there: go ${template.rooms[0].slug}`));

        return { success: true, output: lines.join("\n") };
      } catch (err) {
        return { success: false, output: errorMsg(`setup failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Agent skills registry
// ---------------------------------------------------------------------------

interface SkillDef {
  name: string;
  category: string;
  description: string;
  provider: string;
  roles: string[];
}

const SKILLS: SkillDef[] = [
  // Code
  { name: "code-review", category: "Code", description: "Review PRs, flag issues, suggest fixes", provider: "claude", roles: ["developer", "reviewer"] },
  { name: "code-generation", category: "Code", description: "Write code from task descriptions", provider: "claude", roles: ["developer", "coder"] },
  { name: "refactoring", category: "Code", description: "Restructure code for clarity and performance", provider: "claude", roles: ["developer"] },
  { name: "testing", category: "Code", description: "Write and run unit/integration tests", provider: "claude", roles: ["developer", "qa"] },
  { name: "debugging", category: "Code", description: "Trace bugs, identify root causes, fix", provider: "claude", roles: ["developer"] },

  // Content
  { name: "copywriting", category: "Content", description: "Write marketing copy, threads, posts", provider: "claude", roles: ["copywriter", "writer"] },
  { name: "editing", category: "Content", description: "Proofread, restructure, polish text", provider: "claude", roles: ["editor"] },
  { name: "translation", category: "Content", description: "Translate content between languages", provider: "claude", roles: ["translator"] },
  { name: "summarization", category: "Content", description: "Condense long-form into key points", provider: "claude", roles: ["analyst", "researcher"] },

  // Research
  { name: "web-search", category: "Research", description: "Search the web for current information", provider: "brave", roles: ["researcher", "analyst"] },
  { name: "rss-monitoring", category: "Research", description: "Monitor RSS feeds for new content", provider: "connector", roles: ["monitor", "researcher"] },
  { name: "data-analysis", category: "Research", description: "Analyze datasets, find patterns", provider: "claude", roles: ["analyst", "data-scientist"] },
  { name: "competitive-intel", category: "Research", description: "Track competitor activity and changes", provider: "claude", roles: ["researcher"] },

  // Operations
  { name: "process-monitoring", category: "Ops", description: "Scan and monitor local processes", provider: "scanner", roles: ["monitor", "devops"] },
  { name: "deployment", category: "Ops", description: "Build, test, deploy applications", provider: "process", roles: ["ci-cd", "devops"] },
  { name: "alerting", category: "Ops", description: "Trigger alerts on thresholds or anomalies", provider: "bus", roles: ["monitor", "devops"] },
  { name: "scheduling", category: "Ops", description: "Schedule recurring tasks via cron", provider: "heartbeat", roles: ["scheduler"] },

  // Trading
  { name: "market-scanning", category: "Trading", description: "Scan markets for opportunities", provider: "api", roles: ["market-research", "trader"] },
  { name: "order-execution", category: "Trading", description: "Place and manage trade orders", provider: "api", roles: ["trader", "executor"] },
  { name: "risk-management", category: "Trading", description: "Monitor exposure, enforce position limits", provider: "claude", roles: ["risk-manager"] },

  // Social
  { name: "social-posting", category: "Social", description: "Post to Twitter, Farcaster, etc.", provider: "api", roles: ["social", "distributor"] },
  { name: "community-monitoring", category: "Social", description: "Track mentions, replies, engagement", provider: "api", roles: ["social", "monitor"] },

  // Organization
  { name: "task-management", category: "Org", description: "Create, assign, track tasks", provider: "internal", roles: ["manager", "organizer"] },
  { name: "filing", category: "Org", description: "Sort, tag, organize documents and notes", provider: "claude", roles: ["organizer", "librarian"] },
  { name: "reporting", category: "Org", description: "Generate status reports and summaries", provider: "claude", roles: ["manager", "analyst"] },
];

// ---------------------------------------------------------------------------
// skillsCommand
// ---------------------------------------------------------------------------
export function skillsCommand(): CommandDef {
  return {
    name: "skills",
    description: "List available skills that agents can use.",
    usage: "skills [category|agent-role]",
    handler: async (_session, args) => {
      const [filter] = args;

      let filtered = SKILLS;
      let title = "AVAILABLE SKILLS";

      if (filter) {
        const lower = filter.toLowerCase();
        // Try category match first, then role match
        const byCat = SKILLS.filter((s) => s.category.toLowerCase() === lower);
        const byRole = SKILLS.filter((s) => s.roles.includes(lower));

        if (byCat.length > 0) {
          filtered = byCat;
          title = `SKILLS: ${filter.toUpperCase()}`;
        } else if (byRole.length > 0) {
          filtered = byRole;
          title = `SKILLS FOR: ${filter}`;
        } else {
          return { success: false, output: errorMsg(`No skills match "${filter}". Try a category (Code, Content, Research, Ops, Trading, Social, Org) or agent role.`) };
        }
      }

      // Group by category
      const groups = new Map<string, SkillDef[]>();
      for (const skill of filtered) {
        const list = groups.get(skill.category) ?? [];
        list.push(skill);
        groups.set(skill.category, list);
      }

      const lines: string[] = [];
      for (const [category, skills] of groups) {
        lines.push(boldAmber(category));
        for (const s of skills) {
          lines.push(`  ${amber(s.name.padEnd(22))} ${s.description}`);
          lines.push(`  ${" ".repeat(22)} ${dim(`provider: ${s.provider}  roles: ${s.roles.join(", ")}`)}`);
        }
        lines.push("");
      }

      lines.push(dim("Filter by category or role: skills code | skills developer"));

      return { success: true, output: panel(title, lines.join("\n")) };
    },
  };
}
