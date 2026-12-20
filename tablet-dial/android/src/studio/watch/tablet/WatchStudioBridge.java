package studio.watch.tablet;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Log;
import android.webkit.JavascriptInterface;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

/* Saves the page's downloads into the tablet's Downloads folder and copies the spec,
 * because a WebView has no browser download bar or clipboard promise by default. */
public class WatchStudioBridge {
    private static final String TAG = "WatchStudioTablet";
    private final Activity activity;

    public WatchStudioBridge(Activity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public boolean saveFile(String filename, String mime, String text) {
        String safe = sanitize(filename, "watch-studio-dial.txt");
        String type = cleanMime(mime, safe);
        byte[] bytes = (text == null ? "" : text).getBytes(StandardCharsets.UTF_8);
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                return saveToDownloads(safe, type, bytes);
            }
            return saveLegacy(safe, bytes);
        } catch (Exception err) {
            Log.e(TAG, "Could not save " + safe, err);
            return false;
        }
    }

    @JavascriptInterface
    public boolean copyText(String text) {
        try {
            ClipboardManager clipboard = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
            if (clipboard == null) return false;
            clipboard.setPrimaryClip(ClipData.newPlainText("Dial spec", text == null ? "" : text));
            return true;
        } catch (Exception err) {
            Log.e(TAG, "Could not copy the spec", err);
            return false;
        }
    }

    private boolean saveToDownloads(String name, String type, byte[] bytes) throws Exception {
        ContentResolver resolver = activity.getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, type);
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Watch Studio");
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) return false;
        OutputStream out = null;
        try {
            out = resolver.openOutputStream(uri);
            if (out == null) {
                resolver.delete(uri, null, null);
                return false;
            }
            out.write(bytes);
            out.flush();
        } catch (Exception err) {
            try { if (out != null) out.close(); } catch (Exception ignored) { }
            resolver.delete(uri, null, null);
            throw err;
        } finally {
            try { if (out != null) out.close(); } catch (Exception ignored) { }
        }
        ContentValues done = new ContentValues();
        done.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(uri, done, null, null);
        return true;
    }

    private boolean saveLegacy(String name, byte[] bytes) throws Exception {
        File dir;
        if (activity.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED) {
            dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), "Watch Studio");
        } else {
            dir = new File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), "");
        }
        if (!dir.exists() && !dir.mkdirs()) return false;
        File outFile = new File(dir, name);
        try (FileOutputStream fos = new FileOutputStream(outFile)) {
            fos.write(bytes);
        }
        return true;
    }

    private static String sanitize(String name, String fallback) {
        if (name == null) return fallback;
        String clean = name.replaceAll("[\\\\/:*?\"<>|\\r\\n]", "_").trim();
        return clean.length() == 0 ? fallback : clean;
    }

    private static String cleanMime(String mime, String filename) {
        /* The Downloads provider appends .json to a file named .watchlib or .watchshelf when its
         * MIME type is application/json. Octet-stream keeps the extension the page chose. */
        String lower = filename.toLowerCase();
        if (lower.endsWith(".watchlib") || lower.endsWith(".watchshelf")) return "application/octet-stream";
        if (mime == null || mime.trim().length() == 0) return "application/octet-stream";
        int semi = mime.indexOf(';');
        String type = (semi >= 0 ? mime.substring(0, semi) : mime).trim();
        return type.length() == 0 ? "application/octet-stream" : type;
    }
}
