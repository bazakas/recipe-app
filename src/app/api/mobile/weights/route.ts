import { NextResponse } from "next/server";
import { addCustomWeight } from "@/lib/actions";
import { appError, forAppUser, readBody } from "@/lib/app-api";

/** Save the user's own grams per cup for an ingredient. */
export const POST = forAppUser<unknown, { ok: true }>(async (req) => {
  const { name, gramsPerCup } = await readBody(req);
  const res = await addCustomWeight(
    typeof name === "string" ? name : "",
    typeof gramsPerCup === "number" ? gramsPerCup : NaN,
  );
  return res.ok ? NextResponse.json({ ok: true }) : appError(res.error, 422);
});
