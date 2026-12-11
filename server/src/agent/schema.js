// A deliberately small argument validator for tool calls. Models send slightly wrong things (numbers as
// strings, extra fields, nulls); this normalises what is safe to normalise and rejects the rest with a message
// the model can act on. Unknown properties are dropped, never passed through.

const INTEGER_STRING = /^-?\d+$/;

function coerce(spec, value, name, errors) {
  if (value === null || value === undefined) return undefined;
  switch (spec.type) {
    case "string": {
      if (typeof value !== "string") { errors.push(`${name} must be text`); return undefined; }
      const text = value.trim();
      if (spec.maxLength && text.length > spec.maxLength) { errors.push(`${name} must be at most ${spec.maxLength} characters`); return undefined; }
      if (spec.enum && !spec.enum.some((v) => v.toLowerCase() === text.toLowerCase())) {
        errors.push(`${name} must be one of: ${spec.enum.join(", ")}`); return undefined;
      }
      return spec.enum ? spec.enum.find((v) => v.toLowerCase() === text.toLowerCase()) : text;
    }
    case "integer": {
      const n = typeof value === "string" && INTEGER_STRING.test(value.trim()) ? Number(value) : value;
      if (!Number.isInteger(n)) { errors.push(`${name} must be a whole number`); return undefined; }
      if (spec.minimum !== undefined && n < spec.minimum) { errors.push(`${name} must be at least ${spec.minimum}`); return undefined; }
      if (spec.maximum !== undefined && n > spec.maximum) { errors.push(`${name} must be at most ${spec.maximum}`); return undefined; }
      return n;
    }
    case "boolean": {
      if (typeof value === "boolean") return value;
      if (value === "true" || value === "false") return value === "true";
      errors.push(`${name} must be true or false`); return undefined;
    }
    case "array": {
      if (!Array.isArray(value)) { errors.push(`${name} must be a list`); return undefined; }
      if (spec.maxItems && value.length > spec.maxItems) { errors.push(`${name} must have at most ${spec.maxItems} items`); return undefined; }
      const items = value.map((v, i) => coerce(spec.items ?? { type: "string" }, v, `${name}[${i}]`, errors));
      return items.filter((v) => v !== undefined);
    }
    default:
      errors.push(`${name} has an unsupported type`); return undefined;
  }
}

/** @returns {{ ok: true, value: object } | { ok: false, errors: string[] }} */
export function validateArgs(schema, args) {
  const errors = [];
  const input = args && typeof args === "object" && !Array.isArray(args) ? args : {};
  const value = {};
  for (const [name, spec] of Object.entries(schema.properties ?? {})) {
    const coerced = coerce(spec, input[name], name, errors);
    if (coerced !== undefined) value[name] = coerced;
  }
  for (const name of schema.required ?? []) {
    if (value[name] === undefined && !errors.some((e) => e.startsWith(name))) errors.push(`${name} is required`);
  }
  return errors.length ? { ok: false, errors } : { ok: true, value };
}
