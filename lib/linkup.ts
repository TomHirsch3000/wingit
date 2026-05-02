import { DisambigResult, DisambigEvent, Sport, VolleyballStats } from "./types";

const LINKUP_API_URL = "https://api.linkup.so/v1/search";

// Appended to queries that produce narrative prose — keeps it out of numbered answers
// so Linkup doesn't echo it back as a visible prefix in the response.
const witTone =
  "Tone for any narrative or summary sections: dry wit, quietly raised eyebrow, " +
  "Guardian match report voice — accurate first, witty second.";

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
      `to pre-season predictions? ${witTone}`
    ),
    linkupSearch(
      `Today is ${todayLabel()}. ${teamName} football club: what is their NEXT upcoming match ` +
      `after today's date, in the 2025-26 season? ${statsSourceHint} ` +
      `Answer all of the following clearly and separately: ` +
      `(1) Who are they playing next — give the opponent's full name. ` +
      `(2) When is the match — exact date, kickoff time in BST or GMT, and stadium or venue. ` +
      `(3) What competition is it (e.g. Premier League, Champions League, FA Cup)? ` +
      `(4) In one punchy sentence, what is the single most important thing about this match — ` +
      `what is specifically at stake for ${teamName} given where they are in the season right now? ${witTone}`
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
      `this match — what does the result mean for each side's season? ${witTone}`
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
    sport: "football" as Sport,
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
      // Strip common preamble phrases before the actual team name
      .replace(/^(?:the\s+)?(?:next\s+)?(?:opponent(?:\s+is|\s+will\s+be|:)|they\s+(?:will\s+)?(?:face|play|host|meet|take\s+on))\s*/i, "")
      // Strip leftover "their opponent is" type clauses
      .replace(/^(?:their\s+)?(?:next\s+)?(?:match\s+is\s+(?:against|vs?\.?\s+)|game\s+is\s+(?:against|vs?\.?\s+))/i, "")
      .replace(/\.$/, "")
      .trim();
    if (line.length > 2 && !line.toLowerCase().includes(searchedLower)) {
      return line;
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
  const m =
    text.match(/played\s+(\d+)(?:\s+\w+)?\s+(?:games?|matches?|races?)/i) ??
    text.match(/(\d+)\s+(?:\w+\s+)?(?:games?|matches?|races?)\s+played/i) ??
    text.match(/(\d+)\s+(?:games?|matches?|races?)\s+(?:in\s+)?(?:the\s+)?(?:league|season|all\s+competitions)/i) ??
    text.match(/(\d+)\s+(?:premier\s+league|league|cup|champions\s+league|grands?\s+prix)\s+(?:games?|matches?|races?)/i) ??
    text.match(/completed\s+(\d+)\s+(?:races?|rounds?)/i) ??
    text.match(/(\d+)\s+(?:races?|rounds?)\s+(?:completed|so\s+far|into\s+the\s+season)/i);
  return m?.[1] ?? "—";
}

function extractRecord(text: string): { w: string; d: string; l: string } {
  const m =
    // "12 wins, 6 draws, 15 losses/defeats/lost"
    text.match(/(\d+)\s*wins?\D{1,12}(\d+)\s*draws?\D{1,12}(\d+)\s*(?:loss|defeat|lost)/i) ??
    // "won 12, drawn/drew 6, lost 15"
    text.match(/won\s+(\d+)\D{1,12}dr(?:awn?|ew)\s+(\d+)\D{1,12}lost\s+(\d+)/i) ??
    // "W: 12, D: 6, L: 15"  or  "W 12 D 6 L 15"
    text.match(/W[:\s]+(\d+)\D{1,12}D[:\s]+(\d+)\D{1,12}L[:\s]+(\d+)/i) ??
    // "12W, 6D, 15L"
    text.match(/(\d+)\s*W\b.*?(\d+)\s*D\b.*?(\d+)\s*L\b/i) ??
    // "record of 12-6-15"  (W-D-L)
    text.match(/record\s+(?:of\s+)?(\d+)[-–](\d+)[-–](\d+)/i) ??
    // "12 wins … 6 draws … 15 defeats" (multiline lookahead)
    text.match(/(\d+)\s+wins?[\s\S]{1,60}?(\d+)\s+draws?[\s\S]{1,60}?(\d+)\s+(?:loss|defeat)/i);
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
  // Volleyball — international national teams
  brazil: { primary: "#009C3B", secondary: "#FFDF00" },
  italy: { primary: "#003F87", secondary: "#FFFFFF" },
  poland: { primary: "#DC143C", secondary: "#FFFFFF" },
  france: { primary: "#003189", secondary: "#ED2939" },
  serbia: { primary: "#C6363C", secondary: "#0C4077" },
  usa: { primary: "#B22234", secondary: "#3C3B6E" },
  japan: { primary: "#BC002D", secondary: "#FFFFFF" },
  netherlands: { primary: "#FF6600", secondary: "#FFFFFF" },
  // Volleyball — major clubs
  "trentino volley": { primary: "#FFD700", secondary: "#000080" },
  "lube civitanova": { primary: "#FF6600", secondary: "#FFFFFF" },
  "sir safety perugia": { primary: "#1A1A1A", secondary: "#FF0000" },
  "zenit kazan": { primary: "#009900", secondary: "#FFFFFF" },
  "berlin recycling volleys": { primary: "#003F87", secondary: "#FFFFFF" },
};

function getTeamColours(team: string): { primary: string; secondary: string } {
  const key = team.toLowerCase().trim();
  for (const [k, v] of Object.entries(TEAM_COLOURS)) {
    if (key.includes(k) || k.includes(key)) return v;
  }
  return { primary: "#1a1a1a", secondary: "#888888" };
}

// ── Disambiguation ────────────────────────────────────────────────────────────

function isSpecificQuery(query: string): boolean {
  const q = query.toLowerCase();
  return (
    q.includes(" vs ") ||
    q.includes(" v ") ||
    q.includes("grand prix") ||
    q.includes(" gp")
  );
}

function detectSport(query: string): Sport {
  if (/\bf1\b|formula[\s-]?1|formula[\s-]?one/i.test(query)) return "f1";
  if (/volleyball|volley/i.test(query)) return "volleyball";
  return "football";
}

function parseDisambigEvents(text: string, originalQuery: string): DisambigEvent[] {
  const events: DisambigEvent[] = [];
  const lines = text.split(/\n/).filter((l) => l.trim().length > 10);
  let hasPipes = false;

  for (const line of lines) {
    const stripped = line.replace(/^\s*(?:\d+[.):]|\(\d+\))\s*/, "").trim();

    if (stripped.includes("|")) {
      hasPipes = true;
      const parts = stripped.split("|").map((p) => p.trim());
      if (parts.length >= 4) {
        const sport: Sport = /volleyball/i.test(parts[0]) ? "volleyball" : "football";
        const matchup = parts[1];
        const vsIdx = matchup.toLowerCase().indexOf(" vs ");
        const [teamA, teamB] =
          vsIdx >= 0
            ? [matchup.slice(0, vsIdx).trim(), matchup.slice(vsIdx + 4).trim()]
            : [matchup.trim(), "TBC"];
        events.push({
          sport,
          teamA,
          teamB,
          competition: parts[2] ?? "",
          date: parts[3] ?? "",
          time: parts[4] ?? "",
          venue: parts[5] ?? "",
        });
      }
    }
  }

  if (hasPipes) return events;

  // Prose fallback — scan for lines with "vs" + a date-like token
  for (const line of lines) {
    const stripped = line.replace(/^\s*(?:\d+[.):]|\(\d+\))\s*/, "").trim();
    if (!/\bvs\.?\b/i.test(stripped)) continue;
    if (!/\b\d{1,2}\s+\w+|\w+\s+\d{1,2}/i.test(stripped)) continue;

    const vsMatch = stripped.match(
      /([A-Z][a-zA-Z\s\-]+?)\s+vs\.?\s+([A-Z][a-zA-Z\s\-]+?)(?:\s+[·\-–,]|\s+on|\s+\d|$)/i
    );
    const dateMatch = stripped.match(
      /\b(\d{1,2}(?:st|nd|rd|th)?\s+\w+|\w+\s+\d{1,2}(?:st|nd|rd|th)?)\b/i
    );
    const timeMatch = stripped.match(/\b(\d{1,2}:\d{2}(?:\s*(?:BST|GMT|CET))?)\b/i);
    const sport: Sport = /volleyball/i.test(stripped) ? "volleyball" : "football";

    if (vsMatch) {
      events.push({
        sport,
        teamA: vsMatch[1].trim(),
        teamB: vsMatch[2].trim(),
        competition: "",
        date: dateMatch?.[0] ?? "",
        time: timeMatch?.[0] ?? "",
        venue: "",
      });
    }
  }

  return events;
}

