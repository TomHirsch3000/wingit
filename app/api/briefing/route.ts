import { NextRequest, NextResponse } from "next/server";
import { buildBriefing } from "@/lib/linkup";

export const maxDuration = 60;

export async function GET(req: NextRequest) {
  const team = req.nextUrl.searchParams.get("team");
  if (!team || team.trim().length < 2) {
    return NextResponse.json({ error: "Team name required" }, { status: 400 });
  }

  try {
    const briefing = await buildBriefing(team.trim());
    return NextResponse.json(briefing);
  } catch (err) {
    console.error("Briefing error:", err);
    return NextResponse.json({ error: "Failed to generate briefing. Please try again." }, { status: 500 });
  }
}
