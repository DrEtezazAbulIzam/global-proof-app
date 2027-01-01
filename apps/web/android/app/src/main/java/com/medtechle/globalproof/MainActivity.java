package com.medtechle.globalproof;

import android.os.Build;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PrintPlugin.class);
        super.onCreate(savedInstanceState);
        // keep the page working at full speed when the app is in the background, so a running check continues
        // the app's own pages are cross-origin isolated (as on the website), so the checking model can use
        // several processor cores instead of one: the same two headers the website sends
        if (getBridge() != null) {
            getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
                @Override
                public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                    WebResourceResponse r = super.shouldInterceptRequest(view, request);
                    if (r != null && "localhost".equals(request.getUrl().getHost())) {
                        Map<String, String> h = new HashMap<>();
                        if (r.getResponseHeaders() != null) h.putAll(r.getResponseHeaders());
                        h.put("Cross-Origin-Opener-Policy", "same-origin");
                        h.put("Cross-Origin-Embedder-Policy", "require-corp");
                        h.put("Cross-Origin-Resource-Policy", "same-origin");
                        r.setResponseHeaders(h);
                    }
                    return r;
                }
            });
        }
        // pinch to zoom the page with two fingers (as in a browser), without the old +/- buttons on screen;
        // the same as "zoomEnabled" in capacitor.config.json, set here too so it holds whatever the config
        if (getBridge() != null && getBridge().getWebView() != null) {
            WebSettings ws = getBridge().getWebView().getSettings();
            ws.setSupportZoom(true);
            ws.setBuiltInZoomControls(true);
            ws.setDisplayZoomControls(false);
            // the phone's font size (Settings > Display) enlarges all text; the app's text is already large, so the
            // enlargement is held between 100 % and 110 % — above that, lists, choices and the report overflowed
            ws.setTextZoom(Math.max(100, Math.min(ws.getTextZoom(), 110)));
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && getBridge() != null) {
            WebView web = getBridge().getWebView();
            if (web != null) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        }
    }
}
