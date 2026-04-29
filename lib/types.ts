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

export interface TeamBriefing {
  name: string;
  primaryColour: string;
  secondaryColour: string;
  gamesPlayed: string;
  record: { w: string; d: string; l: string };
  form: string[];
  seasonSummary: string;
  playerInsights: PlayerInsight[];
  surprise: string;
}

export interface MatchBriefing {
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
