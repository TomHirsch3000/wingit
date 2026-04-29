export interface PlayerInsight {
  name: string;
  position: string;
  insight: string;
  imageUrl?: string;
}

export interface TeamBriefing {
  name: string;
  primaryColour: string;
  secondaryColour: string;
  badgeUrl?: string;
  seasonSummary: string;
  playerInsights: PlayerInsight[];
  surprises: string[];
}

export interface MatchBriefing {
  searchedTeam: TeamBriefing;
  opponent: TeamBriefing;
  matchDate: string;
  competition: string;
  venue: string;
  kickoffTime: string;
  whyItMatters: string;
  headToHead: string;
  generatedAt: string;
}
