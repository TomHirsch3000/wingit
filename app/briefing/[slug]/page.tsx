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

  const { searchedTeam: a, opponent: b } = briefing;

  return (
    <div className="min-h-screen bg-white">

      {/* ── Nav ── */}
      <nav className="sticky top-0 z-10 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between">
        <Link href="/" className="text-lg font-bold tracking-tight">Wing It</Link>
        <button
          onClick={() => {
            navigator.clipboard.writeText(window.location.href);
          }}
          className="text-sm text-gray-500 border border-gray-200 rounded-lg px-4 py-2 hover:bg-gray-50 transition"
        >
          Copy link
        </button>
      </nav>

      {/* ── Hero: split team colours ── */}
      <div className="flex h-3">
        <div className="flex-1" style={{ backgroundColor: a.primaryColour }} />
        <div className="flex-1" style={{ backgroundColor: b.primaryColour }} />
      </div>

      <main className="max-w-3xl mx-auto px-5 py-10 space-y-14">

        {/* ── Match header ── */}
        <section className="space-y-5">
          <p className="text-xs uppercase tracking-widest text-gray-400">
            {briefing.competition}
            {briefing.matchDate && briefing.matchDate !== "Date TBC" && ` · ${briefing.matchDate}`}
            {briefing.kickoffTime && ` · ${briefing.kickoffTime}`}
            {briefing.venue && ` · ${briefing.venue}`}
          </p>

          <div className="flex items-center gap-4 flex-wrap">
            <TeamPill name={a.name} colour={a.primaryColour} />
            <span className="text-gray-300 text-xl font-light">vs</span>
            <TeamPill name={b.name} colour={b.primaryColour} />
          </div>

          {/* Headline — the most important thing about this match */}
          {briefing.headline && (
            <div
              className="rounded-2xl p-5 text-white"
              style={{ backgroundColor: a.primaryColour }}
            >
              <p className="text-xs uppercase tracking-widest opacity-70 mb-2">Why this match matters</p>
              <p className="text-lg font-semibold leading-snug">{briefing.headline}</p>
            </div>
          )}
        </section>

        <Divider />

        {/* ── Season at a glance ── */}
        <section className="space-y-5">
          <SectionLabel>The Season So Far</SectionLabel>
          <div className="grid sm:grid-cols-2 gap-5">
            <SeasonCard team={a} />
            <SeasonCard team={b} />
          </div>
        </section>

        <Divider />

        {/* ── Players to watch ── */}
        <section className="space-y-6">
          <SectionLabel>Players to Watch</SectionLabel>
          <TeamPlayers team={a} />
          <TeamPlayers team={b} />
        </section>

        <Divider />

        {/* ── Surprise factor ── */}
        <section className="space-y-5">
          <SectionLabel>The Surprise Factor</SectionLabel>
          <div className="grid sm:grid-cols-2 gap-5">
            {[a, b].map((team) =>
              team.surprise ? (
                <div key={team.name} className="rounded-2xl border border-gray-100 p-5 space-y-2">
                  <Dot colour={team.primaryColour} label={team.name} />
                  <p className="text-sm text-gray-600 leading-relaxed">{team.surprise}</p>
                </div>
              ) : null
            )}
          </div>
        </section>

        <Divider />

        {/* ── Head to head ── */}
        <section className="space-y-3">
          <SectionLabel>Head to Head</SectionLabel>
          <p className="text-sm text-gray-600 leading-relaxed">{briefing.headToHead}</p>
          {briefing.whyItMatters && (
            <p className="text-sm text-gray-500 leading-relaxed border-l-2 pl-4 mt-4"
              style={{ borderColor: a.primaryColour }}>
              {briefing.whyItMatters}
            </p>
          )}
        </section>

        {/* ── Footer ── */}
        <footer className="pt-6 border-t border-gray-100 text-xs text-gray-400 flex flex-wrap justify-between gap-3">
          <span>
            Generated {new Date(briefing.generatedAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
          </span>
          <Link href="/" className="hover:text-gray-700 transition">Search another team →</Link>
        </footer>

      </main>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function TeamPill({ name, colour }: { name: string; colour: string }) {
  const initials = name.split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <div className="flex items-center gap-3">
      <div
        className="w-10 h-10 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
        style={{ backgroundColor: colour }}
      >
        {initials}
      </div>
      <span className="text-xl font-bold capitalize">{name}</span>
    </div>
  );
}

function SeasonCard({ team }: { team: MatchBriefing["searchedTeam"] }) {
  const formColour = (r: string) =>
    r === "W" ? "bg-green-500" : r === "D" ? "bg-gray-300" : "bg-red-400";

  return (
    <div className="rounded-2xl border border-gray-100 p-5 space-y-4">
      <Dot colour={team.primaryColour} label={team.name} />

      {/* Stats row */}
      <div className="flex gap-4 text-center">
        <Stat label="Played" value={team.gamesPlayed} />
        <Stat label="W" value={team.record.w} colour="text-green-600" />
        <Stat label="D" value={team.record.d} colour="text-gray-500" />
        <Stat label="L" value={team.record.l} colour="text-red-500" />
        {team.form.length > 0 && (
          <div className="flex flex-col items-center gap-1">
            <span className="text-xs text-gray-400">Form</span>
            <div className="flex gap-1">
              {team.form.map((r, i) => (
                <span
                  key={i}
                  className={`w-5 h-5 rounded-full text-white text-xs flex items-center justify-center font-bold ${formColour(r)}`}
                >
                  {r}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <p className="text-sm text-gray-600 leading-relaxed">{team.seasonSummary}</p>
    </div>
  );
}

function TeamPlayers({ team }: { team: MatchBriefing["searchedTeam"] }) {
  return (
    <div className="space-y-2">
      <Dot colour={team.primaryColour} label={team.name} />
      <div className="grid sm:grid-cols-3 gap-3">
        {team.playerInsights.map((p, i) => (
          <div key={i} className="rounded-xl border border-gray-100 p-4 space-y-2">
            <div className="flex items-center gap-2">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                style={{ backgroundColor: team.primaryColour }}
              >
                {p.name.charAt(0)}
              </div>
              <p className="font-semibold text-sm leading-tight">{p.name}</p>
            </div>
            <p className="text-xs text-gray-500 leading-relaxed">{p.insight}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value, colour = "text-gray-900" }: { label: string; value: string; colour?: string }) {
  return (
    <div className="flex flex-col items-center">
      <span className={`text-xl font-bold ${colour}`}>{value}</span>
      <span className="text-xs text-gray-400">{label}</span>
    </div>
  );
}

function Dot({ colour, label }: { colour: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: colour }} />
      <span className="text-sm font-semibold capitalize">{label}</span>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <h2 className="text-xs font-semibold uppercase tracking-widest text-gray-400">{children}</h2>;
}

function Divider() {
  return <hr className="border-gray-100" />;
}

function LoadingState({ teamName }: { teamName: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center gap-4">
      <div className="flex gap-1">
        {["bg-gray-200", "bg-gray-300", "bg-gray-400"].map((c, i) => (
          <div key={i} className={`w-2 h-2 rounded-full ${c} animate-bounce`} style={{ animationDelay: `${i * 0.15}s` }} />
        ))}
      </div>
      <p className="text-gray-600 text-lg">
        Building your briefing on <span className="font-semibold capitalize">{teamName}</span>…
      </p>
      <p className="text-gray-400 text-sm">Usually takes 20–40 seconds</p>
    </div>
  );
}

function ErrorState({ error }: { error: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center gap-4">
      <p className="text-gray-700">{error}</p>
      <Link href="/" className="text-sm underline text-gray-500">Try another team</Link>
    </div>
  );
}
