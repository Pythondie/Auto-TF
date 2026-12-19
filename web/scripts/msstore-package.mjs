#!/usr/bin/env node
// Dong goi Microsoft Store (MSIX) TRUC TIEP voi dich vu cua PWABuilder tu may chu (GitHub Actions), khong qua trinh duyet.
// Ly do: trang pwabuilder.com goi dich vu tu trinh duyet -> dich vu dang khoi dong / loi CORS = "Failed to fetch" va bo cuoc ngay.
// Script nay doi va thu lai (moi RETRY_SEC giay, toi da WAIT_MIN phut) toi khi dich vu tra 200 + file zip.
// Body request giong het frontend PWABuilder (windows-publish.ts: createWindowsPackageOptionsFromForm).
// 0 phu thuoc (Node 22: fetch san co).
// Dung: APP=tarot PACKAGE_ID=12345Diejj134.TarotOi PUBLISHER_ID=CN=... PUBLISHER_NAME=Diejj134 OUT=msstore node web/scripts/msstore-package.mjs
//   Bo trong PACKAGE_ID / PUBLISHER_ID -> goi THU (test package, cai tren may de thu, khong nop len Store duoc).
import { mkdir, writeFile } from "node:fs/promises";

export const SERVICE = "https://pwabuilder-windows-docker.azurewebsites.net/msix/generatezip";
// Gia tri mac dinh PWABuilder dung cho goi thu (windows-publish.ts)
export const TEST_PUBLISHER = { displayName: "My Company Inc", commonName: "CN=3a54a224-05dd-42aa-85bd-3f3c1478fdca" };

export const APPS = {
  tarot: { url: "/tarot?ch=tarot", manifest: "/tarot.webmanifest", testId: "MyCompany.TarotOi" },
  diejj134: { url: "/?ch=store", manifest: "/store.webmanifest", testId: "MyCompany.Diejj134" },
};

// Package/Identity/Name trong Partner Center: chu, so, dau cham, gach ngang; 3-50 ky tu
const PACKAGE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9.-]{1,48}[A-Za-z0-9]$/;
// Package/Identity/Publisher: "CN=" + GUID / chuoi Partner Center cap
const PUBLISHER_ID_RE = /^CN=[A-Za-z0-9 .,=-]{3,200}$/;
// Windows: 3 hoac 4 so, so cuoi cua goi Store phai = 0 (Store tu dat) -> PWABuilder de "1.0.1" (3 so)
const VERSION_RE = /^\d{1,5}\.\d{1,5}\.\d{1,5}(\.0)?$/;

/** Icon tot nhat: uu tien purpose any, PNG, lon nhat (>= 512 neu co) - giong findBestAppIcon. */
export function bestIcon(icons = []) {
  const size = (i) => Math.max(0, ...String(i.sizes || "").split(/\s+/).map((s) => parseInt(s, 10) || 0));
  const any = icons.filter((i) => !i.purpose || String(i.purpose).split(/\s+/).includes("any"));
  const pool = any.length ? any : icons;
  return [...pool].sort((a, b) => size(b) - size(a))[0] || null;
}

