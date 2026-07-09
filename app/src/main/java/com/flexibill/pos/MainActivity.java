package com.flexibill.pos;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;

import java.io.File;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.Date;

public class MainActivity extends AppCompatActivity {

    private WebView mWebView;
    private ValueCallback<Uri[]> mUploadMessage;
    private static final int REQUEST_SELECT_FILE = 100;
    
    private String mCameraPhotoPath;
    private Uri mCameraPhotoUri;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        mWebView = findViewById(R.id.webview);

        // Request Camera & Bluetooth permissions at startup for compatibility
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
            java.util.List<String> list = new java.util.ArrayList<>();
            if (checkSelfPermission(android.Manifest.permission.CAMERA) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                list.add(android.Manifest.permission.CAMERA);
            }
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
                if (checkSelfPermission(android.Manifest.permission.BLUETOOTH_CONNECT) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    list.add(android.Manifest.permission.BLUETOOTH_CONNECT);
                }
            } else {
                if (checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    list.add(android.Manifest.permission.ACCESS_FINE_LOCATION);
                }
            }
            if (!list.isEmpty()) {
                requestPermissions(list.toArray(new String[0]), 1);
            }
        }

        WebSettings settings = mWebView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        
        // Enable database/storage context access for local file:/// assets
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);

        // Inject native print interface
        mWebView.addJavascriptInterface(new WebPrintInterface(), "AndroidPrint");

        // Handle back button navigation using modern OnBackPressedDispatcher
        getOnBackPressedDispatcher().addCallback(this, new androidx.activity.OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (mWebView.canGoBack()) {
                    mWebView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        // Handle JS alerts/logs and file chooser delegation (Camera + Gallery)
        mWebView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView webView, 
                    ValueCallback<Uri[]> filePathCallback, 
                    FileChooserParams fileChooserParams) {
                if (mUploadMessage != null) {
                    mUploadMessage.onReceiveValue(null);
                }
                mUploadMessage = filePathCallback;

                // Create camera capture intent
                Intent takePictureIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                if (takePictureIntent.resolveActivity(getPackageManager()) != null) {
                    File photoFile = null;
                    try {
                        photoFile = createImageFile();
                        takePictureIntent.putExtra("PhotoPath", mCameraPhotoPath);
                    } catch (IOException ex) {
                        ex.printStackTrace();
                    }

                    if (photoFile != null) {
                        mCameraPhotoUri = FileProvider.getUriForFile(MainActivity.this, 
                                "com.flexibill.pos.fileprovider", photoFile);
                        takePictureIntent.putExtra(MediaStore.EXTRA_OUTPUT, mCameraPhotoUri);
                    } else {
                        takePictureIntent = null;
                    }
                }

                // Create gallery picker intent
                Intent contentSelectionIntent = new Intent(Intent.ACTION_GET_CONTENT);
                contentSelectionIntent.addCategory(Intent.CATEGORY_OPENABLE);
                contentSelectionIntent.setType("image/*");

                Intent[] intentArray;
                if (takePictureIntent != null) {
                    intentArray = new Intent[]{takePictureIntent};
                } else {
                    intentArray = new Intent[0];
                }

                Intent chooserIntent = new Intent(Intent.ACTION_CHOOSER);
                chooserIntent.putExtra(Intent.EXTRA_INTENT, contentSelectionIntent);
                chooserIntent.putExtra(Intent.EXTRA_TITLE, "Select Image Source");
                chooserIntent.putExtra(Intent.EXTRA_INITIAL_INTENTS, intentArray);

                try {
                    startActivityForResult(chooserIntent, REQUEST_SELECT_FILE);
                } catch (Exception e) {
                    mUploadMessage = null;
                    return false;
                }
                return true;
            }
        });

        mWebView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                
                // Intercept UPI payment intents or RawBT print intents
                if (url.startsWith("upi:") || url.startsWith("rawbt:")) {
                    try {
                        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                        startActivity(intent);
                    } catch (Exception e) {
                        e.printStackTrace();
                    }
                    return true;
                }
                return false;
            }
        });

        // Load local HTML from assets folder
        mWebView.loadUrl("file:///android_asset/index.html");
    }

    private File createImageFile() throws IOException {
        // Create a unique temporary image file
        String timeStamp = new SimpleDateFormat("yyyyMMdd_HHmmss").format(new Date());
        String imageFileName = "JPEG_" + timeStamp + "_";
        File storageDir = getExternalCacheDir();
        File image = File.createTempFile(
            imageFileName,  /* prefix */
            ".jpg",         /* suffix */
            storageDir      /* directory */
        );
        mCameraPhotoPath = "file:" + image.getAbsolutePath();
        return image;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQUEST_SELECT_FILE) {
            if (mUploadMessage == null) return;
            
            Uri[] results = null;
            if (resultCode == RESULT_OK) {
                // If there's no data, it means camera captured the photo to mCameraPhotoUri
                if (data == null || data.getData() == null) {
                    if (mCameraPhotoUri != null) {
                        results = new Uri[]{ mCameraPhotoUri };
                    }
                } else {
                    String dataString = data.getDataString();
                    if (dataString != null) {
                        results = new Uri[]{ Uri.parse(dataString) };
                    }
                }
            } else {
                // Cancelled
                results = null;
            }
            
            mUploadMessage.onReceiveValue(results);
            mUploadMessage = null;
        }
    }

    private void saveWebViewToPdf(final String filename) {
        final PrintAttributes attributes = new PrintAttributes.Builder()
                .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                .setResolution(new PrintAttributes.Resolution("pdf", "pdf", 600, 600))
                .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                .build();

        final java.io.File cacheFile = new java.io.File(getCacheDir(), "temp_ledger.pdf");
        final PrintDocumentAdapter adapter = mWebView.createPrintDocumentAdapter("FlexiBill Ledger");
        
        try {
            final android.os.ParcelFileDescriptor pfd = android.os.ParcelFileDescriptor.open(cacheFile, 
                    android.os.ParcelFileDescriptor.MODE_CREATE | 
                    android.os.ParcelFileDescriptor.MODE_READ_WRITE | 
                    android.os.ParcelFileDescriptor.MODE_TRUNCATE);

            android.print.PdfPrintHelper.print(adapter, attributes, pfd, new android.print.PdfPrintHelper.PdfCallback() {
                @Override
                public void onSuccess() {
                    try {
                        pfd.close();
                        saveToDownloads(cacheFile, filename);
                    } catch (Exception e) {
                        e.printStackTrace();
                        showErrorToast("Error saving PDF: " + e.getMessage());
                    }
                }

                @Override
                public void onFailure(String error) {
                    showErrorToast("PDF generation failed: " + error);
                }
            });

        } catch (Exception e) {
            e.printStackTrace();
            showErrorToast("PDF creation failed: " + e.getMessage());
        }
    }

    private void saveToDownloads(java.io.File sourceFile, String displayName) {
        try {
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.Q) {
                android.content.ContentValues values = new android.content.ContentValues();
                values.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, displayName);
                values.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "application/pdf");
                values.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS);

                android.content.ContentResolver resolver = getContentResolver();
                Uri uri = resolver.insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri != null) {
                    java.io.OutputStream out = resolver.openOutputStream(uri);
                    java.io.InputStream in = new java.io.FileInputStream(sourceFile);
                    byte[] buffer = new byte[8192];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                    }
                    in.close();
                    out.flush();
                    out.close();
                    
                    android.widget.Toast.makeText(this, "PDF saved directly to Downloads folder!", android.widget.Toast.LENGTH_LONG).show();
                } else {
                    throw new IOException("Failed to create MediaStore entry.");
                }
            } else {
                java.io.File downloadsDir = android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS);
                if (!downloadsDir.exists()) {
                    downloadsDir.mkdirs();
                }
                java.io.File destFile = new java.io.File(downloadsDir, displayName);
                
                java.io.InputStream in = new java.io.FileInputStream(sourceFile);
                java.io.OutputStream out = new java.io.FileOutputStream(destFile);
                byte[] buffer = new byte[8192];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    out.write(buffer, 0, read);
                }
                in.close();
                out.flush();
                out.close();

                android.widget.Toast.makeText(this, "PDF saved to Downloads folder: " + displayName, android.widget.Toast.LENGTH_LONG).show();
            }
        } catch (Exception e) {
            e.printStackTrace();
            runOnUiThread(() -> android.widget.Toast.makeText(this, "Failed to save PDF: " + e.getMessage(), android.widget.Toast.LENGTH_LONG).show());
        }
    }

    private void showErrorToast(String msg) {
        runOnUiThread(() -> android.widget.Toast.makeText(this, msg, android.widget.Toast.LENGTH_LONG).show());
    }

    // JS Bridge interface to print from WebView
    public class WebPrintInterface {
        @JavascriptInterface
        public void triggerPrint() {
            runOnUiThread(() -> {
                PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (printManager != null) {
                    PrintDocumentAdapter printAdapter = mWebView.createPrintDocumentAdapter("FlexiBill POS Invoice");
                    printManager.print("FlexiBill POS Invoice", printAdapter, new PrintAttributes.Builder().build());
                }
            });
        }

        @JavascriptInterface
        public void savePdfDirectly(String filename) {
            runOnUiThread(() -> {
                saveWebViewToPdf(filename);
            });
        }

        @JavascriptInterface
        public void printBluetooth(String base64Data) {
            runOnUiThread(() -> {
                // Check Bluetooth permissions
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S) {
                    if (checkSelfPermission(android.Manifest.permission.BLUETOOTH_CONNECT) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                        android.widget.Toast.makeText(MainActivity.this, "Bluetooth Permission not granted!", android.widget.Toast.LENGTH_LONG).show();
                        return;
                    }
                }

                try {
                    byte[] bytes = android.util.Base64.decode(base64Data, android.util.Base64.DEFAULT);
                    android.bluetooth.BluetoothManager bluetoothManager = (android.bluetooth.BluetoothManager) getSystemService(Context.BLUETOOTH_SERVICE);
                    android.bluetooth.BluetoothAdapter bluetoothAdapter = bluetoothManager != null ? bluetoothManager.getAdapter() : null;
                    if (bluetoothAdapter == null) {
                        android.widget.Toast.makeText(MainActivity.this, "Bluetooth not supported on this device", android.widget.Toast.LENGTH_LONG).show();
                        return;
                    }
                    if (!bluetoothAdapter.isEnabled()) {
                        android.widget.Toast.makeText(MainActivity.this, "Please turn on Bluetooth!", android.widget.Toast.LENGTH_LONG).show();
                        return;
                    }

                    java.util.Set<android.bluetooth.BluetoothDevice> pairedDevices = bluetoothAdapter.getBondedDevices();
                    android.bluetooth.BluetoothDevice targetDevice = null;

                    for (android.bluetooth.BluetoothDevice device : pairedDevices) {
                        String name = device.getName().toLowerCase();
                        if (name.contains("printer") || name.contains("pos") || name.contains("mpt") || name.contains("rpp") || name.contains("innerprinter")) {
                            targetDevice = device;
                            break;
                        }
                    }

                    // Fallback to first paired device if no printer-named device is found
                    if (targetDevice == null && !pairedDevices.isEmpty()) {
                        targetDevice = pairedDevices.iterator().next();
                    }

                    if (targetDevice == null) {
                        android.widget.Toast.makeText(MainActivity.this, "No paired Bluetooth devices found! Please pair your thermal printer in Android Settings first.", android.widget.Toast.LENGTH_LONG).show();
                        return;
                    }

                    final android.bluetooth.BluetoothDevice printer = targetDevice;
                    android.widget.Toast.makeText(MainActivity.this, "Printing on " + printer.getName() + "...", android.widget.Toast.LENGTH_SHORT).show();

                    // Connect and write in background thread to avoid blocking UI thread
                    new Thread(() -> {
                        android.bluetooth.BluetoothSocket socket = null;
                        try {
                            java.util.UUID SPP_UUID = java.util.UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
                            socket = printer.createRfcommSocketToServiceRecord(SPP_UUID);
                            socket.connect();
                            java.io.OutputStream out = socket.getOutputStream();
                            out.write(bytes);
                            out.flush();
                            Thread.sleep(500); // Wait for transmission buffer to empty
                        } catch (Exception e) {
                            e.printStackTrace();
                            runOnUiThread(() -> android.widget.Toast.makeText(MainActivity.this, "Failed to connect to printer: " + e.getMessage(), android.widget.Toast.LENGTH_LONG).show());
                        } finally {
                            if (socket != null) {
                                try {
                                    socket.close();
                                } catch (Exception ignored) {}
                            }
                        }
                    }).start();

                } catch (Exception e) {
                    e.printStackTrace();
                    android.widget.Toast.makeText(MainActivity.this, "Printing failed: " + e.getMessage(), android.widget.Toast.LENGTH_LONG).show();
                }
            });
        }
    }
}
