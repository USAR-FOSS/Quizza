import { useEffect, useRef, useState } from "react";

/**
 * For forms that arrive in the page's HTML. On a slow connection people type before React has
 * loaded: the text then shows on screen while the state behind it is still empty, and a press on the
 * button reloads the page. This hands early text to the fields' onChange, and `ready` holds the button back.
 */
export function useTypedForm() {
  const ref = useRef<HTMLFormElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    for (const el of ref.current?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>("input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea") ?? []) {
      const typed = el.value;
      if (typed === el.defaultValue) continue;
      // React ignores an event that leaves the value it last saw, so it has to see an empty field first.
      el.value = "";
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, typed);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only after the text above was taken
    setReady(true);
  }, []);
  return { ref, ready };
}
