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
      depth: "standard",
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
  // Phase 1: two broad queries cover the searched team and their next match
  const [teamAFull, matchContext] = await Promise.all([
    linkupSearch(
      `${teamName} football club 2025-26 season update: ` +
      `(1) How many games have they played this season and what is their current league position? ` +
      `(2) What is their record this season — wins, draws, losses? ` +
      `(3) What is their form in their last 5 games (W/D/L for each)? ` +
      `(4) Write a 3-sentence summary of their season so far covering highlights and low points. ` +
      `(5) Name their 3 most impactful players this season with one specific stat or insight each. ` +
      `(6) What is the single biggest surprise about their season compared to pre-season predictions? ` +
      `Answer each point clearly and separately.`
    ),
    linkupSearch(
      `${teamName} football club next match 2025-26 season: ` +
      `(1) Who are they playing next, and when (exact date, kickoff time, and venue)? ` +
      `(2) What competition is it? ` +
      `(3) In one punchy sentence, what is the single most important thing about this match — ` +
      `what is at stake for ${teamName} specifically? ` +
      `Answer each point clearly and separately.`
    ),
  ]);

  const opponentName = extractOpponent(matchContext, teamName);

  // Phase 2: opponent overview and head-to-head
  const [teamBFull, h2hAndImportance] = await Promise.all([
    linkupSearch(
      `${opponentName} football club 2025-26 season update: ` +
      `(1) How many games have they played and what is their current league position? ` +
      `(2) What is their record — wins, draws, losses? ` +
      `(3) Write a 3-sentence summary of their season so far. ` +
      `(4) Name their 3 most impactful players this season with one specific stat or insight each. ` +
      `(5) What is the single biggest surprise about their season compared to pre-season predictions? ` +
      `Answer each point clearly and separately.`
    ),
    linkupSearch(
      `${teamName} vs ${opponentName} football 2025-26: ` +
      `(1) What are the last 5 head to head results between these teams? List each result. ` +
      `(2) Why does this upcoming match matter — what is the broader context in the season for both teams? ` +
      `Answer each point clearly and separately.`
    ),
  ]);

  const teamAColours = getTeamColours(teamName);
  const teamBColours = getTeamColours(opponentName);

  return {
    searchedTeam: {
      name: teamName,
      primaryColour: teamAColours.primary,
      secondaryColour: teamAColours.secondary,
      gamesPlayed: extractGamesPlayed(teamAFull),
      record: extractRecord(teamAFull),
      form: extractForm(teamAFull),
      seasonSummary: extractSeasonSummary(teamAFull),
      playerInsights: parsePlayerInsights(teamAFull),
      surprise: extractSurprise(teamAFull),
    },
    opponent: {
      name: opponentName,
      primaryColour: teamBColours.primary,
      secondaryColour: teamBColours.secondary,
      gamesPlayed: extractGamesPlayed(teamBFull),
      record: extractRecord(teamBFull),
      form: extractForm(teamBFull),
      seasonSummary: extractSeasonSummary(teamBFull),
      playerInsights: parsePlayerInsights(teamBFull),
      surprise: extractSurprise(teamBFull),
    },
    matchDate: extractDate(matchContext),
    kickoffTime: extractTime(matchContext),
    competition: extractCompetition(matchContext),
    venue: extractVenue(matchContext),
    headline: extractHeadline(matchContext),
    headToHead: extractH2H(h2hAndImportance),
    whyItMatters: extractWhy(h2hAndImportance),
    generatedAt: new Date().toISOString(),
  };
}

// ── Extraction helpers ────────────────────────────────────────────────────────

function extractOpponent(text: string, searchedTeam: string): string {
  const lower = text.toLowerCase();
  const patterns = [
    /(?:vs\.?|against|host(?:ing)?|face(?:s)?|travel(?:s)? to|welcome(?:s)?)\s+([a-z][a-z\s]+?)(?:\s+on|\s+at|\s+in|\.|,|\n|$)/gi,
  ];
  for (const re of patterns) {
    const m = re.exec(lower);
    if (m?.[1]) {
      const candidate = m[1].trim();
      if (!candidate.includes(searchedTeam.toLowerCase()) && candidate.length > 2) {
        return candidate.replace(/\b\w/g, (c) => c.toUpperCase());
      }
    }
  }
  return "their opponent";
}

function extractGamesPlayed(text: string): string {
  const m = text.match(/played\s+(\d+)\s+(?:games?|matches?)/i)
    ?? text.match(/(\d+)\s+(?:games?|matches?)\s+played/i)
    ?? text.match(/(\d+)(?:st|nd|rd|th)?\s+game/i);
  return m?.[1] ?? "—";
}

function extractRecord(text: string): { w: string; d: string; l: string } {
  const m = text.match(/(\d+)\s*wins?\D+(\d+)\s*draws?\D+(\d+)\s*loss/i)
    ?? text.match(/W(\d+)\s*D(\d+)\s*L(\d+)/i);
  if (m) return { w: m[1], d: m[2], l: m[3] };
  return { w: "—", d: "—", l: "—" };
}

function extractForm(text: string): string[] {
  const m = text.match(/(?:form|last\s+5)[^\n:]*[:—\s]+([WDLWDLWDLWDL\s\/,]+)/i);
  if (m) {
    return m[1]
      .split(/[\s,\/]+/)
      .filter((r) => /^[WDL]$/i.test(r))
      .slice(0, 5)
      .map((r) => r.toUpperCase());
  }
  return [];
}

