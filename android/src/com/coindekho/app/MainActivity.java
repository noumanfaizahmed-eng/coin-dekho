package com.coindekho.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.DownloadListener;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    private static final String PREFS = "coindekho_prefs";
    private static final String KEY_URL = "server_url";

    private WebView webView;
    private ProgressBar progressBar;
    private LinearLayout setupContainer;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);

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

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setVisibility(View.GONE);
        FrameLayout.LayoutParams pbParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 8
        );
        pbParams.gravity = Gravity.TOP;
        root.addView(progressBar, pbParams);

        // Setup overlay shown until user enters their live Singapore server URL
        setupContainer = buildSetupView();
        root.addView(setupContainer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        // Floating small button to change server URL or reload anytime
        TextView gearBtn = new TextView(this);
        gearBtn.setText("⚙");
        gearBtn.setTextColor(Color.parseColor("#F0B90B"));
        gearBtn.setTextSize(16);
        gearBtn.setGravity(Gravity.CENTER);
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(Color.parseColor("#CC1E2329"));
        gd.setCornerRadius(44);
        gd.setStroke(2, Color.parseColor("#44F0B90B"));
        gearBtn.setBackground(gd);
        int sz = dp(38);
        FrameLayout.LayoutParams gearParams = new FrameLayout.LayoutParams(sz, sz);
        gearParams.gravity = Gravity.BOTTOM | Gravity.START;
        gearParams.leftMargin = dp(14);
        gearParams.bottomMargin = dp(16);
        gearBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                showServerUrlDialog();
            }
        });
        root.addView(gearBtn, gearParams);

        setContentView(root);

        String savedUrl = prefs.getString(KEY_URL, "");
        if (savedUrl != null && !savedUrl.trim().isEmpty()) {
            loadServer(savedUrl.trim());
        } else {
            setupContainer.setVisibility(View.VISIBLE);
            webView.setVisibility(View.GONE);
        }
    }

    private LinearLayout buildSetupView() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(Color.parseColor("#0B0E11"));
        layout.setPadding(dp(28), dp(28), dp(28), dp(28));

        TextView title = new TextView(this);
        title.setText("Coin Dekho");
        title.setTextColor(Color.parseColor("#F0B90B"));
        title.setTextSize(28);
        title.setGravity(Gravity.CENTER);
        layout.addView(title);

        TextView sub = new TextView(this);
        sub.setText("Connect to your live Singapore server URL to start real-time alerts.");
        sub.setTextColor(Color.parseColor("#848E9C"));
        sub.setTextSize(14);
        sub.setGravity(Gravity.CENTER);
        sub.setPadding(0, dp(10), 0, dp(24));
        layout.addView(sub);

        final EditText input = new EditText(this);
        input.setHint("https://your-app.fly.dev");
        input.setHintTextColor(Color.parseColor("#556070"));
        input.setTextColor(Color.WHITE);
        input.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#12161C"));
        bg.setCornerRadius(dp(10));
        bg.setStroke(2, Color.parseColor("#252B34"));
        input.setBackground(bg);
        input.setPadding(dp(14), dp(12), dp(14), dp(12));
        layout.addView(input, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        Button btn = new Button(this);
        btn.setText("Connect & Launch");
        btn.setTextColor(Color.parseColor("#0B0E11"));
        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setColor(Color.parseColor("#F0B90B"));
        btnBg.setCornerRadius(dp(10));
        btn.setBackground(btnBg);
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, dp(48)
        );
        bp.topMargin = dp(16);
        btn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                String u = normalizeUrl(input.getText().toString());
                if (u.isEmpty()) {
                    Toast.makeText(MainActivity.this, "Please enter a valid server URL", Toast.LENGTH_SHORT).show();
                    return;
                }
                prefs.edit().putString(KEY_URL, u).apply();
                loadServer(u);
            }
        });
        layout.addView(btn, bp);

        return layout;
    }

    private void showServerUrlDialog() {
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
        input.setText(prefs.getString(KEY_URL, ""));
        input.setHint("https://your-app.fly.dev");
        input.setPadding(dp(16), dp(12), dp(16), dp(12));

        new AlertDialog.Builder(this)
                .setTitle("Coin Dekho Server URL")
                .setMessage("Enter your live Singapore server address (Fly.io, Render, or VPS):")
                .setView(input)
                .setPositiveButton("Connect", (d, w) -> {
                    String u = normalizeUrl(input.getText().toString());
                    if (!u.isEmpty()) {
                        prefs.edit().putString(KEY_URL, u).apply();
                        loadServer(u);
                    }
                })
                .setNeutralButton("Reload", (d, w) -> webView.reload())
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

    private void loadServer(String url) {
        setupContainer.setVisibility(View.GONE);
        webView.setVisibility(View.VISIBLE);
        webView.loadUrl(url);
    }

    private void configureWebView(WebView wv) {
        WebSettings ws = wv.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setLoadWithOverviewMode(true);
        ws.setUseWideViewPort(true);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);

        wv.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();
                // Redirect Binance Alpha links directly to the Binance app or external browser
                if (host.contains("binance.com") || host.contains("bnc.lt") || !uri.getScheme().startsWith("http")) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                        startActivity(intent);
                        return true;
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "Cannot open link: " + uri.toString(), Toast.LENGTH_SHORT).show();
                        return true;
                    }
                }
                return false;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    Toast.makeText(MainActivity.this, "Unable to reach server. Tap ⚙ to check URL.", Toast.LENGTH_LONG).show();
                }
            }
        });

        wv.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (newProgress < 100) {
                    progressBar.setVisibility(View.VISIBLE);
                    progressBar.setProgress(newProgress);
                } else {
                    progressBar.setVisibility(View.GONE);
                }
            }

            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                        .setMessage(message)
                        .setPositiveButton("OK", (d, w) -> result.confirm())
                        .setCancelable(false)
                        .show();
                return true;
            }
        });

        wv.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
                try {
                    Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    startActivity(i);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Download unavailable", Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.getVisibility() == View.VISIBLE && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