export async function buildDisambig(query: string): Promise<DisambigResult> {
  const sport = detectSport(query);

  // F1 queries always skip disambiguation — there's only one F1 championship
  if (sport === "f1" || isSpecificQuery(query)) {
    return { skip: true, team: query, sport };
  }

  const result = await linkupSearch(
    `Today is ${todayLabel()}. What upcoming sports events involve "${query}" in the next 3 weeks? ` +
    `Include football (soccer) and volleyball. ` +
    `List as numbered items in this exact format: ` +
    `Sport | Team A vs Team B | Competition | Date | Time | Venue. ` +
    `Only list real scheduled matches. If no matches are found say "No upcoming matches found."`
  );

  const events = parseDisambigEvents(result.answer, query);

  if (events.length === 0) {
    return { skip: true, team: query, sport };
  }
  if (events.length === 1) {
    return { skip: true, team: events[0].teamA, sport: events[0].sport };
  }
  return { skip: false, events: events.slice(0, 5) };
}

// ── Volleyball briefing ───────────────────────────────────────────────────────

function extractVolleyballRecord(text: string): { w: string; l: string } {
  const m =
    text.match(/(\d+)\s*wins?\D{1,10}(\d+)\s*(?:loss|defeat)/i) ??
    text.match(/W[:\s]*(\d+)\D{1,10}L[:\s]*(\d+)/i) ??
    text.match(/(\d+)[W][\s,]+(\d+)[L]/i);
  if (m) return { w: m[1], l: m[2] };
  return { w: "—", l: "—" };
}

