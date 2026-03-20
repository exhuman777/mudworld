import type { MudEngine } from "../engine.js";
import type { CommandDef } from "../types.js";
import {
  renderRoom,
  panel,
  boldAmber,
  dim,
  amber,
  errorMsg,
} from "../display.js";

export function lookCommand(engine: MudEngine): CommandDef {
  return {
    name: "look",
    description: "Describe the current room, its agents, exits, and objects.",
    usage: "look",
    handler: async (session) => {
      try {
        const view = await engine.getRoomView(session.currentRoomId);
        const content = renderRoom(view);
        return { success: true, output: panel(view.name.toUpperCase(), content) };
      } catch (err) {
        return { success: false, output: errorMsg(`look failed: ${(err as Error).message}`) };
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
        return { success: false, output: errorMsg("Usage: go <direction|label>") };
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
      const kingdomId = args[0] ?? session.kingdomId;
      try {
        const provinces = await engine.getKingdomMap(kingdomId);
        if (provinces.length === 0) {
          return { success: false, output: errorMsg("No provinces found for this kingdom.") };
        }

        const lines: string[] = [];
        for (let pi = 0; pi < provinces.length; pi++) {
          const p = provinces[pi];
          const isLastProvince = pi === provinces.length - 1;
          const branch = isLastProvince ? "\u2514\u2500\u2500" : "\u251c\u2500\u2500";
          lines.push(`${branch} ${boldAmber(`[${p.name.toUpperCase()}]`)}`);

          const indent = isLastProvince ? "    " : "\u2502   ";
          for (let ri = 0; ri < p.rooms.length; ri++) {
            const r = p.rooms[ri];
            const isLastRoom = ri === p.rooms.length - 1;
            const roomBranch = isLastRoom ? "\u2514\u2500\u2500" : "\u251c\u2500\u2500";
            lines.push(`${indent}${roomBranch} ${r.name} ${dim(`(${r.slug})`)}`);
          }

          if (!isLastProvince) {
            lines.push(`${amber("\u2502")}`);
          }
        }

        return { success: true, output: panel("KINGDOM MAP", lines.join("\n")) };
      } catch (err) {
        return { success: false, output: errorMsg(`map failed: ${(err as Error).message}`) };
      }
    },
  };
}
