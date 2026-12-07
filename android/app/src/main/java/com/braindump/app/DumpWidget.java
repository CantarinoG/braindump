package com.braindump.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;

/** Home screen widget: tap the mic to record a dump in the background (✕ cancels it), tap the text to type one. */
public class DumpWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        manager.updateAppWidget(ids, views(context));
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, DumpWidget.class));
        if (ids.length > 0) manager.updateAppWidget(ids, views(context));
    }

    private static RemoteViews views(Context ctx) {
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_dump);
        RecordService.State state = RecordService.state;

        int label;
        if (!SessionStore.isSignedIn(ctx)) label = R.string.widget_sign_in;
        else switch (state) {
            case RECORDING: label = R.string.widget_recording; break;
            case SENDING: label = R.string.widget_sending; break;
            case SENT: label = R.string.widget_sent; break;
            case QUEUED: label = R.string.widget_queued; break;
            case CANCELED: label = R.string.widget_canceled; break;
            default: label = R.string.widget_idle;
        }
        v.setTextViewText(R.id.widget_label, ctx.getString(label));

        boolean recording = state == RecordService.State.RECORDING;
        v.setImageViewResource(R.id.widget_mic, recording ? R.drawable.ic_stop : R.drawable.ic_mic);
        v.setInt(R.id.widget_mic, "setBackgroundResource", recording ? R.drawable.widget_mic_bg_on : R.drawable.widget_mic_bg);
        v.setViewVisibility(R.id.widget_cancel, recording ? View.VISIBLE : View.GONE);

        // The service is already running in the foreground while recording, so it can take this directly.
        Intent cancel = new Intent(ctx, RecordService.class).setAction(RecordService.ACTION_CANCEL);
        v.setOnClickPendingIntent(R.id.widget_cancel, PendingIntent.getService(ctx, 2, cancel, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));

        Intent type = new Intent(ctx, QuickTextActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.widget_label, PendingIntent.getActivity(ctx, 0, type, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));

        Intent record = new Intent(ctx, QuickRecordActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_ANIMATION);
        v.setOnClickPendingIntent(R.id.widget_mic, PendingIntent.getActivity(ctx, 1, record, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        return v;
    }
}
