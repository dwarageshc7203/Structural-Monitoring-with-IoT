"use client";

import { createContext, type RefObject, useContext } from "react";

/**
 * DOM container for drei <Html> overlays. Giving <Html> a stable portal target stops it from
 * re-creating its React root when the canvas connects its event layer (which logs a React warning).
 */
export const HtmlPortalContext = createContext<RefObject<HTMLElement> | undefined>(undefined);

export function useHtmlPortal() {
  return useContext(HtmlPortalContext);
}
