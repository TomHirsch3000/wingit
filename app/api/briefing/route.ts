import { NextRequest, NextResponse } from "next/server";
import { buildBriefing, buildVolleyballBriefing, buildF1Briefing } from "@/lib/linkup";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const team = req.nextUrl.searchParams.get("team");
  const sport = req.nextUrl.searchParams.get("sport") ?? "football";

  if (!team || team.trim().length < 2) {
    return NextResponse.json({ error: "Team name required" }, { status: 400 });
  }

  try {
    let briefing;
    if (sport === "f1") {
      briefing = await buildF1Briefing(team.trim());
    } else if (sport === "volleyball") {
      briefing = await buildVolleyballBriefing(team.trim());
    } else {
      briefing = await buildBriefing(team.trim());
    }
    return NextResponse.json(briefing);
  } catch (err) {
    console.error("Briefing error:", err);
    return NextResponse.json({ error: "Failed to generate briefing. Please try again." }, { status: 500 });
  }
}