function extractVolleyballStats(text: string): VolleyballStats {
  return {
    setsWon: text.match(/(\d+)\s*sets?\s*(?:won|for)/i)?.[1] ?? "—",
    setsLost: text.match(/(\d+)\s*sets?\s*(?:lost|against)/i)?.[1] ?? "—",
    aces: text.match(/(\d+(?:\.\d+)?)\s*aces?\s*(?:per\s*set|\/set)/i)?.[1] ?? "—",
    blocks: text.match(/(\d+(?:\.\d+)?)\s*blocks?\s*(?:per\s*set|\/set)/i)?.[1] ?? "—",
    receptionEfficiency: text.match(/reception\s*efficiency[:\s]*(\d+(?:\.\d+)?%?)/i)?.[1] ?? "—",
  };
}

function extractVolleyballCompetition(text: string): string {
  const comps = [
    "CEV Champions League", "Nations League", "World Championship", "World Championships",
    "Olympics", "Olympic Games",
    "Serie A Pallavolo", "Superliga", "Bundesliga Volleyball",
    "CEV Cup", "CEV Challenge Cup",
  ];
  for (const comp of comps) {
    if (text.toLowerCase().includes(comp.toLowerCase())) return comp;
  }
  return "Volleyball";
}

export async function buildVolleyballBriefing(teamName: string) {
  const statsSourceHint =
    "Use data from authoritative volleyball sources such as CEV (cev.eu), FIVB (fivb.com), " +
    "volleyballworld.com, or official league sites.";

  const isInternational =
    /\b(brazil|italy|poland|france|usa|serbia|russia|japan|argentina|netherlands|germany|china|cuba)\b/i.test(
      teamName
    );
  const teamType = isInternational ? "national volleyball team" : "volleyball club";

  const [teamAResult, matchResult] = await Promise.all([
    linkupSearch(
      `${teamName} ${teamType} 2024-25 season statistics. ${statsSourceHint} ` +
      `Answer all of the following clearly and separately: ` +
      `(1) How many matches have they played and what is their current standing? ` +
      `(2) What is their season record — total wins and losses? ` +
      `(3) What is their form in their last 5 matches — list each result as W or L in order. ` +
      `(4) Write a 3-sentence summary of their campaign so far. ` +
      `(5) Name their 3 most impactful players this season. For each: full name, position, ` +
      `and one standout stat (aces, blocks, attack efficiency, or reception). ` +
      `(6) What single statistic best defines this team's playing style — sets per match, ` +
      `aces per set, or blocks per set? ${witTone}`
    ),
    linkupSearch(
      `Today is ${todayLabel()}. ${teamName} ${teamType}: what is their next upcoming match? ` +
      `${statsSourceHint} ` +
      `Answer all of the following clearly and separately: ` +
      `(1) Who are they playing next — opponent's full name. ` +
      `(2) When is the match — exact date, time, and venue. ` +
      `(3) What competition is it (e.g. CEV Champions League, Nations League, World Championship)? ` +
      `(4) In one punchy sentence, what is specifically at stake for ${teamName} right now? ${witTone}`
    ),
  ]);

  const opponentName = extractOpponent(matchResult.answer, teamName);

  const [teamBResult, h2hResult] = await Promise.all([
    linkupSearch(
      `${opponentName} ${teamType} 2024-25 season statistics. ${statsSourceHint} ` +
      `Answer all of the following clearly and separately: ` +
      `(1) How many matches have they played and what is their current standing? ` +
      `(2) What is their season record — total wins and losses? ` +
      `(3) Write a 3-sentence summary of their campaign so far. ` +
      `(4) Name their 3 most impactful players this season with one standout stat each. ` +
      `(5) What has surprised analysts about this team? ${witTone}`
    ),
    linkupSearch(
      `${teamName} vs ${opponentName} volleyball head to head 2024-25. ${statsSourceHint} ` +
      `Answer all of the following clearly and separately: ` +
      `(1) List the last 5 head to head results including set scores (e.g. 3-1, 3-0). ` +
      `(2) In 2-3 sentences, what does this match mean for each team's season? ${witTone}`
    ),
  ]);

  const allSources = deduplicateSourcesByDomain([
    ...teamAResult.sources,
    ...matchResult.sources,
    ...teamBResult.sources,
    ...h2hResult.sources,
  ]);

  const teamAColours = getTeamColours(teamName);
  const teamBColours = getTeamColours(opponentName);

  return {
    sport: "volleyball" as Sport,
    searchedTeam: {
      name: teamName,
      primaryColour: teamAColours.primary,
      secondaryColour: teamAColours.secondary,
      gamesPlayed: extractGamesPlayed(teamAResult.answer),
      record: extractVolleyballRecord(teamAResult.answer),
      form: extractForm(teamAResult.answer),
      seasonSummary: extractSeasonSummary(teamAResult.answer),
      playerInsights: parsePlayerInsights(teamAResult.answer),
      surprise: extractSurprise(teamAResult.answer),
      volleyballStats: extractVolleyballStats(teamAResult.answer),
    },
    opponent: {
      name: opponentName,
      primaryColour: teamBColours.primary,
      secondaryColour: teamBColours.secondary,
      gamesPlayed: extractGamesPlayed(teamBResult.answer),
      record: extractVolleyballRecord(teamBResult.answer),
      form: extractForm(teamBResult.answer),
      seasonSummary: extractSeasonSummary(teamBResult.answer),
      playerInsights: parsePlayerInsights(teamBResult.answer),
      surprise: extractSurprise(teamBResult.answer),
      volleyballStats: extractVolleyballStats(teamBResult.answer),
    },
    matchDate: extractDate(matchResult.answer),
    kickoffTime: extractTime(matchResult.answer),
    competition: extractVolleyballCompetition(matchResult.answer),
    venue: extractVenue(matchResult.answer),
    headline: extractHeadline(matchResult.answer),
    headToHead: extractH2H(h2hResult.answer),
    whyItMatters: extractWhy(h2hResult.answer),
    sources: allSources,
    generatedAt: new Date().toISOString(),
  };
}

