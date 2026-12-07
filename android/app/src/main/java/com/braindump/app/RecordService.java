package com.braindump.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import androidx.core.app.NotificationCompat;

import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.util.UUID;

/** Records the microphone in the background (foreground service), then hands the WAV to Uploader. */
public class RecordService extends Service {
    static final String ACTION_START = "com.braindump.app.START";
    static final String ACTION_STOP = "com.braindump.app.STOP";
    static final String ACTION_CANCEL = "com.braindump.app.CANCEL";

    enum State { IDLE, RECORDING, SENDING, SENT, QUEUED, CANCELED }

    static volatile State state = State.IDLE;

    private static final String CHANNEL = "recording";
    private static final int NOTIFICATION_ID = 1;
    private static final int RATE = 16000;
    private static final long MAX_MS = 10 * 60 * 1000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private AudioRecord recorder;
    private Thread worker;
    private File file;
    private volatile long bytes;
    private long startedAt;

    @Override
    public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_START.equals(action)) start();
        else if (ACTION_STOP.equals(action)) stopAndSend();
        else if (ACTION_CANCEL.equals(action)) cancel();
        else if (state != State.RECORDING) stopSelf();
        return START_NOT_STICKY;
    }

    private void start() {
        if (state == State.RECORDING) return;
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NOTIFICATION_ID, notification(getString(R.string.rec_recording), true), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE);
        } else {
            startForeground(NOTIFICATION_ID, notification(getString(R.string.rec_recording), true));
        }
        try {
            int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            //noinspection MissingPermission (checked by QuickRecordActivity)
            recorder = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, RATE));
            file = new File(Uploader.pendingDir(this), UUID.randomUUID() + ".wav.part");
            bytes = 0;
            recorder.startRecording();
        } catch (Exception e) {
            finishWith(State.IDLE);
            return;
        }
        startedAt = System.currentTimeMillis();
        state = State.RECORDING;
        DumpWidget.updateAll(this);

        final AudioRecord rec = recorder;
        final File out = file;
        worker = new Thread(() -> {
            byte[] buf = new byte[4096];
            try (OutputStream os = new BufferedOutputStream(new FileOutputStream(out))) {
                os.write(new byte[44]); // header written on stop
                while (state == State.RECORDING) {
                    int n = rec.read(buf, 0, buf.length);
                    if (n > 0) {
                        os.write(buf, 0, n);
                        bytes += n;
                    }
                }
            } catch (Exception ignored) {
                // file is checked on stop
            }
        });
        worker.start();
        main.postDelayed(this::stopAndSend, MAX_MS);
    }

    /** Stops capturing; returns the finished file or null if there is nothing worth sending. */
    private File stopRecording() {
        if (state != State.RECORDING) return null;
        main.removeCallbacksAndMessages(null);
        state = State.SENDING;
        try { recorder.stop(); } catch (Exception ignored) { }
        try { worker.join(2000); } catch (InterruptedException ignored) { }
        recorder.release();
        recorder = null;

        boolean tooShort = System.currentTimeMillis() - startedAt < 700 || bytes < RATE; // < ~0.5 s of audio
        if (tooShort) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
            return null;
        }
        try (RandomAccessFile raf = new RandomAccessFile(file, "rw")) {
            raf.write(wavHeader(bytes));
        } catch (Exception e) {
            return null;
        }
        File done = new File(file.getPath().replace(".part", ""));
        return file.renameTo(done) ? done : null;
    }

    private void stopAndSend() {
        File done = stopRecording();
        if (done == null) {
            finishWith(State.IDLE);
            return;
        }
        DumpWidget.updateAll(this);
        notify(getString(R.string.rec_sending), false);
        new Thread(() -> {
            boolean ok = Uploader.flushPending(this);
            main.post(() -> finishWith(ok ? State.SENT : State.QUEUED));
        }).start();
    }

    private void cancel() {
        if (state == State.RECORDING) {
            File f = stopRecording();
            if (f != null) //noinspection ResultOfMethodCallIgnored
                f.delete();
            finishWith(State.CANCELED);
            return;
        }
        finishWith(State.IDLE);
    }

    private void finishWith(State end) {
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
        showResult(this, end);
    }

    /** Shows a final state on the widget for a moment, then goes back to idle. */
    static void showResult(Context ctx, State end) {
        state = end;
        final Context app = ctx.getApplicationContext();
        DumpWidget.updateAll(app);
        if (end != State.IDLE) {
            new Handler(Looper.getMainLooper()).postDelayed(() -> {
                if (state == end) {
                    state = State.IDLE;
                    DumpWidget.updateAll(app);
                }
            }, 4000);
        }
    }

    private void notify(String text, boolean recording) {
        getSystemService(NotificationManager.class).notify(NOTIFICATION_ID, notification(text, recording));
    }

    private Notification notification(String text, boolean recording) {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, getString(R.string.rec_channel), NotificationManager.IMPORTANCE_LOW));
        }
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
                .setSmallIcon(R.drawable.ic_mic)
                .setContentTitle("braindump")
                .setContentText(text)
                .setOngoing(recording)
                .setSilent(true);
        if (recording) {
            b.setContentIntent(service(ACTION_STOP, 1))
             .addAction(0, getString(R.string.rec_stop), service(ACTION_STOP, 1))
             .addAction(0, getString(R.string.rec_cancel), service(ACTION_CANCEL, 2))
             .setUsesChronometer(true);
        }
        return b.build();
    }

    private PendingIntent service(String action, int code) {
        Intent i = new Intent(this, RecordService.class).setAction(action);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static byte[] wavHeader(long dataLen) {
        byte[] h = new byte[44];
        long byteRate = RATE * 2L;
        put(h, 0, "RIFF"); le32(h, 4, 36 + dataLen); put(h, 8, "WAVE");
        put(h, 12, "fmt "); le32(h, 16, 16); le16(h, 20, 1); le16(h, 22, 1);
        le32(h, 24, RATE); le32(h, 28, byteRate); le16(h, 32, 2); le16(h, 34, 16);
        put(h, 36, "data"); le32(h, 40, dataLen);
        return h;
    }

    private static void put(byte[] b, int off, String s) { for (int i = 0; i < 4; i++) b[off + i] = (byte) s.charAt(i); }
    private static void le16(byte[] b, int off, int v) { b[off] = (byte) v; b[off + 1] = (byte) (v >> 8); }
    private static void le32(byte[] b, int off, long v) { for (int i = 0; i < 4; i++) b[off + i] = (byte) (v >> (8 * i)); }
}
