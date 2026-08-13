import {
    getAllImages,
    saveImage,
    deleteImage,
    renameImage,
    fileToDataUrl,
    compressImage,
    estimateBytes,
    getTotalBytes,
    formatBytes,
} from './storage.js';

let MODULE_NAME = '';
let pendingFile = null;
let filterText = '';

const NAME_RULE = /^[\w\-\u4e00-\u9fa5]+$/;

function ctx() {
    return SillyTavern.getContext();
}

function getSettings() {
    return ctx().extensionSettings[MODULE_NAME];
}

export function initUI(moduleName) {
    MODULE_NAME = moduleName;
    bindEvents();
    loadInitialValues();
    renderList();
}

export function refreshPanel() {
    loadInitialValues();
    renderList();
}

function loadInitialValues() {
    var s = getSettings();
    $('#stpi-enabled').prop('checked', s.enabled !== false);
    $('#stpi-compress').prop('checked', s.compress !== false);
    $('#stpi-max-side').val(s.maxSide || 1024);
}

function bindEvents() {
    var $panel = $('#stpi-panel');
    $panel.off('.stpi');
    $(document).off('paste.stpi');

    $panel.on('change.stpi', '#stpi-enabled', function () {
        getSettings().enabled = $(this).prop('checked');
        ctx().saveSettingsDebounced();
    });

    $panel.on('change.stpi', '#stpi-compress', function () {
        getSettings().compress = $(this).prop('checked');
        ctx().saveSettingsDebounced();
    });

    $panel.on('change.stpi', '#stpi-max-side', function () {
        var v = parseInt($(this).val());
        if (isNaN(v) || v < 64) {
            toastr.warning('最长边需要是不小于 64 的数字');
            $(this).val(getSettings().maxSide || 1024);
            return;
        }
        getSettings().maxSide = v;
        ctx().saveSettingsDebounced();
    });

    $panel.on('click.stpi', '#stpi-drop-zone', function (e) {
        if (e.target && e.target.id === 'stpi-file-input') return;
        $('#stpi-file-input').trigger('click');
    });

    $panel.on('change.stpi', '#stpi-file-input', function () {
        var file = this.files && this.files[0];
        setPendingFile(file || null);
    });

    $panel.on('dragover.stpi', '#stpi-drop-zone', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $(this).addClass('stpi-drop-active');
    });

    $panel.on('dragleave.stpi', '#stpi-drop-zone', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $(this).removeClass('stpi-drop-active');
    });

    $panel.on('drop.stpi', '#stpi-drop-zone', function (e) {
        e.preventDefault();
        e.stopPropagation();
        $(this).removeClass('stpi-drop-active');

        var dt = e.originalEvent && e.originalEvent.dataTransfer;
        var file = dt && dt.files && dt.files[0];
        if (!file || file.type.indexOf('image/') !== 0) {
            toastr.warning('请拖入图片文件');
            return;
        }
        setPendingFile(file);
    });

    $(document).on('paste.stpi', function (e) {
        if ($('#stpi-panel').hasClass('stpi-hidden')) return;

        var target = e.target;
        if (target && target.id === 'send_textarea') return;

        var clipboard = e.originalEvent && e.originalEvent.clipboardData;
        var items = clipboard && clipboard.items;
        if (!items) return;

        for (var i = 0; i < items.length; i++) {
            if (items[i].kind === 'file' && items[i].type.indexOf('image/') === 0) {
                var file = items[i].getAsFile();
                if (file) {
                    setPendingFile(file);
                    toastr.info('已从剪贴板读取图片');
                    e.preventDefault();
                }
                return;
            }
        }
    });

    $panel.on('click.stpi', '#stpi-save-btn', onSave);

    $panel.on('click.stpi', '#stpi-clear-btn', function () {
        setPendingFile(null);
    });

    $panel.on('input.stpi', '#stpi-search-input', function () {
        filterText = String($(this).val() || '').trim();
        renderList();
    });

    $panel.on('click.stpi', '.stpi-thumb', function () {
        $(this).toggleClass('stpi-thumb-big');
    });

    $panel.on('click.stpi', '.stpi-copy', onCopy);
    $panel.on('click.stpi', '.stpi-rename', onRename);
    $panel.on('click.stpi', '.stpi-delete', onDelete);
}

function setPendingFile(file) {
    pendingFile = file;

    if (!file) {
        $('#stpi-file-input').val('');
        $('#stpi-upload-hint').text('未选择文件');
        $('#stpi-drop-zone').removeClass('stpi-has-file');
        return;
    }

    $('#stpi-drop-zone').addClass('stpi-has-file');
    var sizeKb = (file.size / 1024).toFixed(1);
    $('#stpi-upload-hint').text(file.name + '（' + sizeKb + ' KB）');

    if (!String($('#stpi-name-input').val() || '').trim()) {
        var base = String(file.name || '').replace(/\.[^.]+$/, '');
        var guess = base.replace(/[^\w\-\u4e00-\u9fa5]/g, '_');
        if (guess) $('#stpi-name-input').val(guess);
    }
}

