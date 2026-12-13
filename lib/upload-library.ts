let pending: Promise<typeof import("tus-js-client")> | undefined;
export const loadUploadLibrary = () => pending ??= import("tus-js-client").catch(error => {
  pending = undefined;
  throw error;
});
export const warmUploadLibrary = () => { void loadUploadLibrary().catch(() => undefined); };
