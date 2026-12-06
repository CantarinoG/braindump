package com.braindump.app;

import android.content.Intent;
import android.os.Bundle;
import android.text.Editable;
import android.text.TextWatcher;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

/** Small dialog opened from the widget (or the "Type a thought" shortcut) to send a typed dump without opening the app. */
public class QuickTextActivity extends AppCompatActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (!SessionStore.isSignedIn(this)) {
            Toast.makeText(this, R.string.widget_sign_in, Toast.LENGTH_LONG).show();
            openApp();
            return;
        }
        setContentView(R.layout.activity_quick_text);
        getWindow().setLayout(WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.WRAP_CONTENT);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_VISIBLE);

        EditText input = findViewById(R.id.quick_text);
        Button send = findViewById(R.id.quick_send);
        send.setEnabled(false);
        input.addTextChangedListener(new TextWatcher() {
            @Override public void beforeTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void onTextChanged(CharSequence s, int a, int b, int c) {}
            @Override public void afterTextChanged(Editable s) { send.setEnabled(s.toString().trim().length() > 0); }
        });
        input.setOnEditorActionListener((v, actionId, event) -> {
            if (actionId == EditorInfo.IME_ACTION_SEND && send.isEnabled()) { send.performClick(); return true; }
            return false;
        });
        input.requestFocus();

        send.setOnClickListener(v -> send(input.getText().toString().trim()));
        findViewById(R.id.quick_open_app).setOnClickListener(v -> openApp());
    }

    private void send(String text) {
        try {
            Uploader.queueText(this, text);
        } catch (Exception e) {
            Toast.makeText(this, e.getMessage(), Toast.LENGTH_LONG).show();
            return;
        }
        Toast.makeText(this, R.string.quick_sent, Toast.LENGTH_SHORT).show();
        final android.content.Context app = getApplicationContext();
        boolean recording = RecordService.state == RecordService.State.RECORDING;
        if (!recording) {
            RecordService.state = RecordService.State.SENDING;
            DumpWidget.updateAll(app);
        }
        new Thread(() -> {
            if (recording) { Uploader.flushPending(app); return; } // the recording owns the widget label
            boolean ok = Uploader.flushPending(app);
            new android.os.Handler(android.os.Looper.getMainLooper()).post(() ->
                RecordService.showResult(app, ok ? RecordService.State.SENT : RecordService.State.QUEUED));
        }).start();
        finish();
    }

    private void openApp() {
        startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finish();
    }
}