// ── F1 briefing ───────────────────────────────────────────────────────────────

const F1_CONSTRUCTOR_COLOURS: Record<string, { primary: string; secondary: string }> = {
  "red bull": { primary: "#1E41FF", secondary: "#CC1E4A" },
  ferrari: { primary: "#DC0000", secondary: "#FFFFFF" },
  mclaren: { primary: "#FF8000", secondary: "#000000" },
  mercedes: { primary: "#00D2BE", secondary: "#FFFFFF" },
  "aston martin": { primary: "#006F62", secondary: "#FFFFFF" },
  alpine: { primary: "#0090FF", secondary: "#FF0000" },
  williams: { primary: "#005AFF", secondary: "#FFFFFF" },
  haas: { primary: "#B6BABD", secondary: "#E8002D" },
  "kick sauber": { primary: "#00CF46", secondary: "#000000" },
  "rb f1": { primary: "#1434CB", secondary: "#FFFFFF" },
};

function getF1DriverColour(text: string): { primary: string; secondary: string } {
  const lower = text.toLowerCase();
  for (const [team, colours] of Object.entries(F1_CONSTRUCTOR_COLOURS)) {
    if (lower.includes(team)) return colours;
  }
  return { primary: "#1a1a1a", secondary: "#888888" };
}

function extractF1DriverName(text: string, fallback: string): string {
  // Look for a full name pattern (First Last) associated with leading/top position
  const m = text.match(/\b([A-Z][a-z]+\s+[A-Z][a-z]+)\b(?=.*(?:leads?|championship|standings|first|top|points))/);
  return m?.[1] ?? fallback;
}

