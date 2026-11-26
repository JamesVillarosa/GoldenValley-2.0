package com.goldenvalley.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.time.ZonedDateTime;

/** Fires at 1 pm and 7 pm, and after a restart or an app update. */
public class AlarmReceiver extends BroadcastReceiver {
    static final String FIRE = "com.goldenvalley.app.FIRE";

    @Override
    public void onReceive(Context context, Intent intent) {
        Alarms.schedule(context);
        if (FIRE.equals(intent.getAction()) || Alarms.inWindow(ZonedDateTime.now(Alarms.MANILA))) {
            RingService.start(context);
        }
    }
}
