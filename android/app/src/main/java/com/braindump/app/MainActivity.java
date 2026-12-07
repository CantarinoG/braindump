package com.braindump.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeSessionPlugin.class);
        registerPlugin(AppThemePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    public void onResume() {
        super.onResume();
        // Recordings that couldn't be sent (offline) go out when the app is opened.
        Uploader.flushPendingAsync(this);
    }
}
