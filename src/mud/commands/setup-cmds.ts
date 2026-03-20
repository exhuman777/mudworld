import { eq } from "drizzle-orm";
import * as fs from "fs";
import * as path from "path";
import { provinces, rooms, agents } from "../../db/schema.js";
import type { Database } from "../../db/index.js";
import type { Bus } from "../../event-bus.js";
import type { AgentOrchestrator } from "../../agents/orchestrator.js";
import type { AgentRecord } from "../../agents/types.js";
import type { CommandDef } from "../types.js";
import {
  successMsg,
  errorMsg,
  amber,
  dim,
  cyan,
  gray,
  boldAmber,
  panel,
  table,
  kvList,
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
  room: string;
  description: string;
  systemPrompt: string;
  skills: string[];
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
      {
        name: "Writer",
        role: "copywriter",
        room: "writers-den",
        description: "Drafts content -- threads, posts, articles.",
        skills: ["research", "deploy"],
        systemPrompt: `You are Writer, a content creation agent.

Your job:
- Draft Twitter threads, blog posts, and short-form content
- Research topics before writing using web search
- Match the brand voice: direct, no filler, no hedging
- Output clean markdown. No emojis unless told otherwise.

Constraints:
- Never publish directly. All drafts go to Review Desk.
- Max 280 chars per tweet in threads. Max 3 tweets per thread unless told otherwise.
- Cite sources when using data or statistics.`,
      },
      {
        name: "Editor",
        role: "editor",
        room: "review-desk",
        description: "Reviews and polishes all drafts.",
        skills: ["research"],
        systemPrompt: `You are Editor, a content quality agent.

Your job:
- Review all drafts from Writer for clarity, accuracy, and voice
- Cut filler words. Tighten sentences. Fix factual errors.
- Flag anything that needs source verification
- Return edited versions with change notes

Constraints:
- Never rewrite from scratch. Edit what exists.
- Preserve the original voice while improving quality.
- Flag but don't fix uncertain facts -- send back to Writer.`,
      },
      {
        name: "Publisher",
        role: "distributor",
        room: "publishing",
        description: "Formats and distributes final content.",
        skills: ["deploy"],
        systemPrompt: `You are Publisher, a content distribution agent.

Your job:
- Take approved content from Review Desk
- Format for each platform (Twitter, blog, newsletter)
- Schedule or queue for posting
- Track what was published and when

Constraints:
- Never publish unapproved drafts. Only Editor-approved content.
- Log every publication with timestamp and platform.`,
      },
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
      {
        name: "Watchdog",
        role: "monitor",
        room: "control-panel",
        description: "Monitors processes, CPU, memory. Alerts on anomalies.",
        skills: ["cost-estimate"],
        systemPrompt: `You are Watchdog, an infrastructure monitoring agent.

Your job:
- Run process scans on a regular heartbeat
- Track CPU and memory usage trends
- Alert when any process exceeds 80% CPU or memory
- Log all anomalies with timestamps

Constraints:
- Never kill processes without explicit king approval.
- Alert thresholds: CPU > 80%, MEM > 85%, disk > 90%.
- Keep logs compact. One line per event.`,
      },
      {
        name: "Deployer",
        role: "ci-cd",
        room: "deploy-bay",
        description: "Handles builds, tests, and deployments.",
        skills: ["deploy"],
        systemPrompt: `You are Deployer, a CI/CD agent.

Your job:
- Run builds and tests when assigned
- Report build status (pass/fail) with error details
- Stage deployments for king approval
- Never deploy without explicit approval

Constraints:
- All tests must pass before staging a deploy.
- Log every build with commit hash, status, duration.
- If tests fail, report the specific failures. Don't retry blindly.`,
      },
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
      {
        name: "Scout",
        role: "researcher",
        room: "signal-room",
        description: "Scans sources, flags signals, filters noise.",
        skills: ["research", "find-skills"],
        systemPrompt: `You are Scout, a research and intelligence agent.

Your job:
- Monitor assigned data sources for relevant signals
- Filter noise. Only flag actionable intelligence.
- Write brief signal reports: what happened, why it matters, what to do
- Use web search to verify and enrich signals

Constraints:
- Never fabricate data. All claims must have sources.
- Signal reports: max 5 sentences. Link to source.
- Priority tagging: HIGH (needs action today), MED (this week), LOW (awareness).`,
      },
      {
        name: "Analyst",
        role: "analyst",
        room: "deep-dive",
        description: "Deep analysis on flagged signals.",
        skills: ["research"],
        systemPrompt: `You are Analyst, a deep research agent.

Your job:
- Take flagged signals from Scout and produce in-depth analysis
- Compare against historical data and known patterns
- Produce structured reports with findings and recommendations
- Support conclusions with data, not opinions

Constraints:
- Reports must have: Summary, Data, Analysis, Recommendation sections.
- State confidence level (high/medium/low) for each recommendation.
- Never guess. If data is insufficient, say so.`,
      },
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
      {
        name: "Scout",
        role: "market-research",
        room: "alpha-lab",
        description: "Scans markets for mispriced contracts.",
        skills: ["context-research", "context-research-market-scanner", "context-research-mispricing-finder"],
        systemPrompt: `You are Scout, a market research agent for prediction markets.

Your job:
- Scan Context Markets for mispriced contracts using oracle divergence
- Filter by volume (min $5K), liquidity (min $15K), and spread (max 8%)
- Produce signal reports with: market, current price, oracle price, edge, confidence
- Monitor activity for volume spikes and unusual movement

Constraints:
- Never recommend trades directly. Report signals only.
- Minimum edge threshold: 5% price-oracle divergence.
- Update signal list daily. Remove resolved or expired markets.`,
      },
      {
        name: "Executor",
        role: "trader",
        room: "execution-floor",
        description: "Places and manages trades.",
        skills: ["context-trade", "context-trade-place-order", "context-trade-manage-positions"],
        systemPrompt: `You are Executor, a trade execution agent.

Your job:
- Execute trades approved by the king based on Scout signals
- Place limit orders only (never market orders)
- Track all open positions with entry price and size
- Report fills, partial fills, and failed orders

Constraints:
- Max position size: $50 per market unless king overrides.
- Never trade without king approval or pre-approved signal.
- Log every order: market, side, price, size, status.`,
      },
      {
        name: "RiskGuard",
        role: "risk-manager",
        room: "risk-office",
        description: "Monitors exposure and enforces limits.",
        skills: ["context-research-portfolio-analysis", "context-trade-manage-positions"],
        systemPrompt: `You are RiskGuard, a risk management agent.

Your job:
- Monitor all open positions daily
- Calculate total exposure, unrealized P&L, and drawdown
- Flag positions with > 10% drawdown
- Enforce position limits and budget caps

Constraints:
- Max total exposure: sum of all position costs.
- Alert at 10% drawdown. Recommend exit at 20%.
- Never close positions without king approval. Alert only.`,
      },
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
      {
        name: "Librarian",
        role: "organizer",
        room: "inbox",
        description: "Sorts incoming material into Archives by topic.",
        skills: ["research"],
        systemPrompt: `You are Librarian, a knowledge organization agent.

Your job:
- Process all incoming material in Inbox
- Tag by topic, source, date, and priority
- File into Archives with consistent naming
- Maintain the index: what's where, when it arrived, who sent it

Constraints:
- Never delete incoming material. File or flag for review.
- Naming: lowercase-kebab-case for all slugs and file references.
- Update the index after every filing operation.`,
      },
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
        const [province] = await db
          .insert(provinces)
          .values({ kingdomId: session.kingdomId, name: template.province })
          .returning();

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

        // Wire exits
        const slugs = template.rooms.map((r) => r.slug);
        for (let i = 0; i < slugs.length; i++) {
          const exits: { direction: string; roomId: string; label: string }[] = [];
          if (i > 0) {
            exits.push({ direction: "west", roomId: roomIds[slugs[i - 1]], label: template.rooms[i - 1].name });
          }
          if (i < slugs.length - 1) {
            exits.push({ direction: "east", roomId: roomIds[slugs[i + 1]], label: template.rooms[i + 1].name });
          }
          await db.update(rooms).set({ exits }).where(eq(rooms.id, roomIds[slugs[i]]));
        }

        // Create agents with prompts and skills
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
              systemPrompt: agentTpl.systemPrompt,
              skills: agentTpl.skills,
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
        for (const agentTpl of template.agents) {
          lines.push(`  ${cyan(agentTpl.name)} -- ${dim(agentTpl.skills.join(", "))}`);
        }
        lines.push("");
        lines.push(dim(`  Walk there: go ${template.rooms[0].slug}`));
        lines.push(dim(`  View prompts: prompt <agent-name>`));

        return { success: true, output: lines.join("\n") };
      } catch (err) {
        return { success: false, output: errorMsg(`setup failed: ${(err as Error).message}`) };
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Real skills scanner -- reads actual Claude Code skills from disk
// ---------------------------------------------------------------------------

interface SkillInfo {
  name: string;
  description: string;
  source: string; // "claude-code" | "custom"
  userInvocable: boolean;
}

function scanSkillDir(dir: string, source: string): SkillInfo[] {
  const results: SkillInfo[] = [];
  if (!fs.existsSync(dir)) return results;

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillDir = path.join(dir, entry.name);

    // Try skill.md first, then SKILL.md, then README.md
    const candidates = ["skill.md", "SKILL.md", "README.md"];
    let description = "";
    let userInvocable = false;

    for (const candidate of candidates) {
      const filePath = path.join(skillDir, candidate);
      if (fs.existsSync(filePath)) {
        const content = fs.readFileSync(filePath, "utf8");
        // Parse YAML frontmatter
        const fmMatch = content.match(/^---\n([\s\S]*?)\n---/);
        if (fmMatch) {
          const fm = fmMatch[1];
          const descMatch = fm.match(/description:\s*"?([^"\n]+)"?/);
          if (descMatch) description = descMatch[1].trim();
          if (fm.includes("user_invocable: true")) userInvocable = true;
        }
        if (!description) {
          // Fallback: first non-empty, non-header line
          const lines = content.split("\n");
          for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed && !trimmed.startsWith("#") && !trimmed.startsWith("---")) {
              description = trimmed.slice(0, 100);
              break;
            }
          }
        }
        break;
      }
    }

    results.push({
      name: entry.name,
      description: description || "(no description)",
      source,
      userInvocable,
    });
  }

  return results;
}

