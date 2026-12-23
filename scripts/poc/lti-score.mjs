// Proof of concept for decision 0042, not a supported adapter: one gradebook cell sent as an
// LTI Assignment and Grade Services score. Platform registration and OAuth are not here.

/** A cell as the gradebook CSV writes it, e.g. `80 (ungraded, late)`. Null when never started. */
export function toScore(userId, cell, scoreMaximum, timestamp = new Date().toISOString()) {
  const found = /^(\d+)(?: \(([^)]*)\))?$/.exec(cell);
  if (!found) return null;
  const states = found[2]?.split(", ") ?? [];
  return {
    userId,
    scoreGiven: Number(found[1]),
    scoreMaximum,
    activityProgress: states.includes("incomplete") ? "InProgress" : "Completed",
    gradingProgress: states.includes("ungraded") ? "PendingManual" : "FullyGraded",
    timestamp,
  };
}

export async function postScore(lineItemUrl, accessToken, score) {
  const res = await fetch(`${lineItemUrl}/scores`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/vnd.ims.lis.v1.score+json" },
    body: JSON.stringify(score),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`The platform refused the score: ${res.status}`);
}
