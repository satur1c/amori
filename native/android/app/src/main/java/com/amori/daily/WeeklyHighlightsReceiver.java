package com.amori.daily;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.text.TextUtils;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

public class WeeklyHighlightsReceiver extends BroadcastReceiver {
    static final String SUNDAY = "amoriWeeklySunday";
    private static final String FIRE = "com.amori.daily.WEEKLY_HIGHLIGHTS";
    private static final String CHANNEL = "amori_weekly_highlights";
    private static final int NOTICE_ID = 4921;
    private static final int ALARM_FLAGS = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_ONE_SHOT;

    static SharedPreferences preferences(Context context) {
        return context.getSharedPreferences("amori_weekly_highlights", Context.MODE_PRIVATE);
    }

    private static Intent alarmIntent(Context context) {
        return new Intent(context, WeeklyHighlightsReceiver.class).setAction(FIRE);
    }

    static boolean canScheduleExactly(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms();
    }

    static boolean hasAlarm(Context context) {
        return PendingIntent.getBroadcast(context, NOTICE_ID, alarmIntent(context),
            ALARM_FLAGS | PendingIntent.FLAG_NO_CREATE) != null;
    }

    static void cancel(Context context) {
        PendingIntent alarm = PendingIntent.getBroadcast(context, NOTICE_ID, alarmIntent(context),
            ALARM_FLAGS | PendingIntent.FLAG_NO_CREATE);
        if (alarm != null) {
            ((AlarmManager) context.getSystemService(Context.ALARM_SERVICE)).cancel(alarm);
            alarm.cancel();
        }
        NotificationManagerCompat.from(context).cancel(NOTICE_ID);
    }

    static void scheduleNext(Context context) {
        SharedPreferences prefs = preferences(context);
        if (!prefs.getBoolean("enabled", false)) return;
        Calendar now = Calendar.getInstance();
        Calendar next = (Calendar) now.clone();
        int daysUntilSunday = (Calendar.SUNDAY - next.get(Calendar.DAY_OF_WEEK) + 7) % 7;
        next.add(Calendar.DATE, daysUntilSunday);
        next.set(Calendar.HOUR_OF_DAY, 15);
        next.set(Calendar.MINUTE, 0);
        next.set(Calendar.SECOND, 0);
        next.set(Calendar.MILLISECOND, 0);
        if (!next.after(now)) next.add(Calendar.DATE, 7);
        String sunday = format(next);
        if (sunday.equals(prefs.getString("lastSunday", ""))) {
            next.add(Calendar.DATE, 7);
            sunday = format(next);
        }
        PendingIntent alarm = PendingIntent.getBroadcast(context, NOTICE_ID,
            alarmIntent(context).putExtra(SUNDAY, sunday), ALARM_FLAGS | PendingIntent.FLAG_UPDATE_CURRENT);
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        boolean exact = canScheduleExactly(context);
        if (exact) {
            try {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), alarm);
            } catch (SecurityException error) {
                exact = false;
                alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), alarm);
            }
        } else {
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.getTimeInMillis(), alarm);
        }
        prefs.edit().putBoolean("exact", exact).apply();
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        SharedPreferences prefs = preferences(context);
        if (!prefs.getBoolean("enabled", false)) return;
        if (!FIRE.equals(intent.getAction())) {
            scheduleNext(context);
            return;
        }
        String sunday = intent.getStringExtra(SUNDAY);
        if (sunday != null && !sunday.equals(prefs.getString("lastSunday", ""))) {
            prefs.edit().putString("lastSunday", sunday).apply();
            postReport(context, sunday, prefs.getString("daily", "{}"));
        }
        scheduleNext(context);
    }

    private static void postReport(Context context, String sunday, String daily) {
        NotificationManagerCompat compat = NotificationManagerCompat.from(context);
        if (!compat.areNotificationsEnabled()) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Итоги недели", NotificationManager.IMPORTANCE_DEFAULT));
        }
        Intent open = new Intent(context, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(SUNDAY, sunday);
        PendingIntent content = PendingIntent.getActivity(context, NOTICE_ID, open,
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        String message = weeklyMessage(sunday, daily);
        NotificationCompat.Builder notification = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.amori_report_notification)
            .setContentTitle("AMORI · Итоги недели")
            .setContentText(message)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(message))
            .setContentIntent(content)
            .setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE);
        try {
            compat.notify(NOTICE_ID, notification.build());
        } catch (SecurityException ignored) {
            // Notification permission can be revoked while the alarm is being handled.
        }
    }

    static String weeklyMessage(String sunday, String daily) {
        int completed = 0;
        int journals = 0;
        long steps = 0;
        try {
            JSONObject data = new JSONObject(daily);
            Calendar date = Calendar.getInstance();
            date.setTime(new SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(sunday));
            for (int day = 0; day < 7; day++) {
                JSONObject row = data.optJSONObject(format(date));
                if (row != null) {
                    completed += row.optInt("completed");
                    journals += row.optInt("journals");
                    steps += row.optLong("steps");
                }
                date.add(Calendar.DATE, -1);
            }
        } catch (JSONException | java.text.ParseException ignored) {
            return "Открой календарь и посмотри, как прошла неделя.";
        }
        List<String> achievements = new ArrayList<>();
        if (completed > 0) achievements.add("Дел выполнено: " + completed);
        if (steps > 0) achievements.add("Шагов записано: " + steps);
        if (journals > 0) achievements.add("Записей в дневнике: " + journals);
        return achievements.isEmpty()
            ? "Открой календарь и посмотри, как прошла неделя."
            : TextUtils.join(" · ", achievements);
    }

    private static String format(Calendar date) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(date.getTime());
    }
}
