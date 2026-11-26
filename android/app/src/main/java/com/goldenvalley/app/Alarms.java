package com.goldenvalley.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import java.time.DayOfWeek;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/** When to wake up and ask the server whether to ring: 1:00 pm and 7:00 pm,
 * Monday to Saturday, Manila time. The server decides if an alarm is due
 * (alarm_due in SQL); the phone only knows when to ask. */
final class Alarms {
    static final String BASE = "https://golden-valley-theta.vercel.app";
    static final ZoneId MANILA = ZoneId.of("Asia/Manila");
    private static final LocalTime[] TIMES = { LocalTime.of(13, 0), LocalTime.of(19, 0) };

    private Alarms() {}

    /** The next 1 pm or 7 pm after now, skipping Sundays. */
    static ZonedDateTime next(ZonedDateTime now) {
        for (int day = 0; day < 8; day++) {
            ZonedDateTime date = now.toLocalDate().plusDays(day).atStartOfDay(MANILA);
            if (date.getDayOfWeek() == DayOfWeek.SUNDAY) continue;
            for (LocalTime time : TIMES) {
                ZonedDateTime at = date.with(time);
                if (at.isAfter(now)) return at;
            }
        }
        throw new IllegalStateException("no next alarm");
    }

    /** Past 1 pm on an open day: an alarm may already be due. */
    static boolean inWindow(ZonedDateTime now) {
        return now.getDayOfWeek() != DayOfWeek.SUNDAY && !now.toLocalTime().isBefore(TIMES[0]);
    }

    static void schedule(Context context) {
        ZonedDateTime at = next(ZonedDateTime.now(MANILA));
        AlarmManager manager = context.getSystemService(AlarmManager.class);
        PendingIntent fire = PendingIntent.getBroadcast(context, 1,
                new Intent(context, AlarmReceiver.class).setAction(AlarmReceiver.FIRE),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent show = PendingIntent.getActivity(context, 2, new Intent(context, MainActivity.class),
                PendingIntent.FLAG_IMMUTABLE);
        // An alarm-clock alarm fires exactly, even in Doze, like the phone's own clock.
        manager.setAlarmClock(new AlarmManager.AlarmClockInfo(at.toInstant().toEpochMilli(), show), fire);
    }
}
