import type { Exit, WidgetConfig } from "../shared/types.js";

export interface Session {
  userId: string;
  currentRoomId: string;
  username: string;
  kingdomId: string;
}

export interface RoomView {
  id: string;
  name: string;
  slug: string;
  description: string;
  exits: Exit[];
  agents: { id: string; name: string; role: string; status: string }[];
  widgets: WidgetConfig[];
}

export interface CommandResult {
  success: boolean;
  output: string;
}

export type CommandHandler = (session: Session, args: string[]) => Promise<CommandResult>;

export interface CommandDef {
  name: string;
  description: string;
  usage: string;
  handler: CommandHandler;
}
