package com.braindump.app;

import android.content.Context;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/** Sends finished recordings to Supabase: storage upload, entry row, then asks the organizer to process it. */
final class Uploader {
    private Uploader() {}

    static File pendingDir(Context ctx) {
        File dir = new File(ctx.getFilesDir(), "pending");
        //noinspection ResultOfMethodCallIgnored
        dir.mkdirs();
        return dir;
    }

    static void flushPendingAsync(Context ctx) {
        Context app = ctx.getApplicationContext();
        new Thread(() -> flushPending(app)).start();
    }

    /** Uploads every queued recording, oldest first. Returns false if any is still waiting. */
    static synchronized boolean flushPending(Context ctx) {
        if (!SessionStore.isSignedIn(ctx)) return false;
        File[] files = pendingDir(ctx).listFiles((d, name) -> name.endsWith(".wav"));
        if (files == null) return true;
        Arrays.sort(files, (a, b) -> Long.compare(a.lastModified(), b.lastModified()));
        for (File f : files) {
            try {
                upload(ctx, f);
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            } catch (Exception e) {
                return false;
            }
        }
        return true;
    }

    private static void upload(Context ctx, File file) throws Exception {
        String id = file.getName().replace(".wav", "");
        String base = SessionStore.url(ctx);
        String anon = SessionStore.anonKey(ctx);
        String token = SessionStore.accessToken(ctx);
        String userId = SessionStore.userId(ctx);
        if (base == null || userId == null) throw new IllegalStateException("Not signed in");
        String path = userId + "/" + id + ".wav";

        // 1. audio -> private bucket
        HttpURLConnection up = open(base + "/storage/v1/object/captures/" + path, token, anon, "audio/wav");
        up.setRequestProperty("x-upsert", "true");
        up.setFixedLengthStreamingMode(file.length());
        try (InputStream in = new FileInputStream(file); OutputStream out = up.getOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
        check(up, "upload");

        // 2. entry row (idempotent on id)
        HttpURLConnection ins = open(base + "/rest/v1/entries", token, anon, "application/json");
        ins.setRequestProperty("Prefer", "resolution=ignore-duplicates,return=minimal");
        write(ins, new JSONObject().put("id", id).put("audio_path", path));
        check(ins, "save");

        // 3. organize now; if this fails the app retries pending entries when opened
        try {
            HttpURLConnection fn = open(base + "/functions/v1/process-entry", token, anon, "application/json");
            fn.setReadTimeout(130000); // longer than process-entry's 110 s Gemini timeout
            write(fn, new JSONObject().put("entry_id", id));
            fn.getResponseCode();
            fn.disconnect();
        } catch (Exception ignored) {
            // best effort
        }
    }

    private static HttpURLConnection open(String url, String token, String anon, String type) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setRequestMethod("POST");
        c.setConnectTimeout(15000);
        c.setReadTimeout(60000);
        c.setDoOutput(true);
        c.setRequestProperty("Authorization", "Bearer " + token);
        c.setRequestProperty("apikey", anon);
        c.setRequestProperty("Content-Type", type);
        return c;
    }

    private static void write(HttpURLConnection c, JSONObject body) throws Exception {
        try (OutputStream out = c.getOutputStream()) {
            out.write(body.toString().getBytes(StandardCharsets.UTF_8));
        }
    }

    private static void check(HttpURLConnection c, String step) throws Exception {
        int code = c.getResponseCode();
        String body = Http.readBody(c);
        c.disconnect();
        if (code >= 300 && code != 409) throw new IllegalStateException(step + " failed (" + code + "): " + body);
    }
}