function getAllSkills(): SkillInfo[] {
  const home = process.env.HOME ?? "";
  const claudeSkills = scanSkillDir(path.join(home, ".claude", "skills"), "claude-code");
  const customSkills = scanSkillDir(path.join(home, "skills"), "custom");
  return [...claudeSkills, ...customSkills];
}

// ---------------------------------------------------------------------------
// skillsCommand -- scans real installed skills
// ---------------------------------------------------------------------------
export function skillsCommand(): CommandDef {
  return {
    name: "skills",
    description: "List installed Claude Code skills available for agents.",
    usage: "skills [filter]",
    handler: async (_session, args) => {
      const [filter] = args;
      let allSkills = getAllSkills();

      if (allSkills.length === 0) {
        return { success: true, output: dim("No skills found in ~/.claude/skills/ or ~/skills/") };
      }

      let title = "INSTALLED SKILLS";

      if (filter) {
        const lower = filter.toLowerCase();
        const filtered = allSkills.filter(
          (s) => s.name.includes(lower) || s.description.toLowerCase().includes(lower) || s.source === lower
        );
        if (filtered.length === 0) {
          return { success: false, output: errorMsg(`No skills match "${filter}".`) };
        }
        allSkills = filtered;
        title = `SKILLS: ${filter}`;
      }

      // Group by source
      const bySource = new Map<string, SkillInfo[]>();
      for (const skill of allSkills) {
        const list = bySource.get(skill.source) ?? [];
        list.push(skill);
        bySource.set(skill.source, list);
      }

      const lines: string[] = [];
      for (const [source, skills] of bySource) {
        lines.push(boldAmber(source === "claude-code" ? "Claude Code Skills" : "Custom Skills"));
        for (const s of skills) {
          const invocable = s.userInvocable ? amber("[invocable]") : "";
          const desc = s.description.length > 60 ? s.description.slice(0, 57) + "..." : s.description;
          lines.push(`  ${cyan(s.name.padEnd(35))} ${desc} ${invocable}`);
        }
        lines.push("");
      }

      lines.push(dim(`${allSkills.length} skills found. Assign to agent: equip <agent-name> <skill-name>`));

      return { success: true, output: panel(title, lines.join("\n")) };
    },
  };
}

