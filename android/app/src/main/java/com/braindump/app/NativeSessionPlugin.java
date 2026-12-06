package com.braindump.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Storage adapter for supabase-js backed by SessionStore, so the widget shares the app's login. */
@CapacitorPlugin(name = "NativeSession")
public class NativeSessionPlugin extends Plugin {

    @PluginMethod
    public void configure(PluginCall call) {
        SessionStore.configure(getContext(), call.getString("url"), call.getString("anonKey"));
        Uploader.flushPendingAsync(getContext());
        call.resolve();
    }

    @PluginMethod
    public void getItem(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("value", SessionStore.getItem(getContext(), call.getString("key")));
        call.resolve(ret);
    }

    @PluginMethod
    public void setItem(PluginCall call) {
        SessionStore.setItem(getContext(), call.getString("key"), call.getString("value"));
        DumpWidget.updateAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void removeItem(PluginCall call) {
        SessionStore.removeItem(getContext(), call.getString("key"));
        DumpWidget.updateAll(getContext());
        call.resolve();
    }
}
