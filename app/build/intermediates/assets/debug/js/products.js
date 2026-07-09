// js/products.js
import { getAllProducts, addProduct, updateProduct, deleteProduct, deleteProducts } from './db.js';
import { showToast, showConfirm } from './ui.js';

let editingProductId = null;
let isSelectMode = false;

export function initProducts() {
    // Listen for screen loaded event
    document.addEventListener('screenLoaded', (e) => {
        if (e.detail.screenId === 'products-screen') {
            loadProductsList();
        }
    });

    // Initialize mobile product tabs
    const tabButtons = document.querySelectorAll('.product-tab-btn');
    const screen = document.getElementById('products-screen');
    if (tabButtons && screen) {
        tabButtons.forEach(btn => {
            btn.addEventListener('click', () => {
                tabButtons.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                
                const tab = btn.getAttribute('data-tab');
                if (tab === 'form') {
                    screen.classList.add('show-form-tab');
                    screen.classList.remove('show-list-tab');
                } else {
                    screen.classList.add('show-list-tab');
                    screen.classList.remove('show-form-tab');
                }
            });
        });
    }

    // Form submission
    const form = document.getElementById('product-form');
    if (form) {
        form.addEventListener('submit', handleProductSubmit);
    }

    // Image file upload compress event
    const imageInput = document.getElementById('product-image-file');
    if (imageInput) {
        imageInput.addEventListener('change', handleImageUpload);
    }

    // Cancel edit button
    const cancelBtn = document.getElementById('cancel-product-edit');
    if (cancelBtn) {
        cancelBtn.addEventListener('click', resetProductForm);
    }

    // Initialize bulk selection actions
    initBulkActions();
}

