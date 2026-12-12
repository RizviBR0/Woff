const MAX_FILE_BYTES = 50 * 1024 * 1024;
const MAX_BATCH_FILES = 20;

export function validateFiles(files: File[]) {
  if (!files.length) throw new Error("Choose at least one file");
  if (files.length > MAX_BATCH_FILES) {
    throw new Error(`Upload at most ${MAX_BATCH_FILES} files at once`);
  }
  const empty = files.find((file) => file.size <= 0);
  if (empty) throw new Error(`${empty.name} is empty`);
  const tooLarge = files.find((file) => file.size > MAX_FILE_BYTES);
  if (tooLarge) {
    throw new Error(`${tooLarge.name} exceeds the 50 MiB file limit`);
  }
}
