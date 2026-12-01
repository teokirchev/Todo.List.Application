import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft, ChevronLeft, ChevronRight } from "lucide-react";
import { ClubCrest, FootballIcon } from "@/components/club-emblem";
import { ShowLoader } from "@/components/show-loader";
import { TeamSync } from "@/components/team-sync";
import { TeamText } from "@/components/team-text";
import { getCurrentUser } from "@/lib/auth";
import { addDays, getTeamWeek, mondayOf, type Match } from "@/lib/matches";
import { getTeam } from "@/lib/teams";
import { getUserTeam } from "@/lib/todo-repo";

export const metadata: Metadata = {
  title: "Мачове · Задачи",
};

const TIME_ZONE = "Europe/Sofia";
const DAY = new Intl.DateTimeFormat("bg-BG", { timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long" });
const TIME = new Intl.DateTimeFormat("bg-BG", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" });
const SHORT = new Intl.DateTimeFormat("bg-BG", { timeZone: "UTC", day: "numeric", month: "long" });
/** How far back or ahead the week arrows go. */
const MAX_WEEKS = 26;

export default function MatchesPage({ searchParams }: PageProps<"/matches">) {
  return (
    <main className="flex flex-1 flex-col items-center px-4 pt-18 pb-10 sm:py-16">
      <div className="w-full max-w-2xl overflow-hidden rounded-3xl border-4 border-white bg-white shadow-2xl shadow-black/25 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="relative flex flex-col items-center gap-2 overflow-hidden bg-linear-to-br from-club-primary to-club-primary-dark px-6 pt-8 pb-6 text-center text-white">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(135deg,rgb(255_255_255/0.06)_0_14px,transparent_14px_28px)]"
          />
          <ClubCrest className="relative h-24 drop-shadow-[0_8px_16px_rgb(0_0_0/0.35)]" />
          <h1 className="relative font-display text-4xl font-bold tracking-wide uppercase">Мачове</h1>
          <p className="relative font-display text-sm tracking-[0.3em] text-white/80 uppercase">
            <TeamText field="name" /> · <TeamText field="stadium" />
          </p>
        </div>

        <Suspense
          fallback={
            <div className="h-72 animate-pulse bg-zinc-50 dark:bg-zinc-900">
              <ShowLoader />
            </div>
          }
        >
          <MatchesBody searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}

async function MatchesBody({ searchParams }: { searchParams: PageProps<"/matches">["searchParams"] }) {
  // Reads the session and today's date, so it runs per request.
  await connection();
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const teamId = await getUserTeam(user.id);
  if (!teamId) redirect("/profile?welcome=1");
  const team = getTeam(teamId);

  const { w } = await searchParams;
  const parsed = Number.parseInt(typeof w === "string" ? w : "0", 10);
  const offset = Number.isFinite(parsed) ? Math.max(-MAX_WEEKS, Math.min(MAX_WEEKS, parsed)) : 0;
  const monday = mondayOf(offset);

  let matches: Match[] | null = null;
  try {
    matches = (await getTeamWeek(team.footballDataId, monday)).matches;
  } catch (error) {
    console.error("Could not load matches", error);
  }

  return (
    <div className="flex flex-col gap-5 px-4 py-5 sm:px-6">
      <TeamSync team={teamId} />
      <WeekNav monday={monday} offset={offset} />

      {matches === null ? (
        <Empty text="Мачовете не могат да се заредят в момента. Опитай пак след малко." />
      ) : matches.length === 0 ? (
        <Empty text="Няма мачове тази седмица." />
      ) : (
        <ol className="flex flex-col gap-4">
          {groupByDay(matches).map(([day, dayMatches]) => (
            <li key={day}>
              <h2 className="mb-2 font-display text-sm tracking-[0.2em] text-club-primary uppercase dark:text-club-accent">
                {DAY.format(new Date(dayMatches[0].utcDate))}
              </h2>
              <ul className="flex flex-col gap-2">
                {dayMatches.map((m) => (
                  <MatchRow key={m.id} match={m} ourId={team.footballDataId} />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}

      <p className="text-center text-xs text-zinc-400 dark:text-zinc-500">
        Висша лига, Ла Лига и Шампионска лига. Резултатите излизат с малко закъснение. Данни: football-data.org
      </p>

      <Link
        href="/"
        className="flex items-center justify-center gap-1.5 border-t border-zinc-100 pt-4 text-sm font-medium text-club-primary hover:underline dark:border-zinc-800 dark:text-club-accent"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Към задачите
      </Link>
    </div>
  );
}

function WeekNav({ monday, offset }: { monday: string; offset: number }) {
  const sunday = addDays(monday, 6);
  const label = `${SHORT.format(new Date(`${monday}T12:00:00Z`))} – ${SHORT.format(new Date(`${sunday}T12:00:00Z`))}`;
  const arrow =
    "flex size-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-700 transition hover:bg-club-primary hover:text-white dark:bg-zinc-900 dark:text-zinc-200";
  return (
    <div className="flex items-center justify-between gap-3">
      {offset > -MAX_WEEKS ? (
        <Link href={`/matches?w=${offset - 1}`} aria-label="Предишната седмица" className={arrow}>
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
      ) : (
        <span className="size-10" />
      )}
      <div className="text-center">
        <p className="font-display text-lg font-semibold tracking-wide">{label}</p>
        {offset === 0 ? (
          <p className="text-xs tracking-widest text-zinc-500 uppercase">Тази седмица</p>
        ) : (
          <Link href="/matches" className="text-xs tracking-widest text-club-primary uppercase hover:underline dark:text-club-accent">
            Към тази седмица
          </Link>
        )}
      </div>
      {offset < MAX_WEEKS ? (
        <Link href={`/matches?w=${offset + 1}`} aria-label="Следващата седмица" className={arrow}>
          <ChevronRight className="size-5" aria-hidden />
        </Link>
      ) : (
        <span className="size-10" />
      )}
    </div>
  );
}

function MatchRow({ match, ourId }: { match: Match; ourId: number }) {
  const finished = match.status === "FINISHED" || match.status === "AWARDED";
  const result = finished ? outcome(match, ourId) : null;
  return (
    <li className="flex items-center gap-3 rounded-2xl border border-zinc-200 bg-white p-3 shadow-xs dark:border-zinc-800 dark:bg-zinc-950">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <TeamLine side={match.home} ours={match.home.id === ourId} />
        <TeamLine side={match.away} ours={match.away.id === ourId} />
        <p className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          {match.competition.emblem && (
            // eslint-disable-next-line @next/next/no-img-element -- small external crest, no need for image optimisation
            <img src={match.competition.emblem} alt="" className="size-4 object-contain dark:rounded-sm dark:bg-white dark:p-px" />
          )}
          {match.competition.name}
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 text-right">
        {finished ? (
          <>
            <span className="font-display text-2xl font-bold tabular-nums">
              {match.home.goals}:{match.away.goals}
            </span>
            {result && <ResultBadge result={result} />}
          </>
        ) : (
          <>
            <span className="font-display text-xl font-semibold tabular-nums">{TIME.format(new Date(match.utcDate))}</span>
            <span className="text-xs text-zinc-500 dark:text-zinc-400">{statusLabel(match.status)}</span>
          </>
        )}
      </div>
    </li>
  );
}

function TeamLine({ side, ours }: { side: Match["home"]; ours: boolean }) {
  return (
    <p className={`flex min-w-0 items-center gap-2 ${ours ? "font-semibold" : "text-zinc-700 dark:text-zinc-300"}`}>
      {side.crest ? (
        // eslint-disable-next-line @next/next/no-img-element -- small external crest, no need for image optimisation
        <img src={side.crest} alt="" className="size-6 shrink-0 object-contain" />
      ) : (
        <FootballIcon className="size-6 shrink-0" />
      )}
      <span className="truncate">{side.name}</span>
    </p>
  );
}

type Result = "win" | "draw" | "loss";

function outcome(match: Match, ourId: number): Result | null {
  const { home, away } = match;
  if (home.goals === null || away.goals === null) return null;
  const ours = home.id === ourId ? home.goals : away.goals;
  const theirs = home.id === ourId ? away.goals : home.goals;
  return ours > theirs ? "win" : ours < theirs ? "loss" : "draw";
}

const RESULT_LOOK: Record<Result, { label: string; className: string }> = {
  win: { label: "Победа", className: "bg-emerald-600 text-white" },
  draw: { label: "Равен", className: "bg-zinc-400 text-white dark:bg-zinc-600" },
  loss: { label: "Загуба", className: "bg-red-600 text-white" },
};

function ResultBadge({ result }: { result: Result }) {
  const look = RESULT_LOOK[result];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${look.className}`}>{look.label}</span>;
}

function statusLabel(status: string): string {
  switch (status) {
    case "IN_PLAY":
    case "PAUSED":
      return "Тече";
    case "POSTPONED":
      return "Отложен";
    case "SUSPENDED":
      return "Прекъснат";
    case "CANCELLED":
      return "Отменен";
    default:
      return "Предстои";
  }
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-10 text-center text-zinc-500 dark:text-zinc-400">
      <FootballIcon className="size-12 opacity-40" />
      <p>{text}</p>
    </div>
  );
}

/** Matches grouped by their day in Sofia, in order. */
function groupByDay(matches: Match[]): [string, Match[]][] {
  const days = new Map<string, Match[]>();
  for (const m of matches) {
    const key = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(new Date(m.utcDate));
    days.set(key, [...(days.get(key) ?? []), m]);
  }
  return [...days.entries()];
}
