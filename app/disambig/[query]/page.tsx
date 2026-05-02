"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { DisambigEvent, DisambigResult } from "@/lib/types";
import Link from "next/link";

export default function DisambigPage() {
  const { query } = useParams<{ query: string }>();
  const decoded = decodeURIComponent(query);
  const router = useRouter();

  const [result, setResult] = useState<DisambigResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/disambig?q=${encodeURIComponent(decoded)}`)
      .then((r) => r.json())
      .then((data: DisambigResult & { error?: string }) => {
        if (data.error) {
          setError(data.error);
          return;
        }
        if (data.skip) {
          const sportParam = data.sport !== "football" ? `?sport=${data.sport}` : "";
          router.replace(`/briefing/${encodeURIComponent(data.team.toLowerCase())}${sportParam}`);
        } else {
          setResult(data);
        }
      })
      .catch(() => setError("Search failed. Please try again."));
  }, [decoded, router]);

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 px-6 text-center">
        <p className="text-gray-700">{error}</p>
        <Link href="/" className="text-sm underline text-gray-500">
          Try again
        </Link>
      </div>
    );
  }

  if (!result) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-6 px-6 text-center">
        <div className="space-y-2">
          <p className="text-gray-700 text-lg font-medium">
            Finding matches for{" "}
            <span className="font-bold capitalize">{decoded}</span>…
          </p>
          <p className="text-gray-400 text-sm">Searching upcoming fixtures</p>
        </div>
        <div className="w-full max-w-xs">
          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <div className="h-full bg-gray-900 rounded-full animate-pulse w-2/3" />
          </div>
        </div>
      </div>
    );
  }

  if (!result.skip) {
    return (
      <main className="min-h-screen px-6 py-16">
        <div className="max-w-xl mx-auto space-y-8">
          <div className="space-y-2">
            <Link href="/" className="text-sm font-bold tracking-tight">
              Wing It
            </Link>
            <h1 className="text-2xl font-bold">Which match?</h1>
            <p className="text-gray-500 text-sm">
              We found {result.events.length} upcoming{" "}
              <span className="font-medium capitalize">{decoded}</span> fixtures.
              Pick the one you want to read about.
            </p>
          </div>

          <div className="space-y-3">
            {result.events.map((ev, i) => (
              <EventCard key={i} event={ev} />
            ))}
          </div>
        </div>
      </main>
    );
  }

  return null;
}

function EventCard({ event }: { event: DisambigEvent }) {
  const sportParam = event.sport !== "football" ? `?sport=${event.sport}` : "";
  const href = `/briefing/${encodeURIComponent(event.teamA.toLowerCase())}${sportParam}`;

  const sportBadgeClass =
    event.sport === "volleyball"
      ? "bg-orange-100 text-orange-700"
      : event.sport === "f1"
      ? "bg-red-100 text-red-700"
      : "bg-blue-100 text-blue-700";

  const meta = [event.competition, event.date, event.time, event.venue]
    .filter(Boolean)
    .join(" · ");

  return (
    <a
      href={href}
      className="block rounded-2xl border border-gray-100 p-5 hover:border-gray-300 hover:shadow-sm transition space-y-2"
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="font-semibold text-base">
          {event.teamA} vs {event.teamB}
        </p>
        <span
          className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${sportBadgeClass}`}
        >
          {event.sport}
        </span>
      </div>
      {meta && <p className="text-xs text-gray-400">{meta}</p>}
    </a>
  );
}
