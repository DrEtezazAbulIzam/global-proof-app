package com.medtechle.globalproof;

import android.os.Build;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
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
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && getBridge() != null) {
            WebView web = getBridge().getWebView();
            if (web != null) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        }
    }
}
