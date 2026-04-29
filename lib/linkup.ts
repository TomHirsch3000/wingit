const LINKUP_API_URL = "https://api.linkup.so/v1/search";

async function linkupSearch(query: string): Promise<string> {
  const res = await fetch(LINKUP_API_URL, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${process.env.LINKUP_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      q: query,
      depth: "deep",
      outputType: "sourcedAnswer",
    }),
  });

  if (!res.ok) {
    throw new Error(`Linkup API error: ${res.status} ${res.statusText}`);
  }

  const data = await res.json();
  return data.answer ?? data.output ?? JSON.stringify(data);
}

export async function buildBriefing(teamName: string) {
  const [nextMatch, teamASeason, teamAPlayers, teamASurprises] = await Promise.all([
    linkupSearch(
      `What is ${teamName}'s next scheduled football match in 2025-26 season? Include date, time, opponent, competition, and venue. Be specific and concise.`
    ),
    linkupSearch(
      `Summarise ${teamName}'s 2025-26 football season so far in 3-4 sentences. Cover their league position, form, key results, and any notable developments.`
    ),
    linkupSearch(
      `Who are the 4 most important players for ${teamName} in the 2025-26 season so far? For each player give their name, position, and one specific statistical or performance insight from this season.`
    ),
    linkupSearch(
      `What has surprised analysts and pundits about ${teamName} in the 2025-26 season compared to pre-season predictions? Give 2-3 specific surprises.`
    ),
  ]);

  const opponentRaw = extractOpponent(nextMatch, teamName);

  const [opponentSeason, opponentPlayers, opponentSurprises, headToHead, matchImportance] = await Promise.all([
    linkupSearch(
      `Summarise ${opponentRaw}'s 2025-26 football season so far in 3-4 sentences. Cover their league position, form, key results, and any notable developments.`
    ),
    linkupSearch(
      `Who are the 4 most important players for ${opponentRaw} in the 2025-26 season so far? For each player give their name, position, and one specific statistical or performance insight from this season.`
    ),
    linkupSearch(
      `What has surprised analysts and pundits about ${opponentRaw} in the 2025-26 season compared to pre-season predictions? Give 2-3 specific surprises.`
    ),
    linkupSearch(
      `What is the recent head to head record between ${teamName} and ${opponentRaw} in the last 5 meetings? List results briefly.`
    ),
    linkupSearch(
      `Why does the upcoming match between ${teamName} and ${opponentRaw} matter in the context of the 2025-26 season? What is at stake for ${teamName} specifically?`
    ),
  ]);

  const teamAColours = getTeamColours(teamName);
  const teamBColours = getTeamColours(opponentRaw);

  const briefing = {
    searchedTeam: {
      name: teamName,
      primaryColour: teamAColours.primary,
      secondaryColour: teamAColours.secondary,
      seasonSummary: teamASeason,
      playerInsights: parsePlayerInsights(teamAPlayers),
      surprises: parseBullets(teamASurprises),
    },
    opponent: {
      name: opponentRaw,
      primaryColour: teamBColours.primary,
      secondaryColour: teamBColours.secondary,
      seasonSummary: opponentSeason,
      playerInsights: parsePlayerInsights(opponentPlayers),
      surprises: parseBullets(opponentSurprises),
    },
    matchDate: extractDate(nextMatch),
    kickoffTime: extractTime(nextMatch),
    competition: extractCompetition(nextMatch),
    venue: extractVenue(nextMatch),
    whyItMatters: matchImportance,
    headToHead: headToHead,
    generatedAt: new Date().toISOString(),
  };

  return briefing;
}

function extractOpponent(matchText: string, searchedTeam: string): string {
  const lower = matchText.toLowerCase();
  const teamLower = searchedTeam.toLowerCase();
  const vsMatch = lower.match(/vs\.?\s+([a-z\s]+?)(?:\s+on|\s+at|\s+in|\.|,|$)/i);
  const againstMatch = lower.match(/against\s+([a-z\s]+?)(?:\s+on|\s+at|\s+in|\.|,|$)/i);
  const candidate = vsMatch?.[1] ?? againstMatch?.[1] ?? "the opponent";
  if (candidate.toLowerCase().includes(teamLower)) return "their opponent";
  return candidate.trim().replace(/\b\w/g, (c) => c.toUpperCase());
}

function extractDate(text: string): string {
  const dateMatch = text.match(/\b(\d{1,2}(?:st|nd|rd|th)?\s+\w+\s+\d{4}|\w+\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})\b/i);
  return dateMatch?.[0] ?? "Date TBC";
}