// Resizes and converts uploaded image to base64
function handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(event) {
        const img = new Image();
        img.onload = function() {
            // Resize using canvas
            const canvas = document.createElement('canvas');
            const max_size = 150; // Max width or height for thumbnails
            let width = img.width;
            let height = img.height;

            if (width > height) {
                if (width > max_size) {
                    height *= max_size / width;
                    width = max_size;
                }
            } else {
                if (height > max_size) {
                    width *= max_size / height;
                    height = max_size;
                }
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            // Save to hidden element
            document.getElementById('product-image-base64').value = canvas.toDataURL('image/jpeg', 0.7);
            
            // Show preview
            const preview = document.getElementById('product-image-preview');
            if (preview) {
                preview.src = canvas.toDataURL('image/jpeg', 0.7);
                preview.style.display = 'block';
            }
        };
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
}

// Add or edit product submit
async function handleProductSubmit(e) {
    e.preventDefault();

    const name = document.getElementById('product-name').value.trim();
    const category = document.getElementById('product-category').value;
    const purchasePrice = parseFloat(document.getElementById('product-purchase').value);
    const retailPrice = parseFloat(document.getElementById('product-retail').value);
    const wholesalePrice = parseFloat(document.getElementById('product-wholesale').value);
    const unit = document.getElementById('product-unit').value;
    const stockInput = document.getElementById('product-stock').value;
    const stock = stockInput !== '' ? parseInt(stockInput, 10) : null;
    const imageBase64 = document.getElementById('product-image-base64').value || '';

    if (!name || isNaN(purchasePrice) || isNaN(retailPrice) || isNaN(wholesalePrice)) {
        showToast('Please fill out all required fields with valid prices.', 'warning');
        return;
    }

    const productData = {
        name,
        category,
        purchase_price: purchasePrice,
        retail_price: retailPrice,
        wholesale_price: wholesalePrice,
        unit,
        stock,
        image: imageBase64
    };

    try {
        if (editingProductId) {
            // Edit Mode
            productData.id = editingProductId;
            await updateProduct(productData);
            showToast('Product updated successfully!', 'success');
        } else {
            // Create Mode
            await addProduct(productData);
            showToast('Product added successfully!', 'success');
        }

        resetProductForm();
        loadProductsList();
    } catch (err) {
        console.error('Error saving product:', err);
        showToast('Failed to save product: ' + err.message, 'error');
    }
}

// Load products list on screen
async function loadProductsList() {
    const tableBody = document.getElementById('products-table-body');
    if (!tableBody) return;

    // Reset selection state whenever we reload the list
    exitSelectMode();

    tableBody.innerHTML = '<tr><td colspan="10" style="text-align: center;">Loading products...</td></tr>';

    try {
        const products = await getAllProducts();
        
        // Update mobile product count tab badge
        const countBadge = document.getElementById('product-count-badge');
        if (countBadge) {
            countBadge.innerText = products.length;
        }
        
        if (products.length === 0) {
            tableBody.innerHTML = '<tr><td colspan="10" style="text-align: center; color: var(--text-secondary);">No products added yet.</td></tr>';
            return;
        }

        tableBody.innerHTML = '';

        products.forEach(p => {
            const tr = document.createElement('tr');
            tr.setAttribute('data-id', p.id);
            
            // Format Image tag
            const imgHTML = p.image 
                ? `<img src="${p.image}" class="product-thumb" alt="${p.name}">` 
                : `<div class="product-thumb-placeholder">${p.name.charAt(0).toUpperCase()}</div>`;

            // Format stock
            let stockHTML = p.stock !== null ? p.stock : 'N/A';
            if (p.stock !== null && p.stock <= 5) {
                stockHTML = `<span class="badge" style="background-color: rgba(239, 68, 68, 0.15); color: var(--danger); font-weight: bold; border: 1px solid rgba(239, 68, 68, 0.3); padding: 4px 8px; border-radius: 6px; white-space: nowrap;">${p.stock} (Low)</span>`;
            }

            // Format purchase price
            const purchaseHTML = p.purchase_price !== undefined ? `₹${p.purchase_price.toFixed(2)}` : 'N/A';

            tr.innerHTML = `
                <td class="col-checkbox" style="display: none; text-align: center; vertical-align: middle;"><input type="checkbox" class="product-checkbox" data-id="${p.id}" style="transform: scale(1.2); cursor: pointer;"></td>
                <td>${imgHTML}</td>
                <td><strong>${escapeHTML(p.name)}</strong></td>
                <td><span class="badge badge-category">${p.category}</span></td>
                <td style="color: #a855f7; font-weight: bold;">${purchaseHTML}</td>
                <td class="text-accent">₹${p.retail_price.toFixed(2)}</td>
                <td class="text-accent-alt">₹${p.wholesale_price.toFixed(2)}</td>
                <td>${p.unit}</td>
                <td>${stockHTML}</td>
                <td>
                    <div class="table-actions">
                        <button class="btn btn-small btn-edit" data-id="${p.id}">Edit</button>
                        <button class="btn btn-small btn-delete" data-id="${p.id}">Delete</button>
                    </div>
                </td>
            `;

            // Bind Actions
            tr.querySelector('.btn-edit').addEventListener('click', (e) => {
                e.stopPropagation();
                editProductAction(p);
            });
            tr.querySelector('.btn-delete').addEventListener('click', (e) => {
                e.stopPropagation();
                deleteProductAction(p.id, p.name);
            });

            // Bind checkbox events
            const chk = tr.querySelector('.product-checkbox');
            if (chk) {
                chk.addEventListener('click', (e) => {
                    e.stopPropagation();
                });
                chk.addEventListener('change', () => {
                    tr.classList.toggle('row-selected', chk.checked);
                    updateSelectedCount();
                });
            }

            // Click row to toggle select state
            tr.addEventListener('click', (e) => {
                if (!isSelectMode) return;
                if (e.target.closest('.table-actions')) return;
                
                const checkbox = tr.querySelector('.product-checkbox');
                if (checkbox) {
                    checkbox.checked = !checkbox.checked;
                    tr.classList.toggle('row-selected', checkbox.checked);
                    updateSelectedCount();
                }
            });

            // Long Press detection
            let pressTimer = null;
            const startPress = (e) => {
                if (isSelectMode) return;
                pressTimer = setTimeout(() => {
                    enterSelectMode(p.id);
                }, 700);
            };
            const cancelPress = () => {
                clearTimeout(pressTimer);
            };

            tr.addEventListener('touchstart', startPress, { passive: true });
            tr.addEventListener('touchend', cancelPress);
            tr.addEventListener('touchmove', cancelPress);
            tr.addEventListener('mousedown', startPress);
            tr.addEventListener('mouseup', cancelPress);
            tr.addEventListener('mouseleave', cancelPress);

            tableBody.appendChild(tr);
        });

    } catch (err) {
        console.error('Error loading products:', err);
        tableBody.innerHTML = '<tr><td colspan="9" style="text-align: center; color: var(--danger);">Failed to load products.</td></tr>';
    }
}

// Edit actions helper
function editProductAction(product) {
    // Switch to edit form tab on mobile
    const formTabBtn = document.querySelector('.product-tab-btn[data-tab="form"]');
    if (formTabBtn) formTabBtn.click();

    editingProductId = product.id;
    document.getElementById('product-name').value = product.name;
    document.getElementById('product-category').value = product.category;
    document.getElementById('product-purchase').value = product.purchase_price !== undefined ? product.purchase_price : '';
    document.getElementById('product-retail').value = product.retail_price;
    document.getElementById('product-wholesale').value = product.wholesale_price;
    document.getElementById('product-unit').value = product.unit;
    document.getElementById('product-stock').value = product.stock !== null ? product.stock : '';
    document.getElementById('product-image-base64').value = product.image;

    const preview = document.getElementById('product-image-preview');
    if (preview) {
        if (product.image) {
            preview.src = product.image;
            preview.style.display = 'block';
        } else {
            preview.style.display = 'none';
        }
    }

    document.getElementById('product-form-title').innerText = 'Edit Product';
    document.getElementById('cancel-product-edit').style.display = 'inline-block';
    
    // Scroll form into view for mobile
    document.getElementById('product-form-container').scrollIntoView({ behavior: 'smooth' });
}

// Delete product confirmation
async function deleteProductAction(id, name) {
    const confirmDelete = await showConfirm('Delete Product', `Are you sure you want to delete "${name}"?`, 'Delete', 'Cancel');
    if (confirmDelete) {
        try {
            await deleteProduct(id);
            showToast('Product deleted successfully.', 'success');
            loadProductsList();
        } catch (err) {
            showToast('Failed to delete product: ' + err.message, 'error');
        }
    }
}

// Reset form fields
function resetProductForm() {
    // Switch to list view tab on mobile
    const listTabBtn = document.querySelector('.product-tab-btn[data-tab="list"]');
    if (listTabBtn) listTabBtn.click();

    editingProductId = null;
    document.getElementById('product-form').reset();
    document.getElementById('product-image-base64').value = '';
    document.getElementById('product-form-title').innerText = 'Add New Product';
    document.getElementById('cancel-product-edit').style.display = 'none';
    
    const preview = document.getElementById('product-image-preview');
    if (preview) {
        preview.style.display = 'none';
        preview.src = '';
    }
}

// Helper to escape HTML tags
function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}

