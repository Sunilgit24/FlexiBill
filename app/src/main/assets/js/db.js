// js/db.js
const DB_NAME = 'PlasticBillingDB';
const DB_VERSION = 1;
let db = null;

// Initialize the database
export function initDB() {
    return new Promise((resolve, reject) => {
        if (db) {
            resolve(db);
            return;
        }

        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = (event) => {
            console.error('Database failed to open:', event.target.error);
            reject(event.target.error);
        };

        request.onsuccess = (event) => {
            db = event.target.result;
            console.log('Database initialized successfully');
            resolve(db);
        };

        request.onupgradeneeded = (event) => {
            const dbRef = event.target.result;

            // Products store
            if (!dbRef.objectStoreNames.contains('products')) {
                const productStore = dbRef.createObjectStore('products', { keyPath: 'id', autoIncrement: true });
                productStore.createIndex('name', 'name', { unique: false });
                productStore.createIndex('category', 'category', { unique: false });
            }

            // Bills store
            if (!dbRef.objectStoreNames.contains('bills')) {
                const billStore = dbRef.createObjectStore('bills', { keyPath: 'id', autoIncrement: true });
                billStore.createIndex('bill_no', 'bill_no', { unique: true });
                billStore.createIndex('date', 'date', { unique: false });
                billStore.createIndex('customer_mobile', 'customer_mobile', { unique: false });
            }

            // Shop profile store (Single record with id: 1)
            if (!dbRef.objectStoreNames.contains('shop_profile')) {
                dbRef.createObjectStore('shop_profile', { keyPath: 'id' });
            }

            // App Settings store (Key-value pairs)
            if (!dbRef.objectStoreNames.contains('settings')) {
                dbRef.createObjectStore('settings', { keyPath: 'key' });
            }
        };
    });
}

// Generic transaction helper
function getStore(storeName, mode = 'readonly') {
    if (!db) throw new Error('Database not initialized. Call initDB() first.');
    const transaction = db.transaction(storeName, mode);
    return transaction.objectStore(storeName);
}

/* ================= PRODUCT OPERATIONS ================= */

