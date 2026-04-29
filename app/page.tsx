"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function Home() {
  const [team, setTeam] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!team.trim()) return;
    setLoading(true);
    router.push(`/briefing/${encodeURIComponent(team.trim().toLowerCase())}`);
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6">
      <div className="w-full max-w-xl text-center">
        <h1 className="text-5xl font-bold tracking-tight mb-3">Wing It</h1>
        <p className="text-gray-500 text-lg mb-12">
          Who are you watching? Get the story before kick-off.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
            placeholder="Enter a team name…"
            autoFocus
            className="flex-1 border border-gray-200 rounded-xl px-5 py-4 text-lg focus:outline-none focus:ring-2 focus:ring-gray-900 transition"
          />
          <button
            type="submit"
            disabled={loading || !team.trim()}
            className="bg-gray-900 text-white rounded-xl px-7 py-4 text-lg font-medium hover:bg-gray-700 disabled:opacity-40 transition"
          >
            {loading ? "Loading…" : "Brief me"}
          </button>
        </form>

        <p className="text-gray-400 text-sm mt-6">
          Premier League · La Liga · Bundesliga · Serie A · Ligue 1 · Champions League
        </p>
      </div>
    </main>
  );
}
