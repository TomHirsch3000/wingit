const LINKUP_API_URL = "https://api.linkup.so/v1/search";

export interface LinkupSource {
  url: string;
  name: string;
  snippet?: string;
}

interface LinkupResult {
  answer: string;
  sources: LinkupSource[];
}

async function linkupSearch(query: string): Promise<LinkupResult> {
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
  const sources: LinkupSource[] = (data.sources ?? data.results ?? []).map(
    (s: Record<string, string>) => ({
      url: s.url ?? s.link ?? "",
      name: s.name ?? s.title ?? new URL(s.url ?? s.link ?? "https://unknown").hostname,
      snippet: s.snippet ?? s.content ?? "",
    })
  );

  return {
    answer: data.answer ?? data.output ?? "",
    sources,
  };
}

export async function buildBriefing(teamName: string) {
  const statsSourceHint =
    "Use data from authoritative football statistics sources such as FBref (fbref.com), " +
    "Transfermarkt (transfermarkt.com), WhoScored (whoscored.com), BBC Sport (bbc.co.uk/sport), " +
    "Sky Sports (skysports.com), the Premier League official site (premierleague.com), " +
    "UEFA (uefa.com), or The Athletic (theathletic.com).";

  // Phase 1: searched team season data + next match details — run in parallel
  const [teamAResult, matchResult] = await Promise.all([
    linkupSearch(
      `${teamName} football club 2025-26 season statistics and form. ${statsSourceHint} ` +
      `Answer all of the following clearly and separately: ` +
      `(1) How many games have they played this season and what is their current league position? ` +
      `(2) What is their season record — total wins, draws, and losses? ` +
      `(3) What is their form in their last 5 games — list each result as W, D, or L in order. ` +
      `(4) Write a 3-sentence summary of their campaign so far covering highlights and low points. ` +
      `(5) Name their 3 most impactful players this season. For each player state: full name, ` +
      `position, goals scored, assists, and one standout stat or moment from this season. ` +
      `(6) What is the single biggest thing that has surprised pundits about this team compared ` +
      `to pre-season predictions?`
    ),
    linkupSearch(
      `Today is ${todayLabel()}. ${teamName} football club: what is their NEXT upcoming match ` +
      `after today's date, in the 2025-26 season? ${statsSourceHint} ` +
      `Answer all of the following clearly and separately: ` +
      `(1) Who are they playing next — give the opponent's full name. ` +
      `(2) When is the match — exact date, kickoff time in BST or GMT, and stadium or venue. ` +
      `(3) What competition is it (e.g. Premier League, Champions League, FA Cup)? ` +
      `(4) In one punchy sentence, what is the single most important thing about this match — ` +
      `what is specifically at stake for ${teamName} given where they are in the season right now?`
    ),
  ]);

  const opponentName = extractOpponent(matchResult.answer, teamName);

  // Phase 2: opponent data + head to head — run in parallel
  const [teamBResult, h2hResult] = await Promise.all([
    linkupSearch(
      `${opponentName} football club 2025-26 season statistics and form. ${statsSourceHint} ` +
      `Answer all of the following clearly and separately: ` +
      `(1) How many games have they played this season and what is their current league position? ` +
      `(2) What is their season record — total wins, draws, and losses? ` +
      `(3) Write a 3-sentence summary of their campaign so far covering highlights and low points. ` +
      `(4) Name their 3 most impactful players this season. For each player state: full name, ` +
      `position, goals scored, assists, and one standout stat or moment from this season. ` +
      `(5) What is the single biggest thing that has surprised pundits about this team compared ` +
      `to pre-season predictions?`
    ),
    linkupSearch(
      `${teamName} vs ${opponentName} football head to head and upcoming match context 2025-26. ` +
      `${statsSourceHint} ` +
      `Answer all of the following clearly and separately: ` +
      `(1) List the last 5 head to head results between ${teamName} and ${opponentName} ` +
      `— include date, score, and competition for each. ` +
      `(2) In 2-3 sentences, what is the broader seasonal context for both teams going into ` +
      `this match — what does the result mean for each side's season?`
    ),
  ]);

  // Aggregate sources: deduplicate by hostname, keep best entry per domain, cap at 15
  const allSources = deduplicateSourcesByDomain([
    ...teamAResult.sources,
    ...matchResult.sources,
    ...teamBResult.sources,
    ...h2hResult.sources,
  ]);

  const teamAColours = getTeamColours(teamName);
  const teamBColours = getTeamColours(opponentName);

  return {
    searchedTeam: {
      name: teamName,
      primaryColour: teamAColours.primary,
      secondaryColour: teamAColours.secondary,
      gamesPlayed: extractGamesPlayed(teamAResult.answer),
      record: extractRecord(teamAResult.answer),
      form: extractForm(teamAResult.answer),
      seasonSummary: extractSeasonSummary(teamAResult.answer),
      playerInsights: parsePlayerInsights(teamAResult.answer),
      surprise: extractSurprise(teamAResult.answer),
    },
    opponent: {
      name: opponentName,
      primaryColour: teamBColours.primary,
      secondaryColour: teamBColours.secondary,
      gamesPlayed: extractGamesPlayed(teamBResult.answer),
      record: extractRecord(teamBResult.answer),
      form: extractForm(teamBResult.answer),
      seasonSummary: extractSeasonSummary(teamBResult.answer),
      playerInsights: parsePlayerInsights(teamBResult.answer),
      surprise: extractSurprise(teamBResult.answer),
    },
    matchDate: extractDate(matchResult.answer),
    kickoffTime: extractTime(matchResult.answer),
    competition: extractCompetition(matchResult.answer),
    venue: extractVenue(matchResult.answer),
    headline: extractHeadline(matchResult.answer),
    headToHead: extractH2H(h2hResult.answer),
    whyItMatters: extractWhy(h2hResult.answer),
    sources: allSources,
    generatedAt: new Date().toISOString(),
  };
}

