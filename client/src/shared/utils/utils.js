export function getInitials(name) {
  if (!name) return '?'
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}


export function parseError(error) {
  const apiMessage = error?.response?.data?.message;
  if (apiMessage) return apiMessage;

  if (error?.code === "ECONNABORTED") {
    return "The request timed out. Please try again.";
  }

  const rawMessage = typeof error?.message === "string" ? error.message.trim() : "";
  if (rawMessage) {
    if (/^(failed to fetch|network error|load failed)$/i.test(rawMessage)) {
      return "Unable to reach the server. Please check your connection and try again.";
    }
    return rawMessage;
  }

  return "Something went wrong. Please try again.";
}

// utils/generateId.js
// client/src/utils/generateId.js
export function generateId() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}