// ==========================================
// ORDER STICKER QR CODE GENERATOR
// ==========================================

// One list drives the form, QR text, scan parser, preview and sticker.
// id    = input id in index.html
// label = text stored in the QR code and shown on screen
// short = shorter label for the printed sticker
const FIELDS = [
    { id: "buyerName",       label: "Buyer Name",       required: true, short: "Buyer" },
    { id: "acName",          label: "A/C Name",         short: "A/C Name" },
    { id: "workOrderNo",     label: "4H Work Order No", required: true, short: "4H W/O No" },
    { id: "itemDescription", label: "Item Description", required: true, short: "Item" },
    { id: "gsm",             label: "GSM",              required: true, short: "GSM" },
    { id: "dia",             label: "Dia",              short: "Dia" },
    { id: "color",           label: "Color",            required: true, short: "Color" },
    { id: "batchNo",         label: "Batch/Lot No",     short: "Batch/Lot" },
    { id: "size",            label: "Size",             short: "Size" },
    { id: "shadeNo",         label: "Shade/Art No",     short: "Shade/Art" },
    { id: "styleNo",         label: "Style No",         required: true, short: "Style No" },
    { id: "poNo",            label: "P/O No",           required: true, short: "P/O No" },
    { id: "supplierName",    label: "Supplier Name",    short: "Supplier" },
    { id: "receivedDate",    label: "Received Date",    required: true, short: "Received" },
    { id: "quantity",        label: "Received Quantity", short: "Received Qty" },
    { id: "location",        label: "Location",         required: true, short: "Location" },
    { id: "fileNo",          label: "File No",          required: true, short: "File No" }
];

const orderForm = document.getElementById("orderForm");
const resultSection = document.getElementById("resultSection");
const emptyCard = document.getElementById("emptyCard");
const qrCodeContainer = document.getElementById("qrCode");
const orderPreview = document.getElementById("orderPreview");

const stickerQR = document.getElementById("stickerQR");

const downloadBtn = document.getElementById("downloadBtn");
const printBtn = document.getElementById("printBtn");

const startScannerBtn = document.getElementById("startScanner");
const stopScannerBtn = document.getElementById("stopScanner");
const scanResult = document.getElementById("scanResult");

let currentOrder = null;
let currentQR = null;
let html5QrCode = null;
let stickerReady = false;

// yyyy-mm-dd (date input) -> dd-mm-yyyy
function formatDate(value) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    return m ? `${m[3]}-${m[2]}-${m[1]}` : value;
}

// 1. Read form
function getOrderData() {
    const order = {};
    FIELDS.forEach(f => {
        let v = document.getElementById(f.id).value.trim();
        if (f.id === "receivedDate") v = formatDate(v);
        order[f.id] = v;
    });
    return order;
}

// 2. Order -> QR text (one "Label: value" per line)
function createOrderQRData(order) {
    return FIELDS
        .filter(f => order[f.id])          // optional fields left empty are skipped
        .map(f => `${f.label}: ${order[f.id]}`)
        .join("\n");
}

// 3. Generate QR
function generateQR(data, container, size = 200) {
    container.replaceChildren();

    new QRCode(container, {
        text: data,
        width: size,
        height: size,
        colorDark: "#000000",
        colorLight: "#ffffff",
        correctLevel: QRCode.CorrectLevel.L   // more details = lower density, easier to scan
    });

    // qrcodejs draws a <canvas> right away, but later hides it (inline style)
    // and fills an <img>. CSS keeps the canvas visible and hides the <img>.
}

// 4. Order rows on screen
function displayOrder(order, target) {
    target.replaceChildren();

    FIELDS.forEach(f => {
        if (!order[f.id]) return;          // skip empty optional fields
        const p = document.createElement("p");
        const strong = document.createElement("strong");
        const span = document.createElement("span");
        strong.textContent = f.label;
        span.textContent = order[f.id];
        p.append(strong, span);
        target.appendChild(p);
    });
}

// 5. Fill the hidden tag: only filled-in fields, QR on the right
function mk(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
}

