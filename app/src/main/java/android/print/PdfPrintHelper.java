package android.print;

import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;

public class PdfPrintHelper {
    public interface PdfCallback {
        void onSuccess();
        void onFailure(String error);
    }

    public static void print(final PrintDocumentAdapter adapter, final PrintAttributes attributes, final ParcelFileDescriptor pfd, final PdfCallback callback) {
        adapter.onLayout(null, attributes, new CancellationSignal(), 
            new PrintDocumentAdapter.LayoutResultCallback() {
                @Override
                public void onLayoutFinished(PrintDocumentInfo info, boolean changed) {
                    adapter.onWrite(new PageRange[]{PageRange.ALL_PAGES}, pfd, new CancellationSignal(), 
                        new PrintDocumentAdapter.WriteResultCallback() {
                            @Override
                            public void onWriteFinished(PageRange[] pages) {
                                callback.onSuccess();
                            }

                            @Override
                            public void onWriteFailed(CharSequence error) {
                                callback.onFailure(error != null ? error.toString() : "Write failed");
                            }
                        });
                }

                @Override
                public void onLayoutFailed(CharSequence error) {
                    callback.onFailure(error != null ? error.toString() : "Layout failed");
                }
            }, null);
    }
}
