package com.amori.daily;

import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WeeklyHighlights")
public class WeeklyHighlightsPlugin extends Plugin {
    @PluginMethod
    public void sync(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        JSObject daily = call.getObject("daily", new JSObject());
        SharedPreferences prefs = WeeklyHighlightsReceiver.preferences(getContext());
        boolean wasEnabled = prefs.getBoolean("enabled", false);
        prefs.edit().putBoolean("enabled", enabled).putString("daily", daily.toString()).apply();
        if (!enabled) {
            WeeklyHighlightsReceiver.cancel(getContext());
        } else if (!wasEnabled || !WeeklyHighlightsReceiver.hasAlarm(getContext())
            || prefs.getBoolean("exact", false) != WeeklyHighlightsReceiver.canScheduleExactly(getContext())) {
            WeeklyHighlightsReceiver.scheduleNext(getContext());
        }
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        JSObject result = new JSObject();
        result.put("notifications", NotificationManagerCompat.from(getContext()).areNotificationsEnabled());
        result.put("exact", WeeklyHighlightsReceiver.canScheduleExactly(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void openExactSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                getActivity().startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                    Uri.parse("package:" + getContext().getPackageName())));
            } catch (RuntimeException error) {
                call.reject("Exact alarm settings unavailable", error);
                return;
            }
        }
        call.resolve();
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (intent == null) return;
        String sunday = intent.getStringExtra(WeeklyHighlightsReceiver.SUNDAY);
        if (sunday == null) return;
        intent.removeExtra(WeeklyHighlightsReceiver.SUNDAY);
        JSObject result = new JSObject();
        result.put("sunday", sunday);
        notifyListeners("weeklyReport", result, true);
    }
}
