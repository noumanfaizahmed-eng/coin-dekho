package com.coindekho.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;

public class MainActivity extends Activity {
    private static final String PREFS = "coindekho_prefs";
    private static final String KEY_SERVER_URL = "server_url";
    private static final String CHANNEL_ID = "coindekho_alerts";
    private static final String STANDALONE_URL = "file:///android_asset/index.html";

    private final ConcurrentHashMap<String, String> logoCache = new ConcurrentHashMap<>();
    private final AtomicInteger notifId = new AtomicInteger(1000);
    private SharedPreferences prefs;
    private WebView webView;
    private TextView modeSwitchBtn;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);

        createNotificationChannel();
        if (Build.VERSION.SDK_INT >= 33) {
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 101);
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0B0E11"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0B0E11"));
        configureWebView(webView);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        // Discreet floating button visible ONLY in Server Mode to switch back to Standalone anytime
        modeSwitchBtn = new TextView(this);
        modeSwitchBtn.setText("⇄");
        modeSwitchBtn.setTextColor(Color.parseColor("#F0B90B"));
        modeSwitchBtn.setTextSize(16);
        modeSwitchBtn.setGravity(Gravity.CENTER);
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(Color.parseColor("#D91E2329"));
        gd.setCornerRadius(44);
        gd.setStroke(2, Color.parseColor("#66F0B90B"));
        modeSwitchBtn.setBackground(gd);
        int sz = dp(38);
        FrameLayout.LayoutParams p = new FrameLayout.LayoutParams(sz, sz);
        p.gravity = Gravity.BOTTOM | Gravity.START;
        p.leftMargin = dp(14);
        p.bottomMargin = dp(18);
        modeSwitchBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                showServerSwitchDialog();
            }
        });
        root.addView(modeSwitchBtn, p);

        setContentView(root);
        loadCurrentMode();
    }

    private void loadCurrentMode() {
        String saved = prefs.getString(KEY_SERVER_URL, "");
        if (saved != null && !saved.trim().isEmpty()) {
            modeSwitchBtn.setVisibility(View.VISIBLE);
            webView.loadUrl(saved.trim());
        } else {
            modeSwitchBtn.setVisibility(View.GONE);
            webView.loadUrl(STANDALONE_URL);
        }
    }

    private void showServerSwitchDialog() {
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
        input.setText(prefs.getString(KEY_SERVER_URL, ""));
        input.setHint("https://your-server.com");
        input.setPadding(dp(16), dp(12), dp(16), dp(12));

        new AlertDialog.Builder(this)
                .setTitle("Connection Mode")
                .setMessage("Change your server URL or switch back to Standalone (no server needed):")
                .setView(input)
                .setPositiveButton("Use Server", (d, w) -> {
                    String u = normalizeUrl(input.getText().toString());
                    if (!u.isEmpty()) {
                        prefs.edit().putString(KEY_SERVER_URL, u).apply();
                        loadCurrentMode();
                    }
                })
                .setNeutralButton("Use Standalone", (d, w) -> {
                    prefs.edit().remove(KEY_SERVER_URL).apply();
                    loadCurrentMode();
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private String normalizeUrl(String raw) {
        String s = raw == null ? "" : raw.trim();
        if (s.isEmpty()) return "";
        if (!s.startsWith("http://") && !s.startsWith("https://")) {
            s = "https://" + s;
        }
        return s;
    }

    private void configureWebView(WebView wv) {
        WebSettings ws = wv.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setAllowContentAccess(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setLoadWithOverviewMode(true);
        ws.setUseWideViewPort(true);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);

        wv.addJavascriptInterface(new CoinBridge(), "CoinBridge");

        wv.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
                String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();
                // Always open Binance Alpha links directly in the Binance app
                if (host.contains("binance.com") || host.contains("bnc.lt") || (!scheme.equals("file") && !scheme.equals("http") && !scheme.equals("https"))) {
                    openExternal(uri.toString());
                    return true;
                }
                return false;
            }
        });

        wv.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("Coin Dekho")
                        .setMessage(message)
                        .setPositiveButton("OK", (d, w) -> result.confirm())
                        .setCancelable(false)
                        .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setTitle("Coin Dekho")
                        .setMessage(message)
                        .setPositiveButton("Yes", (d, w) -> result.confirm())
                        .setNegativeButton("No", (d, w) -> result.cancel())
                        .setCancelable(false)
                        .show();
                return true;
            }
        });
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                    CHANNEL_ID,
                    "Coin Dekho Alerts",
                    NotificationManager.IMPORTANCE_HIGH
            );
            ch.setDescription("Real-time cryptocurrency price, volume, and RSI alerts");
            ch.enableVibration(true);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(ch);
        }
    }

    private void openExternal(String url) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception e) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, "Cannot open link", Toast.LENGTH_SHORT).show());
        }
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    public class CoinBridge {
        @JavascriptInterface
        public String httpGet(String urlStr) {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(10000);
                conn.setReadTimeout(12000);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) CoinDekho/2.0");
                conn.setRequestProperty("Accept", "application/json");
                conn.setRequestProperty("Referer", "https://www.binance.com/");

                int code = conn.getResponseCode();
                InputStream is = code >= 200 && code < 400 ? conn.getInputStream() : conn.getErrorStream();
                if (is == null) return "{\"_error\":true,\"status\":" + code + "}";
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = is.read(buf)) != -1) out.write(buf, 0, n);
                is.close();
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            } catch (Exception e) {
                return "{\"_error\":true,\"message\":\"" + String.valueOf(e.getMessage()).replace("\"", "'") + "\"}";
            } finally {
                if (conn != null) conn.disconnect();
            }
        }

        @JavascriptInterface
        public String fetchLogo(String urlStr) {
            if (urlStr == null || !urlStr.startsWith("https://")) return "";
            String cached = logoCache.get(urlStr);
            if (cached != null) return cached;

            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (compatible; CoinDekho/2.0)");
                conn.setRequestProperty("Referer", "https://www.binance.com/");
                if (conn.getResponseCode() != 200) return "";

                InputStream is = conn.getInputStream();
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                int n;
                while ((n = is.read(buf)) != -1) out.write(buf, 0, n);
                is.close();

                byte[] bytes = out.toByteArray();
                if (bytes.length < 16 || bytes.length > 512 * 1024) return "";

                String mime = conn.getContentType();
                if (mime == null || !mime.startsWith("image/")) {
                    if (bytes[0] == (byte) 0x89 && bytes[1] == (byte) 0x50) mime = "image/png";
                    else if (bytes[0] == (byte) 0xFF && bytes[1] == (byte) 0xD8) mime = "image/jpeg";
                    else if (bytes[0] == (byte) 0x47 && bytes[1] == (byte) 0x49) mime = "image/gif";
                    else if (urlStr.endsWith(".jpg") || urlStr.endsWith(".jpeg")) mime = "image/jpeg";
                    else mime = "image/png";
                } else {
                    mime = mime.split(";")[0].trim();
                }

                String dataUri = "data:" + mime + ";base64," + Base64.encodeToString(bytes, Base64.NO_WRAP);
                logoCache.put(urlStr, dataUri);
                return dataUri;
            } catch (Exception e) {
                return "";
            } finally {
                if (conn != null) conn.disconnect();
            }
        }

        @JavascriptInterface
        public String sendTelegram(String botToken, String chatId, String htmlMessage) {
            if (botToken == null || botToken.isEmpty() || chatId == null || chatId.isEmpty()) {
                return "{\"ok\":false,\"error\":\"Missing token or chat ID\"}";
            }
            HttpURLConnection conn = null;
            try {
                URL url = new URL("https://api.telegram.org/bot" + botToken.trim() + "/sendMessage");
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setDoOutput(true);
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);
                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");

                String escaped = htmlMessage
                        .replace("\\", "\\\\")
                        .replace("\"", "\\\"")
                        .replace("\n", "\\n");
                String body = "{\"chat_id\":\"" + chatId.trim() + "\",\"text\":\"" + escaped + "\",\"parse_mode\":\"HTML\",\"disable_web_page_preview\":true}";

                OutputStream os = conn.getOutputStream();
                os.write(body.getBytes(StandardCharsets.UTF_8));
                os.flush();
                os.close();

                int code = conn.getResponseCode();
                InputStream is = code >= 200 && code < 400 ? conn.getInputStream() : conn.getErrorStream();
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                int n;
                if (is != null) {
                    while ((n = is.read(buf)) != -1) out.write(buf, 0, n);
                    is.close();
                }
                return new String(out.toByteArray(), StandardCharsets.UTF_8);
            } catch (Exception e) {
                return "{\"ok\":false,\"error\":\"" + String.valueOf(e.getMessage()).replace("\"", "'") + "\"}";
            } finally {
                if (conn != null) conn.disconnect();
            }
        }

        @JavascriptInterface
        public void notify(String title, String message, String binanceUrl) {
            try {
                String target = (binanceUrl != null && binanceUrl.startsWith("https://"))
                        ? binanceUrl
                        : "https://www.binance.com/en/alpha";
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(target));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }
                PendingIntent pi = PendingIntent.getActivity(MainActivity.this, notifId.get(), intent, flags);

                Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? new Notification.Builder(MainActivity.this, CHANNEL_ID)
                        : new Notification.Builder(MainActivity.this);

                b.setSmallIcon(R.mipmap.ic_launcher)
                        .setContentTitle(title == null ? "Coin Dekho Alert" : title)
                        .setContentText(message == null ? "" : message)
                        .setStyle(new Notification.BigTextStyle().bigText(message == null ? "" : message))
                        .setAutoCancel(true)
                        .setContentIntent(pi);

                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
                    b.setPriority(Notification.PRIORITY_HIGH);
                }

                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.notify(notifId.incrementAndGet(), b.build());
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void openUrl(String url) {
            openExternal(url);
        }

        @JavascriptInterface
        public String getServerUrl() {
            return prefs.getString(KEY_SERVER_URL, "");
        }

        @JavascriptInterface
        public void setServerUrl(final String rawUrl) {
            final String u = normalizeUrl(rawUrl);
            runOnUiThread(() -> {
                if (u.isEmpty()) {
                    prefs.edit().remove(KEY_SERVER_URL).apply();
                    Toast.makeText(MainActivity.this, "Switched to Standalone Mode", Toast.LENGTH_SHORT).show();
                } else {
                    prefs.edit().putString(KEY_SERVER_URL, u).apply();
                    Toast.makeText(MainActivity.this, "Connecting to server...", Toast.LENGTH_SHORT).show();
                }
                loadCurrentMode();
            });
        }

        @JavascriptInterface
        public void shareText(final String title, final String content) {
            runOnUiThread(() -> {
                try {
                    Intent sendIntent = new Intent();
                    sendIntent.setAction(Intent.ACTION_SEND);
                    sendIntent.putExtra(Intent.EXTRA_TEXT, content);
                    sendIntent.setType("application/json");
                    Intent shareIntent = Intent.createChooser(sendIntent, title == null ? "Export Coin Dekho Backup" : title);
                    startActivity(shareIntent);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Share unavailable", Toast.LENGTH_SHORT).show();
                }
            });
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
