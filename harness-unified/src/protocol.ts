/** Time limits may change on resume; task, models and financial limits stay pinned. */
export function withoutTimeouts<T extends { models: Record<string, { timeoutMinutes: number }> }>(protocol: T) {
  return {
    ...protocol,
    models: Object.fromEntries(Object.entries(protocol.models).map(([alias, route]) => {
      return [alias, Object.fromEntries(Object.entries(route).filter(([key]) => key !== "timeoutMinutes"))];
    })),
  };
}
