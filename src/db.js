import { createClient } from "../utils/supabase/client.js";
export const db = createClient();
export async function read(table, order) {
  const rows = [];
  for (let i = 0; ;) {
    const { data, error } = await db
      .from(table)
      .select("*")
      .order(order, { ascending: false })
      .order("id")
      .range(i, i + 99);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 100) return rows;
    i += data.length;
  }
}
