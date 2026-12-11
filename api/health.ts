import type { VercelRequest, VercelResponse } from "@vercel/node";
import { checkHealth } from "./_lib/health.js";

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  res.setHeader("Cache-Control", "no-store");

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    res.status(405).json({ ok: false, error: "Method not allowed." });
    return;
  }

  const result = await checkHealth();
  res.status(200).json(result);
}
