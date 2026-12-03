import type { HarnessConfig } from "./config/schema.js";

/** Per-task gates run the quick Playwright projects; the full browser matrix runs on the tasks listed in fullOnTasks. */
export function e2eEnvironment(profile: HarnessConfig["e2e"], taskId: string, env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  if (!profile || profile.fullOnTasks.includes(taskId)) return env;
  return { ...env, E2E_PROJECTS: profile.quickProjects.join(",") };
}