export function getAllProducts() {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('products', 'readonly');
            const request = store.getAll();
            request.onsuccess = () => resolve(request.result || []);
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

export function addProduct(product) {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('products', 'readwrite');
            const request = store.add({
                ...product,
                created_at: new Date().toISOString()
            });
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

export function updateProduct(product) {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('products', 'readwrite');
            const request = store.put(product);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

export function deleteProduct(id) {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('products', 'readwrite');
            const request = store.delete(Number(id));
            request.onsuccess = () => resolve(true);
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

export function deleteProducts(ids) {
    return new Promise((resolve, reject) => {
        try {
            if (!db) {
                reject(new Error('Database not initialized.'));
                return;
            }
            const tx = db.transaction('products', 'readwrite');
            const store = tx.objectStore('products');
            if (!ids || ids.length === 0) {
                resolve(true);
                return;
            }
            ids.forEach(id => {
                store.delete(Number(id));
            });
            tx.oncomplete = () => resolve(true);
            tx.onerror = (e) => reject(tx.error || e.target.error);
        } catch (e) { reject(e); }
    });
}

/* ================= BILL OPERATIONS ================= */

export function getAllBills() {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('bills', 'readonly');
            const request = store.getAll();
            request.onsuccess = () => {
                // Sort bills by date descending
                const bills = request.result || [];
                bills.sort((a, b) => new Date(b.date) - new Date(a.date));
                resolve(bills);
            };
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

export function addBill(bill) {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('bills', 'readwrite');
            const request = store.add({
                ...bill,
                created_at: new Date().toISOString()
            });
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

export function getNextBillNumber() {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('bills', 'readonly');
            const request = store.getAll();
            request.onsuccess = () => {
                const bills = request.result || [];
                if (bills.length === 0) {
                    resolve('10001'); // Starting bill number
                    return;
                }
                
                // Find maximum bill number
                let maxBillNo = 10000;
                bills.forEach(b => {
                    const num = parseInt(b.bill_no, 10);
                    if (!isNaN(num) && num > maxBillNo) {
                        maxBillNo = num;
                    }
                });
                resolve((maxBillNo + 1).toString());
            };
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

export function deleteBill(id) {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('bills', 'readwrite');
            const request = store.delete(Number(id));
            request.onsuccess = () => resolve(true);
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

export function deleteAllBills() {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('bills', 'readwrite');
            const request = store.clear();
            request.onsuccess = () => resolve(true);
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

// Clean up bills older than X days
export function autoDeleteOldBills(days = 30) {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('bills', 'readwrite');
            const request = store.getAll();
            request.onsuccess = () => {
                const bills = request.result || [];
                const cutoff = new Date();
                cutoff.setDate(cutoff.getDate() - days);

                const deletePromises = [];
                bills.forEach(b => {
                    const billDate = new Date(b.date);
                    if (billDate < cutoff) {
                        deletePromises.push(new Promise((res) => {
                            const req = store.delete(b.id);
                            req.onsuccess = () => res(true);
                            req.onerror = () => res(false);
                        }));
                    }
                });

                Promise.all(deletePromises)
                    .then(results => {
                        const deletedCount = results.filter(Boolean).length;
                        if (deletedCount > 0) {
                            console.log(`Auto-deleted ${deletedCount} bills older than ${days} days.`);
                        }
                        resolve(deletedCount);
                    })
                    .catch(reject);
            };
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

/* ================= SHOP PROFILE OPERATIONS ================= */

export function getShopProfile() {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('shop_profile', 'readonly');
            const request = store.get(1); // Single configuration record with ID: 1
            request.onsuccess = () => resolve(request.result || null);
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

export function saveShopProfile(profile) {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('shop_profile', 'readwrite');
            const request = store.put({ id: 1, ...profile });
            request.onsuccess = () => resolve(true);
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

/* ================= APP SETTINGS OPERATIONS ================= */

export function getSetting(key, defaultValue = null) {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('settings', 'readonly');
            const request = store.get(key);
            request.onsuccess = () => {
                if (request.result) {
                    resolve(request.result.value);
                } else {
                    resolve(defaultValue);
                }
            };
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

export function saveSetting(key, value) {
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('settings', 'readwrite');
            const request = store.put({ key, value });
            request.onsuccess = () => resolve(true);
            request.onerror = () => reject(request.error);
        } catch (e) { reject(e); }
    });
}

/* ================= BACKUP & RESTORE ================= */

export function exportBackupData() {
    return new Promise(async (resolve, reject) => {
        try {
            const products = await getAllProducts();
            const bills = await getAllBills();
            const profile = await getShopProfile();
            
            const settingsStore = getStore('settings', 'readonly');
            const settingsRequest = settingsStore.getAll();
            
            settingsRequest.onsuccess = () => {
                const settings = settingsRequest.result || [];
                resolve({
                    version: DB_VERSION,
                    exported_at: new Date().toISOString(),
                    data: {
                        products,
                        bills,
                        shop_profile: profile ? [profile] : [],
                        settings
                    }
                });
            };
            settingsRequest.onerror = () => reject(settingsRequest.error);
        } catch (e) { reject(e); }
    });
}

export function importBackupData(backupObj) {
    return new Promise((resolve, reject) => {
        try {
            if (!db) {
                reject(new Error('Database not initialized.'));
                return;
            }
            if (!backupObj || !backupObj.data) {
                reject(new Error('Invalid backup file format'));
                return;
            }

            const { products, bills, shop_profile, settings } = backupObj.data;

            // Create a single transactional pipeline across all object stores
            const tx = db.transaction(['products', 'bills', 'shop_profile', 'settings'], 'readwrite');

            // Clear and restore products
            const productStore = tx.objectStore('products');
            productStore.clear();
            if (products && products.length) {
                products.forEach(p => productStore.add(p));
            }

            // Clear and restore bills
            const billStore = tx.objectStore('bills');
            billStore.clear();
            if (bills && bills.length) {
                bills.forEach(b => billStore.add(b));
            }

            // Clear and restore profile
            const profileStore = tx.objectStore('shop_profile');
            profileStore.clear();
            if (shop_profile && shop_profile.length) {
                profileStore.add(shop_profile[0]);
            }

            // Clear and restore settings
            const settingsStore = tx.objectStore('settings');
            settingsStore.clear();
            if (settings && settings.length) {
                settings.forEach(s => settingsStore.add(s));
            }

            tx.oncomplete = () => {
                resolve(true);
            };

            tx.onerror = (event) => {
                reject(tx.error || event.target.error);
            };
        } catch (e) { 
            reject(e); 
        }
    });
}

// Seeds sample products into the IndexedDB database for app checking/testing
export async function seedSampleProducts() {
    const samples = [
        { name: "Plastic Bucket 5L", category: "Buckets", retail_price: 120, wholesale_price: 95, purchase_price: 70, unit: "Piece", stock: 100, image: "" },
        { name: "Plastic Bucket 10L", category: "Buckets", retail_price: 180, wholesale_price: 145, purchase_price: 110, unit: "Piece", stock: 80, image: "" },
        { name: "Plastic Bucket 20L", category: "Buckets", retail_price: 290, wholesale_price: 240, purchase_price: 185, unit: "Piece", stock: 50, image: "" },
        { name: "Water Bottle 1L", category: "Bottles", retail_price: 50, wholesale_price: 38, purchase_price: 28, unit: "Piece", stock: 200, image: "" },
        { name: "Water Bottle 2L", category: "Bottles", retail_price: 90, wholesale_price: 72, purchase_price: 55, unit: "Piece", stock: 150, image: "" },
        { name: "Sports Shaker Bottle", category: "Bottles", retail_price: 150, wholesale_price: 115, purchase_price: 88, unit: "Piece", stock: 90, image: "" },
        { name: "Spray Bottle 500ml", category: "Bottles", retail_price: 60, wholesale_price: 45, purchase_price: 32, unit: "Piece", stock: 120, image: "" },
        { name: "Food Container 500ml", category: "Kitchen", retail_price: 40, wholesale_price: 28, purchase_price: 20, unit: "Piece", stock: 300, image: "" },
        { name: "Food Container 1000ml", category: "Kitchen", retail_price: 70, wholesale_price: 52, purchase_price: 38, unit: "Piece", stock: 250, image: "" },
        { name: "Food Container 2000ml", category: "Kitchen", retail_price: 120, wholesale_price: 92, purchase_price: 68, unit: "Piece", stock: 180, image: "" },
        { name: "Plastic Bowl Small", category: "Kitchen", retail_price: 25, wholesale_price: 18, purchase_price: 12, unit: "Piece", stock: 400, image: "" },
        { name: "Plastic Bowl Large", category: "Kitchen", retail_price: 55, wholesale_price: 42, purchase_price: 30, unit: "Piece", stock: 300, image: "" },
        { name: "Kitchen Strainer", category: "Kitchen", retail_price: 45, wholesale_price: 32, purchase_price: 22, unit: "Piece", stock: 150, image: "" },
        { name: "Spice Organiser Box", category: "Kitchen", retail_price: 190, wholesale_price: 150, purchase_price: 110, unit: "Piece", stock: 60, image: "" },
        { name: "Storage Box 10L", category: "Storage", retail_price: 220, wholesale_price: 180, purchase_price: 135, unit: "Piece", stock: 80, image: "" },
        { name: "Storage Box 30L", category: "Storage", retail_price: 450, wholesale_price: 370, purchase_price: 275, unit: "Piece", stock: 40, image: "" },
        { name: "Storage Box 50L", category: "Storage", retail_price: 680, wholesale_price: 560, purchase_price: 420, unit: "Piece", stock: 30, image: "" },
        { name: "Drawer Organiser Tray", category: "Storage", retail_price: 95, wholesale_price: 75, purchase_price: 52, unit: "Piece", stock: 140, image: "" },
        { name: "Laundry Basket Medium", category: "Storage", retail_price: 260, wholesale_price: 210, purchase_price: 155, unit: "Piece", stock: 70, image: "" },
        { name: "Plastic Bath Mug 1L", category: "Household", retail_price: 30, wholesale_price: 22, purchase_price: 15, unit: "Piece", stock: 350, image: "" },
        { name: "Plastic Mug 1.5L", category: "Household", retail_price: 45, wholesale_price: 32, purchase_price: 22, unit: "Piece", stock: 250, image: "" },
        { name: "Pedal Dustbin 10L", category: "Household", retail_price: 240, wholesale_price: 190, purchase_price: 135, unit: "Piece", stock: 60, image: "" },
        { name: "Swing Dustbin 15L", category: "Household", retail_price: 180, wholesale_price: 140, purchase_price: 98, unit: "Piece", stock: 90, image: "" },
        { name: "Hanger Set (6 Pack)", category: "Household", retail_price: 110, wholesale_price: 85, purchase_price: 58, unit: "Piece", stock: 160, image: "" },
        { name: "Plastic Soap Case", category: "Household", retail_price: 20, wholesale_price: 14, purchase_price: 9, unit: "Piece", stock: 500, image: "" },
        { name: "PVC Pipe 1 inch (3m)", category: "Pipes & Fittings", retail_price: 160, wholesale_price: 130, purchase_price: 95, unit: "Piece", stock: 100, image: "" },
        { name: "PVC Pipe 2 inch (3m)", category: "Pipes & Fittings", retail_price: 280, wholesale_price: 230, purchase_price: 170, unit: "Piece", stock: 80, image: "" },
        { name: "PVC Elbow 1 inch", category: "Pipes & Fittings", retail_price: 25, wholesale_price: 18, purchase_price: 11, unit: "Piece", stock: 500, image: "" },
        { name: "PVC Elbow 2 inch", category: "Pipes & Fittings", retail_price: 45, wholesale_price: 33, purchase_price: 20, unit: "Piece", stock: 300, image: "" },
        { name: "Pipe Clamp 1 inch", category: "Pipes & Fittings", retail_price: 10, wholesale_price: 7, purchase_price: 4, unit: "Piece", stock: 1000, image: "" },
        { name: "Plastic Stool Small", category: "Household", retail_price: 150, wholesale_price: 115, purchase_price: 78, unit: "Piece", stock: 80, image: "" },
        { name: "Plastic Stool Large", category: "Household", retail_price: 280, wholesale_price: 220, purchase_price: 150, unit: "Piece", stock: 50, image: "" },
        { name: "Dustpan & Brush Set", category: "Household", retail_price: 85, wholesale_price: 65, purchase_price: 42, unit: "Piece", stock: 120, image: "" },
        { name: "Floor Wiper Plastic", category: "Household", retail_price: 120, wholesale_price: 95, purchase_price: 68, unit: "Piece", stock: 110, image: "" },
        { name: "Plastic Clothes Clips (24pk)", category: "Household", retail_price: 60, wholesale_price: 45, purchase_price: 28, unit: "Piece", stock: 200, image: "" },
        { name: "Ice Tray Set (2 Pack)", category: "Kitchen", retail_price: 75, wholesale_price: 55, purchase_price: 35, unit: "Piece", stock: 180, image: "" },
        { name: "Water Jug 2L", category: "Kitchen", retail_price: 130, wholesale_price: 100, purchase_price: 70, unit: "Piece", stock: 90, image: "" },
        { name: "Tumbler Glass Set (6pk)", category: "Kitchen", retail_price: 140, wholesale_price: 110, purchase_price: 75, unit: "Piece", stock: 80, image: "" },
        { name: "Plastic Funnel Set (3pk)", category: "Kitchen", retail_price: 45, wholesale_price: 32, purchase_price: 19, unit: "Piece", stock: 250, image: "" },
        { name: "Measuring Cups Set", category: "Kitchen", retail_price: 90, wholesale_price: 70, purchase_price: 48, unit: "Piece", stock: 120, image: "" },
        { name: "Vegetable Chopper", category: "Kitchen", retail_price: 290, wholesale_price: 230, purchase_price: 160, unit: "Piece", stock: 65, image: "" },
        { name: "Plastic Shopping Basket", category: "Storage", retail_price: 110, wholesale_price: 85, purchase_price: 55, unit: "Piece", stock: 140, image: "" },
        { name: "Tool Organizer Box", category: "Storage", retail_price: 350, wholesale_price: 280, purchase_price: 195, unit: "Piece", stock: 45, image: "" },
        { name: "Medicine Storage Box", category: "Storage", retail_price: 180, wholesale_price: 140, purchase_price: 95, unit: "Piece", stock: 75, image: "" },
        { name: "Shoe Rack Plastic (4 Tier)", category: "Household", retail_price: 480, wholesale_price: 390, purchase_price: 280, unit: "Piece", stock: 25, image: "" }
    ];

    await initDB();
    return new Promise((resolve, reject) => {
        try {
            const store = getStore('products', 'readwrite');
            let count = 0;
            samples.forEach(item => {
                const req = store.add({
                    ...item,
                    created_at: new Date().toISOString()
                });
                req.onsuccess = () => {
                    count++;
                    if (count === samples.length) {
                        resolve(true);
                    }
                };
                req.onerror = () => {
                    count++;
                    if (count === samples.length) {
                        resolve(true);
                    }
                };
            });
        } catch (err) {
            reject(err);
        }
    });
}