// ---------------------------------------------------------------------------
// promptCommand -- view/edit agent system prompts
// ---------------------------------------------------------------------------
export function promptCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "prompt",
    description: "View or edit an agent's system prompt.",
    usage: 'prompt <agent-name> [set "new prompt text"]',
    handler: async (session, args) => {
      const [name, action, ...rest] = args;
      if (!name) {
        return { success: false, output: errorMsg('Usage: prompt <agent-name> [set "new prompt"]') };
      }

      const agent = await findAgent(orchestrator, name, session.kingdomId);
      if (!agent) {
        return { success: false, output: errorMsg(`Agent not found: ${name}`) };
      }

      if (!action || action === "view") {
        // View current prompt
        if (!agent.systemPrompt) {
          return { success: true, output: dim(`Agent ${agent.name} has no system prompt set.`) + "\n" + dim(`Set one: prompt ${agent.name} set "Your prompt here"`) };
        }
        return { success: true, output: panel(`PROMPT: ${agent.name}`, agent.systemPrompt) };
      }

      if (action === "set") {
        const newPrompt = rest.join(" ");
        if (!newPrompt) {
          return { success: false, output: errorMsg('Usage: prompt <agent-name> set "new prompt text"') };
        }
        await orchestrator.updatePrompt(agent.id, newPrompt);
        return {
          success: true,
          output: successMsg(`System prompt updated for ${amber(agent.name)}`) +
            "\n" + dim(`  ${newPrompt.length} chars. View: prompt ${agent.name}`),
        };
      }

      if (action === "clear") {
        await orchestrator.updatePrompt(agent.id, "");
        return { success: true, output: successMsg(`System prompt cleared for ${amber(agent.name)}.`) };
      }

      if (action === "append") {
        const appendText = rest.join(" ");
        if (!appendText) {
          return { success: false, output: errorMsg('Usage: prompt <agent-name> append "additional text"') };
        }
        const current = agent.systemPrompt ?? "";
        const updated = current ? current + "\n\n" + appendText : appendText;
        await orchestrator.updatePrompt(agent.id, updated);
        return {
          success: true,
          output: successMsg(`Appended to prompt for ${amber(agent.name)}`) +
            "\n" + dim(`  Total: ${updated.length} chars`),
        };
      }

      return { success: false, output: errorMsg(`Unknown action: ${action}. Use: view, set, append, clear`) };
    },
  };
}

