package com.braindump.app;

import android.graphics.Color;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeSessionPlugin.class);
        super.onCreate(savedInstanceState);
        // The app is always black, so the system bar icons are always light.
        SystemBarStyle bars = SystemBarStyle.dark(Color.TRANSPARENT);
        EdgeToEdge.enable(this, bars, bars);
    }

    @Override
    public void onResume() {
        super.onResume();
        // Recordings that couldn't be sent (offline) go out when the app is opened.
        Uploader.flushPendingAsync(this);
    }
}
