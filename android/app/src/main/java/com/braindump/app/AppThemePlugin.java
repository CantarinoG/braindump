package com.braindump.app;

import android.view.Window;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the web app's light/dark choice drive the system bar icons (dark icons on light, light on dark). */
@CapacitorPlugin(name = "AppTheme")
public class AppThemePlugin extends com.getcapacitor.Plugin {

    @PluginMethod
    public void setDark(PluginCall call) {
        boolean dark = Boolean.TRUE.equals(call.getBoolean("dark", false));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
            bars.setAppearanceLightStatusBars(!dark);
            bars.setAppearanceLightNavigationBars(!dark);
            window.getDecorView().setBackgroundColor(dark ? 0xFF0C1118 : 0xFFF3F6FA);
        });
        call.resolve();
    }
}
