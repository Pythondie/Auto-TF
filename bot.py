# ================= HÀM CÀO ĐIỂM TƯƠNG THÍCH GIAO DIỆN MỚI (2026) =================
def get_current_points(page):
    print("💰 Đang lấy số điểm hiện tại (Giao diện mới)...")
    try:
        if "rewards.bing.com" not in page.url:
            page.goto("https://rewards.bing.com/", wait_until="networkidle", timeout=60000)
            time.sleep(4)

        # Tầng 1: Lấy trực tiếp qua API JSON của trang hiện tại (Chính xác nhất)
        try:
            points_json = page.evaluate("""async () => {
                try {
                    const res = await fetch('https://rewards.bing.com/api/getuserinfo?type=1&X-Requested-With=XMLHttpRequest');
                    const data = await res.json();
                    if (data && data.dashboard && data.dashboard.userStatus) {
                        return data.dashboard.userStatus.availablePoints || data.dashboard.userStatus.balance;
                    }
                } catch (e) {}
                return null;
            }""")
            if points_json is not None and points_json != "":
                print(f"✅ Điểm (API JSON): {points_json}")
                return str(points_json)
        except: pass

        # Tầng 2: Thẻ Points Card trên Dashboard (Giao diện Next.js mới)
        try:
            card_locator = page.locator('a[href*="redeem"] p.text-title1.font-semibold').first
            if card_locator.is_visible(timeout=3000):
                points_text = card_locator.inner_text().strip().replace(",", "").replace(".", "")
                if points_text.isdigit():
                    print(f"✅ Điểm (Available Points Card): {points_text}")
                    return points_text
        except: pass

        # Tầng 3: Góc trên bên phải thanh tiêu đề (Profile Button)
        try:
            header_locator = page.locator('button[aria-label*="profile" i], button[aria-label*="hồ sơ" i], button[aria-label*="tài khoản" i]').locator('p').first
            if header_locator.is_visible(timeout=3000):
                points_text = header_locator.inner_text().strip().replace(",", "").replace(".", "")
                if points_text.isdigit():
                    print(f"✅ Điểm (Profile Header): {points_text}")
                    return points_text
        except: pass

        # Tầng 4: Quét text thông minh (Chỉ khớp số độc lập đứng cạnh chữ "Available points")
        body_text = page.locator("body").inner_text()
        match = re.search(r'(?:Available points|Điểm khả dụng|Points disponibles|Số dư)\s*[\n\r]*\s*([\d,]+)', body_text, re.IGNORECASE)
        if match:
            points_text = match.group(1).replace(",", "").replace(".", "")
            print(f"✅ Điểm (Regex Text): {points_text}")
            return points_text

        return "Không xác định"
    except Exception as e:
        print(f"⚠️ Lỗi khi lấy điểm: {e}")
        return "Không xác định"
