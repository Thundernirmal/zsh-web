import { useEffect, useState } from 'react';

/** Follows `text` after the user stops, so a live region does not speak for each key. */
export function useDelayedText(text: string, delay = 800) {
  const [settled, setSettled] = useState(text);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(text), delay);
    return () => clearTimeout(timer);
  }, [delay, text]);
  return settled;
}