// ── Source helpers ────────────────────────────────────────────────────────────

function deduplicateSourcesByDomain(sources: LinkupSource[]): LinkupSource[] {
  const byDomain = new Map<string, LinkupSource>();
  for (const s of sources) {
    if (!s.url) continue;
    let host = s.url;
    try { host = new URL(s.url).hostname.replace(/^www\./, ""); } catch { continue; }
    // Keep first occurrence per domain (sources are ordered by relevance)
    if (!byDomain.has(host)) byDomain.set(host, s);
  }
  return Array.from(byDomain.values()).slice(0, 15);
}

function todayLabel(): string {
  return new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

// ── Extraction helpers ────────────────────────────────────────────────────────

function extractOpponent(text: string, searchedTeam: string): string {
  const searchedLower = searchedTeam.toLowerCase();

  // Strategy 1: answer to numbered question (1) — Linkup often responds "(1) Team Name" or "1. They will face Team Name"
  const numberedLine = text.match(/(?:^|\n)\s*(?:\(1\)|1[.):])\s*([^\n]{3,80})/);
  if (numberedLine) {
    const line = numberedLine[1]
      .replace(/^(?:the\s+)?(?:next\s+)?(?:opponent\s+(?:is|will\s+be)|they\s+(?:will\s+)?(?:face|play|host|meet|take\s+on))\s*/i, "")
      .replace(/\.$/, "")
      .trim();
    if (line.length > 2 && !line.toLowerCase().includes(searchedLower)) {
      return line.replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }

  // Strategy 2: verb patterns — "vs / against / facing / hosting / welcoming / playing"
  const verbPatterns = [
    /\bvs\.?\s+([A-Z][a-zA-Z\s\-]+?)(?:\s+on|\s+at|\s+in|\.|,|\n|$)/,
    /\bversus\s+([A-Z][a-zA-Z\s\-]+?)(?:\s+on|\s+at|\s+in|\.|,|\n|$)/,
    /\b(?:against|facing|face)\s+([A-Z][a-zA-Z\s\-]+?)(?:\s+on|\s+at|\s+in|\.|,|\n|$)/,
    /\b(?:host(?:ing)?|welcome(?:s|ing)?)\s+([A-Z][a-zA-Z\s\-]+?)(?:\s+on|\s+at|\s+in|\.|,|\n|$)/,
    /\b(?:travel(?:s|ling)?\s+to|visit(?:s|ing)?)\s+([A-Z][a-zA-Z\s\-]+?)(?:\s+on|\s+at|\s+in|\.|,|\n|$)/,
    /\btake\s+on\s+([A-Z][a-zA-Z\s\-]+?)(?:\s+on|\s+at|\s+in|\.|,|\n|$)/,
    /\bplay(?:s|ing)?\s+([A-Z][a-zA-Z\s\-]+?)(?:\s+on|\s+at|\s+in|\.|,|\n|$)/,
  ];
  for (const re of verbPatterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const candidate = m[1].trim();
      if (!candidate.toLowerCase().includes(searchedLower) && candidate.length > 2) {
        return candidate;
      }
    }
  }

  // Strategy 3: known team name lookup — scan for any recognised club in the text
  const knownTeams = [
    "Arsenal", "Chelsea", "Liverpool", "Manchester City", "Manchester United",
    "Tottenham Hotspur", "Tottenham", "Aston Villa", "Newcastle United", "Newcastle",
    "West Ham United", "West Ham", "Everton", "Fulham", "Brentford",
    "Brighton & Hove Albion", "Brighton", "Crystal Palace", "Wolves", "Wolverhampton Wanderers",
    "Nottingham Forest", "Leicester City", "Leicester", "Ipswich Town", "Ipswich",
    "Southampton", "Bournemouth", "Burnley", "Luton Town", "Sheffield United",
    "Real Madrid", "Barcelona", "Atletico Madrid", "Bayern Munich", "Borussia Dortmund",
    "Juventus", "AC Milan", "Inter Milan", "Paris Saint-Germain", "PSG",
    "Benfica", "Porto", "Ajax", "Celtic", "Rangers",
  ];
  const lowerText = text.toLowerCase();
  for (const team of knownTeams) {
    if (
      lowerText.includes(team.toLowerCase()) &&
      !team.toLowerCase().includes(searchedLower) &&
      !searchedLower.includes(team.toLowerCase())
    ) {
      return team;
    }
  }

  return "their opponent";
}

