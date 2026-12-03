"use client";

/* Hooks */
import { memo } from "react";

/* Components */
import { FilterSelect, useStableChange } from "@/app/observatories/components/FilterSelect";
import FilterRows from "@/app/observatories/components/FilterRows";
import Field from "@/app/observatories/components/Field";
import StickyFilters from "@/app/observatories/components/StickyFilters";

/* lib */
import { FILTER_KINDS } from "@/lib/observatories/agendas/view";

/* Texts */
import { FILTERS_HELP, FILTER_LABELS, PROVISIONAL, RESET_LABEL, fill } from "./agendaTexts";

const searchFilter = (input, option) => (option?.label ?? "").toLowerCase().includes(input.toLowerCase());

/**
 * Filters of the board «Agendas y capacidades»: unit and research centre (they combine). There is no filter of period (D-304).
 *
 * @param {Object} options - Options of each filter, by kind.
 * @param {Object} filters - Current (draft) filters.
 * @param {Function} onSelect - Receives the kind and the value chosen ("" clears it).
 * @param {Function} onReset
 * @param {Object} rules - Rules of the data, for the help text.
 * @param {boolean} mock - Adds the limit of the test data to the help.
 */
function FiltersBar({ options, filters, onSelect, onReset, rules, mock }) {
  const stable = useStableChange();
  const active = FILTER_KINDS.filter((k) => filters[k]).map((k) => `${FILTER_LABELS[k]}: ${filters[k]}`);
  const help = (
    <span data-testid="options-note">
      {fill(FILTERS_HELP, { rules })}
      {mock ? <span style={{ display: "block", marginTop: 6 }}>{PROVISIONAL.mockFilters}</span> : null}
    </span>
  );
  return (
    <StickyFilters active={active} onReset={onReset} resetLabel={RESET_LABEL} help={help}>
      <FilterRows
        rows={[
          {
            columns: "1fr 1fr",
            cells: FILTER_KINDS.map((kind) => (
              <Field key={kind} label={FILTER_LABELS[kind]}>
                <FilterSelect
                  data-testid={`filter-${kind}`}
                  aria-label={FILTER_LABELS[kind]}
                  placeholder={kind === "center" ? "Todos" : "Todas"}
                  options={options[kind]}
                  filterOption={searchFilter}
                  value={filters[kind] || undefined}
                  onChange={stable(kind, (v) => onSelect(kind, v))}
                />
              </Field>
            )),
          },
        ]}
      />
    </StickyFilters>
  );
}

export default memo(FiltersBar);
