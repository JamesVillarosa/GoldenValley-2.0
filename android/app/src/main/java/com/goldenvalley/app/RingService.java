package com.goldenvalley.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.CookieManager;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.time.LocalDate;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONObject;

/** Asks the server every 10 seconds which alarm is due and rings until the
 * answer is "none". There is no stop and no snooze: only doing the job in the
 * app silences it. */
public class RingService extends Service {
    static final String CHANNEL = "alarm";
    static final String LOGIN = "login";
    static final String OFFLINE = "offline";
    private static final int ID = 7;

    private HandlerThread thread;
    private Handler handler;
    private MediaPlayer player;
    private PowerManager.WakeLock wake;
    private String ringing;

    static void start(Context context) {
        context.startForegroundService(new Intent(context, RingService.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Alarm", NotificationManager.IMPORTANCE_HIGH);
        channel.setSound(null, null); // The service plays its own looping sound.
        getSystemService(NotificationManager.class).createNotificationChannel(channel);
        startForeground(ID, notification("Checking today's work..."), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        wake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "gv:alarm");
        wake.acquire(6 * 60 * 60 * 1000L);
        thread = new HandlerThread("gv-alarm");
        thread.start();
        handler = new Handler(thread.getLooper());
        handler.post(this::check);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        return START_STICKY;
    }

    private void check() {
        String alarm = fetch(this);
        // No signal on a holiday the server told us about earlier: stay quiet.
        if (alarm != null && alarm.equals(OFFLINE) && isHoliday(this)) alarm = null;
        if (alarm == null) {
            stopSelf();
            return;
        }
        // No signal keeps the alarm already ringing; it never silences it.
        ring(alarm.equals(OFFLINE) && ringing != null ? ringing : alarm);
        handler.postDelayed(this::check, 10_000);
    }

    /** The due alarm, null for none, LOGIN when the PIN session is gone, OFFLINE on no signal. */
    static String fetch(Context context) {
        try {
            HttpURLConnection http = (HttpURLConnection) new URL(Alarms.BASE + "/api/alarm").openConnection();
            http.setInstanceFollowRedirects(false);
            http.setConnectTimeout(8000);
            http.setReadTimeout(8000);
            String cookie = CookieManager.getInstance().getCookie(Alarms.BASE);
            if (cookie != null) http.setRequestProperty("Cookie", cookie);
            if (http.getResponseCode() != 200) return LOGIN;
            try (InputStream in = http.getInputStream()) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[1024];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
                JSONObject json = new JSONObject(out.toString("UTF-8"));
                JSONArray days = json.optJSONArray("holidays");
                if (days != null) context.getSharedPreferences("gv", MODE_PRIVATE).edit().putString("holidays", days.toString()).apply();
                return json.isNull("alarm") ? null : json.getString("alarm");
            }
        } catch (Exception e) {
            return OFFLINE;
        }
    }

    /** Today (Manila) is in the holiday list saved from the last answer. */
    static boolean isHoliday(Context context) {
        String today = LocalDate.now(ZoneId.of("Asia/Manila")).toString();
        return context.getSharedPreferences("gv", MODE_PRIVATE).getString("holidays", "").contains("\"" + today + "\"");
    }

    static String title(String alarm) {
        switch (alarm) {
            case "unpaid": return "Last day's sales are not marked";
            case "lunch": return "Log today's customers";
            case "evening": return "Mark who paid today";
            case LOGIN: return "Open Golden Valley and enter the PIN";
            default: return "No internet. Turn on data to stop the alarm";
        }
    }

    private void ring(String alarm) {
        ringing = alarm;
        getSystemService(NotificationManager.class).notify(ID, notification(title(alarm)));
        // Turned back up every check, so lowering the volume does not help.
        AudioManager audio = getSystemService(AudioManager.class);
        audio.setStreamVolume(AudioManager.STREAM_ALARM, audio.getStreamMaxVolume(AudioManager.STREAM_ALARM), 0);
        if (player == null) {
            try {
                player = new MediaPlayer();
                player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                player.setDataSource(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
                player.setLooping(true);
                player.prepare();
                player.start();
            } catch (Exception ignored) {
                player = null;
            }
        }
        getSystemService(Vibrator.class).vibrate(VibrationEffect.createWaveform(new long[] { 0, 1000, 400, 1000, 400, 1000 }, -1));
        // In the app he is doing the job: keep ringing, but leave the screen to him.
        if (!MainActivity.visible) {
            startActivity(new Intent(this, RingActivity.class).putExtra("alarm", alarm).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        }
    }

    private Notification notification(String text) {
        Intent open = new Intent(this, RingActivity.class).putExtra("alarm", ringing);
        PendingIntent screen = PendingIntent.getActivity(this, 3, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("Golden Valley")
                .setContentText(text)
                .setCategory(Notification.CATEGORY_ALARM)
                .setOngoing(true)
                .setFullScreenIntent(screen, true)
                .setContentIntent(screen)
                .build();
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        thread.quitSafely();
        if (player != null) player.release();
        getSystemService(Vibrator.class).cancel();
        if (wake.isHeld()) wake.release();
        sendBroadcast(new Intent(RingActivity.DONE).setPackage(getPackageName()));
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