function extractGamesPlayed(text: string): string {
  // Handles "played 33 games", "played 33 Premier League games", "33 games played", etc.
  const m =
    text.match(/played\s+(\d+)(?:\s+\w+)?\s+(?:games?|matches?)/i) ??
    text.match(/(\d+)\s+(?:\w+\s+)?(?:games?|matches?)\s+played/i) ??
    text.match(/(\d+)\s+(?:games?|matches?)\s+(?:in\s+)?(?:the\s+)?(?:league|season|all\s+competitions)/i) ??
    text.match(/(\d+)\s+(?:premier\s+league|league|cup|champions\s+league)\s+(?:games?|matches?)/i);
  return m?.[1] ?? "—";
}

function extractRecord(text: string): { w: string; d: string; l: string } {
  const m =
    text.match(/(\d+)\s*wins?\D{1,10}(\d+)\s*draws?\D{1,10}(\d+)\s*loss/i) ??
    text.match(/W[:\s]*(\d+)\D{1,10}D[:\s]*(\d+)\D{1,10}L[:\s]*(\d+)/i) ??
    text.match(/(\d+)[WW][\s,]+(\d+)[DD][\s,]+(\d+)[LL]/i);
  if (m) return { w: m[1], d: m[2], l: m[3] };
  return { w: "—", d: "—", l: "—" };
}

