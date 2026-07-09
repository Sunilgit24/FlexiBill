// js/bluetooth.js
import { getSetting, saveSetting } from './db.js';

let pairedDevice = null;
let printCharacteristic = null;

// Service and characteristic UUID lists for standard BLE thermal printers
const PRINTER_SERVICES = [
    '000018f0-0000-1000-8000-00805f9b34fb', // Standard BLE POS
    '0000af30-0000-1000-8000-00805f9b34fb', 
    '0000ae30-0000-1000-8000-00805f9b34fb', 
    '0000fee7-0000-1000-8000-00805f9b34fb',
    '0000ffe0-0000-1000-8000-00805f9b34fb', // Serial BLE module
    'e7e1a000-dd1c-46a2-96e5-4f476d104101'
];

const PRINTER_CHARACTERISTICS = [
    '00002af1-0000-1000-8000-00805f9b34fb',
    '0000af31-0000-1000-8000-00805f9b34fb',
    '0000ae31-0000-1000-8000-00805f9b34fb',
    '0000fee9-0000-1000-8000-00805f9b34fb',
    '0000ffe1-0000-1000-8000-00805f9b34fb',
    'e7e1a002-dd1c-46a2-96e5-4f476d104101'
];

// Check if browser supports Web Bluetooth
export function isBluetoothSupported() {
    return !!(navigator.bluetooth && navigator.bluetooth.requestDevice);
}

// Request and pair with BLE Printer
export async function pairBluetoothDevice() {
    if (!isBluetoothSupported()) {
        throw new Error('Web Bluetooth is not supported on this browser/device.');
    }

    try {
        console.log('Requesting Bluetooth device...');
        const device = await navigator.bluetooth.requestDevice({
            acceptAllDevices: true,
            optionalServices: PRINTER_SERVICES
        });

        pairedDevice = device;
        console.log(`Paired with: ${device.name}`);
        
        // Listen for disconnects
        device.addEventListener('gattserverdisconnected', onDeviceDisconnected);

        // Connect GATT server
        await connectGATT(device);
        
        // Save paired device name in settings
        await saveSetting('paired_device_name', device.name);
        return device.name;
    } catch (err) {
        console.error('Pairing failed:', err);
        throw err;
    }
}

// Connect GATT and get writable characteristic
async function connectGATT(device) {
    console.log('Connecting to GATT server...');
    const server = await device.gatt.connect();

    // Look for matching print service
    let service = null;
    for (const uuid of PRINTER_SERVICES) {
        try {
            service = await server.getPrimaryService(uuid);
            console.log(`Found print service: ${uuid}`);
            break;
        } catch (e) {
            // Service not supported, continue checking
        }
    }

    if (!service) {
        // Fallback: request all primary services and pick one
        try {
            const services = await server.getPrimaryServices();
            if (services.length > 0) {
                service = services[0];
                console.log(`Fallback: Using first service: ${service.uuid}`);
            }
        } catch (e) {}
    }

    if (!service) {
        throw new Error('No compatible print services found on this device.');
    }

    // Look for matching characteristic
    for (const uuid of PRINTER_CHARACTERISTICS) {
        try {
            printCharacteristic = await service.getCharacteristic(uuid);
            console.log(`Found write characteristic: ${uuid}`);
            break;
        } catch (e) {
            // Characteristic not supported, continue checking
        }
    }

    if (!printCharacteristic) {
        // Fallback: get first writable characteristic
        try {
            const characteristics = await service.getCharacteristics();
            for (const char of characteristics) {
                if (char.properties.write || char.properties.writeWithoutResponse) {
                    printCharacteristic = char;
                    console.log(`Fallback: Using write characteristic: ${char.uuid}`);
                    break;
                }
            }
        } catch (e) {}
    }

    if (!printCharacteristic) {
        throw new Error('No write capabilities found on this printer.');
    }

    console.log('Bluetooth Printer GATT connection fully established.');
}

function onDeviceDisconnected() {
    console.log('Bluetooth printer disconnected.');
    pairedDevice = null;
    printCharacteristic = null;
}

export function getPairedDeviceName() {
    return pairedDevice ? pairedDevice.name : null;
}

export async function disconnectDevice() {
    if (pairedDevice && pairedDevice.gatt.connected) {
        pairedDevice.gatt.disconnect();
    }
    pairedDevice = null;
    printCharacteristic = null;
    await saveSetting('paired_device_name', null);
}