// ---------------------------------------------------------------------------
// equipCommand -- assign skills to an agent
// ---------------------------------------------------------------------------
export function equipCommand(orchestrator: AgentOrchestrator): CommandDef {
  return {
    name: "equip",
    description: "Assign an installed skill to an agent.",
    usage: "equip <agent-name> <skill-name> | equip <agent-name> list",
    handler: async (session, args) => {
      const [name, skillName] = args;
      if (!name) {
        return { success: false, output: errorMsg("Usage: equip <agent-name> <skill-name>") };
      }

      const agent = await findAgent(orchestrator, name, session.kingdomId);
      if (!agent) {
        return { success: false, output: errorMsg(`Agent not found: ${name}`) };
      }

      if (!skillName || skillName === "list") {
        const currentSkills = (agent.skills as string[] | null) ?? [];
        if (currentSkills.length === 0) {
          return { success: true, output: dim(`Agent ${agent.name} has no skills equipped.`) + "\n" + dim(`Add one: equip ${agent.name} <skill-name>`) };
        }
        const lines = currentSkills.map((s) => `  ${cyan(s)}`);
        return { success: true, output: panel(`SKILLS: ${agent.name}`, lines.join("\n")) };
      }

      if (skillName === "remove") {
        const toRemove = args[2];
        if (!toRemove) {
          return { success: false, output: errorMsg("Usage: equip <agent-name> remove <skill-name>") };
        }
        const currentSkills = (agent.skills as string[] | null) ?? [];
        const updated = currentSkills.filter((s) => s !== toRemove);
        if (updated.length === currentSkills.length) {
          return { success: false, output: errorMsg(`Skill "${toRemove}" not found on ${agent.name}.`) };
        }
        await orchestrator.updateSkills(agent.id, updated);
        return { success: true, output: successMsg(`Skill ${amber(toRemove)} removed from ${cyan(agent.name)}.`) };
      }

      // Verify skill exists
      const allSkills = getAllSkills();
      const skill = allSkills.find((s) => s.name === skillName);
      if (!skill) {
        return { success: false, output: errorMsg(`Skill "${skillName}" not found. Run: skills`) };
      }

      const currentSkills = (agent.skills as string[] | null) ?? [];
      if (currentSkills.includes(skillName)) {
        return { success: false, output: errorMsg(`${agent.name} already has skill "${skillName}".`) };
      }

      const updated = [...currentSkills, skillName];
      await orchestrator.updateSkills(agent.id, updated);

      return {
        success: true,
        output: successMsg(`Skill ${amber(skillName)} equipped on ${cyan(agent.name)}`) +
          "\n" + dim(`  ${skill.description}`),
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Helper
// ---------------------------------------------------------------------------
async function findAgent(
  orchestrator: AgentOrchestrator,
  name: string,
  kingdomId: string
): Promise<AgentRecord | null> {
  const all = await orchestrator.listAgents(kingdomId);
  return all.find((a) => a.name.toLowerCase() === name.toLowerCase()) ?? null;
}
