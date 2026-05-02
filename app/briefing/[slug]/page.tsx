"use client";

import { useEffect, useState, useRef, Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { MatchBriefing, Source, Sport } from "@/lib/types";
import Link from "next/link";

// ── Page ─────────────────────────────────────────────────────────────────────

export default function BriefingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen" />}>
      <BriefingContent />
    </Suspense>
  );
}

function BriefingContent() {
  const { slug } = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const teamName = decodeURIComponent(slug);
  const sport: Sport = (searchParams.get("sport") as Sport) ?? "football";

  const [briefing, setBriefing] = useState<MatchBriefing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch(`/api/briefing?team=${encodeURIComponent(teamName)}&sport=${sport}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.error) setError(data.error);
        else setBriefing(data);
      })
      .catch(() => setError("Something went wrong. Please try again."))
      .finally(() => setLoading(false));
  }, [teamName, sport]);

  if (loading) return <LoadingState teamName={teamName} />;
  if (error || !briefing) return <ErrorState error={error ?? "Unknown error"} />;

  const { searchedTeam: a, opponent: b } = briefing;

  return (
    <div className="min-h-screen bg-white">

      {/* Nav */}
      <nav className="sticky top-0 z-10 bg-white border-b border-gray-100 px-6 py-4 flex items-center justify-between">
        <Link href="/" className="text-lg font-bold tracking-tight">Wing It</Link>
        <button
          onClick={() => navigator.clipboard.writeText(window.location.href)}
          className="text-sm text-gray-500 border border-gray-200 rounded-lg px-4 py-2 hover:bg-gray-50 transition"
        >
          Copy link
        </button>
      </nav>

      {/* Team colour bar */}
      <div className="flex h-1">
        <div className="flex-1" style={{ backgroundColor: a.primaryColour }} />
        <div className="flex-1" style={{ backgroundColor: b.primaryColour }} />
      </div>

      {/* Two-column layout */}
      <div className="max-w-6xl mx-auto px-5 py-10 flex gap-8 items-start">

        {/* ── Left: Sources sidebar ── */}
        <aside className="hidden lg:block w-56 flex-shrink-0 sticky top-24">
          <SourcesPanel sources={briefing.sources} accentColour={a.primaryColour} />
        </aside>

        {/* ── Right: Main briefing ── */}
        <main className="flex-1 min-w-0 space-y-12">

          {/* Match header */}
          <section className="space-y-5">
            <p className="text-xs uppercase tracking-widest text-gray-400">
              {briefing.competition}
              {briefing.matchDate && briefing.matchDate !== "Date TBC" && ` · ${briefing.matchDate}`}
              {briefing.kickoffTime && ` · ${briefing.kickoffTime}`}
              {briefing.venue && ` · ${briefing.venue}`}
            </p>

            <div className="flex items-center gap-4 flex-wrap">
              <TeamPill name={a.name} colour={a.primaryColour} />
              <span className="text-gray-300 text-xl font-light">
                {sport === "f1" ? "leads" : "vs"}
              </span>
              <TeamPill name={b.name} colour={b.primaryColour} />
            </div>

            {briefing.headline && (
              <div className="rounded-2xl p-5 text-white" style={{ backgroundColor: a.primaryColour }}>
                <p className="text-xs uppercase tracking-widest opacity-70 mb-2">
                  {sport === "f1" ? "About this race" : "Why this match matters"}
                </p>
                <p className="text-lg font-semibold leading-snug">{briefing.headline}</p>
              </div>
            )}
          </section>

          <Divider />

          {/* Season at a glance */}
          <section className="space-y-5">
            <SectionLabel>The Season So Far</SectionLabel>
            <div className="grid sm:grid-cols-2 gap-5">
              <SeasonCard team={a} sport={sport} />
              <SeasonCard team={b} sport={sport} />
            </div>
          </section>

          <Divider />

          {/* Players / Drivers to watch */}
          <section className="space-y-6">
            <SectionLabel>{sport === "f1" ? "Drivers to Watch" : "Players to Watch"}</SectionLabel>
            <TeamPlayers team={a} />
            <TeamPlayers team={b} />
          </section>

          {(a.surprise || b.surprise) && (
            <>
              <Divider />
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
            </>
          )}

          <Divider />

          {/* Head to head / Championship battle */}
          <section className="space-y-3">
            <SectionLabel>
              {sport === "f1" ? "Championship Battle" : sport === "volleyball" ? "Head to Head (Set Scores)" : "Head to Head"}
            </SectionLabel>
            <p className="text-sm text-gray-600 leading-relaxed">{briefing.headToHead}</p>
            {briefing.whyItMatters && (
              <p
                className="text-sm text-gray-500 leading-relaxed border-l-2 pl-4 mt-4"
                style={{ borderColor: a.primaryColour }}
              >
                {briefing.whyItMatters}
              </p>
            )}
          </section>

          {/* Sources on mobile — shown below content */}
          {briefing.sources.length > 0 && (
            <div className="lg:hidden">
              <Divider />
              <section className="space-y-3">
                <SectionLabel>Sources</SectionLabel>
                <SourcesPanel sources={briefing.sources} accentColour={a.primaryColour} />
              </section>
            </div>
          )}

          {/* Footer */}
          <footer className="pt-6 border-t border-gray-100 text-xs text-gray-400 flex flex-wrap justify-between gap-3">
            <span>
              Generated{" "}
              {new Date(briefing.generatedAt).toLocaleString("en-GB", {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </span>
            <Link href="/" className="hover:text-gray-700 transition">
              Search another team →
            </Link>
          </footer>
        </main>
      </div>
    </div>
  );
}

// ── Sources panel ─────────────────────────────────────────────────────────────

function SourcesPanel({ sources, accentColour }: { sources: Source[]; accentColour: string }) {
  if (sources.length === 0) return null;

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold uppercase tracking-widest text-gray-400">Sources</p>
      <ul className="space-y-2">
        {sources.map((s, i) => {
          let hostname = s.name;
          try {
            hostname = new URL(s.url).hostname.replace(/^www\./, "");
          } catch {
            // keep name as fallback
          }
          return (
            <li key={i}>
              <a
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                title={s.name}
                className="flex items-start gap-2 group"
              >
                <span
                  className="mt-1 w-1.5 h-1.5 rounded-full flex-shrink-0 opacity-60 group-hover:opacity-100 transition"
                  style={{ backgroundColor: accentColour }}
                />
                <span className="text-xs text-gray-500 group-hover:text-gray-900 leading-snug break-all transition">
                  {hostname}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────────

function TeamPill({ name, colour }: { name: string; colour: string }) {
  const initials = name
    .split(" ")
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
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

function SeasonCard({ team, sport }: { team: MatchBriefing["searchedTeam"]; sport: Sport }) {
  const isVolleyball = sport === "volleyball";
  const isF1 = sport === "f1";
  const formColour = (r: string) =>
    r === "W" ? "bg-green-500" : r === "D" ? "bg-gray-300" : "bg-red-400";

  return (
    <div className="rounded-2xl border border-gray-100 p-5 space-y-4">
      <Dot colour={team.primaryColour} label={team.name} />

      <div className="flex gap-5 items-end flex-wrap">
        <Stat label={isVolleyball ? "Matches" : isF1 ? "Races" : "Played"} value={team.gamesPlayed} />
        <Stat label={isF1 ? "Wins" : "W"} value={team.record.w} colour="text-green-600" />
        {!isVolleyball && !isF1 && team.record.d !== undefined && (
          <Stat label="D" value={team.record.d} colour="text-gray-500" />
        )}
        {!isF1 && <Stat label="L" value={team.record.l} colour="text-red-500" />}
        {isVolleyball && team.volleyballStats && (
          <>
            <Stat label="Sets W" value={team.volleyballStats.setsWon} colour="text-green-600" />
            <Stat label="Aces/Set" value={team.volleyballStats.aces} />
            <Stat label="Blk/Set" value={team.volleyballStats.blocks} />
          </>
        )}
        {team.form.length > 0 && (
          <div className="flex flex-col items-center gap-1 ml-auto">
            <span className="text-xs text-gray-400">Last 5</span>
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
  return (
    <h2 className="text-xs font-semibold uppercase tracking-widest text-gray-400">{children}</h2>
  );
}

function Divider() {
  return <hr className="border-gray-100" />;
}

// ── Loading state with animated progress bar ──────────────────────────────────

function LoadingState({ teamName }: { teamName: string }) {
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState("Searching for the next match…");
  const rafRef = useRef<number | null>(null);
  const startRef = useRef<number | null>(null);

  useEffect(() => {
    // Simulate progress over ~35s. Eases out so it never quite reaches 100%
    // until the real response arrives (parent unmounts this on completion).
    const PHASES = [
      { at: 0, label: "Searching for the next match…" },
      { at: 22, label: "Pulling season data…" },
      { at: 50, label: "Looking up player stats…" },
      { at: 72, label: "Checking head-to-head record…" },
      { at: 88, label: "Putting it all together…" },
    ];
    const DURATION = 38000; // ms — slightly longer than worst-case so it never stalls at 100%

    function easeOut(t: number): number {
      // Fast start, slow finish — never reaches 1.0
      return 1 - Math.pow(1 - Math.min(t, 0.97), 2.5);
    }

    function tick(now: number) {
      if (!startRef.current) startRef.current = now;
      const elapsed = now - startRef.current;
      const t = elapsed / DURATION;
      const p = Math.round(easeOut(t) * 100);
      setProgress(p);

      const currentPhase = [...PHASES].reverse().find((ph) => p >= ph.at);
      if (currentPhase) setPhase(currentPhase.label);

      if (t < 1) rafRef.current = requestAnimationFrame(tick);
    }

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center gap-8">
      <div className="space-y-2">
        <p className="text-gray-700 text-lg font-medium">
          Building your briefing on{" "}
          <span className="font-bold capitalize">{teamName}</span>
        </p>
        <p className="text-gray-400 text-sm">{phase}</p>
      </div>

      <div className="w-full max-w-xs">
        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
          <div
            className="h-full bg-gray-900 rounded-full transition-all duration-500 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="text-xs text-gray-400 mt-2 text-right">{progress}%</p>
      </div>
    </div>
  );
}

function ErrorState({ error }: { error: string }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center gap-4">
      <p className="text-gray-700">{error}</p>
      <Link href="/" className="text-sm underline text-gray-500">
        Try another team
      </Link>
    </div>
  );
}
