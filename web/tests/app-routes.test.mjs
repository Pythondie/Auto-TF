// P0-3: duong dan dep <-> ung dung / tab tren Sanh.
import { test } from "node:test";
import assert from "node:assert/strict";
import { APP_ROUTES, appFromLocation, landingApp, routeByPath, routeFor } from "../lib/app-routes.js";
import { appMeta } from "../lib/app-meta.js";

test("routeFor: duong dan dep cho 8 tuyen trong checklist", () => {
  assert.equal(routeFor("tienich", "vang"), "/gia-vang");
  assert.equal(routeFor("tienich", "tygia"), "/ty-gia");
  assert.equal(routeFor("huyenhoc", "ngaytot"), "/ngay-tot");
  assert.equal(routeFor("huyenhoc", "quesang"), "/que-sang");
  assert.equal(routeFor("huyenhoc", "nhatky"), "/?app=huyenhoc&tab=nhatky");
  assert.equal(routeFor("huyenhoc", "tarot"), "/tarot");
  assert.equal(routeFor("aiwrite"), "/ai-viet");
  assert.equal(routeFor("notes"), "/ghi-chu");
  assert.equal(routeFor("cinema"), "/rap-phim");
});

test("routeFor: tab / app chua co duong dan rieng -> dinh dang cu /?app=", () => {
  assert.equal(routeFor("huyenhoc", "tuvi"), "/?app=huyenhoc&tab=tuvi");
  assert.equal(routeFor("huyenhoc"), "/?app=huyenhoc");
  assert.equal(routeFor("tienich", "donvi"), "/?app=tienich&tab=donvi");
  assert.equal(routeFor("aiwrite", "dich"), "/ai-viet?tab=dich");
  assert.equal(routeFor("calculator"), "/?app=calculator");
  // dau vao la / doc hai -> khong chen vao URL
  assert.equal(routeFor("calculator", "<x>"), "/?app=calculator");
  assert.equal(routeFor("../x"), "/");
  assert.equal(routeFor(undefined), "/");
});

test("appFromLocation: doc nguoc, ?app= uu tien hon duong dan", () => {
  assert.deepEqual(appFromLocation("/gia-vang", ""), { app: "tienich", tab: "vang" });
  assert.deepEqual(appFromLocation("/ai-viet", "?tab=dich"), { app: "aiwrite", tab: "dich" });
  assert.deepEqual(appFromLocation("/ghi-chu", ""), { app: "notes" });
  assert.deepEqual(appFromLocation("/", "?app=huyenhoc&tab=ngaytot"), { app: "huyenhoc", tab: "ngaytot" });
  assert.deepEqual(appFromLocation("/gia-vang", new URLSearchParams("app=calculator")), { app: "calculator" });
  assert.equal(appFromLocation("/", ""), null);
  assert.equal(appFromLocation("/gioi-thieu", ""), null);
  assert.deepEqual(appFromLocation("/", "?app=calculator&tab=%3Cx%3E"), { app: "calculator" });
});

test("moi tuyen: khu hoi (routeFor . appFromLocation) va co tieu de / mo ta rieng", () => {
  for (const r of APP_ROUTES) {
    const t = appFromLocation(r.path, "");
    assert.equal(routeFor(t.app, t.tab), r.path, r.path);
    assert.equal(routeByPath(r.path), r);
    const m = appMeta({ app: r.app, tab: r.tab });
    assert.ok(m?.name && m?.desc, `meta ${r.path}`);
  }
});

test("landingApp: chi ?app= mo cua so luc tai; trang tuyen SEO tu hien noi dung (Task 57)", () => {
  for (const r of APP_ROUTES) assert.equal(landingApp(r.path, ""), null, r.path);
  assert.equal(landingApp("/ai-viet", "?tab=dich"), null);
  assert.equal(landingApp("/", ""), null);
  assert.deepEqual(landingApp("/", "?app=huyenhoc&tab=ngaytot"), { app: "huyenhoc", tab: "ngaytot" });
  assert.deepEqual(landingApp("/gia-vang", new URLSearchParams("app=tienich")), { app: "tienich" });
  assert.equal(landingApp("/", "?app=%3Cx%3E"), null);
});
