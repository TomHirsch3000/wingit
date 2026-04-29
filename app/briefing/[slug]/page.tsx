"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { MatchBriefing } from "@/lib/types";
import Link from "next/link";

export default function BriefingPage() {
  const { slug } = useParams<{ slug: string }>();
  const teamName = decodeURIComponent(slug);

  const [briefing, setBriefing] = useState<MatchBriefing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/briefing?team=${encodeURIComponent(teamName)}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) setError(data.error);
        else setBriefing(data);
      })
      .catch(() => setError("Something went wrong. Please try again."))
      .finally(() => setLoading(false));
  }, [teamName]);

  if (loading) return <LoadingState teamName={teamName} />;
  if (error || !briefing) return <ErrorState error={error ?? "Unknown error"} />;

  const { searchedTeam, opponent } = briefing;
  const accentA = searchedTeam.primaryColour;
  const accentB = opponent.primaryColour;

  return (
    <div className="min-h-screen bg-white">
      {/* Nav */}
      <nav className="border-b border-gray-100 px-6 py-4 flex items-center justify-between">
        <Link href="/" className="text-xl font-bold tracking-tight">Wing It</Link>
        <button
          onClick={() => navigator.clipboard.writeText(window.location.href)}
          className="text-sm text-gray-500 border border-gray-200 rounded-lg px-4 py-2 hover:bg-gray-50 transition"
        >
          Share this briefing
        </button>
      </nav>

      <main className="max-w-4xl mx-auto px-6 py-10 space-y-12">

        {/* Match header */}
        <section>
          <p className="text-sm uppercase tracking-widest text-gray-400 mb-4">
            {briefing.competition} · {briefing.matchDate} · {briefing.kickoffTime}
          </p>
          <div className="flex items-center gap-6 mb-6">
            <TeamBadge name={searchedTeam.name} colour={accentA} />
            <span className="text-2xl font-light text-gray-300">vs</span>
            <TeamBadge name={opponent.name} colour={accentB} />
          </div>
          <p className="text-gray-600 text-base leading-relaxed">
            {briefing.venue && <span className="font-medium">{briefing.venue} · </span>}
            {briefing.whyItMatters}
          </p>
        </section>

        <Divider />

        {/* Season summaries */}
        <section>
          <h2 className="text-xs uppercase tracking-widest text-gray-400 mb-6">The Season So Far</h2>
          <div className="grid sm:grid-cols-2 gap-6">
            <SeasonCard team={searchedTeam.name} colour={accentA} summary={searchedTeam.seasonSummary} />
            <SeasonCard team={opponent.name} colour={accentB} summary={opponent.seasonSummary} />
          </div>
        </section>

        <Divider />

        {/* Players to watch */}
        <section>
          <h2 className="text-xs uppercase tracking-widest text-gray-400 mb-6">Players to Watch</h2>
          <div className="space-y-8">
            <PlayerGrid players={searchedTeam.playerInsights} teamName={searchedTeam.name} colour={accentA} />
            <PlayerGrid players={opponent.playerInsights} teamName={opponent.name} colour={accentB} />
          </div>
        </section>

        <Divider />

        {/* Surprise factor */}
        <section>
          <h2 className="text-xs uppercase tracking-widest text-gray-400 mb-6">The Surprise Factor</h2>
          <div className="grid sm:grid-cols-2 gap-6">
            <SurpriseList team={searchedTeam.name} colour={accentA} surprises={searchedTeam.surprises} />
            <SurpriseList team={opponent.name} colour={accentB} surprises={opponent.surprises} />
          </div>
        </section>

        <Divider />

        {/* Head to head */}
        <section>
          <h2 className="text-xs uppercase tracking-widest text-gray-400 mb-4">Head to Head</h2>
          <p className="text-gray-600 leading-relaxed">{briefing.headToHead}</p>
        </section>

        {/* Footer */}
        <footer className="pt-8 border-t border-gray-100 text-xs text-gray-400 flex justify-between">
          <span>
            Briefing generated {new Date(briefing.generatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
          </span>
          <Link href="/" className="hover:text-gray-700 transition">Search another team →</Link>
        </footer>
      </main>
    </div>
  );
}

function TeamBadge({ name, colour }: { name: string; colour: string }) {
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <div className="flex items-center gap-3">
      <div
        className="w-12 h-12 rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0"
        style={{ backgroundColor: colour }}
      >
        {initials}
      </div>
      <span className="text-xl font-semibold capitalize">{name}</span>
    </div>
  );
}

function SeasonCard({ team, colour, summary }: { team: string; colour: string; summary: string }) {
  return (
    <div className="rounded-2xl border border-gray-100 p-6 space-y-3">
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: colour }} />
        <span className="text-sm font-semibold capitalize">{team}</span>
      </div>
      <p className="text-gray-600 text-sm leading-relaxed">{summary}</p>
    </div>
  );
}

function PlayerGrid({
  players,
  teamName,
  colour,
}: {
  players: MatchBriefing["searchedTeam"]["playerInsights"];
  teamName: string;
  colour: string;
}) {
  return (
    <div>
      <p className="text-sm font-semibold capitalize mb-3 flex items-center gap-2">
        <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: colour }} />
        {teamName}
      </p>
      <div className="grid sm:grid-cols-2 gap-3">
        {players.map((p, i) => (
          <div key={i} className="rounded-xl border border-gray-100 p-4">
            <div className="flex items-center gap-3 mb-2">
              <div
                className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                style={{ backgroundColor: colour }}
              >
                {p.name.charAt(0)}
              </div>
              <div>
                <p className="font-semibold text-sm">{p.name}</p>
                {p.position && <p className="text-xs text-gray-400">{p.position}</p>}
              </div>
            </div>
            <p className="text-sm text-gray-600 leading-relaxed">{p.insight}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function SurpriseList({ team, colour, surprises }: { team: string; colour: string; surprises: string[] }) {
  return (
    <div className="rounded-2xl border border-gray-100 p-6 space-y-4">
      <div className="flex items-center gap-2">
        <div className="w-2 h-2 rounded-full" style={{ backgroundColor: colour }} />
        <span className="text-sm font-semibold capitalize">{team}</span>
      </div>
      <ul className="space-y-3">
        {surprises.map((s, i) => (
          <li key={i} className="flex gap-3 text-sm text-gray-600">
            <span className="text-gray-300 font-medium select-none">{i + 1}.</span>
            <span className="leading-relaxed">{s}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Divider() {
  return <hr className="border-gray-100" />;
}

function LoadingState({ teamName }: { teamName: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
      <div className="animate-pulse space-y-4">
        <div className="w-10 h-10 rounded-full bg-gray-200 mx-auto" />
        <p className="text-gray-500 text-lg">Pulling the story on <span className="font-semibold capitalize">{teamName}</span>…</p>
        <p className="text-gray-400 text-sm">This takes about 20–30 seconds</p>
      </div>
    </div>
  );
}

function ErrorState({ error }: { error: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center">
      <p className="text-gray-700 mb-4">{error}</p>
      <Link href="/" className="text-sm underline text-gray-500">Try another team</Link>
    </div>
  );
}
