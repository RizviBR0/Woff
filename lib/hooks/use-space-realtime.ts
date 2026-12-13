"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClientSupabaseClient, subscribeWithSession } from "@/lib/supabase-browser";
import type { Entry } from "@/components/entry-card";
import type { Space } from "@/lib/actions";
import { connectionRefresh } from "@/lib/connection-refresh";
import { measureOperation } from "@/lib/performance";
import { displayNameForDevice } from "@/lib/display-name";

const UNSEEN_READING_DWELL_MS = 4_000;

function matchesPending(pending: Entry, incoming: Entry) {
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
  const [newItemsCount, setNewItemsCount] = useState(0);
  const [firstUnseenEntryId, setFirstUnseenEntryId] = useState<string | null>(null);
  const [unseenMessageCount, setUnseenMessageCount] = useState(0);
  const [tabUnreadCount, setTabUnreadCount] = useState(0);

  const isNearBottomRef = useRef(true);
  const entriesRef = useRef<Entry[]>(entries);
  entriesRef.current = entries;
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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

  useEffect(() => {
    return () => {
      if (scrollTimerRef.current) {
        clearTimeout(scrollTimerRef.current);
      }
    };
  }, []);

  const scrollToBottom = useCallback(() => {
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: "smooth",
    });
    setNewItemsCount(0);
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
      knownEntryIdsRef.current.add(entry.id);
      setEntries((prev) => {
        if (prev.some((e) => e.id === entry.id)) return prev;
        return [...prev, entry];
      });
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = setTimeout(() => {
        scrollTimerRef.current = null;
        scrollToBottom();
      }, 100);
    },
    [scrollToBottom, setEntries],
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
      knownEntryIdsRef.current.delete(entryId);
      setEntries((prev) => prev.filter((entry) => entry.id !== entryId));
    },
    [setEntries],
  );

  const addEntryIfNotExists = useCallback(
    (newEntry: Entry) => {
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
            next[pendingIdx] = { ...newEntry, isLoading: false, isError: false };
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
            next[pendingIdx] = { ...newEntry, isLoading: false, isError: false };
            return dedupeEntries(next);
          }
        }

        return [...prev, newEntry];
      });

      return !matchedPending;
    },
    [currentDeviceId, setEntries],
  );

  // Track window scroll to see if user is near bottom
  useEffect(() => {
    const handleScroll = () => {
      const remaining =
        document.documentElement.scrollHeight -
        window.innerHeight -
        window.scrollY;
      isNearBottomRef.current = remaining < 180;
      if (isNearBottomRef.current) setNewItemsCount(0);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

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
    if (!firstUnseenEntryId) return;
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
      const visibleHeight =
        Math.min(rect.bottom, window.innerHeight) - Math.max(rect.top, 0);
      const isSeen = visibleHeight >= Math.min(rect.height * 0.5, 120);
      if (isSeen && !seenTimer) {
        seenTimer = window.setTimeout(() => {
          setFirstUnseenEntryId(null);
          setUnseenMessageCount(0);
        }, UNSEEN_READING_DWELL_MS);
      } else if (!isSeen && seenTimer) {
        window.clearTimeout(seenTimer);
        seenTimer = null;
      }
    };
    const frame = requestAnimationFrame(checkIfSeen);
    window.addEventListener("scroll", checkIfSeen, { passive: true });
    window.addEventListener("resize", checkIfSeen, { passive: true });
    window.addEventListener("focus", checkIfSeen);
    document.addEventListener("visibilitychange", checkIfSeen);
    return () => {
      cancelAnimationFrame(frame);
      if (seenTimer) window.clearTimeout(seenTimer);
      window.removeEventListener("scroll", checkIfSeen);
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
            setEntries([]);
            onAccessLostRef.current?.();
            return;
          }
          if (data.space?.id !== space.id) return;
          roomRef.current = data.space;
          onRoomUpdatedRef.current?.(data.space);
          const latest = new Map<string, Entry>((data.entries || []).map((entry: Entry) => [entry.id, entry]));
          changes.forEach((entry, id) => { if (entry) latest.set(id, entry); else latest.delete(id); });
          setEntries((current) => {
            const pending = current.filter(
              (entry) =>
                (entry.isLoading || entry.isError) &&
                ((entry.id.startsWith("temp-") && !latest.has(entry.id.slice(5))) ||
                  entry.id.startsWith("placeholder-")),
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
    const channel = supabase
      .channel(`space:${space.id}`, {
        config: { presence: { key: presenceKey } },
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState();
        setOnlineCount(Math.max(1, Object.keys(state).length));
      })
      .on("system", { event: "*" }, (payload) => {
        // A channel join can finish before a cold Postgres replication worker.
        // Recover writes made between the page snapshot and actual readiness.
        if (payload.extension === "postgres_changes" && payload.status === "ok") readiness.replicationReady();
      })
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "spaces", filter: `id=eq.${space.id}`,
      }, (payload) => {
        const next = payload.new as Partial<Space>;
        const current = roomRef.current;
        // Ordinary activity on an unlimited room doesn't need a full snapshot.
        if (["slug", "expires_at", "expiry_mode", "code_enabled", "pairing_expires_at", "access_version", "delivery_mode", "name", "welcome_text", "creator_device_id"]
          .some(key => next[key as keyof Space] !== current[key as keyof Space])) reconcileEntries();
      })
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "entries",
          filter: `space_id=eq.${space.id}`,
        },
        (payload) => {
          const newEntry = payload.new as Entry;
          if (reconciling) changes.set(newEntry.id, newEntry);
          const added = addEntryIfNotExists(newEntry);
          if (!added) return;
          const isIncoming = newEntry.created_by_device_id !== currentDeviceId;
          if (isIncoming) {
            onIncomingMessageRef.current?.();
            setFirstUnseenEntryId((current) => current || newEntry.id);
            setUnseenMessageCount((count) => count + 1);
            if (document.hidden || !document.hasFocus()) {
              setTabUnreadCount((count) => count + 1);
            }
          }
          if (isNearBottomRef.current) {
            requestAnimationFrame(scrollToBottom);
          } else {
            setNewItemsCount((count) => count + 1);
          }
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "entries",
          filter: `space_id=eq.${space.id}`,
        },
        (payload) => {
          const updatedEntry = payload.new as Entry;
          if (reconciling) changes.set(updatedEntry.id, updatedEntry);
          setEntries((prev) =>
            prev.map((entry) =>
              entry.id === updatedEntry.id ? updatedEntry : entry,
            ),
          );
        },
      )
      .on(
        "postgres_changes",
        {
          event: "DELETE",
          schema: "public",
          table: "entries",
          filter: `space_id=eq.${space.id}`,
        },
        (payload) => {
          const oldEntry = payload.old as { id: string };
          if (oldEntry && oldEntry.id) {
            if (reconciling) changes.set(oldEntry.id, null);
            knownEntryIdsRef.current.delete(oldEntry.id);
            setEntries((prev) =>
              prev.filter((entry) => entry.id !== oldEntry.id),
            );
          }
        },
      );
    const stopJoining = subscribeWithSession(channel, (status) => {
      if (status === "SUBSCRIBED") {
        setConnectionStatus("connected");
        void channel.track({ online_at: new Date().toISOString() });
        // Reconcile the initial join and reconnects, replaying concurrent
        // events so a snapshot cannot overwrite newer changes.
        readiness.subscribed();
      } else if (status === "CLOSED" || status === "CHANNEL_ERROR") {
        readiness.reset();
        setConnectionStatus("disconnected");
      } else {
        readiness.reset();
        setConnectionStatus("connecting");
      }
    });

    return () => {
      disposed = true;
      stopJoining();
      readiness.reset();
      void supabase.removeChannel(channel);
    };
  }, [
    space.id,
    currentDeviceId,
    addEntryIfNotExists,
    scrollToBottom,
    setEntries,
  ]);

  return {
    entries,
    setEntries,
    handleNewEntry,
    handleReplaceEntry,
    handleUpdateEntry,
    handleRemoveEntry,
    connectionStatus,
    onlineCount,
    newItemsCount,
    setNewItemsCount,
    firstUnseenEntryId,
    unseenMessageCount,
    tabUnreadCount,
    scrollToBottom,
  };
}
