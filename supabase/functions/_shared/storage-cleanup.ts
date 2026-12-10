import type { SupabaseClient } from "@supabase/supabase-js";

const ROOM_BATCH_SIZE = 25;
const KEY_BATCH_SIZE = 200;

type StorageError = { message: string } | null;
type StorageItem = { name: string; id?: string | null };

export type CleanupStorage = {
  list: (
    prefix: string,
    options: {
      limit: number;
      offset: number;
      sortBy: { column: string; order: string };
    },
  ) => Promise<{ data: StorageItem[] | null; error: StorageError }>;
  remove: (paths: string[]) => Promise<{ error: StorageError }>;
};

/** Remove only objects beneath one queued room UUID, including nested folders. */
export async function removeRoomStoragePrefix(
  storage: CleanupStorage,
  roomId: string,
): Promise<number> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(roomId)) {
    throw new Error("Invalid queued room UUID");
  }
  let deleted = 0;
  let listings = 0;
  const walk = async (prefix: string, depth: number): Promise<void> => {
    if (depth > 32) throw new Error("Storage folder depth limit reached");
    let previousPage = "";
    while (true) {
      if (++listings > 200) throw new Error("Storage cleanup batch limit reached");
      const { data, error } = await storage.list(prefix, {
        limit: 1000,
        offset: 0,
        sortBy: { column: "name", order: "asc" },
      });
      if (error || !data) throw new Error("Storage listing failed");
      if (!data.length) return;
      const page = JSON.stringify(data.map(({ name, id }) => [name, id]));
      if (page === previousPage) throw new Error("Storage deletion did not advance");
      previousPage = page;
      const files: string[] = [];
      const folders: string[] = [];
      for (const item of data) {
        // Storage.list returns immediate children; reject escaped/broad paths.
        if (!item.name || item.name === "." || item.name === ".." || /[\\/]/.test(item.name)) {
          throw new Error("Invalid Storage child path");
        }
        const child = `${prefix}/${item.name}`;
        if (item.id == null) folders.push(child);
        else files.push(child);
      }
      if (files.length) {
        const { error: removeError } = await storage.remove(files);
        if (removeError) throw new Error("Storage deletion failed");
        deleted += files.length;
      }
      for (const folder of folders) await walk(folder, depth + 1);
      // Verify the prefix is empty before declaring success. Successful no-op
      // deletion must not clear a queue item or spin forever on a stale page.
    }
  };
  await walk(roomId, 0);
  return deleted;
}

type RoomQueueItem = { id: number; space_id: string };
type RoomCleanupResult = {
  spaceId: string;
  status: "success" | "deletion_failed" | "queue_clear_failed";
  deletedCount?: number;
};

export async function cleanupRoomQueue(
  storage: CleanupStorage,
  items: RoomQueueItem[],
  clear: (ids: number[]) => Promise<{ error: StorageError }>,
) {
  const processedIds: number[] = [];
  const results: RoomCleanupResult[] = [];
  let failedCount = 0;
  for (const item of items) {
    try {
      const deletedCount = await removeRoomStoragePrefix(storage, item.space_id);
      processedIds.push(item.id);
      results.push({ spaceId: item.space_id, status: "success", deletedCount });
    } catch {
      failedCount++;
      results.push({ spaceId: item.space_id, status: "deletion_failed" });
    }
  }
  if (processedIds.length) {
    try {
      const { error } = await clear(processedIds);
      if (error) throw new Error("Room queue clearing failed");
    } catch {
      failedCount += processedIds.length;
      for (const result of results) {
        if (result.status === "success") result.status = "queue_clear_failed";
      }
    }
  }
  return { results, failedCount };
}

/** Run the same cleanup from Supabase Cron and the website's fallback cron. */
export async function cleanupExpiredContent(admin: SupabaseClient) {
  const storage = admin.storage.from("files");
  let failedOperationCount = 0;
  async function attempt<T>(work: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await work();
    } catch {
      failedOperationCount++;
      return fallback;
    }
  }

  const expiredSpaceCount = await attempt(async () => {
    const { data, error } = await admin.rpc("cleanup_expired_spaces");
    if (error) throw error;
    return Number(data ?? 0);
  }, 0);
  const expiredEntryCount = await attempt(async () => {
    const { data, error } = await admin.rpc("cleanup_expired_entries");
    if (error) throw error;
    return Number(data ?? 0);
  }, 0);
  const queuedUploadCount = await attempt(async () => {
    const { data, error } = await admin.rpc("queue_expired_uploads");
    if (error) throw error;
    return Number(data ?? 0);
  }, 0);

  const roomCleanup = await attempt(async () => {
    const { data, error } = await admin.from("deleted_spaces_queue")
      .select("id, space_id")
      .order("id", { ascending: true })
      .limit(ROOM_BATCH_SIZE);
    if (error) throw error;
    return cleanupRoomQueue(storage, data ?? [], async (ids) =>
      await admin.from("deleted_spaces_queue").delete().in("id", ids)
    );
  }, { results: [], failedCount: 0 });
  if (roomCleanup.failedCount) failedOperationCount++;

  // These keys include independently expired assets, legacy paths and
  // abandoned uploads. Supabase Storage removes the bytes and its own metadata.
  let failedObjectCount = 0;
  const deletedKeyCount = await attempt(async () => {
    const { data, error } = await admin.from("deleted_storage_keys")
      .select("id, bucket_key")
      .order("id", { ascending: true })
      .limit(KEY_BATCH_SIZE);
    if (error) throw error;
    if (!data?.length) return 0;

    failedObjectCount = data.length;
    const { error: removeError } = await storage.remove([...new Set(data.map((item) => item.bucket_key))]);
    if (removeError) throw removeError;
    const { error: clearError } = await admin.from("deleted_storage_keys")
      .delete().in("id", data.map((item) => item.id));
    if (clearError) throw clearError;
    failedObjectCount = 0;
    return data.length;
  }, 0);

  return {
    expiredSpaceCount, expiredEntryCount, queuedUploadCount, deletedKeyCount,
    results: roomCleanup.results,
    failedRoomCount: roomCleanup.failedCount,
    failedObjectCount, failedOperationCount,
  };
}
