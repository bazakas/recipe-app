import { NextResponse } from "next/server";
import { addCustomWeight } from "@/lib/actions";
import { appError, forAppUser, readBody } from "@/lib/app-api";
import type { AppWeights } from "@/lib/app-api-types";
import { getCustomWeights } from "@/lib/data";

/** The user's own grams per cup, by ingredient. */
export const GET = forAppUser<unknown, AppWeights>(async () => {
  const weights = await getCustomWeights();
  return NextResponse.json({
    weights: weights.map(({ id, name, gramsPerCup }) => ({ id, name, gramsPerCup })),
  });
});

/** Save the user's own grams per cup for an ingredient. */
export const POST = forAppUser<unknown, { ok: true }>(async (req) => {
  const { name, gramsPerCup } = await readBody(req);
  const res = await addCustomWeight(
    typeof name === "string" ? name : "",
    typeof gramsPerCup === "number" ? gramsPerCup : NaN,
  );
  return res.ok ? NextResponse.json({ ok: true }) : appError(res.error, 422);
});
