import type { MudEngine } from "../engine.js";
import type { RoomView, CommandDef } from "../types.js";

function renderRoomView(view: RoomView): string {
  const lines: string[] = [];

  lines.push(view.name.toUpperCase());
  lines.push(view.description);

  if (view.agents.length > 0) {
    const agentList = view.agents.map((a) => `${a.name} (${a.status})`).join(", ");
    lines.push(`Agents here: ${agentList}`);
  }

  if (view.exits.length > 0) {
    const exitList = view.exits.map((e) => `[${e.label}] ${e.direction}`).join(", ");
    lines.push(`Exits: ${exitList}`);
  }

  if (view.widgets.length > 0) {
    const widgetList = view.widgets.map((w) => w.name).join(", ");
    lines.push(`Objects: ${widgetList}`);
  }

  return lines.join("\n");
}

export function lookCommand(engine: MudEngine): CommandDef {
  return {
    name: "look",
    description: "Describe the current room, its agents, exits, and objects.",
    usage: "look",
    handler: async (session) => {
      try {
        const view = await engine.getRoomView(session.currentRoomId);
        return { success: true, output: renderRoomView(view) };
      } catch (err) {
        return { success: false, output: `look failed: ${(err as Error).message}` };
      }
    },
  };
}

export function goCommand(engine: MudEngine): CommandDef {
  return {
    name: "go",
    description: "Move through an exit by direction or label.",
    usage: "go <direction|label>",
    handler: async (session, args) => {
      if (args.length === 0) {
        return { success: false, output: "Usage: go <direction|label>" };
      }
      return engine.moveToRoom(session, args[0]);
    },
  };
}

export function mapCommand(engine: MudEngine): CommandDef {
  return {
    name: "map",
    description: "Show an ASCII tree of the kingdom's provinces and rooms.",
    usage: "map [kingdomId]",
    handler: async (session, args) => {
      // If a kingdomId arg is given use it, otherwise fall back to session.userId
      // (kingdom ID will come from session in later tasks; for now accept explicit arg)
      const kingdomId = args[0] ?? session.userId;
      try {
        const provinces = await engine.getKingdomMap(kingdomId);
        if (provinces.length === 0) {
          return { success: false, output: "No provinces found for this kingdom." };
        }

        const lines: string[] = ["KINGDOM MAP", ""];
        for (let pi = 0; pi < provinces.length; pi++) {
          const p = provinces[pi];
          const isLastProvince = pi === provinces.length - 1;
          const provinceBranch = isLastProvince ? "\\--" : "+--";
          lines.push(`${provinceBranch} [${p.name.toUpperCase()}]`);

          const indent = isLastProvince ? "    " : "|   ";
          for (let ri = 0; ri < p.rooms.length; ri++) {
            const r = p.rooms[ri];
            const isLastRoom = ri === p.rooms.length - 1;
            const roomBranch = isLastRoom ? "\\--" : "+--";
            lines.push(`${indent}${roomBranch} ${r.name} (${r.slug})`);
          }

          if (!isLastProvince) {
            lines.push("|");
          }
        }

        return { success: true, output: lines.join("\n") };
      } catch (err) {
        return { success: false, output: `map failed: ${(err as Error).message}` };
      }
    },
  };
}
