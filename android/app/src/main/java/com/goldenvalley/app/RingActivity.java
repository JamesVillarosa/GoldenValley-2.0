package com.goldenvalley.app;

import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** The red screen over everything, even the lock screen. Its only button opens
 * the app where the job is done; back does nothing. */
public class RingActivity extends Activity {
    static final String DONE = "com.goldenvalley.app.DONE";

    private final BroadcastReceiver done = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            finish();
        }
    };
    private TextView title;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#B42318"));
        int pad = dp(28);
        root.setPadding(pad, pad, pad, pad);

        TextView bell = new TextView(this);
        bell.setText("⏰");
        bell.setTextSize(64);
        bell.setGravity(Gravity.CENTER);
        root.addView(bell);

        title = new TextView(this);
        title.setTextColor(Color.WHITE);
        title.setTextSize(26);
        title.setGravity(Gravity.CENTER);
        title.setPadding(0, dp(16), 0, dp(8));
        root.addView(title);

        TextView body = new TextView(this);
        body.setText("This alarm cannot be snoozed or stopped. It stops by itself once the job is done in the app.");
        body.setTextColor(Color.argb(230, 255, 255, 255));
        body.setTextSize(16);
        body.setGravity(Gravity.CENTER);
        root.addView(body);

        Button open = new Button(this);
        open.setText("Open Golden Valley");
        open.setAllCaps(false);
        open.setTextSize(18);
        open.setTextColor(Color.parseColor("#B42318"));
        GradientDrawable pill = new GradientDrawable();
        pill.setColor(Color.WHITE);
        pill.setCornerRadius(dp(32));
        open.setBackground(pill);
        LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(60));
        size.topMargin = dp(32);
        open.setOnClickListener(v -> {
            startActivity(new Intent(this, MainActivity.class).putExtra("alarm", getIntent().getStringExtra("alarm"))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP));
            finish();
        });
        root.addView(open, size);
        setContentView(root);
        show(getIntent());
        registerReceiver(done, new IntentFilter(DONE), Context.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        show(intent);
    }

    private void show(Intent intent) {
        String alarm = intent.getStringExtra("alarm");
        title.setText(RingService.title(alarm == null ? RingService.OFFLINE : alarm));
    }

    @Override
    public void onBackPressed() {
        // Deliberately nothing: the only way out is doing the job.
    }

    @Override
    protected void onDestroy() {
        unregisterReceiver(done);
        super.onDestroy();
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
