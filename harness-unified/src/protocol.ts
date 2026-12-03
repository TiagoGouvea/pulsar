/** Time limits may change on resume; task, models and financial limits stay pinned. */
export function withoutTimeouts<T extends { models: Record<string, { timeoutMinutes: number }> }>(protocol: T) {
  return {
    ...protocol,
    models: Object.fromEntries(Object.entries(protocol.models).map(([alias, route]) => {
      return [alias, Object.fromEntries(Object.entries(route).filter(([key]) => key !== "timeoutMinutes"))];
    })),
  };
}

/** Judge reservation increases do not change evidence, model identity or verdict binding. */
export function judgeBudgetChanges<T extends { models: Record<string, { timeoutMinutes: number; reservationMicros: string }> }>(previous: T, current: T, judges: string[]) {
  const changes = judges.flatMap(alias => {
    const before = previous.models[alias];
    const after = current.models[alias];
    return before && after && before.reservationMicros !== after.reservationMicros ? [{ alias, fromMicros: before.reservationMicros, toMicros: after.reservationMicros }] : [];
  });
  if (changes.some(change => BigInt(change.toMicros) < BigInt(change.fromMicros))) return null;
  const normalize = (protocol: T) => {
    const timed = withoutTimeouts(protocol);
    return { ...timed, models: Object.fromEntries(Object.entries(timed.models).map(([alias, route]) => [alias, Object.fromEntries(Object.entries(route).filter(([key]) => !judges.includes(alias) || key !== "reservationMicros"))])) };
  };
  return JSON.stringify(normalize(previous)) === JSON.stringify(normalize(current)) ? changes : null;
}

/** Operational instrumentation is versioned separately from model/task identity. */
export function operationalProtocol(protocol: Record<string, unknown>) {
  const { corrections, contractGates, ...fixed } = protocol;
  return { fixed, operational: { corrections: corrections ?? null, contractGates: contractGates ?? null } };
}

/** A coder cap change requires a matching explicit operator instruction. */
export function authorizedModelLimits<T extends { models: Record<string, { timeoutMinutes: number; reservationMicros: string }> }>(previous: T, current: T, events: { type: string; payload: Record<string, unknown> }[]) {
  const changes: { alias: string; fromMicros: string; toMicros: string }[] = [];
  const models = Object.fromEntries(Object.entries(current.models).map(([alias, route]) => {
    const before = previous.models[alias];
    if (before && before.reservationMicros !== route.reservationMicros && events.some(event => event.type === "operator.limit_changed" && event.payload.alias === alias && event.payload.scope === "primary" && event.payload.kind === "cost" && event.payload.from === before.reservationMicros && event.payload.to === route.reservationMicros)) {
      changes.push({ alias, fromMicros: before.reservationMicros, toMicros: route.reservationMicros });
      return [alias, { ...route, reservationMicros: before.reservationMicros }];
    }
    return [alias, route];
  }));
  return { normalized: { ...current, models }, changes };
}
