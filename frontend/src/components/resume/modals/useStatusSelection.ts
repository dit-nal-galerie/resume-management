import { useEffect, useRef, useState } from 'react';

/** Snapshot the status when the dialog opens, never when the parent refreshes. */
export function useStatusSelection(isOpen: boolean, resumeId: number, currentStateId: number) {
  const [baseline, setBaseline] = useState(currentStateId);
  const [selectedState, setSelectedState] = useState(currentStateId);
  const previous = useRef({ isOpen, resumeId });

  useEffect(() => {
    if (isOpen && (!previous.current.isOpen || previous.current.resumeId !== resumeId)) {
      setBaseline(currentStateId);
      setSelectedState(currentStateId);
    }
    previous.current = { isOpen, resumeId };
  }, [isOpen, resumeId, currentStateId]);

  return { baseline, selectedState, setSelectedState };
}