function prepareSticker(order) {
    // The printed tag shows ONLY the required fields.
    // The QR code still holds everything that was filled in.

    // Header
    document.getElementById("tBuyer").textContent = order.buyerName;
    document.getElementById("tStyle").textContent = "FILE NO: " + order.fileNo;   // pill under buyer name
    document.getElementById("tDate").textContent = "DATE: " + order.receivedDate;
    const tLoc = document.getElementById("tLoc");
    tLoc.replaceChildren(mk("div", "tl-label", "LOCATION:"), mk("div", "tl-val", order.location));
    document.getElementById("tId").textContent = "ID: " + order.poNo;

    const main = document.getElementById("tagMain");
    main.replaceChildren();

    // P/O number box
    const box = mk("div", "order-box");
    box.append(mk("div", "t-label", "P/O NO:"), mk("div", "t-value", order.poNo));
    main.appendChild(box);

    // 4H work order no
    const wo = mk("div", "t-row");
    wo.append(mk("span", "lbl", "4H WORK ORDER NO:"), mk("span", "val", order.workOrderNo));
    main.appendChild(wo);

    // Colour (with a colour dot when the text is a valid CSS colour, e.g. "Navy")
    if (order.color) {
        const row = mk("div", "t-row");
        const val = mk("span", "val");
        if (window.CSS && CSS.supports("color", order.color)) {
            const dot = mk("span", "dot");
            dot.style.background = order.color;
            val.appendChild(dot);
        }
        val.appendChild(document.createTextNode(order.color.toUpperCase()));
        row.append(mk("span", "lbl", "COLOUR:"), val);
        main.appendChild(row);
    }

    // Style no (this slot used to hold File No)
    const styleRow = mk("div", "t-row");
    styleRow.append(mk("span", "lbl", "STYLE NO:"), mk("span", "val", order.styleNo));
    main.appendChild(styleRow);

    // GSM (same layout as the Style row: label left, value right)
    const gsmRow = mk("div", "t-row");
    gsmRow.append(mk("span", "lbl", "GSM:"), mk("span", "val", order.gsm));
    main.appendChild(gsmRow);

    // Item description
    const item = mk("div", "t-block");
    item.append(mk("div", "t-label", "ITEM DESC:"), mk("div", "big", order.itemDescription));
    main.appendChild(item);

    generateQR(createOrderQRData(order), stickerQR, 400);
    stickerReady = true;
}

function printSticker() {
    if (!stickerReady) {
        alert("Please generate or scan a QR code first.");
        return;
    }
    window.print();
}

// 6. Form submit
orderForm.addEventListener("submit", function (event) {
    event.preventDefault();

    currentOrder = getOrderData();

    if (FIELDS.some(f => f.required && !currentOrder[f.id])) {
        alert("Please fill in all required fields (*).");
        return;
    }

    currentQR = createOrderQRData(currentOrder);

    generateQR(currentQR, qrCodeContainer, 260);
    displayOrder(currentOrder, orderPreview);
    prepareSticker(currentOrder);

    emptyCard.hidden = true;
    resultSection.hidden = false;

    if (window.innerWidth <= 760) {
        resultSection.scrollIntoView({ behavior: "smooth" });
    }
});

// 7. Download PNG
downloadBtn.addEventListener("click", function () {
    if (!currentQR || !currentOrder) {
        alert("Please generate a QR code first.");
        return;
    }

    const canvas = qrCodeContainer.querySelector("canvas");
    const image = qrCodeContainer.querySelector("img");
    let imageURL;

    if (canvas) imageURL = canvas.toDataURL("image/png");
    else if (image && image.src) imageURL = image.src;
    else { alert("QR code not found."); return; }

    const safeName = currentOrder.poNo.replace(/[^\w\-]+/g, "_");

    const link = document.createElement("a");
    link.href = imageURL;
    link.download = `QR_${safeName}.png`;
    link.click();
});

printBtn.addEventListener("click", printSticker);

// 8. Parse scanned text
function parseOrderQR(decodedText) {
    const byLabel = {};
    FIELDS.forEach(f => { byLabel[f.label.toLowerCase()] = f.id; });
    byLabel["quantity"] = "quantity";   // older QR codes used the label "Quantity"

    const order = {};

    decodedText.split(/\r?\n/).forEach(line => {
        const i = line.indexOf(":");
        if (i === -1) return;

        const id = byLabel[line.substring(0, i).trim().toLowerCase()];
        if (id) order[id] = line.substring(i + 1).trim();
    });

    if (!FIELDS.every(f => !f.required || order[f.id])) {
        throw new Error("Invalid or incomplete order QR code.");
    }
    return order;
}

