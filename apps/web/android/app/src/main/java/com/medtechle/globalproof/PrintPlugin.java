package com.medtechle.globalproof;

import android.content.Context;
import android.graphics.Color;
import android.print.PdfSaver;
import java.io.File;
import com.getcapacitor.JSObject;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The report page printed by Android (window.print() does nothing inside the app):
 * the system print screen opens, with "Save as PDF" and the person's printers.
 */
@CapacitorPlugin(name = "Printer")
public class PrintPlugin extends Plugin {
    @PluginMethod
    public void print(PluginCall call) {
        String name = call.getString("name", "Global-Proof report");
        getActivity().runOnUiThread(() -> {
            try {
                WebView web = getBridge().getWebView();
                PrintManager pm = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                web.setBackgroundColor(Color.WHITE); // page margins: white, not the app's purple
                PrintDocumentAdapter adapter = web.createPrintDocumentAdapter(name);
                PrintAttributes attrs = new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build();
                pm.print(name, adapter, attrs);
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage());
            }
        });
    }

    /**
     * The report page saved straight into a PDF file (no print screen): A4, white page.
     * Resolves with the file's path in the app's cache; the app then copies it into Documents/Global-Proof.
     */
    @PluginMethod
    public void savePdf(PluginCall call) {
        String name = call.getString("name", "Global-Proof report");
        getActivity().runOnUiThread(() -> {
            WebView web = getBridge().getWebView();
            try {
                // the page margins show the WebView's own colour (the app's purple): white while saving
                web.setBackgroundColor(Color.WHITE);
                File out = new File(getContext().getCacheDir(), name.replaceAll("[^\\p{L}\\p{N} ._-]", "_") + ".pdf");
                PrintAttributes attrs = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 600, 600))
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS).build();
                PdfSaver.save(web.createPrintDocumentAdapter(name), attrs, out, new PdfSaver.Done() {
                    @Override public void ok(File f) {
                        getActivity().runOnUiThread(() -> web.setBackgroundColor(Color.parseColor("#311B42")));
                        JSObject r = new JSObject(); r.put("path", f.getAbsolutePath()); call.resolve(r);
                    }
                    @Override public void fail(String why) {
                        getActivity().runOnUiThread(() -> web.setBackgroundColor(Color.parseColor("#311B42")));
                        call.reject(why);
                    }
                });
            } catch (Throwable e) {
                // (an Android that refuses saving directly: the app falls back to the print screen)
                web.setBackgroundColor(Color.parseColor("#311B42"));
                call.reject(String.valueOf(e));
            }
        });
    }
}