/* ================= ESC/POS BINARY ENCODER ================= */
class ESCPOSEncoder {
    constructor() {
        this.buffer = [];
    }

    init() {
        this.buffer.push(0x1B, 0x40); // ESC @
        return this;
    }

    align(type) {
        // 'left' (0), 'center' (1), 'right' (2)
        const val = type === 'center' ? 1 : (type === 'right' ? 2 : 0);
        this.buffer.push(0x1B, 0x61, val);
        return this;
    }

    bold(on) {
        this.buffer.push(0x1B, 0x45, on ? 1 : 0); // ESC E
        return this;
    }

    size(doubleWidth, doubleHeight) {
        let val = 0;
        if (doubleWidth) val |= 16;
        if (doubleHeight) val |= 1;
        this.buffer.push(0x1D, 0x21, val); // GS !
        return this;
    }

    text(str) {
        const encoder = new TextEncoder();
        const bytes = encoder.encode(str);
        this.buffer.push(...bytes);
        return this;
    }

    line(str = '') {
        this.text(str + '\n');
        return this;
    }

    feed(lines = 3) {
        this.buffer.push(0x1B, 0x64, lines); // ESC d
        return this;
    }

    cut() {
        this.buffer.push(0x1D, 0x56, 66, 0); // GS V
        return this;
    }

    qrcode(data) {
        // 1. Set QR Code Model (Model 2)
        // Command: GS ( k 4 0 49 65 50 0 -> [1D 28 6B 04 00 31 41 32 00]
        this.buffer.push(0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00);

        // 2. Set QR Code Size (Module Size 6)
        // Command: GS ( k 3 0 49 67 size -> [1D 28 6B 03 00 31 43 06]
        this.buffer.push(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, 0x06);

        // 3. Set Error Correction Level (Level L = 48)
        // Command: GS ( k 3 0 49 68 48 -> [1D 28 6B 03 00 31 44 30]
        this.buffer.push(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x44, 0x30);

        // 4. Store QR Code Data
        // Length = data.length + 3
        const encoder = new TextEncoder();
        const dataBytes = encoder.encode(data);
        const len = dataBytes.length + 3;
        const pL = len % 256;
        const pH = Math.floor(len / 256);
        
        // Command: GS ( k pL pH 49 80 48 [data] -> [1D 28 6B pL pH 31 50 30 ...]
        this.buffer.push(0x1D, 0x28, 0x6B, pL, pH, 0x31, 0x50, 0x30);
        this.buffer.push(...dataBytes);

        // 5. Print QR Code
        // Command: GS ( k 3 0 49 81 48 -> [1D 28 6B 03 00 31 51 30]
        this.buffer.push(0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30);

        return this;
    }

    getRaw() {
        return new Uint8Array(this.buffer);
    }
}

