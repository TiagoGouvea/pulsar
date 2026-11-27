import type { z } from "zod";
import type { taskSchema } from "./config/schema.js";

/** A transparent warning heuristic; semantic boundaries still require planning. */
export function inspectTaskSize(task: z.infer<typeof taskSchema>) {
  const count = task.criteria.length;
  const action = count > 6 ? "split" : count < 3 ? "review-for-grouping" : "review-boundaries";
  return { taskId: task.id, criteria: count, action, message: count > 6 ? "Mais de seis critérios: decompor antes de iniciar um novo ensaio." : count < 3 ? "Poucos critérios: verificar se há resultado independente ou se convém agrupar." : "Revisar se existe um único comportamento, validação focada e dependências explícitas." };
}
