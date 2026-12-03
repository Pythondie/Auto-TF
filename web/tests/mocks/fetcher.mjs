// safeFetch gia: tra ma trang thai theo bang globalThis.__urls ({ url: status | "timeout" }); khong co -> loi mang.
export async function safeFetch(url) {
  const v = globalThis.__urls?.[url];
  globalThis.__fetched = [...(globalThis.__fetched || []), url];
  if (v === undefined) throw Object.assign(new Error("Không kết nối được"), { status: 502 });
  if (v === "timeout") throw Object.assign(new Error("Hết thời gian chờ trang phản hồi"), { status: 504 });
  if (typeof v === "object") return { status: 200, text: v.text, contentType: "text/xml" };
  return { status: v, text: "", contentType: "text/plain" };
}
export const BROWSER_UA = Object.freeze({ desktop: "test-desktop-ua", mobile: "test-mobile-ua" });
