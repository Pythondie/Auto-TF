"use client";

import { useEffect } from "react";
import { bootPlan } from "../_lib/plan";

/** Ap theme VIP (neu co) ngay khi tai trang tu ban sao goi trong localStorage. Khong render gi. */
export default function ThemeBoot() {
  useEffect(() => {
    bootPlan();
  }, []);
  return null;
}
