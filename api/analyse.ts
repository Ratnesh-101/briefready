import type { VercelRequest, VercelResponse } from "@vercel/node";

// Skeleton: the real OpenAI call is added in the next milestone.
export default function handler(_req: VercelRequest, res: VercelResponse) {
  res.status(200).json({ ok: true, points: [] });
}
