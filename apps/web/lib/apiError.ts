/** Prefer Nest `message`, fall back to custom `error` bodies. */
export const readApiError = (
  json: { error?: unknown; message?: unknown },
  fallback = "Request failed"
): string => {
  const message = Array.isArray(json.message)
    ? json.message.filter((m) => typeof m === "string").join(", ")
    : typeof json.message === "string"
      ? json.message
      : "";
  if (message) return message;

  if (typeof json.error === "string" && json.error.trim()) {
    return json.error;
  }

  return fallback;
};
