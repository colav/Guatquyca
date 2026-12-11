"use client";

/* Hooks */
import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/* lib */
import { joinValues, splitValues } from "@/lib/catalog/values";

/**
 * The URL of the viewer and the one of the API are the same but for the host (D-068): every parameter has the name and
 * the format that quyca expects. The links of the site (the pages) and the old addresses write the list filters as
 * one value with commas and the columns as `cols`; here they are rewritten as quyca reads them: one parameter per
 * value and `fields`. The address bar changes without a new request: the server reads both forms.
 *
 * @param {string[]} listKeys - Filters that take several values (lists and selectors).
 * @returns {null}
 */
export default function CanonicalUrl({ listKeys }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const current = searchParams.toString();

  useEffect(() => {
    const out = new URLSearchParams();
    for (const [key, value] of searchParams.entries()) {
      if (key === "cols") out.append("fields", value);
      else if (listKeys.includes(key)) {
        // A single value that has a comma stays escaped (`\,`): the viewer reads a lone value as a list.
        const values = splitValues(value);
        if (values.length === 1 && values[0].includes(",")) out.append(key, joinValues(values));
        else for (const item of values) out.append(key, item);
      } else out.append(key, value);
    }
    const canonical = out.toString();
    if (canonical !== current) window.history.replaceState(window.history.state, "", `${pathname}?${canonical}`);
  }, [current, pathname, listKeys]);

  return null;
}
