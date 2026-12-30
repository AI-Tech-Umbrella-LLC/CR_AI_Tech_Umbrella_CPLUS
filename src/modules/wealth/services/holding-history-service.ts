import "server-only";
import { householdMemberIds, householdWriteScope } from "@/lib/household/active";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";

export type HoldingPurchase = {
  id: string;
  occurredOn: string;
  amount: number;
  quantity: number;
  currency: string;
};

/** Compras de un holding (investment_transactions, tx_type='compra'), cronológico. */
export async function listHoldingPurchases(holdingId: string): Promise<HoldingPurchase[]> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const memberIds = await householdMemberIds(supabase, user.id);
  const { data, error } = await supabase
    .from("investment_transactions")
    .select("id, amount, quantity, currency, occurred_on")
    .in("user_id", memberIds)
    .eq("holding_id", holdingId)
    .eq("tx_type", "compra")
    .order("occurred_on", { ascending: true });
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id,
    occurredOn: r.occurred_on,
    amount: Number(r.amount),
    quantity: Number(r.quantity ?? 0),
    currency: r.currency,
  }));
}

export type HoldingValuation = {
  id: string;
  asOf: string;
  value: number;
  currency: string;
};

export async function listHoldingValuations(holdingId: string): Promise<HoldingValuation[]> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  const memberIds = await householdMemberIds(supabase, user.id);
  const { data, error } = await supabase
    .from("holding_valuations")
    .select("id, as_of, value, currency")
    .in("user_id", memberIds)
    .eq("holding_id", holdingId)
    .order("as_of", { ascending: true });
  if (error || !data) return [];
  return data.map((r) => ({
    id: r.id,
    asOf: r.as_of,
    value: Number(r.value),
    currency: r.currency,
  }));
}

/** Guarda un valor del estado de cuenta y actualiza el valor actual del plan al más reciente. */
export async function recordHoldingValuation(
  holdingId: string,
  asOf: string,
  value: number,
): Promise<void> {
  const user = await requireUser();
  const supabase = await createSupabaseServerClient();
  // Edición compartida: un editor registra valoraciones sobre holdings del
  // hogar. Sin el alcance, el pre-read no encontraría el holding de otro miembro
  // y la valoración nacería con household_id NULL (invisible para el hogar).
  const scope = await householdWriteScope(supabase, user.id);
  const { data: h } = await supabase
    .from("investment_holdings")
    .select("household_id, currency")
    .eq("id", holdingId)
    .in("user_id", scope)
    .maybeSingle();
  const { error } = await supabase.from("holding_valuations").upsert(
    {
      holding_id: holdingId,
      user_id: user.id,
      household_id: h?.household_id ?? null,
      created_by: user.id,
      last_edited_by: user.id,
      as_of: asOf,
      value,
      currency: h?.currency ?? "USD",
    },
    { onConflict: "holding_id,as_of" },
  );
  if (error) throw new Error(error.message);

  const { data: latest } = await supabase
    .from("holding_valuations")
    .select("value")
    .eq("holding_id", holdingId)
    .in("user_id", scope)
    .order("as_of", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest) {
    await supabase
      .from("investment_holdings")
      .update({ last_edited_by: user.id, current_value_manual: Number(latest.value) })
      .eq("id", holdingId)
      .in("user_id", scope);
  }
}
