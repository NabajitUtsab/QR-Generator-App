// ==========================================
// ORDER STICKER QR CODE GENERATOR
// ==========================================

// ==========================================
// GOOGLE SHEET SETTINGS  (see Code.gs + setup steps)
// ==========================================
const SHEET_CONFIG = {
    // One Google Sheet + Apps Script deployment per section.
    // Paste each Web app URL here; the secret must match SECRET in that sheet's Code.gs.
    fabric:  { url: "https://script.google.com/macros/s/AKfycbz4bnpUjG4sVBRDmDyhkQSLGX0FoM11zV0r3z5otMGXLrGdt4hRou6wF1yD9kbMvli-VQ/exec",  secret: "youknowwhonabajit" },
    trims:   { url: "https://script.google.com/macros/s/AKfycbwE9sXDQY7I4aZ05igmtVMRcFTo0KIgV6aMaoHBRRlrnZdin_6d5t4TEJET6V3ts9K_/exec",    secret: "youknowwhonabajit" },
    cutting: { url: "https://script.google.com/macros/s/AKfycbz0-qk-k20SlTyWvsk3XD9jbe33bDUQxKu_wvsI_JMu9QTqFY1mm0KhzyzXwQTR2kKm/exec",  secret: "youknowwhonabajit" }
};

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
    { id: "fileNo",          label: "File No",          required: true, short: "File No" },
    { id: "inspectionDate",  label: "Inspection Date",  required: true, short: "Inspection" },
    { id: "etaDate",         label: "ETA Date",         required: true, short: "ETA" }
];

// Date inputs are stored/printed as dd-mm-yyyy
const DATE_FIELDS = ["receivedDate", "inspectionDate", "etaDate"];

