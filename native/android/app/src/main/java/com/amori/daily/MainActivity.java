package com.amori.daily;

import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(WeeklyHighlightsPlugin.class);
        registerPlugin(HealthDocumentsPlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void load() {
        clearResourceCacheOnUpdate();
        super.load();
    }

    private void clearResourceCacheOnUpdate() {
        WebView webView = findViewById(com.getcapacitor.android.R.id.webview);
        if (webView == null) return;
        try {
            long installedAt = getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime;
            SharedPreferences prefs = getSharedPreferences("amori_web_assets", MODE_PRIVATE);
            if (prefs.getLong("last_update", -1) != installedAt) {
                webView.clearCache(true);
                prefs.edit().putLong("last_update", installedAt).apply();
            }
        } catch (PackageManager.NameNotFoundException ignored) {
            // The app can still load bundled assets without the cache check.
        }
    }
}