// Bulk Selection Actions Initializer
function initBulkActions() {
    const btnCancel = document.getElementById('btn-cancel-select');
    if (btnCancel) {
        btnCancel.addEventListener('click', exitSelectMode);
    }

    const btnDelete = document.getElementById('btn-bulk-delete');
    if (btnDelete) {
        btnDelete.addEventListener('click', handleBulkDelete);
    }

    const checkAll = document.getElementById('check-all-products');
    if (checkAll) {
        checkAll.addEventListener('change', (e) => {
            const listSection = document.getElementById('product-list-section');
            if (!listSection) return;

            const checkboxes = listSection.querySelectorAll('.product-checkbox');
            checkboxes.forEach(chk => {
                chk.checked = e.target.checked;
                chk.closest('tr').classList.toggle('row-selected', e.target.checked);
            });
            updateSelectedCount();
        });
    }
}

function enterSelectMode(firstProductId) {
    const listSection = document.getElementById('product-list-section');
    const bulkActions = document.getElementById('product-bulk-actions');
    const titleText = document.getElementById('product-panel-title-text');

    if (!listSection || !bulkActions || !titleText) return;

    isSelectMode = true;
    listSection.classList.add('select-mode-active');
    bulkActions.style.display = 'flex';
    titleText.style.display = 'none';

    // Show checkbox column
    const checkboxes = listSection.querySelectorAll('.col-checkbox');
    checkboxes.forEach(el => el.style.display = 'table-cell');

    // Select the first product
    if (firstProductId) {
        const tr = listSection.querySelector(`tr[data-id="${firstProductId}"]`);
        const chk = listSection.querySelector(`.product-checkbox[data-id="${firstProductId}"]`);
        if (tr && chk) {
            chk.checked = true;
            tr.classList.add('row-selected');
        }
    }

    updateSelectedCount();
    showToast('Select Mode Activated. Tap rows to select.', 'info');
}

function exitSelectMode() {
    const listSection = document.getElementById('product-list-section');
    const bulkActions = document.getElementById('product-bulk-actions');
    const titleText = document.getElementById('product-panel-title-text');

    if (!listSection || !bulkActions || !titleText) return;

    isSelectMode = false;
    listSection.classList.remove('select-mode-active');
    bulkActions.style.display = 'none';
    titleText.style.display = 'inline';

    // Hide checkbox column
    const checkboxes = listSection.querySelectorAll('.col-checkbox');
    checkboxes.forEach(el => el.style.display = 'none');

    // Clear checks
    const allChecks = listSection.querySelectorAll('input[type="checkbox"]');
    allChecks.forEach(chk => chk.checked = false);

    // Remove row highlights
    const rows = listSection.querySelectorAll('tbody tr');
    rows.forEach(tr => tr.classList.remove('row-selected'));
}

function updateSelectedCount() {
    const listSection = document.getElementById('product-list-section');
    if (!listSection) return;

    const checkedCount = listSection.querySelectorAll('.product-checkbox:checked').length;
    const label = document.getElementById('selected-count-label');
    if (label) {
        label.innerText = `${checkedCount} Selected`;
    }

    const checkAll = document.getElementById('check-all-products');
    const totalCount = listSection.querySelectorAll('.product-checkbox').length;
    if (checkAll) {
        checkAll.checked = (checkedCount === totalCount && totalCount > 0);
    }
}

async function handleBulkDelete() {
    const listSection = document.getElementById('product-list-section');
    if (!listSection) return;

    const checkedBoxes = listSection.querySelectorAll('.product-checkbox:checked');
    if (checkedBoxes.length === 0) {
        showToast('Please select at least one product to delete.', 'warning');
        return;
    }

    const ids = Array.from(checkedBoxes).map(chk => Number(chk.getAttribute('data-id')));
    const confirmDelete = await showConfirm(
        'Delete Selected Products', 
        `Are you sure you want to permanently delete these ${ids.length} selected products?`, 
        'Delete All', 
        'Cancel'
    );

    if (confirmDelete) {
        try {
            await deleteProducts(ids);
            showToast(`Successfully deleted ${ids.length} products.`, 'success');
            loadProductsList();
        } catch (err) {
            console.error('Error during bulk deletion:', err);
            showToast('Failed to delete selected products: ' + err.message, 'error');
        }
    }
}