function extractTime(text: string): string {
  const timeMatch = text.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm|BST|GMT|UTC)?)\b/i);
  return timeMatch?.[0] ?? "Time TBC";
}

function extractCompetition(text: string): string {
  const comps = ["Premier League", "Champions League", "Europa League", "FA Cup", "Carabao Cup", "La Liga", "Bundesliga", "Serie A", "Ligue 1", "Conference League"];
  for (const comp of comps) {
    if (text.toLowerCase().includes(comp.toLowerCase())) return comp;
  }
  return "League";
}

function extractVenue(text: string): string {
  const venueMatch = text.match(/at\s+([A-Z][a-zA-Z\s]+(?:Stadium|Park|Ground|Arena|Lane|Road))/);
  return venueMatch?.[1] ?? "Venue TBC";
}

function parsePlayerInsights(text: string): Array<{ name: string; position: string; insight: string }> {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 20);
  return lines.slice(0, 4).map((line) => {
    const cleaned = line.replace(/^[-•*\d.]+\s*/, "").trim();
    const colonIdx = cleaned.indexOf(":");
    if (colonIdx > 0 && colonIdx < 40) {
      return { name: cleaned.slice(0, colonIdx).trim(), position: "", insight: cleaned.slice(colonIdx + 1).trim() };
    }
    return { name: "Key Player", position: "", insight: cleaned };
  });
}

function parseBullets(text: string): string[] {
  return text
    .split(/\n/)
    .map((l) => l.replace(/^[-•*\d.]+\s*/, "").trim())
    .filter((l) => l.length > 20)
    .slice(0, 3);
}

const TEAM_COLOURS: Record<string, { primary: string; secondary: string }> = {
  arsenal: { primary: "#EF0107", secondary: "#063672" },
  chelsea: { primary: "#034694", secondary: "#DBA111" },
  liverpool: { primary: "#C8102E", secondary: "#F6EB61" },
  "manchester city": { primary: "#6CABDD", secondary: "#1C2C5B" },
  "manchester united": { primary: "#DA291C", secondary: "#FBE122" },
  "tottenham hotspur": { primary: "#132257", secondary: "#FFFFFF" },
  spurs: { primary: "#132257", secondary: "#FFFFFF" },
  "aston villa": { primary: "#95BFE5", secondary: "#670E36" },
  "newcastle united": { primary: "#241F20", secondary: "#41B0E4" },
  "west ham": { primary: "#7A263A", secondary: "#1BB1E7" },
  everton: { primary: "#003399", secondary: "#FFFFFF" },
  fulham: { primary: "#CC0000", secondary: "#000000" },
  brentford: { primary: "#E30613", secondary: "#FBB800" },
  "brighton": { primary: "#0057B8", secondary: "#FFCD00" },
  "crystal palace": { primary: "#1B458F", secondary: "#C4122E" },
  "wolves": { primary: "#FDB913", secondary: "#231F20" },
  "wolverhampton": { primary: "#FDB913", secondary: "#231F20" },
  "nottingham forest": { primary: "#DD0000", secondary: "#FFFFFF" },
  "leicester": { primary: "#003090", secondary: "#FDBE11" },
  "ipswich": { primary: "#0033A0", secondary: "#DE2010" },
  "southampton": { primary: "#D71920", secondary: "#130C0E" },
  "real madrid": { primary: "#FEBE10", secondary: "#FFFFFF" },
  "barcelona": { primary: "#A50044", secondary: "#004D98" },
  "atletico madrid": { primary: "#CB3524", secondary: "#FFFFFF" },
  "bayern munich": { primary: "#DC052D", secondary: "#0066B2" },
  "borussia dortmund": { primary: "#FDE100", secondary: "#000000" },
  "juventus": { primary: "#000000", secondary: "#FFFFFF" },
  "ac milan": { primary: "#FB090B", secondary: "#000000" },
  "inter milan": { primary: "#010E80", secondary: "#000000" },
  "psg": { primary: "#003F7D", secondary: "#DA291C" },
  "paris saint-germain": { primary: "#003F7D", secondary: "#DA291C" },
};

function getTeamColours(team: string): { primary: string; secondary: string } {
  const key = team.toLowerCase().trim();
  for (const [k, v] of Object.entries(TEAM_COLOURS)) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return { primary: "#1a1a1a", secondary: "#888888" };
}
