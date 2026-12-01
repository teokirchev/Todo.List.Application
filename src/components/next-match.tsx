import Link from "next/link";
import { CalendarDays, ChevronRight } from "lucide-react";
import { FootballIcon } from "@/components/club-emblem";
import { addDays, getNextMatch, sofiaDay, type Match } from "@/lib/matches";
import { getTeam, type TeamId } from "@/lib/teams";

const TIME_ZONE = "Europe/Sofia";
const TIME = new Intl.DateTimeFormat("bg-BG", { timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" });
const DAY = new Intl.DateTimeFormat("bg-BG", { timeZone: TIME_ZONE, weekday: "long", day: "numeric", month: "long" });

/**
 * The club's nearest match, as a strip above the todo lists, with a link to the matches page.
 * Shows nothing if there is no match in the coming weeks or the data cannot be loaded.
 * Must be rendered per request (it compares with the current time).
 */
export async function NextMatch({ team }: { team: TeamId }) {
  const { footballDataId } = getTeam(team);
  let match: Match | null = null;
  try {
    match = await getNextMatch(footballDataId);
  } catch (error) {
    console.error("Could not load the next match", error);
    return null;
  }
  if (!match) return null;

  return (
    <section
      aria-label="Следващ мач"
      className="mb-6 flex w-full max-w-5xl flex-col gap-3 rounded-3xl border-4 border-white bg-white px-4 py-3 shadow-xl shadow-black/15 sm:flex-row sm:items-center sm:gap-5 sm:px-5 dark:border-zinc-800 dark:bg-zinc-950"
    >
      <p className="font-display text-xs tracking-[0.25em] text-club-primary whitespace-nowrap uppercase dark:text-club-accent">
        Следващ мач
      </p>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <Side side={match.home} ours={match.home.id === footballDataId} />
        <span className="shrink-0 font-display text-sm text-zinc-400">срещу</span>
        <Side side={match.away} ours={match.away.id === footballDataId} />
      </div>
      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <div className="text-sm sm:text-right">
          <p className="font-semibold capitalize">{when(match)}</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{match.competition.name}</p>
        </div>
        <Link
          href="/matches"
          className="flex shrink-0 items-center gap-1 rounded-xl bg-club-primary px-3 py-2 text-sm font-medium text-white shadow-md shadow-club-primary/30 transition hover:bg-club-primary-dark"
        >
          <CalendarDays className="size-4" aria-hidden />
          Мачове
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </div>
    </section>
  );
}

function Side({ side, ours }: { side: Match["home"]; ours: boolean }) {
  return (
    <span className={`flex min-w-0 items-center gap-2 ${ours ? "font-semibold" : "text-zinc-700 dark:text-zinc-300"}`}>
      {side.crest ? (
        // eslint-disable-next-line @next/next/no-img-element -- small external crest, no need for image optimisation
        <img src={side.crest} alt="" className="size-7 shrink-0 object-contain" />
      ) : (
        <FootballIcon className="size-7 shrink-0" />
      )}
      <span className="truncate">{side.name}</span>
    </span>
  );
}

/** "днес · 22:15", "утре · 18:30", "събота, 6 декември · 18:30", or "тече" once it has started. */
function when(match: Match): string {
  const start = new Date(match.utcDate);
  const now = new Date();
  if (start <= now) return "тече в момента";
  const today = sofiaDay(now);
  const day = sofiaDay(start);
  const label = day === today ? "днес" : day === addDays(today, 1) ? "утре" : DAY.format(start);
  return `${label} · ${TIME.format(start)}`;
}
