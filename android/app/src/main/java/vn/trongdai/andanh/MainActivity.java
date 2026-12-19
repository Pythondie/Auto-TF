package vn.trongdai.andanh;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JsResult;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebStorage;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.Toast;

import androidx.webkit.ScriptHandler;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Diejj134 (Android, Ẩn danh): trình duyệt riêng cho Instagram / Facebook / TikTok bản web. Nạp hook.js (cùng mã với tiện ích máy
 * tính) vào trang TRƯỚC mọi mã của trang -> yêu cầu "báo đã xem" story / tin nhắn không được gửi đi.
 * Không đếm, không lưu lịch sử, không gửi dữ liệu đi đâu. Chỉ nhớ cài đặt bật / tắt (SharedPreferences).
 * Không mở ứng dụng Instagram / Facebook / TikTok chính thức (mở ra là mất ẩn danh).
 */
public class MainActivity extends Activity {

    private static final String[][] SITES = {
        {"Instagram", "https://www.instagram.com/"},
        {"Facebook", "https://m.facebook.com/"},
        {"TikTok", "https://www.tiktok.com/"},
    };
    private static final String GUIDE = "https://diejj.vercel.app/an-danh#android";

    /** Chỉ các trang này được nạp mã ẩn danh. */
    private static final Set<String> ORIGINS = new HashSet<>(Arrays.asList(
        "https://instagram.com", "https://*.instagram.com",
        "https://facebook.com", "https://*.facebook.com",
        "https://messenger.com", "https://*.messenger.com",
        "https://tiktok.com", "https://*.tiktok.com"));

    /** Tên miền được mở NGAY TRONG ứng dụng (trang + ảnh / video + đăng nhập Meta). Còn lại mở bằng trình duyệt. */
    private static final Pattern IN_APP = Pattern.compile(
        "(?:^|\\.)(?:instagram\\.com|cdninstagram\\.com|instagr\\.am|facebook\\.com|fb\\.com|fb\\.me|fb\\.watch|fbcdn\\.net"
            + "|messenger\\.com|meta\\.com|tiktok\\.com|tiktokcdn\\.com|tiktokcdn-us\\.com|tiktokv\\.com)$");

    // Địa chỉ ghi nhật ký hành vi (giống trackers.json của tiện ích) – chỉ chặn khi bật "Chặn theo dõi"
    private static final Pattern TRACK_HOST = Pattern.compile("^(?:(?:mcs|mon|log)[a-z0-9-]*\\.tiktokv\\.com|analytics\\.tiktok\\.com)$");

    private static final String[] KEYS = {
        "igStory", "fbStory", "ttStory", "ttStats", "igDm", "fbDm", "guardReact", "cleanLinks", "blockTrackers", "toast"};
    private static final boolean[] DEFAULTS = {true, true, true, true, true, true, true, true, false, true};
    private static final String[] LABELS = {
        "Story Instagram: không báo “đã xem”",
        "Story Facebook: không báo “đã xem”",
        "Story TikTok: không báo “đã xem”",
        "TikTok: không gửi thống kê lượt xem video",
        "Tin nhắn Instagram: không báo “đã xem”, “đang nhập”",
        "Tin nhắn Facebook: không báo “đã xem”, “đang nhập”",
        "Hỏi lại trước khi thả cảm xúc / trả lời story",
        "Link sạch: bỏ mã theo dõi",
        "Chặn gửi dữ liệu theo dõi hành vi (Beta)",
        "Thông báo vài giây khi xem story ẩn danh",
    };

