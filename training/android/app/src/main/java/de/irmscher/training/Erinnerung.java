package de.irmscher.training;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;

/** Trainings-Erinnerungen direkt vom Handy, auch ohne Internet und nach einem Neustart. */
public class Erinnerung extends BroadcastReceiver {

    static final String KANAL_PLAN = "plan";
    static final String KANAL_PAUSE = "pause";
    private static final String ZEIGEN = "de.irmscher.training.ZEIGEN";
    private static final String SPAETER = "de.irmscher.training.SPAETER";
    private static final int FLAGS = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;

    private static SharedPreferences ablage(Context c) {
        return c.getSharedPreferences("erinnerungen", Context.MODE_PRIVATE);
    }

    static void kanaele(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(KANAL_PLAN, "Trainings-Erinnerungen", NotificationManager.IMPORTANCE_HIGH));
        nm.createNotificationChannel(new NotificationChannel(KANAL_PAUSE, "Pausen-Timer", NotificationManager.IMPORTANCE_HIGH));
    }

    static PendingIntent oeffnen(Context c) {
        return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), FLAGS);
    }

    /** Neuer Plan aus der App: alte Wecker weg, neue stellen. */
    static synchronized void speichern(Context c, String text) {
        try {
            new JSONObject(text);
        } catch (JSONException e) {
            return;
        }
        String alt = ablage(c).getString("plan", "");
        if (text.equals(alt)) {
            alleStellen(c, alt);
            return;
        }
        try {
            JSONArray l = new JSONObject(alt).getJSONArray("liste");
            for (int i = 0; i < l.length(); i++) wecker(c).cancel(intent(c, ZEIGEN, l.getJSONObject(i).getString("id")));
        } catch (JSONException e) {
            // es gab noch keinen Plan
        }
        ablage(c).edit().putString("plan", text).apply();
        alleStellen(c, text);
    }

    private static AlarmManager wecker(Context c) {
        return c.getSystemService(AlarmManager.class);
    }

    private static PendingIntent intent(Context c, String aktion, String id) {
        Intent i = new Intent(c, Erinnerung.class).setAction(aktion).putExtra("id", id);
        return PendingIntent.getBroadcast(c, (aktion + id).hashCode(), i, FLAGS);
    }

    private static void alleStellen(Context c, String text) {
        try {
            JSONObject p = new JSONObject(text);
            if (!p.optBoolean("an", true)) return;
            JSONArray l = p.getJSONArray("liste");
            for (int i = 0; i < l.length(); i++) stelle(c, p, l.getJSONObject(i));
        } catch (JSONException e) {
            // kein gültiger Plan, dann gibt es keine Erinnerung
        }
    }

    private static void stelle(Context c, JSONObject p, JSONObject e) throws JSONException {
        DayOfWeek tag = DayOfWeek.of(e.getInt("tag") == 0 ? 7 : e.getInt("tag"));
        LocalTime zeit = LocalTime.parse(e.getString("zeit"));
        LocalDate ab = LocalDate.parse(p.optString("ab", "2026-01-01"));
        LocalDateTime jetzt = LocalDateTime.now();
        LocalDate start = ab.isAfter(jetzt.toLocalDate()) ? ab : jetzt.toLocalDate();
        LocalDateTime dann = start.with(TemporalAdjusters.nextOrSame(tag)).atTime(zeit);
        if (!dann.isAfter(jetzt)) dann = dann.plusWeeks(1);
        long ms = dann.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        wecker(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ms, intent(c, ZEIGEN, e.getString("id")));
    }

    private static boolean ruht(JSONObject p, LocalDateTime t) throws JSONException {
        JSONArray r = p.optJSONArray("ruhe");
        int tag = t.getDayOfWeek().getValue() % 7;
        for (int i = 0; r != null && i < r.length(); i++) {
            JSONObject x = r.getJSONObject(i);
            if (x.getInt("tag") == tag && !t.toLocalTime().isBefore(LocalTime.parse(x.getString("von")))
                    && !t.toLocalTime().isAfter(LocalTime.parse(x.getString("bis")))) return true;
        }
        return false;
    }

    private static boolean erledigt(JSONObject p, String id) throws JSONException {
        String montag = LocalDate.now().with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)).toString();
        JSONArray l = p.optJSONArray("erledigt");
        for (int i = 0; l != null && i < l.length(); i++) if (l.getString(i).equals(id + "@" + montag)) return true;
        return false;
    }

    @Override
    public void onReceive(Context c, Intent in) {
        String text = ablage(c).getString("plan", "");
        String aktion = in.getAction(), id = in.getStringExtra("id");
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (SPAETER.equals(aktion) && id != null) {
            nm.cancel(id.hashCode());
            // eigener Wecker, damit die Erinnerung für nächste Woche stehen bleibt
            Intent i = new Intent(c, Erinnerung.class).setAction(ZEIGEN).putExtra("id", id);
            PendingIntent pi = PendingIntent.getBroadcast(c, ("nochmal" + id).hashCode(), i, FLAGS);
            wecker(c).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 30 * 60000L, pi);
            return;
        }
        if (ZEIGEN.equals(aktion) && id != null) {
            try {
                JSONObject p = new JSONObject(text);
                JSONArray l = p.getJSONArray("liste");
                for (int i = 0; i < l.length(); i++) {
                    JSONObject e = l.getJSONObject(i);
                    if (!e.getString("id").equals(id)) continue;
                    if (!p.optBoolean("an", true) || erledigt(p, id) || ruht(p, LocalDateTime.now())) break;
                    kanaele(c);
                    nm.notify(id.hashCode(), new Notification.Builder(c, KANAL_PLAN)
                            .setSmallIcon(R.drawable.ic_launcher_foreground)
                            .setContentTitle(e.getString("titel"))
                            .setContentText(e.getString("text"))
                            .setContentIntent(oeffnen(c))
                            .setAutoCancel(true)
                            .addAction(new Notification.Action.Builder(null, "In 30 Minuten nochmal", intent(c, SPAETER, id)).build())
                            .build());
                }
            } catch (JSONException e) {
                // kein gültiger Plan
            }
        }
        alleStellen(c, text);
    }
}
