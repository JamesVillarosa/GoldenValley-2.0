package com.goldenvalley.app;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.time.ZonedDateTime;

/** The Golden Valley web app, full screen, plus the alarm setup: it schedules
 * the 1 pm and 7 pm checks and asks for what an alarm needs to ring hard. */
public class MainActivity extends Activity {
    /** True while the app is on screen, so the alarm leaves the screen to him. */
    static volatile boolean visible;
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        CookieManager.getInstance().setAcceptCookie(true);
        web.setWebViewClient(new WebViewClient());
        setContentView(web);
        if (state == null) web.loadUrl(Alarms.BASE + pathFor(getIntent().getStringExtra("alarm")));
        else web.restoreState(state);

        Alarms.schedule(this);
        askPermissions();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String alarm = intent.getStringExtra("alarm");
        if (alarm != null) web.loadUrl(Alarms.BASE + pathFor(alarm));
    }

    static String pathFor(String alarm) {
        if ("unpaid".equals(alarm) || "evening".equals(alarm)) return "/history";
        return "/";
    }

    private void askPermissions() {
        if (Build.VERSION.SDK_INT >= 33) requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
        if (Build.VERSION.SDK_INT >= 34 && !getSystemService(NotificationManager.class).canUseFullScreenIntent()) {
            startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getPackageName())));
        }
        // Battery saver must not stop the alarm while it waits for the job.
        if (!getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName())) {
            startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        // Missed while the phone was off, or opened mid-afternoon: ask now.
        if (Alarms.inWindow(ZonedDateTime.now(Alarms.MANILA))) RingService.start(this);
    }

    @Override
    protected void onPause() {
        visible = false;
        CookieManager.getInstance().flush(); // The alarm reads the PIN session from here.
        super.onPause();
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        web.saveState(state);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }
}
