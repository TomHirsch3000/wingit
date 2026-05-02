import { NextRequest, NextResponse } from "next/server";
import { buildDisambig } from "@/lib/linkup";

export const maxDuration = 30;

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q");

  if (!q || q.trim().length < 2) {
    return NextResponse.json({ error: "Query required" }, { status: 400 });
  }

  try {
    const result = await buildDisambig(q.trim());
    return NextResponse.json(result);
  } catch (err) {
    console.error("Disambig error:", err);
    return NextResponse.json({ error: "Search failed. Please try again." }, { status: 500 });
  }
}