function extractSeasonSummary(text: string): string {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 40);
  const summaryLine = lines.find((l) =>
    /season|campaign|position|league|form|result/i.test(l)
  );
  return summaryLine?.replace(/^\(?\d\)?[\.\)]\s*/, "").trim() ?? lines[0] ?? text.slice(0, 300);
}

function parsePlayerInsights(text: string): Array<{ name: string; position: string; insight: string }> {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 20);
  const playerLines = lines.filter((l) =>
    /player|scorer|assist|goal|clean sheet|save|tackle|pass/i.test(l)
  );
  const source = playerLines.length >= 2 ? playerLines : lines;
  return source.slice(0, 3).map((line) => {
    const cleaned = line.replace(/^[-•*\(\d\)\.]+\s*/, "").trim();
    const colonIdx = cleaned.indexOf(":");
    if (colonIdx > 0 && colonIdx < 50) {
      return {
        name: cleaned.slice(0, colonIdx).trim(),
        position: "",
        insight: cleaned.slice(colonIdx + 1).trim(),
      };
    }
    const dashIdx = cleaned.indexOf(" — ");
    if (dashIdx > 0 && dashIdx < 50) {
      return {
        name: cleaned.slice(0, dashIdx).trim(),
        position: "",
        insight: cleaned.slice(dashIdx + 3).trim(),
      };
    }
    return { name: "Key Player", position: "", insight: cleaned };
  });
}

function extractSurprise(text: string): string {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 30);
  const hit = lines.find((l) =>
    /surprise|unexpected|predict|expectation|despite|contrary|outperform|underperform/i.test(l)
  );
  return hit?.replace(/^\(?\d\)?[\.\)]\s*/, "").trim() ?? "";
}

function extractHeadline(text: string): string {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 20);
  const hit = lines.find((l) =>
    /stake|crucial|vital|must.win|decisive|title|relegation|top.four|champion|final|position/i.test(l)
  );
  return hit?.replace(/^\(?\d\)?[\.\)]\s*/, "").trim() ?? lines[lines.length - 1] ?? "";
}

function extractH2H(text: string): string {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 10);
  const h2hLines = lines.filter((l) => /\d[-–]\d|won|lost|drew|result/i.test(l));
  return h2hLines.slice(0, 5).join(" · ") || lines.slice(0, 3).join(" ");
}

function extractWhy(text: string): string {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 30);
  const hit = lines.find((l) =>
    /matter|context|season|important|significant|stake|implication/i.test(l)
  );
  return hit?.replace(/^\(?\d\)?[\.\)]\s*/, "").trim() ?? lines.slice(-2).join(" ");
}

function extractDate(text: string): string {
  const m = text.match(/\b(\d{1,2}(?:st|nd|rd|th)?\s+\w+\s+\d{4}|\w+\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})\b/i);
  return m?.[0] ?? "Date TBC";
}

function extractTime(text: string): string {
  const m = text.match(/\b(\d{1,2}:\d{2}\s*(?:am|pm|BST|GMT|UTC)?|\d{1,2}\s*(?:pm|am))\b/i);
  return m?.[0] ?? "";
}

function extractCompetition(text: string): string {
  const comps = [
    "Champions League", "Europa League", "Conference League",
    "Premier League", "FA Cup", "Carabao Cup",
    "La Liga", "Bundesliga", "Serie A", "Ligue 1",
  ];
  for (const comp of comps) {
    if (text.toLowerCase().includes(comp.toLowerCase())) return comp;
  }
  return "League";
}

function extractVenue(text: string): string {
  const m = text.match(/at\s+([A-Z][a-zA-Z\s]+(?:Stadium|Park|Ground|Arena|Lane|Road))/);
  return m?.[1] ?? "";
}

// ── Team colours ─────────────────────────────────────────────────────────────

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
  brighton: { primary: "#0057B8", secondary: "#FFCD00" },
  "crystal palace": { primary: "#1B458F", secondary: "#C4122E" },
  wolves: { primary: "#FDB913", secondary: "#231F20" },
  wolverhampton: { primary: "#FDB913", secondary: "#231F20" },
  "nottingham forest": { primary: "#DD0000", secondary: "#FFFFFF" },
  leicester: { primary: "#003090", secondary: "#FDBE11" },
  ipswich: { primary: "#0033A0", secondary: "#DE2010" },
  southampton: { primary: "#D71920", secondary: "#130C0E" },
  "real madrid": { primary: "#FEBE10", secondary: "#FFFFFF" },
  barcelona: { primary: "#A50044", secondary: "#004D98" },
  "atletico madrid": { primary: "#CB3524", secondary: "#FFFFFF" },
  "bayern munich": { primary: "#DC052D", secondary: "#0066B2" },
  "borussia dortmund": { primary: "#FDE100", secondary: "#000000" },
  juventus: { primary: "#000000", secondary: "#FFFFFF" },
  "ac milan": { primary: "#FB090B", secondary: "#000000" },
  "inter milan": { primary: "#010E80", secondary: "#000000" },
  psg: { primary: "#003F7D", secondary: "#DA291C" },
  "paris saint-germain": { primary: "#003F7D", secondary: "#DA291C" },
};

function getTeamColours(team: string): { primary: string; secondary: string } {
  const key = team.toLowerCase().trim();
  for (const [k, v] of Object.entries(TEAM_COLOURS)) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return { primary: "#1a1a1a", secondary: "#888888" };
}
