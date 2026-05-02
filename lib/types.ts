export interface PlayerInsight {
  name: string;
  position: string;
  insight: string;
}

export interface Source {
  url: string;
  name: string;
  snippet?: string;
}

export type Sport = "football" | "volleyball" | "f1";

export interface VolleyballStats {
  setsWon: string;
  setsLost: string;
  aces: string;
  blocks: string;
  receptionEfficiency: string;
}

export interface DisambigEvent {
  sport: Sport;
  teamA: string;
  teamB: string;
  competition: string;
  date: string;
  time: string;
  venue: string;
}

export type DisambigResult =
  | { skip: true; team: string; sport: Sport }
  | { skip: false; events: DisambigEvent[] };

export interface TeamBriefing {
  name: string;
  primaryColour: string;
  secondaryColour: string;
  gamesPlayed: string;
  record: { w: string; d?: string; l: string };
  form: string[];
  seasonSummary: string;
  playerInsights: PlayerInsight[];
  surprise: string;
  volleyballStats?: VolleyballStats;
}

export interface MatchBriefing {
  sport: Sport;
  searchedTeam: TeamBriefing;
  opponent: TeamBriefing;
  matchDate: string;
  competition: string;
  venue: string;
  kickoffTime: string;
  headline: string;
  whyItMatters: string;
  headToHead: string;
  sources: Source[];
  generatedAt: string;
}
