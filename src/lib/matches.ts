import "server-only";
import { cacheLife } from "next/cache";

// A club's matches from football-data.org (free plan: Premier League, La Liga, Champions League and
// a few more; domestic cups are not included, and scores come in with a delay).
// The token stays on the server (FOOTBALL_DATA_TOKEN).

export type Match = {
  id: number;
  /** ISO time (UTC). */
  utcDate: string;
  /** SCHEDULED, TIMED, IN_PLAY, PAUSED, FINISHED, POSTPONED, SUSPENDED, CANCELLED, AWARDED. */
  status: string;
  competition: { name: string; code: string; emblem: string | null };
  home: Side;
  away: Side;
};
type Side = { id: number; name: string; crest: string | null; goals: number | null };

/** The week to show: Monday (yyyy-mm-dd, Sofia time) and the matches from Monday to Sunday. */
export type MatchWeek = { monday: string; matches: Match[] };

const TIME_ZONE = "Europe/Sofia";

/** yyyy-mm-dd of `date` in Sofia. */
export function sofiaDay(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/** Adds `days` to a yyyy-mm-dd date. */
export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week that is `offset` weeks from the current one (Sofia time). */
export function mondayOf(offset: number, now = new Date()): string {
  const today = sofiaDay(now);
  const weekday = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
  return addDays(today, -weekday + offset * 7);
}

/**
 * The club's matches in the week starting `monday`, by Sofia time.
 * Cached for everyone for a few minutes, so visitors never come near the API's limit (10 calls a minute).
 */
export async function getTeamWeek(footballDataId: number, monday: string): Promise<MatchWeek> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

  // A day extra on each side (dateTo is exclusive), then keep what falls in the week in Sofia.
  const sunday = addDays(monday, 6);
  const matches = (await fetchMatches(footballDataId, `dateFrom=${addDays(monday, -1)}&dateTo=${addDays(monday, 8)}`)).filter(
    (m) => {
      const day = sofiaDay(new Date(m.utcDate));
      return day >= monday && day <= sunday;
    },
  );
  return { monday, matches };
}

/** How long after kick-off a match still counts as the "next" one (it is being played). */
const MATCH_LENGTH_MS = 2.5 * 60 * 60 * 1000;

/** The club's nearest match that has not ended yet (within the next ~6 weeks), or null. */
export async function getNextMatch(footballDataId: number, now = new Date()): Promise<Match | null> {
  const upcoming = await getUpcoming(footballDataId, sofiaDay(now));
  return upcoming.find((m) => new Date(m.utcDate).getTime() + MATCH_LENGTH_MS > now.getTime()) ?? null;
}

/** Matches not yet played from the day before `fromDay` on. Cached per club and day. */
async function getUpcoming(footballDataId: number, fromDay: string): Promise<Match[]> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });
  return fetchMatches(
    footballDataId,
    `status=SCHEDULED,TIMED,IN_PLAY,PAUSED&dateFrom=${addDays(fromDay, -1)}&dateTo=${addDays(fromDay, 45)}`,
  );
}

/** Calls /v4/teams/{id}/matches with the given query; matches come back sorted by kick-off. */
async function fetchMatches(footballDataId: number, query: string): Promise<Match[]> {
  const token = process.env.FOOTBALL_DATA_TOKEN;
  if (!token) throw new Error("FOOTBALL_DATA_TOKEN is not set");
  const res = await fetch(`https://api.football-data.org/v4/teams/${footballDataId}/matches?${query}`, {
    headers: { "X-Auth-Token": token },
  });
  if (!res.ok) throw new Error(`football-data.org answered ${res.status}`);
  const body = (await res.json()) as { matches?: ApiMatch[] };
  return (body.matches ?? []).map(toMatch).sort((a, b) => a.utcDate.localeCompare(b.utcDate));
}

type ApiSide = { id: number; name: string; shortName?: string; crest?: string };
type ApiMatch = {
  id: number;
  utcDate: string;
  status: string;
  competition: { name: string; code: string; emblem?: string };
  homeTeam: ApiSide;
  awayTeam: ApiSide;
  score: { fullTime: { home: number | null; away: number | null } };
};

function toMatch(m: ApiMatch): Match {
  return {
    id: m.id,
    utcDate: m.utcDate,
    status: m.status,
    competition: { name: m.competition.name, code: m.competition.code, emblem: m.competition.emblem ?? null },
    home: side(m.homeTeam, m.score.fullTime.home),
    away: side(m.awayTeam, m.score.fullTime.away),
  };
}

function side(t: ApiSide, goals: number | null): Side {
  return { id: t.id, name: t.shortName || t.name, crest: t.crest ?? null, goals };
}
