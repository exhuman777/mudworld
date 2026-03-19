import { schedule } from "node-cron";
import type { ScheduledTask } from "node-cron";
import type { AgentOrchestrator } from "./orchestrator.js";
import type { BudgetTracker } from "./budget.js";
import type { Bus } from "../event-bus.js";

export class HeartbeatScheduler {
  private orchestrator: AgentOrchestrator;
  private bus: Bus;
  private budget: BudgetTracker;
  private jobs: Map<string, ScheduledTask> = new Map();

  constructor(orchestrator: AgentOrchestrator, bus: Bus, budget: BudgetTracker) {
    this.orchestrator = orchestrator;
    this.bus = bus;
    this.budget = budget;
  }

  async start(kingdomId: string): Promise<void> {
    const agents = await this.orchestrator.listAgents(kingdomId);

    for (const agent of agents) {
      if (agent.heartbeatCron) {
        this.scheduleAgent(agent.id, agent.heartbeatCron);
      }
    }
  }

  stop(): void {
    for (const [, job] of this.jobs) {
      job.stop();
    }
    this.jobs.clear();
  }

  async onHeartbeat(agentId: string): Promise<void> {
    // Check budget first — skip if depleted
    const ok = await this.budget.checkBudget(agentId);
    if (!ok) {
      await this.budget.enforceBudget(agentId);
      console.log(`[heartbeat] Agent ${agentId} budget depleted, skipping.`);
      return;
    }

    // Get pending tasks for this agent
    const agentTasks = await this.orchestrator.getAgentTasks(agentId);
    const pendingTask = agentTasks.find((t) => t.status === "pending");

    if (pendingTask) {
      // Mark task in_progress via orchestrator db (update status directly)
      // V1: placeholder — just emit heartbeat and log
      console.log(`[heartbeat] Agent ${agentId} has pending task: "${pendingTask.title}". Processing...`);
    }

    this.bus.emit("agent:heartbeat", { agentId });
    console.log(`[heartbeat] Agent ${agentId} heartbeat fired.`);
  }

  scheduleAgent(agentId: string, cronExpression: string): void {
    if (this.jobs.has(agentId)) {
      this.unscheduleAgent(agentId);
    }

    const job = schedule(cronExpression, async () => {
      await this.onHeartbeat(agentId);
    });

    this.jobs.set(agentId, job);
  }

  unscheduleAgent(agentId: string): void {
    const job = this.jobs.get(agentId);
    if (job) {
      job.stop();
      this.jobs.delete(agentId);
    }
  }
}