// 9. Scan success
async function onScanSuccess(decodedText) {
    try {
        const order = parseOrderQR(decodedText);

        scanResult.replaceChildren();

        const preview = document.createElement("div");
        preview.className = "order-preview";
        displayOrder(order, preview);

        const group = document.createElement("div");
        group.className = "button-group";
        const scanPrint = document.createElement("button");
        scanPrint.type = "button";
        scanPrint.className = "btn primary";
        scanPrint.textContent = "Print sticker";
        scanPrint.addEventListener("click", printSticker);
        group.appendChild(scanPrint);

        scanResult.append(preview, group);

        prepareSticker(order);

        await resetScanner();

        startScannerBtn.hidden = false;
        stopScannerBtn.hidden = true;

        scanResult.scrollIntoView({ behavior: "smooth", block: "nearest" });

    } catch (error) {
        scanResult.replaceChildren();
        const msg = document.createElement("p");
        msg.className = "scan-error";
        msg.textContent = error.message;
        scanResult.appendChild(msg);
    }
}

// 10. Start / stop scanner
const scanStatus = document.getElementById("scanStatus");

function setScanStatus(text) {
    scanStatus.textContent = text || "";
    scanStatus.hidden = !text;
}

function cameraErrorMessage(error) {
    const name = (error && error.name) || "";
    const msg = String((error && error.message) || error || "");

    if (!window.isSecureContext) {
        return "The camera only works on a secure (https) page. Open the website using its https:// link.";
    }
    if (name === "NotAllowedError" || /permission|denied|allowed/i.test(msg)) {
        return "Camera permission was blocked. Allow camera access for this site in your browser settings, then tap Start scanner again.";
    }
    if (name === "NotFoundError" || /no camera|not found|requested device/i.test(msg)) {
        return "No camera was found on this device.";
    }
    if (name === "NotReadableError" || /in use|could not start/i.test(msg)) {
        return "The camera is being used by another app or browser tab. Close it and try again.";
    }
    return "Unable to start the camera: " + msg;
}

async function resetScanner() {
    if (!html5QrCode) return;
    try { if (html5QrCode.isScanning) await html5QrCode.stop(); } catch (e) {}
    try { html5QrCode.clear(); } catch (e) {}
    html5QrCode = null;
}

async function startCamera(cameraConfig) {
    await resetScanner();

    html5QrCode = new Html5Qrcode("reader", {
        verbose: false,
        experimentalFeatures: { useBarCodeDetectorIfSupported: true }
    });

    await html5QrCode.start(
        cameraConfig,
        {
            fps: 10,
            // scan box = 75% of the video's smaller side (works on phones and PCs)
            qrbox: (w, h) => {
                const side = Math.floor(Math.min(w, h) * 0.75);
                return { width: side, height: side };
            }
        },
        onScanSuccess,
        () => {}   // ignore "no QR found in this frame"
    );
}

startScannerBtn.addEventListener("click", async function () {
    setScanStatus("");

    if (typeof Html5Qrcode === "undefined") {
        setScanStatus("The scanner library did not load. Check your internet connection and refresh the page.");
        return;
    }

    startScannerBtn.disabled = true;

    try {
        try {
            await startCamera({ facingMode: "environment" });   // phone back camera
        } catch (firstError) {
            if (!window.isSecureContext || /permission|denied|allowed/i.test(String(firstError))) throw firstError;
            await startCamera({ facingMode: "user" });          // laptop webcam / front camera
        }

        startScannerBtn.hidden = true;
        stopScannerBtn.hidden = false;

    } catch (error) {
        await resetScanner();
        setScanStatus(cameraErrorMessage(error));
    } finally {
        startScannerBtn.disabled = false;
    }
});

stopScannerBtn.addEventListener("click", async function () {
    await resetScanner();
    setScanStatus("");
    startScannerBtn.hidden = false;
    stopScannerBtn.hidden = true;
});

// 11. Init
window.addEventListener("DOMContentLoaded", function () {
    resultSection.hidden = true;
    stopScannerBtn.hidden = true;
    document.getElementById("receivedDate").valueAsDate = new Date();  // default: today
});
