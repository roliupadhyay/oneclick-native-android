let initialized = false;

export async function ensureMsg91HeadlessReady(): Promise<boolean> {
  if (initialized) return true;
  initialized = true;
  return true;
}