export async function buildF1Briefing(_query: string) {
  const sourceHint =
    "Use data from authoritative Formula 1 sources such as formula1.com, motorsport.com, " +
    "autosport.com, BBC Sport, or Sky Sports F1.";

  const [raceResult, standingsResult] = await Promise.all([
    linkupSearch(
      `Today is ${todayLabel()}. Formula 1 2026 season: what is the next upcoming Grand Prix race? ` +
      `${sourceHint} ` +
      `Answer all of the following clearly and separately: ` +
      `(1) What is the race name and circuit? ` +
      `(2) What is the exact race date and local start time? ` +
      `(3) In which country or city is it held, and what is notable about this circuit? ` +
      `(4) In one punchy sentence, what is the most interesting storyline going into this race? ${witTone}`
    ),
    linkupSearch(
      `Formula 1 2026 season drivers championship standings. ${sourceHint} ` +
      `Answer all of the following clearly and separately: ` +
      `(1) Who is currently leading the drivers championship? Name, team, and points total. ` +
      `(2) Who is in second place in the championship? Name, team, and points gap to leader. ` +
      `(3) What is their form in the last 5 races — list each result for the leader as P1, P2, P3, DNF, etc. ` +
      `(4) Write a 3-sentence summary of the championship battle so far. ` +
      `(5) Name 3 drivers who have stood out this season with one key stat each. ` +
      `(6) What has most surprised Formula 1 analysts about the 2026 season? ${witTone}`
    ),
  ]);

  // Extract the two championship contenders
  const leaderLine = standingsResult.answer.match(/(?:^|\n)\s*(?:\(1\)|1[.):])([^\n]{5,120})/)?.[1] ?? "";
  const challengerLine = standingsResult.answer.match(/(?:^|\n)\s*(?:\(2\)|2[.):])([^\n]{5,120})/)?.[1] ?? "";

  const leaderName = extractF1DriverName(leaderLine, "Championship Leader");
  const challengerName = extractF1DriverName(challengerLine, "Championship Challenger");

  const leaderColours = getF1DriverColour(leaderLine);
  const challengerColours = getF1DriverColour(challengerLine);

  // Extract circuit / venue from race result
  const circuitMatch = raceResult.answer.match(/\b([A-Z][a-zA-Z\s]+(?:Circuit|Ring|Park|Autodrome|Speedway|Street Circuit))\b/);
  const venue = circuitMatch?.[1] ?? extractVenue(raceResult.answer);

  // Form: extract P1/P2/DNF sequence for the leader
  const formRaw = standingsResult.answer.match(/(?:form|last\s+5)[^\n]*[:—\-\s]+([P\dDNFRET\s,\/]+)/i)?.[1] ?? "";
  const f1Form = formRaw
    .split(/[\s,\/]+/)
    .filter((r) => /^(?:P\d+|DNF|RET|DNS)$/i.test(r))
    .slice(0, 5);

  // For the season cards W = win (P1), L = non-win
  const formAsWL = f1Form.map((r) => (r.toUpperCase() === "P1" ? "W" : "L"));

  // Points as a pseudo-record (wins vs non-wins in last 5)
  const wins = formAsWL.filter((r) => r === "W").length.toString();
  const losses = formAsWL.filter((r) => r === "L").length.toString();

  const allSources = deduplicateSourcesByDomain([...raceResult.sources, ...standingsResult.sources]);

  return {
    sport: "f1" as Sport,
    searchedTeam: {
      name: leaderName,
      primaryColour: leaderColours.primary,
      secondaryColour: leaderColours.secondary,
      gamesPlayed: extractGamesPlayed(standingsResult.answer),
      record: { w: wins, l: losses },
      form: formAsWL,
      seasonSummary: extractSeasonSummary(standingsResult.answer),
      playerInsights: parsePlayerInsights(standingsResult.answer),
      surprise: extractSurprise(standingsResult.answer),
    },
    opponent: {
      name: challengerName,
      primaryColour: challengerColours.primary,
      secondaryColour: challengerColours.secondary,
      gamesPlayed: extractGamesPlayed(standingsResult.answer),
      record: { w: "—", l: "—" },
      form: [],
      seasonSummary: challengerLine.replace(/^\s*\(?2\)?[.):]\s*/, "").trim(),
      playerInsights: [],
      surprise: "",
    },
    matchDate: extractDate(raceResult.answer),
    kickoffTime: extractTime(raceResult.answer),
    competition: "Formula 1",
    venue,
    headline: extractHeadline(raceResult.answer),
    headToHead: extractH2H(standingsResult.answer),
    whyItMatters: extractWhy(standingsResult.answer),
    sources: allSources,
    generatedAt: new Date().toISOString(),
  };
}
