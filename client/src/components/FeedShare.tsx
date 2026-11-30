// Share something to the Spotters feed: always to the local feed, and to friends when "Share workouts" is on.
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { useUI } from "@/App";
import { toFeedPost } from "@/lib/feedPosts";
import type { FeedPost } from "@/lib/types";
import { Share2 } from "lucide-react";
import { sessionSummary } from "@/lib/derived";
import { topSetFor } from "./SetEditor";
import { EX } from "@/lib/exercises";

/**
 * Social's one main action: share your most recent finished workout.
 * `sharedIds` are session ids already on the feed you're looking at (local or live).
 * Tapping it is an explicit share, so it posts to friends in live mode even with auto-share off.
 */
export function useShareLastWorkout(sharedIds: Set<string>) {
  const { state, set, profile } = useStore();
  const auth = useAuth();
  const ui = useUI();
  const last = [...state.sessions].filter((s) => s.end).sort((a, b) => (b.end ?? 0) - (a.end ?? 0))[0];
  // Live: only the server feed counts (finished workouts always land in the local feed, shared or not).
  const shared = !!last && (sharedIds.has(last.id) || (!auth.live && state.feed.some((p) => p.sessionId === last.id)));
  const share = async () => {
    if (!last || shared) return;
    const sum = sessionSummary(state, last);
    const post = toFeedPost({
      ts: last.end!, sessionName: last.dayName, sessionId: last.id, durationMin: sum.dur,
      topSets: last.exercises.filter((l) => l.sets.length).slice(0, 3).map((l) => topSetFor(l, profile.units)),
      prs: sum.prs.map((p) => EX[p.exId].name),
    });
    set((s) => (s.feed.some((p) => p.sessionId === post.sessionId) ? s : { ...s, feed: [post, ...s.feed] }));
    if (auth.live && !auth.viewing) {
      const { likes: _l, comments: _c, author: _a, id: _i, ts: _t, ...body } = post;
      try { await api("POST", "/api/posts", { kind: "session", body }); } catch { ui.toast("Saved, but couldn't post to Spotters"); return; }
    }
    ui.toast(`${last.dayName} shared`);
  };
  return { last, shared, share };
}

/** The filled main button at the top of the feed. Hidden when there's no workout yet; quiet once shared. */
export function ShareLastWorkoutButton({ sharedIds, onShared }: { sharedIds: Set<string>; onShared?: () => void }) {
  const { last, shared, share } = useShareLastWorkout(sharedIds);
  if (!last) return null;
  return shared
    ? <p className="text-sm muted text-center" data-testid="text-last-workout-shared">Your last workout ({last.dayName}) is on the feed.</p>
    : <button className="btn btn-primary btn-lg btn-block" onClick={async () => { await share(); onShared?.(); }} data-testid="button-share-last-workout"><Share2 size={18} /> Share {last.dayName}</button>;
}

export function useFeedShare() {
  const { set } = useStore();
  const auth = useAuth();
  const ui = useUI();
  return (draft: Omit<FeedPost, "id" | "author" | "likes" | "comments">) => {
    const post = toFeedPost(draft);
    set((s) => (s.feed.some((p) => p.sessionId && p.sessionId === post.sessionId) ? s : { ...s, feed: [post, ...s.feed] }));
    if (auth.live && !auth.viewing && auth.me?.shareFeed) {
      const { likes: _l, comments: _c, author: _a, id: _i, ts: _t, ...body } = post;
      api("POST", "/api/posts", { kind: "session", body }).catch(() => ui.toast("Saved, but couldn't post to Spotters"));
    }
  };
}
