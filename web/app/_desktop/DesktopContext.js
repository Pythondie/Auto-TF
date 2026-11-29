"use client";

import { createContext, useContext } from "react";

export const DesktopContext = createContext(null);

const NOOP_DESKTOP = {
  windows: [],
  authed: false,
  setAuthed: () => {},
  openApp: () => {},
  openPalette: () => {},
  registerCommands: () => {},
};

/** API cua "he dieu hanh mini": mo ung dung, command palette, dang ky lenh, trang thai dang nhap. */
export function useDesktop() {
  return useContext(DesktopContext) || NOOP_DESKTOP;
}