/** Tao body request cho /msix/generatezip. Nem loi tieng Viet neu thong so sai. */
export function buildOptions({ site, app, manifest, packageId, publisherId, publisherName, version, classicVersion, displayName }) {
  const cfg = APPS[app];
  if (!cfg) throw new Error(`APP khong hop le: ${app} (${Object.keys(APPS).join(" | ")})`);
  const base = String(site || "").replace(/\/+$/, "");
  if (!/^https:\/\//.test(base)) throw new Error("SITE phai la https://");
  const test = !packageId && !publisherId;
  if (!test && !(packageId && publisherId && publisherName)) {
    throw new Error("Goi that can du 3 gia tri tu Partner Center: PACKAGE_ID, PUBLISHER_ID, PUBLISHER_NAME");
  }
  const pkg = test ? cfg.testId : packageId;
  if (!PACKAGE_ID_RE.test(pkg)) throw new Error(`PACKAGE_ID khong hop le: ${pkg}`);
  const publisher = test ? TEST_PUBLISHER : { displayName: publisherName, commonName: publisherId };
  if (!PUBLISHER_ID_RE.test(publisher.commonName)) throw new Error("PUBLISHER_ID phai co dang CN=...");
  const ver = version || "1.0.1";
  const classic = classicVersion || "1.0.0";
  if (!VERSION_RE.test(ver) || !VERSION_RE.test(classic)) throw new Error("VERSION dang 1.0.1 (so cuoi neu co 4 so phai la 0)");
  const url = base + cfg.url;
  const manifestUrl = base + cfg.manifest;
  // Ten app trong goi PHAI trung khop ten da dat cho (reserve) trong Partner Center, neu khong Partner Center tu choi goi
  const name = String(displayName || manifest.short_name || manifest.name || "").trim();
  if (!name || name.length >= 256) throw new Error("APP_NAME phai co 1-255 ky tu");
  const icon = bestIcon(manifest.icons);
  if (!icon) throw new Error("Manifest khong co icon");
  return {
    test,
    options: {
      name,
      packageId: pkg,
      url,
      version: ver,
      allowSigning: true,
      publisher,
      generateModernPackage: true,
      classicPackage: { generate: true, version: classic, url },
      edgeHtmlPackage: { generate: false },
      manifestUrl,
      manifest,
      images: { baseImage: new URL(icon.src, manifestUrl).toString(), backgroundColor: "transparent", padding: 0 },
      resourceLanguage: manifest.lang ? String(manifest.lang).toLowerCase() : "vi",
    },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const site = (process.env.SITE || "https://diejj.vercel.app").replace(/\/+$/, "");
  const app = process.env.APP || "tarot";
  const out = process.env.OUT || "msstore";
  const waitMin = Math.min(Math.max(Number(process.env.WAIT_MIN) || 30, 1), 300);
  const retrySec = Math.min(Math.max(Number(process.env.RETRY_SEC) || 60, 15), 600);
  const cfg = APPS[app];
  if (!cfg) throw new Error(`APP khong hop le: ${app}`);

  const mres = await fetch(site + cfg.manifest, { headers: { accept: "application/manifest+json" } });
  if (!mres.ok) throw new Error(`Khong tai duoc manifest ${site + cfg.manifest}: HTTP ${mres.status}`);
  const manifest = await mres.json();
  const { test, options } = buildOptions({
    site,
    app,
    manifest,
    packageId: (process.env.PACKAGE_ID || "").trim(),
    publisherId: (process.env.PUBLISHER_ID || "").trim(),
    publisherName: (process.env.PUBLISHER_NAME || "").trim(),
    version: (process.env.VERSION || "").trim(),
    classicVersion: (process.env.CLASSIC_VERSION || "").trim(),
    displayName: (process.env.APP_NAME || "").trim(),
  });
  console.log(`${test ? "GOI THU (khong nop Store duoc)" : "GOI THAT cho Partner Center"}: ${options.name} | ${options.packageId} | ${options.url}`);

  const deadline = Date.now() + waitMin * 60_000;
  for (let attempt = 1; ; attempt++) {
    let note;
    try {
      const res = await fetch(SERVICE, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "platform-identifier": "PWABuilder",
          "platform-identifier-version": "1.0.0",
          "correlation-id": crypto.randomUUID(),
        },
        body: JSON.stringify(options),
        signal: AbortSignal.timeout(180_000),
      });
      const type = res.headers.get("content-type") || "";
      const buf = Buffer.from(await res.arrayBuffer());
      // 200 + zip (chu ky "PK") moi la thanh cong; trang "dang khoi dong" tra 202/409 HTML
      if (res.status === 200 && buf.subarray(0, 2).toString("latin1") === "PK") {
        await mkdir(out, { recursive: true });
        const file = `${out}/${app}-${test ? "test" : "store"}-${options.version}.zip`;
        await writeFile(file, buf);
        console.log(`OK lan ${attempt}: ${file} (${(buf.length / 1048576).toFixed(1)} MB)`);
        return;
      }
      const warm = res.headers.get("x-appinit-warmingup") ? " [dich vu dang khoi dong]" : "";
      note = `HTTP ${res.status}${warm} ${type.split(";")[0]} ${buf.toString("utf8", 0, 300).replace(/\s+/g, " ")}`;
      // 4xx (tru 408/409/429) = thong so sai -> dung ngay, thu lai vo ich
      if (res.status >= 400 && res.status < 500 && ![408, 409, 429].includes(res.status)) {
        throw new Error(`Dich vu tu choi thong so: ${note}`);
      }
    } catch (err) {
      if (String(err?.message).startsWith("Dich vu tu choi")) throw err;
      note = `loi mang: ${err?.cause?.code || err?.name || ""} ${err?.message || err}`;
    }
    if (Date.now() + retrySec * 1000 > deadline) {
      throw new Error(`Het ${waitMin} phut, dich vu PWABuilder van chua san sang (lan cuoi: ${note}). Chay lai workflow sau.`);
    }
    console.log(`Lan ${attempt}: ${note} -> doi ${retrySec}s`);
    await sleep(retrySec * 1000);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(`::error::${err.message}`);
    process.exit(1);
  });
}
