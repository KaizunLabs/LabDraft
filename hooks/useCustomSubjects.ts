"use client";

import { useCallback, useEffect, useState } from "react";
import type { PracticalLabType } from "@/lib/lab-types";
import { addLocalSubject, loadLocalSubjects } from "@/lib/subjects/local-store";
import type { SubjectOption } from "@/lib/subjects/search";

/**
 * The user's own subjects for one generator, and the means to add one.
 *
 * Reads on mount rather than during render because localStorage does not
 * exist on the server — starting from `[]` and filling in after hydration is
 * what keeps the server and client markup identical. The picker treats an
 * empty custom list as the normal case anyway (most users have none), so
 * there is nothing to suppress while it loads.
 *
 * Today this is browser-local only. Signed-in persistence to public.subjects
 * layers on top of the same interface, so the picker does not need to know
 * which store answered.
 */
export function useCustomSubjects(labType: PracticalLabType): {
  customSubjects: SubjectOption[];
  addSubject: (name: string) => void;
} {
  const [customSubjects, setCustomSubjects] = useState<SubjectOption[]>([]);

  useEffect(() => {
    setCustomSubjects(loadLocalSubjects(labType));
  }, [labType]);

  const addSubject = useCallback(
    (name: string) => {
      setCustomSubjects(addLocalSubject(labType, name));
    },
    [labType]
  );

  return { customSubjects, addSubject };
}