    private SharedPreferences prefs;
    private String hookJs = "";
    private String appJs = "";
    private final boolean docStart = WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT);
    private volatile boolean blockTrackers;
    private volatile boolean paused;

    private FrameLayout content;
    private final WebView[] views = new WebView[SITES.length];
    private final ScriptHandler[] handlers = new ScriptHandler[SITES.length];
    private final Button[] tabs = new Button[SITES.length];
    private Button gear;
    private int current = -1;

    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;
    private ValueCallback<Uri[]> fileCallback;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        prefs = getSharedPreferences("cfg", MODE_PRIVATE);
        hookJs = asset("hook.js");
        appJs = asset("app.js");
        readPrefs();
        WebView.setWebContentsDebuggingEnabled(false);
        CookieManager.getInstance().setAcceptCookie(true);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.BLACK);
        content = new FrameLayout(this);
        root.addView(content, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setBackgroundColor(Color.BLACK);
        for (int i = 0; i < SITES.length; i++) {
            final int index = i;
            tabs[i] = barButton(SITES[i][0]);
            tabs[i].setOnClickListener(v -> {
                if (index == current && views[index] != null) views[index].loadUrl(SITES[index][1]);
                else show(index);
            });
            bar.addView(tabs[i], new LinearLayout.LayoutParams(0, dp(52), 1f));
        }
        gear = barButton("⚙");
        gear.setContentDescription("Cài đặt Diejj134");
        gear.setOnClickListener(v -> settings());
        bar.addView(gear, new LinearLayout.LayoutParams(dp(64), dp(52)));
        root.addView(bar);
        setContentView(root);

        updateGear();
        show(0);
    }

    // ------------------------------------------------------------------ giao diện

    private Button barButton(String text) {
        Button b = new Button(this);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        b.setTextColor(0xFF9CA3AF);
        b.setBackgroundColor(Color.BLACK);
        b.setGravity(Gravity.CENTER);
        b.setPadding(0, 0, 0, 0);
        return b;
    }

    private void show(int index) {
        if (views[index] == null) views[index] = create(index);
        for (int i = 0; i < SITES.length; i++) {
            boolean on = i == index;
            tabs[i].setTextColor(on ? Color.WHITE : 0xFF9CA3AF);
            tabs[i].setTypeface(null, on ? Typeface.BOLD : Typeface.NORMAL);
            if (views[i] != null) views[i].setVisibility(on ? View.VISIBLE : View.GONE);
        }
        current = index;
    }

    private void updateGear() {
        gear.setText(paused ? "⚙ TẮT" : "⚙");
        gear.setTextColor(paused ? 0xFFF87171 : 0xFF9CA3AF);
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    // ------------------------------------------------------------------ WebView

    private WebView create(int index) {
        WebView w = new WebView(this);
        w.setBackgroundColor(Color.BLACK);
        WebSettings s = w.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        // Giống Chrome trên điện thoại (bỏ dấu "wv" của WebView) để trang hiện bản đầy đủ
        s.setUserAgentString(s.getUserAgentString().replace("; wv)", ")").replaceAll("Version/\\d+(?:\\.\\d+)* ", ""));
        CookieManager.getInstance().setAcceptThirdPartyCookies(w, true);
        w.setWebViewClient(new Client());
        w.setWebChromeClient(new Chrome());
        w.setDownloadListener((url, ua, disposition, mime, length) -> {
            if (url != null && url.startsWith("https://")) openOutside(Uri.parse(url));
        });
        inject(index, w);
        content.addView(w, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        w.loadUrl(SITES[index][1]);
        return w;
    }

    /** Mã nạp vào trang: hook.js + app.js (kèm cài đặt hiện tại). Đang tạm tắt -> mọi công tắc ẩn danh = tắt. */
    private String script() {
        JSONObject c = new JSONObject();
        try {
            for (int i = 0; i < KEYS.length; i++) {
                boolean v = prefs.getBoolean(KEYS[i], DEFAULTS[i]);
                c.put(KEYS[i], "toast".equals(KEYS[i]) || "blockTrackers".equals(KEYS[i]) ? v : v && !paused);
            }
            c.put("ttBgPlay", false);
            c.put("ttAudio", false);
        } catch (JSONException e) {
            // không xảy ra với khoá / giá trị cố định
        }
        return hookJs + "\n;\n" + appJs.replace("__TD_CFG__", c.toString());
    }

    private void inject(int index, WebView w) {
        if (!docStart) return; // WebView quá cũ: nạp ở onPageStarted (xem Client)
        if (handlers[index] != null) handlers[index].remove();
        handlers[index] = WebViewCompat.addDocumentStartJavaScript(w, script(), ORIGINS);
    }

    private static boolean inApp(String host) {
        return host != null && IN_APP.matcher(host.toLowerCase(Locale.ROOT)).find();
    }

    private static boolean isTracker(Uri u) {
        String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
        String path = u.getPath() == null ? "" : u.getPath();
        if (TRACK_HOST.matcher(host).matches()) return true;
        if (host.endsWith("facebook.com") && (path.startsWith("/ajax/bz") || path.startsWith("/ajax/bnzai"))) return true;
        if (host.endsWith("instagram.com") && path.startsWith("/logging/")) return true;
        return path.contains("/logging_client_events");
    }

    private void openOutside(Uri uri) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException e) {
            Toast.makeText(this, "Không có ứng dụng mở được liên kết này", Toast.LENGTH_SHORT).show();
        }
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri u = request.getUrl();
            String scheme = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
            if (scheme.equals("https") || scheme.equals("http")) {
                if (inApp(u.getHost())) return false;
                openOutside(u);
                return true;
            }
            if (scheme.equals("intent")) {
                // Trang muốn mở ứng dụng chính thức -> KHÔNG mở (mất ẩn danh); có địa chỉ web dự phòng thì mở trong ứng dụng
                try {
                    String fallback = Intent.parseUri(u.toString(), Intent.URI_INTENT_SCHEME).getStringExtra("browser_fallback_url");
                    if (fallback != null && fallback.startsWith("https://") && inApp(Uri.parse(fallback).getHost())) view.loadUrl(fallback);
                } catch (Exception e) {
                    // địa chỉ hỏng -> bỏ qua
                }
                return true;
            }
            if (scheme.equals("mailto") || scheme.equals("tel") || scheme.equals("sms")) {
                openOutside(u);
                return true;
            }
            return true; // instagram://, fb://, snssdk…:// (ứng dụng chính thức) -> chặn
        }

        @Override
        public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
            super.onPageStarted(view, url, favicon);
            if (!docStart && url != null && url.startsWith("https://") && inApp(Uri.parse(url).getHost())) {
                view.evaluateJavascript(script(), null);
            }
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            if (blockTrackers && !paused && isTracker(request.getUrl())) {
                Map<String, String> headers = new HashMap<>();
                headers.put("Cache-Control", "no-store");
                return new WebResourceResponse("text/plain", "utf-8", 204, "No Content", headers, new ByteArrayInputStream(new byte[0]));
            }
            return null;
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // Trang bị sập (thiếu bộ nhớ…) -> dựng lại thẻ đó, không để cả ứng dụng thoát
            for (int i = 0; i < SITES.length; i++) {
                if (views[i] == view) {
                    content.removeView(view);
                    view.destroy();
                    views[i] = null;
                    handlers[i] = null;
                    if (current == i) show(i);
                }
            }
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            try {
                startActivityForResult(params.createIntent(), 7);
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                callback.onReceiveValue(null);
                return false;
            }
            return true;
        }

        @Override
        public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
            new AlertDialog.Builder(MainActivity.this)
                .setMessage(message)
                .setPositiveButton("Đồng ý", (d, w) -> result.confirm())
                .setNegativeButton("Huỷ", (d, w) -> result.cancel())
                .setOnCancelListener(d -> result.cancel())
                .show();
            return true;
        }

        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (customView != null) {
                callback.onCustomViewHidden();
                return;
            }
            customView = view;
            customCallback = callback;
            content.addView(view, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        }

        @Override
        public void onHideCustomView() {
            if (customView == null) return;
            content.removeView(customView);
            customView = null;
            if (customCallback != null) customCallback.onCustomViewHidden();
            customCallback = null;
        }
    }

    // ------------------------------------------------------------------ cài đặt (chỉ bật / tắt – không đếm, không lịch sử)

    private void readPrefs() {
        paused = prefs.getBoolean("paused", false);
        blockTrackers = prefs.getBoolean("blockTrackers", false);
    }

    private void settings() {
        final String[] items = new String[KEYS.length + 1];
        final boolean[] checked = new boolean[KEYS.length + 1];
        items[0] = "⏸ Tạm tắt toàn bộ ẩn danh";
        checked[0] = paused;
        for (int i = 0; i < KEYS.length; i++) {
            items[i + 1] = LABELS[i];
            checked[i + 1] = prefs.getBoolean(KEYS[i], DEFAULTS[i]);
        }
        new AlertDialog.Builder(this)
            .setTitle("Diejj134 v" + version() + (docStart ? "" : " · WebView cũ, nên cập nhật"))
            .setMultiChoiceItems(items, checked, (d, which, on) -> checked[which] = on)
            .setPositiveButton("Xong", (d, w) -> {
                SharedPreferences.Editor e = prefs.edit().putBoolean("paused", checked[0]);
                for (int i = 0; i < KEYS.length; i++) e.putBoolean(KEYS[i], checked[i + 1]);
                e.apply();
                apply();
            })
            .setNeutralButton("Đăng xuất & xoá", (d, w) -> confirmWipe())
            .setNegativeButton("Hướng dẫn", (d, w) -> openOutside(Uri.parse(GUIDE)))
            .show();
    }

    /** Áp dụng cài đặt mới: nạp lại mã cho mọi thẻ đang mở rồi tải lại trang. */
    private void apply() {
        readPrefs();
        updateGear();
        for (int i = 0; i < SITES.length; i++) {
            if (views[i] == null) continue;
            inject(i, views[i]);
            views[i].reload();
        }
        Toast.makeText(this, paused ? "Ẩn danh đang TẠM TẮT" : "Đã lưu – ẩn danh đang bật", Toast.LENGTH_SHORT).show();
    }

    private void confirmWipe() {
        new AlertDialog.Builder(this)
            .setMessage("Đăng xuất khỏi Instagram, Facebook, TikTok trong ứng dụng và xoá sạch cookie, bộ nhớ đệm, lịch sử duyệt?")
            .setPositiveButton("Xoá sạch", (d, w) -> wipe())
            .setNegativeButton("Huỷ", null)
            .show();
    }

    private void wipe() {
        CookieManager cm = CookieManager.getInstance();
        cm.removeAllCookies(null);
        cm.flush();
        WebStorage.getInstance().deleteAllData();
        for (int i = 0; i < SITES.length; i++) {
            if (views[i] == null) continue;
            views[i].clearCache(true);
            views[i].clearHistory();
            views[i].clearFormData();
            views[i].loadUrl(SITES[i][1]);
        }
        Toast.makeText(this, "Đã đăng xuất và xoá sạch dữ liệu duyệt", Toast.LENGTH_SHORT).show();
    }

    private String version() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) {
            return "?";
        }
    }

    private String asset(String name) {
        try (InputStream in = getAssets().open(name); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return out.toString(StandardCharsets.UTF_8.name());
        } catch (IOException e) {
            return "";
        }
    }

    // ------------------------------------------------------------------ vòng đời

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == 7 && fileCallback != null) {
            fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            fileCallback = null;
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (customView != null) {
            new Chrome().onHideCustomView();
            return;
        }
        WebView w = current >= 0 ? views[current] : null;
        if (w != null && w.canGoBack()) w.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        super.onPause();
        for (WebView w : views) if (w != null) w.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onResume() {
        super.onResume();
        for (WebView w : views) if (w != null) w.onResume();
    }

    @Override
    protected void onDestroy() {
        for (WebView w : views) if (w != null) w.destroy();
        super.onDestroy();
    }
}
