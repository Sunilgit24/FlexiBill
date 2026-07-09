# FlexiBill POS & Invoicing System

A lightweight, offline-first mobile Point-of-Sale (POS) and billing application designed for retail and wholesale stores. The application runs a fast, interactive HTML5/JavaScript dashboard inside a native Android WebView wrapper, enabling offline database management, direct PDF report downloads, and Bluetooth thermal printer integrations.

---

## 🚀 Key Features

* **Dual Pricing Modes**: Tap to switch between **Retail** and **Wholesale** pricing instantly during checkout.
* **Cash Drawer & Daily Reports**: Dedicated **"Today's Sales Report"** to count and reconcile your cash drawer at the end of the day, alongside monthly sales summaries.
* **Gross Profit Analytics**: Tracks product cost prices (`purchase_price`) to calculate net profit margins in real-time on your dashboard.
* **Margin Lookup Helper**: Live search modal on the checkout screen allowing shop owners to lookup product margin percentages instantly if a customer tries to bargain.
* **Direct PDF Exports**: Generates shop ledger backups and sales reports directly to the phone's public `Downloads/` directory as PDF files, bypassing system print dialogue prompts.
* **Bluetooth Thermal Printing**: Direct printing support for ESC/POS BLE printers (58mm/88mm printer size selectors).
* **Bulk Product Management**: Long-press product table rows to activate Select Mode, allowing select-all and transactional bulk deletion.
* **Offline-First Storage**: Powered by transaction-safe browser IndexedDB. No internet connection required.

---

## 🛠️ Tech Stack

* **Frontend**: HTML5, Vanilla Javascript (ES6), Vanilla CSS (modern CSS variables & custom responsive layouts).
* **Database**: browser IndexedDB (native document-key store).
* **Android Wrapper**: Java (Android SDK), Android WebView, Custom `@JavascriptInterface` bridge controllers (for native Bluetooth printing and PDF file writing streams).

---
📋 Prerequisites & Requirements
To compile, run, and test the project, you need:

Android Studio: Installed on your computer (for launching the Android wrapper app).
Android Device / Emulator: Running Android 8.0 (API 26) or higher.
USB Debugging: Enabled on your physical Android phone (turn on Install via USB in Developer Options).
Bluetooth Thermal Printer: A 58mm or 80mm ESC/POS printer (optional, for testing receipts).
⚙️ How to Set Up & Run the Project
1. Compile and Run the Android App
Launch Android Studio.
Go to File ➔ Open and select the flexibill_android folder.
Connect your Android phone to your PC via a USB cable.
Verify your phone appears in the devices list at the top toolbar.
Click Run (Shift + F10) to build, install, and start the app on your phone.
2. Synced Assets Editing & Workflow
The Android app reads the web assets from app/src/main/assets/. If you modify files inside the standalone plastic_billing_system folder, sync them to Android using PowerShell:

powershell


Copy-Item -Path "plastic_billing_system\*" -Destination "flexibill_android\app\src\main\assets\" -Recurse -Force
Then re-run the app in Android Studio.

💾 Database Seeding & Mock Data
When opening the app for the first time, go to Settings ➔ click Shop Profile ➔ fill in your shop name ➔ click Save. If you want to load mock data for testing, go to Settings and click Seed Sample Data. This will generate 45 realistic plastic products with pre-configured purchase prices, retail prices, wholesale margins, and stocks.

## 📂 Project Directory Structure

```text
/ (Project Root)
│
├── plastic_billing_system/           # Core Web App Frontend
│   ├── css/
│   │   └── style.css                 # Main responsive layout stylesheet
│   ├── js/
│   │   ├── db.js                     # IndexedDB controller, migrations, & seeder samples
│   │   ├── billing.js                # Cart billing, custom pricing, & QR checkout code
│   │   ├── products.js               # Product CRUD, long-press, & bulk selector controller
│   │   ├── reports.js                # Daily Today/Monthly profits calculations & PDF triggers
│   │   ├── settings.js               # Printer config, backups, & shop profile details
│   │   └── ui.js                     # Tab switching & screen display routers
│   ├── index.html                    # Main HTML markup
│   └── run.py                        # Local dev server launch script
│
├── flexibill_android/                # Android Wrapper Application
│   ├── app/
│   │   ├── src/main/
│   │   │   ├── java/com/flexibill/pos/
│   │   │   │   ├── MainActivity.java # WebView container, BLE, and PDF write bindings
│   │   │   │   └── PrintDocumentAdapter/
│   │   │   │       └── PdfPrintHelper.java # Bypasses package-private layout callbacks
│   │   │   ├── assets/               # Local folder holding a synced copy of the frontend
│   │   │   └── res/                  # Android icons, XML configs, and styles
│   │   └── build.gradle              # App build configuration dependencies
│   └── settings.gradle               # Gradle project modules definitions
│
├── .gitignore                        # Global Git exclusions list
└── README.md                         # Project documentation and guide




