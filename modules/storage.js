let MODULE_NAME = '';

function ctx() {
    return SillyTavern.getContext();
}

export function initStorage(moduleName) {
    MODULE_NAME = moduleName;
}

function getStore() {
    return ctx().extensionSettings[MODULE_NAME];
}

export function getAllImages() {
    var store = getStore();
    if (!store.images) store.images = {};
    return store.images;
}

export function getImage(name) {
    var images = getAllImages();
    return images[name] || null;
}

export function saveImage(name, dataUrl, mimeType) {
    var images = getAllImages();
    images[name] = {
        dataUrl: dataUrl,
        mimeType: mimeType,
        size: estimateBytes(dataUrl),
        addedAt: Date.now(),
    };
    ctx().saveSettingsDebounced();
}

export function deleteImage(name) {
    var images = getAllImages();
    if (images[name]) {
        delete images[name];
        ctx().saveSettingsDebounced();
        return true;
    }
    return false;
}

export function renameImage(oldName, newName) {
    var images = getAllImages();
    if (!images[oldName]) return false;
    if (images[newName]) return false;
    images[newName] = images[oldName];
    delete images[oldName];
    ctx().saveSettingsDebounced();
    return true;
}

export function estimateBytes(dataUrl) {
    var s = String(dataUrl || '');
    var idx = s.indexOf(',');
    var b64 = idx >= 0 ? s.substring(idx + 1) : s;
    return Math.floor((b64.length * 3) / 4);
}

export function getTotalBytes() {
    var images = getAllImages();
    var names = Object.keys(images);
    var total = 0;
    for (var i = 0; i < names.length; i++) {
        var item = images[names[i]];
        total += item.size || estimateBytes(item.dataUrl);
    }
    return total;
}

export function formatBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(2) + ' MB';
}

export function fileToDataUrl(file) {
    return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () {
            resolve(reader.result);
        };
        reader.onerror = function () {
            reject(new Error('文件读取失败'));
        };
        reader.readAsDataURL(file);
    });
}

export function compressImage(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
        var reader = new FileReader();

        reader.onload = function () {
            var img = new Image();

            img.onload = function () {
                var w = img.naturalWidth;
                var h = img.naturalHeight;
                var longest = Math.max(w, h);
                var scale = longest > 0 ? Math.min(1, maxSide / longest) : 1;

                if (scale >= 1) {
                    resolve({ dataUrl: reader.result, mimeType: file.type, compressed: false });
                    return;
                }

                var cw = Math.max(1, Math.round(w * scale));
                var ch = Math.max(1, Math.round(h * scale));

                var canvas = document.createElement('canvas');
                canvas.width = cw;
                canvas.height = ch;

                var g = canvas.getContext('2d');
                g.fillStyle = '#ffffff';
                g.fillRect(0, 0, cw, ch);
                g.drawImage(img, 0, 0, cw, ch);

                resolve({
                    dataUrl: canvas.toDataURL('image/jpeg', quality),
                    mimeType: 'image/jpeg',
                    compressed: true,
                });
            };

            img.onerror = function () {
                reject(new Error('图片解码失败'));
            };

            img.src = reader.result;
        };

        reader.onerror = function () {
            reject(new Error('文件读取失败'));
        };

        reader.readAsDataURL(file);
    });
}