// Today's date (local time) as yyyy-mm-dd, the format a date input needs
function todayInputValue() {
    const d = new Date();
    const p = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Put today's date in the date fields (hidden fields are skipped).
// onlyEmpty = true keeps dates the user already chose.
function setDefaultDates(onlyEmpty) {
    DATE_FIELDS.forEach(id => {
        const f = FIELDS.find(x => x.id === id);
        const input = document.getElementById(id);
        if (isHidden(f) || (onlyEmpty && input.value)) return;
        input.value = todayInputValue();
    });
}

// Sections chosen on the start page -> text shown in the sticker badge
// tag      = title printed at the top-left of the sticker
// layout   = which sticker layout is printed ("store" or "cutting")
// optional = fields that are NOT required in that section
// hide     = fields not used at all in that section (hidden on the form)
const DEPARTMENTS = {
    fabric:  { name: "Store (Fabric)", badge: "FABRIC STORE", tag: "FABRIC SPECIFICATION TAG", layout: "store",   optional: [],                      hide: [] },
    trims:   { name: "Store (Trims)",  badge: "TRIMS STORE",  tag: "TRIMS SPECIFICATION TAG",  layout: "store",   optional: ["gsm"],                 hide: [] },
    cutting: { name: "Cutting",        badge: "CUTTING",      tag: "CUTTING SPECIFICATION TAG", layout: "cutting", optional: ["workOrderNo", "gsm"],   hide: ["inspectionDate", "etaDate"] }
};
let currentDept = null;

const startPage = document.getElementById("startPage");
const appRoot = document.getElementById("app");
const startForm = document.getElementById("startForm");
const deptSelect = document.getElementById("deptSelect");
const tBadge = document.getElementById("tBadge");
const tKicker = document.querySelector("#printArea .kicker");   // title at the top-left of the sticker

// Is this field required in the chosen section?
function isHidden(f) {
    return !!currentDept && DEPARTMENTS[currentDept].hide.includes(f.id);
}

function isRequired(f) {
    const optional = currentDept ? DEPARTMENTS[currentDept].optional : [];
    return !!f.required && !optional.includes(f.id) && !isHidden(f);
}

function applyDepartment(key) {
    currentDept = key;
    const d = DEPARTMENTS[key];
    tBadge.textContent = d.badge;                              // sticker badge
    tKicker.textContent = "\u2605 " + d.tag;                   // sticker title (star + text)
    document.getElementById("deptName").textContent = d.name;  // header chip

    // Update the required rules and the red * on the form for this section
    FIELDS.forEach(f => {
        const input = document.getElementById(f.id);
        input.required = isRequired(f);
        const star = document.querySelector(`label[for="${f.id}"] .req`);
        if (star) star.hidden = !isRequired(f);

        // fields that this section does not use are hidden and emptied
        input.closest(".form-group").hidden = isHidden(f);
        if (isHidden(f)) input.value = "";
    });
    setDefaultDates(true);   // Inspection / ETA date start as today
}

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
        if (DATE_FIELDS.includes(f.id)) v = formatDate(v);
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

    // Helpers
    const addRow = (label, value) => {            // label left, value right; skipped when empty
        if (!value) return;
        const r = mk("div", "t-row");
        r.append(mk("span", "lbl", label), mk("span", "val", value));
        main.appendChild(r);
    };
    const addColour = (el, color) => {            // colour dot when the text is a valid CSS colour, e.g. "Navy"
        if (window.CSS && CSS.supports("color", color)) {
            const dot = mk("span", "dot");
            dot.style.background = color;
            el.appendChild(dot);
        }
        el.appendChild(document.createTextNode(color.toUpperCase()));
    };
    const addDatePair = (o) => {                  // two small columns: label above value
        if (!o.inspectionDate && !o.etaDate) return;
        const pair = mk("div", "t-pair t-dates");
        [["INSPECTION DATE:", o.inspectionDate], ["ETA DATE:", o.etaDate]].forEach(([label, value]) => {
            const cell = mk("div");
            cell.append(mk("div", "t-label", label), mk("div", "big", value || "-"));
            pair.appendChild(cell);
        });
        main.appendChild(pair);
    };
    const addItem = () => {
        const item = mk("div", "t-block");
        item.append(mk("div", "t-label", "ITEM DESC:"), mk("div", "big", order.itemDescription));
        main.appendChild(item);
    };

    const layout = currentDept ? DEPARTMENTS[currentDept].layout : "cutting";

    if (layout === "store") {
        // Fabric store / Trims store: colour in the highlighted box,
        // then Item desc, P/O no, 4H work order no, GSM, Style no
        const box = mk("div", "order-box");
        const colourVal = mk("div", "t-value");
        addColour(colourVal, order.color);
        box.append(mk("div", "t-label", "COLOUR:"), colourVal);
        main.appendChild(box);

        addItem();
        addRow("P/O NO:", order.poNo);
        addRow("4H WORK ORDER NO:", order.workOrderNo);
        if (currentDept === "fabric") {
            addRow("BATCH/LOT NO:", order.batchNo);   // Fabric store only; optional, hidden when empty
        }
        addRow("GSM:", order.gsm);                // optional in Trims
        addRow("STYLE NO:", order.styleNo);
        addDatePair(order);          // Inspection date and ETA date side by side
    } else {
        // Cutting: P/O no in the box, then 4H work order no, colour, style, GSM, item
        const box = mk("div", "order-box");
        box.append(mk("div", "t-label", "P/O NO:"), mk("div", "t-value", order.poNo));
        main.appendChild(box);

        addRow("4H WORK ORDER NO:", order.workOrderNo);   // optional in Cutting

        if (order.color) {
            const r = mk("div", "t-row");
            const val = mk("span", "val");
            addColour(val, order.color);
            r.append(mk("span", "lbl", "COLOUR:"), val);
            main.appendChild(r);
        }

        addRow("STYLE NO:", order.styleNo);
        addRow("GSM:", order.gsm);                // optional in Cutting
        addItem();
    }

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

    if (FIELDS.some(f => isRequired(f) && !currentOrder[f.id])) {
        alert("Please fill in all required fields (*).");
        return;
    }

    currentQR = createOrderQRData(currentOrder);

    generateQR(currentQR, qrCodeContainer, 260);
    displayOrder(currentOrder, orderPreview);
    prepareSticker(currentOrder);
    saveToSheet(currentOrder);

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

    // A scanned code may come from any section, so only fields required in every section are checked
    const requiredEverywhere = f => f.required && !Object.values(DEPARTMENTS).some(d => d.optional.includes(f.id) || d.hide.includes(f.id));
    if (!FIELDS.every(f => !requiredEverywhere(f) || order[f.id])) {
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

// 10b. Save to Google Sheet (one tab per day, one row per order)
const saveStatus = document.getElementById("saveStatus");

function setSaveStatus(text, kind, retryOrder) {
    saveStatus.className = "save-status" + (kind ? " " + kind : "");
    saveStatus.textContent = text;
    saveStatus.hidden = !text;
    if (retryOrder) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "link-btn";
        b.textContent = "Retry";
        b.addEventListener("click", () => saveToSheet(retryOrder));
        saveStatus.appendChild(b);
    }
}

async function saveToSheet(order) {
    const cfg = SHEET_CONFIG[currentDept];
    if (!cfg || !cfg.url || cfg.url.startsWith("PASTE_")) {
        setSaveStatus("This section's Google Sheet is not connected yet (set SHEET_CONFIG in script.js).", "error");
        return;
    }
    setSaveStatus("Generating...", "");

    const payload = {
        secret: cfg.secret,
        section: currentDept ? DEPARTMENTS[currentDept].name : "",
        row: FIELDS.map(f => order[f.id] || "")
    };

    try {
        // text/plain avoids the CORS pre-flight request that Apps Script cannot answer
        const res = await fetch(cfg.url, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || "Save failed");
        setSaveStatus("Generated.", "ok");
    } catch (err) {
        setSaveStatus("Not saved: " + err.message + ".", "error", order);
    }
}

// 10c. Clear form
document.getElementById("clearBtn").addEventListener("click", function () {
    orderForm.reset();
    setDefaultDates(false);  // dates back to today
    document.getElementById("buyerName").focus();
});

// 11. Start page
startForm.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!DEPARTMENTS[deptSelect.value]) return;

    applyDepartment(deptSelect.value);
    startPage.hidden = true;
    appRoot.hidden = false;
    window.scrollTo(0, 0);
});

document.getElementById("changeDept").addEventListener("click", async function () {
    await resetScanner();
    setScanStatus("");
    startScannerBtn.hidden = false;
    stopScannerBtn.hidden = true;

    appRoot.hidden = true;
    startPage.hidden = false;
    deptSelect.value = currentDept || "";
});

// 12. Init
window.addEventListener("DOMContentLoaded", function () {
    resultSection.hidden = true;
    stopScannerBtn.hidden = true;
    setDefaultDates(true);   // dates default to today
});