/* ================= COMPILE RECEIPT BYTE DATA ================= */
function compileReceiptBytes(bill, profile, width = '58mm') {
    const encoder = new ESCPOSEncoder();
    encoder.init();

    // Set line width parameters
    const totalChars = width === '80mm' ? 42 : 32;

    // Header alignment
    encoder.align('center');
    encoder.bold(true).size(true, true).line(profile.shop_name.toUpperCase());
    encoder.bold(false).size(false, false);
    
    encoder.line(`Owner: ${profile.owner_name}`);
    encoder.line(`Mobile: ${profile.mobile}`);
    encoder.line(profile.address);
    if (profile.gst_number) {
        encoder.line(`GST: ${profile.gst_number}`);
    }

    // Dashed line separators
    const dash = '-'.repeat(totalChars);
    encoder.line(dash);

    // Bill details
    encoder.align('left');
    encoder.line(`Bill No: ${bill.bill_no}`);
    encoder.line(`Date: ${new Date(bill.date).toLocaleString()}`);
    encoder.line(dash);

    // Items table column headers
    // 58mm -> Item(12) Qty(4) Rate(6) Total(8) = 30 chars (+2 padding)
    // 80mm -> Item(20) Qty(5) Rate(7) Total(8) = 40 chars
    if (width === '80mm') {
        encoder.line('Item                 Qty   Rate    Total');
    } else {
        encoder.line('Item         Qty  Rate   Total');
    }
    encoder.line(dash);

    // Items list
    let totalQty = 0;
    bill.items.forEach(item => {
        totalQty += item.quantity;
        const name = item.product_name.substring(0, width === '80mm' ? 19 : 11);
        const qty = item.quantity.toString();
        const rate = `Rs.${item.price.toFixed(0)}`;
        const total = `Rs.${item.total.toFixed(0)}`;

        let line = '';
        if (width === '80mm') {
            const p1 = name.padEnd(20, ' ');
            const p2 = qty.padStart(4, ' ') + ' ';
            const p3 = rate.padStart(6, ' ') + ' ';
            const p4 = total.padStart(8, ' ');
            line = p1 + p2 + p3 + p4;
        } else {
            const p1 = name.padEnd(12, ' ');
            const p2 = qty.padStart(3, ' ') + ' ';
            const p3 = rate.padStart(6, ' ') + ' ';
            const p4 = total.padStart(8, ' ');
            line = p1 + p2 + p3 + p4;
        }
        encoder.line(line);
    });

    encoder.line(dash);

    // Totals
    encoder.align('right');
    encoder.line(`Total Qty: ${totalQty}`);
    encoder.bold(true).size(false, true).line(`TOTAL: Rs.${bill.total.toFixed(2)}`);
    encoder.bold(false).size(false, false);
    encoder.line(dash);

    // QR Code Payment
    if (profile.upi_id) {
        encoder.align('center');
        encoder.line('Scan QR to Pay');
        const upiUri = `upi://pay?pa=${profile.upi_id}&pn=${encodeURIComponent(profile.shop_name)}&am=${bill.total.toFixed(2)}&cu=INR`;
        encoder.qrcode(upiUri);
        encoder.feed(1);
        encoder.line(`UPI: ${profile.upi_id}`);
        encoder.line(dash);
    }

    encoder.align('center');
    encoder.bold(true).line('Thank You');
    encoder.line('Visit Again');
    encoder.feed(4);
    encoder.cut();

    return encoder.getRaw();
}

/* ================= PRINT METHODS ================= */

// 1. Direct Web Bluetooth Print (BLE)
export async function printDirectBLE(bill, profile) {
    const width = await getSetting('printer_width', '58mm');
    const bytes = compileReceiptBytes(bill, profile, width);

    // If running in Android App, print using native classic Bluetooth socket
    if (window.AndroidPrint && window.AndroidPrint.printBluetooth) {
        let binary = '';
        const len = bytes.byteLength;
        for (let i = 0; i < len; i++) {
            binary += String.fromCharCode(bytes[i]);
        }
        const base64Str = btoa(binary);
        try {
            window.AndroidPrint.printBluetooth(base64Str);
            return;
        } catch (err) {
            console.error('Android native Bluetooth print failed:', err);
            // Fallback to Web Bluetooth flow
        }
    }

    if (!pairedDevice || !printCharacteristic) {
        // Try auto-reconnect if device is known
        const savedName = await getSetting('paired_device_name');
        if (savedName) {
            console.log('Bluetooth printer disconnected. Attempting pairing first...');
            await pairBluetoothDevice();
        } else {
            throw new Error('No Bluetooth printer connected. Please configure printer in Settings.');
        }
    }

    // Write binary data in chunks to prevent BLE Buffer Overflow (MTU limits)
    const CHUNK_SIZE = 120;
    console.log(`Streaming ${bytes.length} bytes over Web Bluetooth...`);
    
    for (let i = 0; i < bytes.length; i += CHUNK_SIZE) {
        const chunk = bytes.slice(i, i + CHUNK_SIZE);
        try {
            // writeValueWithoutResponse is faster and standard for thermal BLE data channels
            await printCharacteristic.writeValueWithoutResponse(chunk);
        } catch (e) {
            // Fallback for strict BLE devices
            await printCharacteristic.writeValueWithResponse(chunk);
        }
        // Brief delay between chunk streams to let printer print
        await new Promise(r => setTimeout(r, 45));
    }
    console.log('Web Bluetooth printing completed.');
}

// 2. Android Bridge App Print (RAWBT)
export async function printViaRawBT(bill, profile) {
    const width = await getSetting('printer_width', '58mm');
    const bytes = compileReceiptBytes(bill, profile, width);

    // Convert raw bytes to Base64
    let binary = '';
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    const base64Str = btoa(binary);

    // Redirect to RawBT scheme
    // rawbt:base64,
    const url = `rawbt:base64,${base64Str}`;
    console.log('Redirecting to RawBT Android intent...');
    window.location.href = url;
}
