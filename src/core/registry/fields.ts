import { asRecord, asString } from "../data/data";
import type {
  Choice,
  ChoiceSpec,
  Comparison,
  ComparisonOperator,
  DynamicChoiceSource,
  FieldKind,
  FieldSpec,
  StaticChoice,
  VisibleWhen,
} from "../model/schema";

export type {
  Choice,
  ChoiceSpec,
  Comparison,
  ComparisonOperator,
  DynamicChoiceSource,
  FieldKind,
  FieldSpec,
  StaticChoice,
  VisibleWhen,
};

/** Initial data for a list of fields; nested groups become nested objects. */
export function defaultsFor(fields: readonly FieldSpec[]): Record<string, unknown> {
  const data: Record<string, unknown> = {};
  for (const field of fields) {
    // Several specs may share one key and differ only in visibility (e.g. a cost subtype);
    // they describe the same stored value, so the first default wins.
    if (field.key in data) continue;
    data[field.key] = defaultOf(field);
  }
  return data;
}

function defaultOf(field: FieldSpec): unknown {
  switch (field.kind) {
    case "group":
      return defaultsFor(field.fields);
    case "embeddedResult":
      return null;
    case "multiselect":
    case "tags":
      return [...field.default];
    case "comparisons":
      return field.default.map((comparison) => ({ ...comparison }));
    default:
      return field.default;
  }
}

/** Whether a field is shown, given the data object it lives in. */
export function isFieldVisible(field: FieldSpec, data: Readonly<Record<string, unknown>>): boolean {
  const rule = field.visibleWhen;
  return !rule || rule.in.includes(data[rule.key]);
}

/** Visit every field, descending into groups depth-first. */
export function walkFields(fields: readonly FieldSpec[], visit: (field: FieldSpec) => void): void {
  for (const field of fields) {
    visit(field);
    if (field.kind === "group") walkFields(field.fields, visit);
  }
}

/** Collect every non-empty formula across fields, nested groups, and optional embedded results. */
export function collectFormulaFields(
  fields: readonly FieldSpec[],
  data: Readonly<Record<string, unknown>>,
  embeddedFields?: (type: string) => readonly FieldSpec[] | undefined,
): string[] {
  const formulas: string[] = [];
  const visit = (specs: readonly FieldSpec[], values: Readonly<Record<string, unknown>>) => {
    for (const spec of specs) {
      if (spec.kind === "formula") {
        const value = asString(values[spec.key]).trim();
        if (value) formulas.push(value);
      } else if (spec.kind === "group") {
        visit(spec.fields, asRecord(values[spec.key]));
      } else if (spec.kind === "embeddedResult" && embeddedFields) {
        const embedded = asRecord(values[spec.key]);
        const nested = embeddedFields(asString(embedded.type));
        if (nested) visit(nested, asRecord(embedded.data));
      }
    }
  };
  visit(fields, data);
  return formulas;
}

/** Transform every non-empty formula across fields and nested groups, returning updated data. */
export function mapFormulaFields(
  fields: readonly FieldSpec[],
  data: Readonly<Record<string, unknown>>,
  transform: (formula: string) => string,
): Record<string, unknown> {
  const next: Record<string, unknown> = { ...data };
  for (const spec of fields) {
    if (spec.kind === "formula") {
      const value = asString(data[spec.key]).trim();
      if (value) next[spec.key] = transform(value);
    } else if (spec.kind === "group" && spec.key in data) {
      next[spec.key] = mapFormulaFields(spec.fields, asRecord(data[spec.key]), transform);
    }
  }
  return next;
}
