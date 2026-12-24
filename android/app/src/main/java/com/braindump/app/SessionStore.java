package com.braindump.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/**
 * Supabase auth storage shared by the web app (through NativeSessionPlugin) and the native widget.
 * supabase-js keeps its session JSON here, so whichever side refreshes the token, the other one
 * reads the fresh one, and a rotated refresh token is never reused.
 */
public final class SessionStore {
    private static final String PREFS = "braindump_auth";
    private static final String KEY_URL = "__supabase_url";
    private static final String KEY_ANON = "__supabase_anon_key";

    private SessionStore() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static String getItem(Context ctx, String key) { return prefs(ctx).getString(key, null); }
    public static void setItem(Context ctx, String key, String value) { prefs(ctx).edit().putString(key, value).commit(); }
    public static void removeItem(Context ctx, String key) { prefs(ctx).edit().remove(key).commit(); }

    public static void configure(Context ctx, String url, String anonKey) {
        SharedPreferences.Editor edit = prefs(ctx).edit().putString(KEY_URL, url).putString(KEY_ANON, anonKey);
        // A login saved for another Supabase project (before braindump moved) must never be sent to this one.
        for (String key : prefs(ctx).getAll().keySet()) {
            if (key.endsWith("-auth-token") && !key.equals(keyFor(url))) edit.remove(key);
        }
        edit.commit();
    }

    public static String url(Context ctx) { return prefs(ctx).getString(KEY_URL, null); }
    public static String anonKey(Context ctx) { return prefs(ctx).getString(KEY_ANON, null); }

    /** The storage key supabase-js uses for the session ("sb-<ref>-auth-token"). */
    private static String sessionKey(Context ctx) {
        String url = url(ctx);
        if (url == null) return null;
        String key = keyFor(url);
        return prefs(ctx).contains(key) ? key : null;
    }

    private static String keyFor(String url) {
        return "sb-" + java.net.URI.create(url).getHost().split("\\.")[0] + "-auth-token";
    }

    public static boolean isSignedIn(Context ctx) {
        return url(ctx) != null && sessionKey(ctx) != null;
    }

    /** Signed-in user id, or null. */
    public static synchronized String userId(Context ctx) {
        JSONObject s = session(ctx);
        JSONObject user = s == null ? null : s.optJSONObject("user");
        return user == null ? null : user.optString("id", null);
    }

    private static JSONObject session(Context ctx) {
        String key = sessionKey(ctx);
        if (key == null) return null;
        try {
            return new JSONObject(getItem(ctx, key));
        } catch (Exception e) {
            return null;
        }
    }

    /** A valid access token, refreshing it (and storing the rotated session) when it is about to expire. */
    public static synchronized String accessToken(Context ctx) throws Exception {
        JSONObject s = session(ctx);
        if (s == null) throw new IllegalStateException("Not signed in");
        long expiresAt = s.optLong("expires_at", 0);
        if (expiresAt - 60 > System.currentTimeMillis() / 1000) return s.getString("access_token");

        HttpURLConnection conn = (HttpURLConnection) new URL(url(ctx) + "/auth/v1/token?grant_type=refresh_token").openConnection();
        conn.setRequestMethod("POST");
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        conn.setDoOutput(true);
        conn.setRequestProperty("apikey", anonKey(ctx));
        conn.setRequestProperty("Content-Type", "application/json");
        try (OutputStream out = conn.getOutputStream()) {
            out.write(new JSONObject().put("refresh_token", s.getString("refresh_token")).toString().getBytes(StandardCharsets.UTF_8));
        }
        int code = conn.getResponseCode();
        String body = Http.readBody(conn);
        if (code != 200) throw new IllegalStateException("Session refresh failed (" + code + ")");

        JSONObject fresh = new JSONObject(body);
        if (!fresh.has("expires_at")) fresh.put("expires_at", System.currentTimeMillis() / 1000 + fresh.optLong("expires_in", 3600));
        setItem(ctx, sessionKey(ctx), fresh.toString());
        return fresh.getString("access_token");
    }
}
