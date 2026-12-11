/** A data-layer failure the caller can explain to a person. code: "exists" | "not_found" | "invalid". */
export class StoreError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "StoreError";
    this.code = code;
  }
}
