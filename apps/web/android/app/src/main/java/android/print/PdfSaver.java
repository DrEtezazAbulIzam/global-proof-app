package android.print;

import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import java.io.File;

/**
 * Writes what a PrintDocumentAdapter prints (the report page) straight into a PDF file, with no print screen.
 * It lives in android.print because the layout and write callbacks can only be made from this package.
 */
public class PdfSaver {
    public interface Done { void ok(File file); void fail(String why); }

    public static void save(PrintDocumentAdapter adapter, PrintAttributes attrs, File out, Done done) {
        adapter.onLayout(null, attrs, null, new PrintDocumentAdapter.LayoutResultCallback() {
            @Override
            public void onLayoutFinished(PrintDocumentInfo info, boolean changed) {
                try {
                    ParcelFileDescriptor fd = ParcelFileDescriptor.open(out,
                        ParcelFileDescriptor.MODE_CREATE | ParcelFileDescriptor.MODE_TRUNCATE | ParcelFileDescriptor.MODE_READ_WRITE);
                    adapter.onWrite(new PageRange[]{PageRange.ALL_PAGES}, fd, new CancellationSignal(), new PrintDocumentAdapter.WriteResultCallback() {
                        @Override
                        public void onWriteFinished(PageRange[] pages) {
                            try { fd.close(); } catch (Exception ignored) { }
                            adapter.onFinish();
                            done.ok(out);
                        }
                        @Override
                        public void onWriteFailed(CharSequence error) {
                            try { fd.close(); } catch (Exception ignored) { }
                            done.fail(String.valueOf(error));
                        }
                    });
                } catch (Throwable e) { done.fail(String.valueOf(e)); }
            }
            @Override
            public void onLayoutFailed(CharSequence error) { done.fail(String.valueOf(error)); }
        }, null);
    }
}
