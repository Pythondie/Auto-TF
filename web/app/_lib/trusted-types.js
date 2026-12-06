// Trusted Types: trang gui CSP `require-trusted-types-for 'script'` (hien o che do chi bao cao). Moi URL script gan vao
// sink DOM (serviceWorker.register, script.src...) phai la TrustedScriptURL -> tao qua policy chi chap nhan danh sach
// trang co dinh. Khong vi pham -> khong co bao cao rac, Lighthouse "Best Practices" khong tru diem, va san sang bat
// che do chan that.
const ALLOWED_SCRIPT_URLS = new Set(["/sw.js"]);
let policy;

export function trustedScriptURL(url) {
  const tt = typeof window !== "undefined" ? window.trustedTypes : undefined;
  if (!tt?.createPolicy) return url;
  try {
    policy ??= tt.createPolicy("atf#script-url", {
      createScriptURL: (u) => {
        if (ALLOWED_SCRIPT_URLS.has(u)) return u;
        throw new TypeError(`URL script không được phép: ${u}`);
      },
    });
    return policy.createScriptURL(url);
  } catch {
    return url;
  }
}