function extractForm(text: string): string[] {
  const m = text.match(/(?:form|last\s+5)[^\n:]*[:—\-\s]+([WDLWDLWDLWDL\s\/,\-]+)/i);
  if (m) {
    return m[1]
      .split(/[\s,\/\-]+/)
      .filter((r) => /^[WDL]$/i.test(r))
      .slice(0, 5)
      .map((r) => r.toUpperCase());
  }
  // fallback: scan for standalone W/D/L sequences
  const standalone = text.match(/\b([WDL])[\s,]([WDL])[\s,]([WDL])[\s,]([WDL])[\s,]([WDL])\b/i);
  if (standalone) return standalone.slice(1, 6).map((r) => r.toUpperCase());
  return [];
}

function extractSeasonSummary(text: string): string {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 40);
  const hit = lines.find((l) =>
    /season|campaign|position|league|form|result|sit|rank/i.test(l)
  );
  return (hit ?? lines[0] ?? text.slice(0, 300)).replace(/^\(?\d\)?[\.\)]\s*/, "").trim();
}

function parsePlayerInsights(text: string): Array<{ name: string; position: string; insight: string }> {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 15);

  // Try to find the player section (after mention of players/impactful)
  const startIdx = lines.findIndex((l) =>
    /most impactful|key player|player.*this season|top.*player/i.test(l)
  );
  const slice = startIdx >= 0 ? lines.slice(startIdx + 1) : lines;

  const playerLines = slice.filter((l) =>
    /goal|assist|clean sheet|save|pass|tackle|rating|scorer|keeper|forward|midfielder|defender|winger|striker/i.test(l)
  );

  const source = playerLines.length >= 2 ? playerLines : slice;

  return source.slice(0, 3).map((line) => {
    const cleaned = line.replace(/^\(?\d\)?[\.\)\-\*•]+\s*/, "").trim();

    // "Name (Position): insight"
    const parenColon = cleaned.match(/^([^(]+)\s*\([^)]+\)\s*[:\-–]\s*(.+)/);
    if (parenColon) return { name: parenColon[1].trim(), position: "", insight: parenColon[2].trim() };

    // "Name: insight"
    const colon = cleaned.indexOf(":");
    if (colon > 0 && colon < 50)
      return { name: cleaned.slice(0, colon).trim(), position: "", insight: cleaned.slice(colon + 1).trim() };

    // "Name — insight"
    const dash = cleaned.indexOf(" — ");
    if (dash > 0 && dash < 50)
      return { name: cleaned.slice(0, dash).trim(), position: "", insight: cleaned.slice(dash + 3).trim() };

    return { name: "Key Player", position: "", insight: cleaned };
  });
}

function extractSurprise(text: string): string {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 30);
  const hit = lines.find((l) =>
    /surprise|unexpected|predict|expectation|despite|contrary|outperform|underperform|exceed|fall short/i.test(l)
  );
  return (hit ?? "").replace(/^\(?\d\)?[\.\)]\s*/, "").trim();
}

function extractHeadline(text: string): string {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 20);
  const hit = lines.find((l) =>
    /stake|crucial|vital|must.win|decisive|title|relegation|top.four|champion|final|position|important|significant/i.test(l)
  );
  return (hit ?? lines[lines.length - 1] ?? "").replace(/^\(?\d\)?[\.\)]\s*/, "").trim();
}

function extractH2H(text: string): string {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 10);
  const h2hLines = lines.filter((l) => /\d[-–]\d|won|lost|drew|result|\d{4}/i.test(l));
  return h2hLines.slice(0, 5).join(" · ") || lines.slice(0, 3).join(" ");
}

function extractWhy(text: string): string {
  const lines = text.split(/\n/).filter((l) => l.trim().length > 30);
  const hit = lines.find((l) =>
    /matter|context|season|significant|stake|implication|mean|crucial/i.test(l)
  );
  return (hit ?? lines.slice(-2).join(" ")).replace(/^\(?\d\)?[\.\)]\s*/, "").trim();
}

function extractDate(text: string): string {
  const m = text.match(
    /\b(\d{1,2}(?:st|nd|rd|th)?\s+\w+\s+\d{4}|\w+\s+\d{1,2},?\s+\d{4}|\d{4}-\d{2}-\d{2})\b/i
  );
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