async function onSave() {
    var name = String($('#stpi-name-input').val() || '').trim();

    if (!name) {
        toastr.warning('请填写图片名称');
        return;
    }
    if (!NAME_RULE.test(name)) {
        toastr.warning('名称只允许中英文、数字、下划线、短横线');
        return;
    }
    if (!pendingFile) {
        toastr.warning('请先选择图片');
        return;
    }

    if (getAllImages()[name]) {
        var ok = await ctx().callGenericPopup('名称 "' + name + '" 已存在，覆盖它吗？', ctx().POPUP_TYPE.CONFIRM);
        if (!ok) return;
    }

    try {
        var s = getSettings();
        var result;

        if (s.compress !== false) {
            var maxSide = parseInt(s.maxSide);
            if (isNaN(maxSide) || maxSide < 64) maxSide = 1024;
            result = await compressImage(pendingFile, maxSide, 0.85);
        } else {
            result = {
                dataUrl: await fileToDataUrl(pendingFile),
                mimeType: pendingFile.type,
                compressed: false,
            };
        }

        var bytes = estimateBytes(result.dataUrl);
        saveImage(name, result.dataUrl, result.mimeType);

        toastr.success('已保存 ' + name + '，体积 ' + formatBytes(bytes));
        if (bytes > 1024 * 1024) {
            toastr.warning('这张图超过 1 MB，建议开启压缩或调小最长边');
        }

        setPendingFile(null);
        $('#stpi-name-input').val('');
        renderList();
    } catch (err) {
        console.error(err);
        toastr.error('保存失败：' + err.message);
    }
}

async function onCopy(e) {
    var name = String($(e.currentTarget).closest('.stpi-item').attr('data-name') || '');
    var text = '{{img:' + name + '}}';

    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
        } else {
            var ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
        }
        toastr.success('已复制 ' + text);
    } catch (err) {
        console.error(err);
        toastr.error('复制失败，请手动输入 ' + text);
    }
}

async function onRename(e) {
    var name = String($(e.currentTarget).closest('.stpi-item').attr('data-name') || '');
    var newName = await ctx().callGenericPopup('输入新名称：', ctx().POPUP_TYPE.INPUT, name);

    if (!newName) return;
    newName = String(newName).trim();
    if (!newName || newName === name) return;

    if (!NAME_RULE.test(newName)) {
        toastr.warning('名称只允许中英文、数字、下划线、短横线');
        return;
    }
    if (!renameImage(name, newName)) {
        toastr.error('重命名失败，新名称可能已被占用');
        return;
    }

    renderList();
    toastr.success(name + ' 已改名为 ' + newName);
}

async function onDelete(e) {
    var name = String($(e.currentTarget).closest('.stpi-item').attr('data-name') || '');
    var ok = await ctx().callGenericPopup('删除 "' + name + '" 吗？', ctx().POPUP_TYPE.CONFIRM);
    if (!ok) return;

    deleteImage(name);
    renderList();
    toastr.success('已删除 ' + name);
}

function escapeHtml(str) {
    var s = String(str);
    s = s.replace(/&/g, '&amp;');
    s = s.replace(/</g, '&lt;');
    s = s.replace(/>/g, '&gt;');
    s = s.replace(/"/g, '&quot;');
    s = s.replace(/'/g, '&#39;');
    return s;
}

function renderList() {
    var $list = $('#stpi-image-list');
    if (!$list.length) return;
    $list.empty();

    var images = getAllImages();
    var names = Object.keys(images).sort();

    $('#stpi-total-info').text('共 ' + names.length + ' 张，约 ' + formatBytes(getTotalBytes()));

    var kw = filterText.toLowerCase();
    var shown = 0;

    for (var i = 0; i < names.length; i++) {
        var name = names[i];
        if (kw && name.toLowerCase().indexOf(kw) === -1) continue;

        var image = images[name];
        var safeName = escapeHtml(name);
        var sizeText = formatBytes(image.size || estimateBytes(image.dataUrl));

        var html = '<div class="stpi-item" data-name="' + safeName + '">'
            + '<img class="stpi-thumb" src="' + image.dataUrl + '" alt="' + safeName + '">'
            + '<div class="stpi-item-right">'
            + '<div class="stpi-item-name">{{img:' + safeName + '}}</div>'
            + '<div class="stpi-item-meta">' + sizeText + '</div>'
            + '<div class="stpi-item-actions">'
            + '<div class="stpi-btn-icon stpi-copy" title="复制占位符"><i class="fa-solid fa-copy"></i> 复制</div>'
            + '<div class="stpi-btn-icon stpi-rename" title="重命名"><i class="fa-solid fa-pen"></i> 改名</div>'
            + '<div class="stpi-btn-icon stpi-btn-danger stpi-delete" title="删除"><i class="fa-solid fa-trash"></i> 删除</div>'
            + '</div>'
            + '</div>'
            + '</div>';

        $list.append(html);
        shown++;
    }

    if (shown === 0) {
        $list.append('<div class="stpi-empty">' + (names.length === 0 ? '还没有图片，快去上传吧~' : '没有找到匹配的名称') + '</div>');
    }
}