"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createClientSupabaseClient, subscribeWithSession } from "@/lib/supabase-browser";
import type { Entry } from "@/components/entry-card";
import type { Space } from "@/lib/actions";
import { connectionRefresh } from "@/lib/connection-refresh";
import { measureOperation } from "@/lib/performance";
import { displayNameForDevice } from "@/lib/display-name";
import { createTransferTracker, incomingTransfers, isTransferId, transferKey, type Transfer } from "@/lib/room-transfers";

const UNSEEN_READING_DWELL_MS = 4_000;

function matchesPending(pending: Entry, incoming: Entry) {
  if (pending.id.startsWith("placeholder-")) {
    const key = transferKey(incoming);
    return key !== undefined && key === transferKey(pending);
  }
  if (!pending.id.startsWith("temp-") || pending.kind !== incoming.kind) return false;
  if (process.env.NEXT_PUBLIC_WOFF_FAST_RPC === "true") {
    return pending.id === "temp-" + incoming.id;
  }
  return pending.isLoading && pending.text === incoming.text;
}

function dedupeEntries(items: Entry[]): Entry[] {
  const map = new Map<string, Entry>();
  for (const item of items) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else {
      map.set(item.id, {
        ...existing,
        ...item,
        isLoading: item.isLoading ?? existing.isLoading,
        uploadProgress: item.uploadProgress ?? existing.uploadProgress,
      });
    }
  }
  return Array.from(map.values());
}

interface UseSpaceRealtimeProps {
  space: Space;
  initialEntries: Entry[];
  currentDeviceId?: string | null;
  onIncomingMessage?: () => void;
  onAccessLost?: () => void;
  onRoomUpdated?: (room: Space) => void;
}

