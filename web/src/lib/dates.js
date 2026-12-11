const fmt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" });

/** Accepts a Firestore Timestamp, a Date or nothing (a just-written server timestamp is briefly null). */
export const toMillis = (value) =>
  value?.toMillis ? value.toMillis() : value instanceof Date ? value.getTime() : 0;

export const formatDate = (value) => (toMillis(value) ? fmt.format(toMillis(value)) : "just now");
