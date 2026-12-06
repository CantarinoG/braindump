package com.braindump.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.widget.Toast;

import androidx.core.content.ContextCompat;

import java.util.ArrayList;
import java.util.List;

/**
 * Invisible trampoline used by the widget and the app shortcut. Starting the microphone service from
 * a (briefly) visible activity is what Android 14+ requires; it also asks for permissions the first time.
 */
public class QuickRecordActivity extends Activity {
    private static final int REQ = 7;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (RecordService.state == RecordService.State.RECORDING) {
            startService(new Intent(this, RecordService.class).setAction(RecordService.ACTION_STOP));
            finish();
            return;
        }
        if (!SessionStore.isSignedIn(this)) {
            Toast.makeText(this, R.string.widget_sign_in, Toast.LENGTH_LONG).show();
            startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            finish();
            return;
        }

        List<String> missing = new ArrayList<>();
        if (!granted(Manifest.permission.RECORD_AUDIO)) missing.add(Manifest.permission.RECORD_AUDIO);
        if (Build.VERSION.SDK_INT >= 33 && !granted(Manifest.permission.POST_NOTIFICATIONS)) missing.add(Manifest.permission.POST_NOTIFICATIONS);
        if (missing.isEmpty()) startRecording();
        else requestPermissions(missing.toArray(new String[0]), REQ);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (granted(Manifest.permission.RECORD_AUDIO)) startRecording();
        else {
            Toast.makeText(this, R.string.widget_need_mic, Toast.LENGTH_LONG).show();
            finish();
        }
    }

    private boolean granted(String permission) {
        return ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED;
    }

    private void startRecording() {
        ContextCompat.startForegroundService(this, new Intent(this, RecordService.class).setAction(RecordService.ACTION_START));
        finish();
        overridePendingTransition(0, 0);
    }
}