export function useSpaceRealtime({
  space,
  initialEntries,
  currentDeviceId,
  onIncomingMessage,
  onRoomUpdated,
  onAccessLost,
}: UseSpaceRealtimeProps) {
  const [entries, setEntriesState] = useState<Entry[]>(() =>
    dedupeEntries(initialEntries),
  );
  const [connectionStatus, setConnectionStatus] = useState<
    "connecting" | "connected" | "disconnected"
  >("connecting");
  const [onlineCount, setOnlineCount] = useState(1);
  const [transfers] = useState(createTransferTracker);
  const [incoming, setIncoming] = useState<Entry[]>([]);
  const deleted = useRef(new Set<string>());
  const removedTransfers = useRef(new Set<string>());
  const timeline = useMemo(() => {
    if (!incoming.length) return entries;
    const delivered = new Set(entries.map(transferKey));
    const pending = incoming.filter(item => {
      const key = transferKey(item);
      return key && !delivered.has(key) && !removedTransfers.current.has(key);
    });
    return [...entries, ...pending];
  }, [entries, incoming]);
  useEffect(() => () => transfers.dispose(), [transfers]);
  const [readingHistory, setReadingHistory] = useState(false);
  const [belowViewport, setBelowViewport] = useState<string[]>([]);
  const [unseen, setUnseen] = useState<string[]>([]);
  const firstUnseenEntryId = unseen[0] ?? null;
  const [tabUnreadCount, setTabUnreadCount] = useState(0);

  const isNearBottomRef = useRef(true);
  const entriesRef = useRef<Entry[]>(entries);
  entriesRef.current = entries;
  const historyRef = useRef<HTMLDivElement>(null);
  const [knownIds] = useState(() => new Set(entries.map(e => e.id)));
  const knownEntryIdsRef = useRef(knownIds);
  const onIncomingMessageRef = useRef(onIncomingMessage);
  const onAccessLostRef = useRef(onAccessLost);
  onAccessLostRef.current = onAccessLost;
  const onRoomUpdatedRef = useRef(onRoomUpdated);
  const roomRef = useRef(space);
  useEffect(() => {
    onIncomingMessageRef.current = onIncomingMessage;
    onRoomUpdatedRef.current = onRoomUpdated;
    roomRef.current = space;
  });

  useLayoutEffect(() => {
    const history = historyRef.current;
    const content = history?.firstElementChild;
    if (!history || !content) return;

    // CSS starts the viewport at the end even before hydration. Switch to
    // normal top-based scrolling so appends preserve a reader's position.
    history.dataset.ready = "";
    history.scrollTop = history.scrollHeight;
    const onScroll = () => {
      const atEnd = history.scrollHeight - history.clientHeight - history.scrollTop <= 4;
      if (atEnd === isNearBottomRef.current) return;
      isNearBottomRef.current = atEnd;
      setReadingHistory(!atEnd);
      if (atEnd) setBelowViewport([]);
    };
    onScroll();
    history.addEventListener("scroll", onScroll, { passive: true });
    // Follow resizes from uploads, decoded images and the growing composer
    // only while the reader is already following the latest message.
    const observer = new ResizeObserver(() => {
      if (isNearBottomRef.current) history.scrollTop = history.scrollHeight;
      else onScroll();
    });
    observer.observe(content);
    observer.observe(history);
    return () => {
      observer.disconnect();
      history.removeEventListener("scroll", onScroll);
    };
  }, [space.id]);

  const scrollToBottom = useCallback(() => {
    const history = historyRef.current;
    if (!history) return;
    history.scrollTo({
      top: history.scrollHeight,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }, []);

  const setEntries = useCallback((action: React.SetStateAction<Entry[]>) => {
    setEntriesState((prev) => {
      const next = typeof action === "function" ? action(prev) : action;
      if (next === prev) return prev;
      const deduped = dedupeEntries(next);
      entriesRef.current = deduped;
      for (const entry of deduped) {
        knownEntryIdsRef.current.add(entry.id);
      }
      return deduped;
    });
  }, []);

  const handleNewEntry = useCallback(
    (entry: Entry) => {
      if (deleted.current.has(entry.id)) return;
      knownEntryIdsRef.current.add(entry.id);
      setEntries((prev) => {
        if (prev.some((e) => e.id === entry.id)) return prev;
        return [...prev, entry];
      });
    },
    [setEntries],
  );

  const handleUpdateEntry = useCallback(
    (entryId: string, updates: Partial<Entry>) => {
      if (updates.id) {
        knownEntryIdsRef.current.add(updates.id);
      }
      setEntries((prev) =>
        prev.map((entry) =>
          entry.id === entryId ? { ...entry, ...updates } : entry,
        ),
      );
    },
    [setEntries],
  );

  const handleReplaceEntry = useCallback(
    (placeholderId: string, realEntry: Entry) => {
      if (deleted.current.has(realEntry.id)) {
        setEntries(prev => prev.filter(entry => entry.id !== placeholderId));
        return;
      }
      knownEntryIdsRef.current.add(realEntry.id);
      knownEntryIdsRef.current.delete(placeholderId);

      setEntries((prev) => {
        const existingRealIdx = prev.findIndex((e) => e.id === realEntry.id);
        const existingPlaceholderIdx = prev.findIndex(
          (e) => e.id === placeholderId,
        );

        if (existingPlaceholderIdx !== -1 && existingRealIdx !== -1) {
          return prev
            .filter((e) => e.id !== placeholderId)
            .map((e) =>
              e.id === realEntry.id
                ? { ...e, ...realEntry, isLoading: false, isError: false }
                : e,
            );
        }

        if (existingPlaceholderIdx !== -1) {
          const next = [...prev];
          next[existingPlaceholderIdx] = {
            ...realEntry,
            renderKey: placeholderId,
            isLoading: false,
            isError: false,
          };
          return dedupeEntries(next);
        }

        if (existingRealIdx !== -1) {
          const next = [...prev];
          next[existingRealIdx] = {
            ...next[existingRealIdx],
            ...realEntry,
            isLoading: false,
            isError: false,
          };
          return next;
        }

        return [...prev, realEntry];
      });
    },
    [setEntries],
  );

  const handleRemoveEntry = useCallback(
    (entryId: string) => {
      if (!entryId.startsWith("placeholder-") && !entryId.startsWith("temp-")) {
        deleted.current.add(entryId);
        // A quick deletion can beat the sender's final Presence update.
        const removed = entriesRef.current.find(entry => entry.id === entryId);
        const key = removed && transferKey(removed);
        if (key) removedTransfers.current.add(key);
      }
      knownEntryIdsRef.current.delete(entryId);
      setEntries(prev => prev.some(e => e.id === entryId) ? prev.filter(e => e.id !== entryId) : prev);
      setUnseen(current => current.filter(id => id !== entryId));
      setBelowViewport(current => current.filter(id => id !== entryId));
    },
    [setEntries],
  );

  const addEntryIfNotExists = useCallback(
    (newEntry: Entry) => {
      if (deleted.current.has(newEntry.id)) return false;
      if (knownEntryIdsRef.current.has(newEntry.id)) {
        setEntries((prev) => {
          const idx = prev.findIndex((e) => e.id === newEntry.id);
          if (idx !== -1 && prev[idx].isLoading) {
            const next = [...prev];
            next[idx] = { ...prev[idx], ...newEntry, isLoading: false };
            return next;
          }
          return prev;
        });
        return false;
      }

      const currentEntries = entriesRef.current;
      if (currentEntries.some((e) => e.id === newEntry.id)) {
        knownEntryIdsRef.current.add(newEntry.id);
        return false;
      }

      const matchedPending =
        currentDeviceId && newEntry.created_by_device_id === currentDeviceId
          ? currentEntries.find(
              (e) => matchesPending(e, newEntry),
            )
          : undefined;

      knownEntryIdsRef.current.add(newEntry.id);
      if (matchedPending) {
        knownEntryIdsRef.current.delete(matchedPending.id);
      }

      setEntries((prev) => {
        if (prev.some((e) => e.id === newEntry.id)) {
          return prev;
        }

        if (matchedPending) {
          const pendingIdx = prev.findIndex((e) => e.id === matchedPending.id);
          if (pendingIdx !== -1) {
            const next = [...prev];
            next[pendingIdx] = { ...newEntry, renderKey: matchedPending.id, isLoading: false, isError: false };
            return dedupeEntries(next);
          }
        }

        if (
          currentDeviceId &&
          newEntry.created_by_device_id === currentDeviceId
        ) {
          const pendingIdx = prev.findIndex(
            (e) => matchesPending(e, newEntry),
          );
          if (pendingIdx !== -1) {
            const pendingEntry = prev[pendingIdx];
            knownEntryIdsRef.current.delete(pendingEntry.id);
            const next = [...prev];
            next[pendingIdx] = { ...newEntry, renderKey: pendingEntry.id, isLoading: false, isError: false };
            return dedupeEntries(next);
          }
        }

        return [...prev, newEntry];
      });

      return !matchedPending;
    },
    [currentDeviceId, setEntries],
  );

  // Clear unread tab count on focus
  useEffect(() => {
    const clearTabCounter = () => {
      if (document.visibilityState === "visible" && document.hasFocus()) {
        setTabUnreadCount(0);
      }
    };
    window.addEventListener("focus", clearTabCounter);
    document.addEventListener("visibilitychange", clearTabCounter);
    return () => {
      window.removeEventListener("focus", clearTabCounter);
      document.removeEventListener("visibilitychange", clearTabCounter);
    };
  }, []);

  // Dwell timer to mark unseen message as read
  useEffect(() => {
    const history = historyRef.current;
    if (!firstUnseenEntryId || !history) return;
    let seenTimer: number | null = null;
    const checkIfSeen = () => {
      if (document.visibilityState !== "visible" || !document.hasFocus()) {
        if (seenTimer) window.clearTimeout(seenTimer);
        seenTimer = null;
        return;
      }
      const target = document.getElementById(`entry-${firstUnseenEntryId}`);
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const bounds = history.getBoundingClientRect();
      const visibleHeight =
        Math.min(rect.bottom, bounds.bottom) - Math.max(rect.top, bounds.top);
      const isSeen = visibleHeight >= Math.min(rect.height * 0.5, 120);
      if (isSeen && !seenTimer) {
        seenTimer = window.setTimeout(() => {
          setUnseen([]);
        }, UNSEEN_READING_DWELL_MS);
      } else if (!isSeen && seenTimer) {
        window.clearTimeout(seenTimer);
        seenTimer = null;
      }
    };
    const frame = requestAnimationFrame(checkIfSeen);
    history.addEventListener("scroll", checkIfSeen, { passive: true });
    window.addEventListener("resize", checkIfSeen, { passive: true });
    window.addEventListener("focus", checkIfSeen);
    document.addEventListener("visibilitychange", checkIfSeen);
    return () => {
      cancelAnimationFrame(frame);
      if (seenTimer) window.clearTimeout(seenTimer);
      history.removeEventListener("scroll", checkIfSeen);
      window.removeEventListener("resize", checkIfSeen);
      window.removeEventListener("focus", checkIfSeen);
      document.removeEventListener("visibilitychange", checkIfSeen);
    };
  }, [firstUnseenEntryId]);

  // Real-time channel subscription
  useEffect(() => {
    const supabase = createClientSupabaseClient();
    const presenceKey = currentDeviceId || crypto.randomUUID();
    let disposed = false;
    let reconciling = false;
    let reconcileAgain = false;
    let recoveryTimer: ReturnType<typeof setInterval> | undefined;
    const changes = new Map<string, Entry | null>();
    const reconcileEntries = () => {
      if (disposed) return;
      if (reconciling) { reconcileAgain = true; return; }
      reconciling = true;
      changes.clear();
      void measureOperation("room-sync", async () => {
        if (process.env.NEXT_PUBLIC_WOFF_FAST_RPC === "true") {
          return await supabase.rpc("member_snapshot", { p_space_id: space.id });
        }
        const { data: room, error } = await supabase.from("spaces").select("slug").eq("id", space.id).maybeSingle();
        if (disposed || error || !room?.slug) return { data: null, error };
        return await supabase.rpc("open_space", { p_slug: room.slug, p_display_name: displayNameForDevice(presenceKey) });
      }).then(({ data, error }) => {
          if (disposed || error) return;
          if (!data) {
            clearInterval(recoveryTimer);
            setIncoming([]);
            setEntries([]);
            onAccessLostRef.current?.();
            return;
          }
          if (data.space?.id !== space.id) return;
          roomRef.current = data.space;
          onRoomUpdatedRef.current?.(data.space);
          const latest = new Map<string, Entry>((data.entries || []).map((entry: Entry) => [entry.id, entry]));
          changes.forEach((entry, id) => { if (entry) latest.set(id, entry); else latest.delete(id); });
          deleted.current.forEach(id => latest.delete(id));
          setEntries((current) => {
            // Keep the same React key across a focus refresh or reconnect.
            for (const {id, renderKey} of current) {
              const entry = renderKey && latest.get(id);
              if (entry) latest.set(id, { ...entry, renderKey });
            }
            const uploads = new Set([...latest.values()].map(transferKey));
            const pending = current.filter(
              (entry) =>
                (entry.isLoading || entry.isError) &&
                ((entry.id.startsWith("temp-") && !latest.has(entry.id.slice(5))) ||
                  (entry.id.startsWith("placeholder-") && !uploads.has(transferKey(entry)))),
            );
            const next = [...latest.values(), ...pending].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
            knownEntryIdsRef.current = new Set(next.map((entry) => entry.id));
            return next;
          });
        }).catch(() => { /* Retain visible data until a later successful reconciliation. */ })
        .finally(() => {
          reconciling = false;
          changes.clear();
          if (reconcileAgain) { reconcileAgain = false; reconcileEntries(); }
        });
    };

    const readiness = connectionRefresh(reconcileEntries);
    const fallbackReads = new Map<string, ReturnType<typeof setTimeout>>();
    const receive = (entry: Entry) => {
      if (disposed || entry.space_id !== space.id || deleted.current.has(entry.id)) return;
      clearTimeout(fallbackReads.get(entry.id));
      fallbackReads.delete(entry.id);
      if (reconciling) changes.set(entry.id, entry);
      if (!addEntryIfNotExists(entry) || entry.created_by_device_id === currentDeviceId) return;
      onIncomingMessageRef.current?.();
      setUnseen(current => [...current, entry.id]);
      if (document.hidden || !document.hasFocus()) setTabUnreadCount(count => count + 1);
      if (!isNearBottomRef.current) setBelowViewport(current => [...current, entry.id]);
    };

    const channel = supabase
      .channel(`woff-room:${space.id}:${space.access_version ?? 1}`, {
        config: { private: true, presence: { key: presenceKey } },
      })
      .on("presence", { event: "sync" }, () => {
        if (disposed) return;
        const state = channel.presenceState<{ transfers?: unknown }>();
        setOnlineCount(Math.max(1, Object.keys(state).length));
        const next = incomingTransfers(state, presenceKey, space.id);
        setIncoming(current => current.length === next.length && current.every((e,i) => e.id === next[i].id) ? current : next);
      })
      .on("broadcast", { event: "entry_deleted" }, ({ payload }) => {
        if (disposed || !isTransferId(payload?.id)) return;
        const id = payload.id;
        clearTimeout(fallbackReads.get(id));
        fallbackReads.delete(id);
        if (reconciling) changes.set(id, null);
        handleRemoveEntry(id);
      })
      .on("broadcast", { event: "entry_inserted" }, ({ payload }) => {
        // Postgres Changes normally delivers the row first. A private ID signal
        // covers cold replication workers and large events without broadcasting data.
        const id = payload?.id;
        if (disposed || !isTransferId(id) || knownEntryIdsRef.current.has(id)
          || deleted.current.has(id) || fallbackReads.has(id)) return;
        fallbackReads.set(id, setTimeout(async () => {
          fallbackReads.delete(id);
          if (disposed || knownEntryIdsRef.current.has(id) || deleted.current.has(id)) return;
          const { data, error } = await supabase.from("entries").select("*")
            .eq("space_id", space.id).eq("id", id).maybeSingle();
          if (error) reconcileEntries();
          else if (data) receive(data as Entry);
        }, 240));
      })
      .on("system", { event: "*" }, (payload) => {
        if (payload.extension === "postgres_changes" && payload.status === "ok") readiness.replicationReady();
      })
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "spaces", filter: `id=eq.${space.id}`,
      }, (payload) => {
        const next = payload.new as Partial<Space>;
        const current = roomRef.current;
        if (["slug", "expires_at", "expiry_mode", "code_enabled", "pairing_expires_at", "access_version", "delivery_mode", "name", "welcome_text", "creator_device_id"]
          .some(key => next[key as keyof Space] !== current[key as keyof Space])) reconcileEntries();
      })
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "entries", filter: `space_id=eq.${space.id}`,
      }, payload => receive(payload.new as Entry))
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "entries", filter: `space_id=eq.${space.id}`,
      }, (payload) => {
        const updated = payload.new as Entry;
        if (disposed || deleted.current.has(updated.id)) return;
        if (reconciling) changes.set(updated.id, updated);
        setEntries(prev => prev.map(entry => entry.id === updated.id ? { ...entry, ...updated } : entry));
      });

    const onlineAt = new Date().toISOString();
    let retryTrack: ReturnType<typeof setTimeout> | undefined;
    let generation = 0;
    const track = (active: Transfer[]) => {
      clearTimeout(retryTrack);
      const version = ++generation;
      void channel.track({ online_at: onlineAt, transfers: active }).catch(() => "error").then(status => {
        if (status !== "ok" && !disposed && generation === version) {
          retryTrack = setTimeout(() => track(active), 2000);
        }
      });
    };
    const resume = () => {
      if (document.visibilityState === "visible" && navigator.onLine && !reconciling) reconcileEntries();
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("online", resume);
    const stopJoining = subscribeWithSession(channel, (status) => {
      if (disposed) return;
      if (status === "SUBSCRIBED") {
        clearInterval(recoveryTimer);
        recoveryTimer = undefined;
        setConnectionStatus("connected");
        transfers.connect(track);
        // Reconcile the initial join and reconnects, replaying concurrent
        // events so a snapshot cannot overwrite newer changes.
        readiness.subscribed();
      } else {
        ++generation;
        clearTimeout(retryTrack);
        transfers.connect(undefined);
        setIncoming([]);
        readiness.reset();
        setConnectionStatus("disconnected");
        // Keep a visible room usable while the socket is reconnecting.
        recoveryTimer ??= setInterval(resume, 5000);
      }
    });

    return () => {
      disposed = true;
      clearInterval(recoveryTimer);
      transfers.connect(undefined);
      clearTimeout(retryTrack);
      fallbackReads.forEach(clearTimeout);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("online", resume);
      stopJoining();
      readiness.reset();
      void supabase.removeChannel(channel);
    };
  }, [
    space.id,
    space.access_version,
    currentDeviceId,
    transfers,
    handleRemoveEntry,
    addEntryIfNotExists,
    setEntries,
  ]);

  return {
    entries,
    timeline,
    startTransfer: transfers.start,
    setEntries,
    handleNewEntry,
    handleReplaceEntry,
    handleUpdateEntry,
    handleRemoveEntry,
    connectionStatus,
    onlineCount,
    newItemsCount: belowViewport.length,
    historyRef,
    readingHistory,
    receiving: readingHistory && timeline.some(item => item.incoming),
    firstUnseenEntryId,
    unseenMessageCount: unseen.length,
    tabUnreadCount,
    scrollToBottom,
  };
}
