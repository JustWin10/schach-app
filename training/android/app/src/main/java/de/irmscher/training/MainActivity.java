package de.irmscher.training;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Hülle für Justins Trainings-App: zeigt die Web-App vom eigenen Server, dazu Mikrofon, Timer und Erinnerungen. */
public class MainActivity extends Activity {

    private static final int MIKRO = 1, MELDUNG = 2, PAUSE_ID = 77;

    private WebView web;
    private PermissionRequest wartet;
    private boolean sichtbar = false;
    private String pauseText = "";
    private final Handler uhr = new Handler(Looper.getMainLooper());

    private static final String OFFLINE =
            "<!doctype html><html lang=de><head><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>"
            + "<style>body{font-family:sans-serif;background:#e8ebea;color:#14201f;display:grid;place-items:center;min-height:90vh;margin:0;padding:24px;text-align:center}"
            + "@media(prefers-color-scheme:dark){body{background:#14191b;color:#edf2f0}}"
            + "button{font:600 16px sans-serif;background:#0b5d57;color:#fff;border:0;border-radius:12px;padding:14px 20px;margin-top:16px}</style></head>"
            + "<body><div><h2>Keine Verbindung</h2><p>Die Trainings-App braucht beim ersten Start Internet.</p>"
            + "<button onclick=\"location.replace('ADRESSE')\">Nochmal versuchen</button></div></body></html>";

    @Override
    protected void onCreate(Bundle zustand) {
        super.onCreate(zustand);
        Erinnerung.kanaele(this);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);

        final String start = BuildConfig.APP_URL;
        final String host = Uri.parse(start).getHost();

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (host != null && host.equalsIgnoreCase(r.getUrl().getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()));
                } catch (Exception e) {
                    // nichts installiert, das den Link öffnen kann
                }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (r.isForMainFrame()) v.loadDataWithBaseURL(start, OFFLINE.replace("ADRESSE", start), "text/html", "utf-8", null);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest r) {
                boolean ton = false;
                for (String x : r.getResources()) if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(x)) ton = true;
                if (!ton || host == null || !host.equalsIgnoreCase(r.getOrigin().getHost())) {
                    r.deny();
                } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    r.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
                } else {
                    wartet = r;
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, MIKRO);
                }
            }
        });
        web.addJavascriptInterface(new Bruecke(), "TrainNative");
        web.loadUrl(start);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] rechte, int[] ergebnis) {
        if (code != MIKRO || wartet == null) return;
        if (ergebnis.length > 0 && ergebnis[0] == PackageManager.PERMISSION_GRANTED) wartet.grant(new String[]{PermissionRequest.RESOURCE_AUDIO_CAPTURE});
        else wartet.deny();
        wartet = null;
    }

    private final Runnable pauseUm = () -> {
        // Ist die App offen, piept sie selbst. Sonst kommt eine Meldung.
        if (sichtbar) return;
        getSystemService(NotificationManager.class).notify(PAUSE_ID, new Notification.Builder(this, Erinnerung.KANAL_PAUSE)
                .setSmallIcon(R.drawable.ic_launcher_foreground).setContentTitle("Zeit ist um").setContentText(pauseText)
                .setContentIntent(Erinnerung.oeffnen(this)).setAutoCancel(true).setTimeoutAfter(300000).build());
    };

    /** Wird aus der Web-App aufgerufen. */
    private class Bruecke {
        @JavascriptInterface
        public void erinnerungen(String plan) {
            Erinnerung.speichern(getApplicationContext(), plan);
        }

        @JavascriptInterface
        public void erlauben() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, MELDUNG);
            });
        }

        @JavascriptInterface
        public void pauseStart(double ms, String text) {
            runOnUiThread(() -> {
                pauseText = text;
                uhr.removeCallbacks(pauseUm);
                uhr.postDelayed(pauseUm, (long) ms);
            });
        }

        @JavascriptInterface
        public void pauseStopp() {
            runOnUiThread(() -> uhr.removeCallbacks(pauseUm));
        }

        @JavascriptInterface
        public void wach(boolean an) {
            runOnUiThread(() -> {
                if (an) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void vibriere(int ms) {
            Vibrator v = getSystemService(Vibrator.class);
            if (v != null) v.vibrate(VibrationEffect.createOneShot(Math.max(1, Math.min(ms, 1000)), VibrationEffect.DEFAULT_AMPLITUDE));
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        sichtbar = true;
        getSystemService(NotificationManager.class).cancel(PAUSE_ID);
    }

    @Override
    protected void onPause() {
        sichtbar = false;
        super.onPause();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.zurueck?window.zurueck():false", r -> {
            if (!"true".equals(r)) moveTaskToBack(true);
        });
    }

    @Override
    protected void onDestroy() {
        uhr.removeCallbacks(pauseUm);
        web.destroy();
        super.onDestroy();
    }
}
