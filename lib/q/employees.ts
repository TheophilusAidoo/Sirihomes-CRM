import "server-only";
import type { Tx } from "../db";
export const formOptions = async (tx: Tx) => ({
  managers: await tx`select id, full_name from employees where deleted_at is null and status = 'active' order by full_name`,
  roles: await tx`select id, name from roles order by id`,
});
