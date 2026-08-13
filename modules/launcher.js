import { initUI, refreshPanel } from './ui.js';

let MODULE_NAME = '';
let panelReady = false;

function ctx() {
    return SillyTavern.getContext();
}

function getSettings() {
    return ctx().extensionSettings[MODULE_NAME];
}

export async function initLauncher(moduleName) {
    MODULE_NAME = moduleName;
    injectMenuButton();
    await buildPanel();
}

function injectMenuButton() {
    if (document.getElementById('stpi-wand-container')) return;

    var html = ''
        + '<div id="stpi-wand-container" class="extension_container interactable" tabindex="0">'
        + '<div id="stpi-wand-button" class="list-group-item flex-container flexGap5 interactable" tabindex="0">'
        + '<div class="fa-solid fa-images extensionsMenuExtensionButton"></div>'
        + '<span>提示词图片</span>'
        + '</div>'
        + '</div>';

    $('#extensionsMenu').append(html);

    $(document).on('click', '#stpi-wand-button', function () {
        $('#extensionsMenu').fadeOut(150);
        togglePanel();
    });
}

async function buildPanel() {
    if (document.getElementById('stpi-panel')) return;

    var shell = ''
        + '<div id="stpi-panel" class="stpi-panel stpi-hidden">'
        + '<div class="stpi-panel-header" id="stpi-panel-header">'
        + '<span class="stpi-panel-title">提示词图片注入器</span>'
        + '<div class="stpi-panel-actions">'
        + '<div class="stpi-panel-btn" id="stpi-panel-close">✕</div>'
        + '</div>'
        + '</div>'
        + '<div class="stpi-panel-body" id="stpi-panel-body"></div>'
        + '</div>';

    $('body').append(shell);

    var htmlPath = '/scripts/extensions/third-party/' + MODULE_NAME + '/panel.html';

    try {
        var content = await $.get(htmlPath);
        $('#stpi-panel-body').html(content);
    } catch (err) {
        console.error('[' + MODULE_NAME + '] 面板内容加载失败', err);
        $('#stpi-panel-body').html('<div class="stpi-empty">panel.html 加载失败，请检查文件是否存在</div>');
        return;
    }

    initUI(MODULE_NAME);
    bindPanelEvents();
    bindDrag();
    panelReady = true;
}

function bindPanelEvents() {
    $(document).on('click', '#stpi-panel-close', function () {
        hidePanel();
    });

    $(document).on('keydown.stpiPanel', function (e) {
        if (e.key === 'Escape' && !$('#stpi-panel').hasClass('stpi-hidden')) {
            hidePanel();
        }
    });

    $(window).on('resize.stpiPanel', function () {
        if (!$('#stpi-panel').hasClass('stpi-hidden')) {
            applyPanelPos();
        }
    });
}

export function togglePanel() {
    var $panel = $('#stpi-panel');
    if (!$panel.length) return;
    if ($panel.hasClass('stpi-hidden')) {
        showPanel();
    } else {
        hidePanel();
    }
}

export function showPanel() {
    var $panel = $('#stpi-panel');
    if (!$panel.length) return;
    $panel.removeClass('stpi-hidden');
    applyPanelPos();
    if (panelReady) refreshPanel();
}

export function hidePanel() {
    $('#stpi-panel').addClass('stpi-hidden');
}

function applyPanelPos() {
    var box = document.getElementById('stpi-panel');
    if (!box) return;

    var s = getSettings();
    var pos = s.panelPos || {};
    var x = parseInt(pos.x);
    var y = parseInt(pos.y);
    if (isNaN(x)) x = 30;
    if (isNaN(y)) y = 70;

    var maxX = Math.max(0, window.innerWidth - box.offsetWidth - 8);
    var maxY = Math.max(0, window.innerHeight - box.offsetHeight - 8);

    x = Math.max(0, Math.min(maxX, x));
    y = Math.max(0, Math.min(maxY, y));

    box.style.left = x + 'px';
    box.style.top = y + 'px';
}

function savePanelPos(x, y) {
    var s = getSettings();
    s.panelPos = { x: Math.round(x), y: Math.round(y) };
    ctx().saveSettingsDebounced();
}

function bindDrag() {
    var box = document.getElementById('stpi-panel');
    var handle = document.getElementById('stpi-panel-header');
    if (!box || !handle) return;

    var dragging = false;
    var pointerId = null;
    var startX = 0;
    var startY = 0;
    var baseLeft = 0;
    var baseTop = 0;

    handle.addEventListener('pointerdown', function (e) {
        if (e.target && e.target.closest && e.target.closest('.stpi-panel-btn')) return;
        if (e.button !== undefined && e.button !== 0) return;

        dragging = true;
        pointerId = e.pointerId;
        startX = e.clientX;
        startY = e.clientY;

        var rect = box.getBoundingClientRect();
        baseLeft = rect.left;
        baseTop = rect.top;

        if (handle.setPointerCapture) handle.setPointerCapture(pointerId);
        e.preventDefault();
    });

    handle.addEventListener('pointermove', function (e) {
        if (!dragging || e.pointerId !== pointerId) return;

        var left = baseLeft + (e.clientX - startX);
        var top = baseTop + (e.clientY - startY);

        var maxX = Math.max(0, window.innerWidth - box.offsetWidth - 8);
        var maxY = Math.max(0, window.innerHeight - box.offsetHeight - 8);

        left = Math.max(0, Math.min(maxX, left));
        top = Math.max(0, Math.min(maxY, top));

        box.style.left = Math.round(left) + 'px';
        box.style.top = Math.round(top) + 'px';
        e.preventDefault();
    });

    function stopDrag(e) {
        if (!dragging) return;
        if (e && e.pointerId !== undefined && e.pointerId !== pointerId) return;

        dragging = false;
        savePanelPos(parseFloat(box.style.left) || 0, parseFloat(box.style.top) || 0);

        if (pointerId !== null && handle.releasePointerCapture) {
            try {
                handle.releasePointerCapture(pointerId);
            } catch (err) {
                void err;
            }
        }
        pointerId = null;
    }

    handle.addEventListener('pointerup', stopDrag);
    handle.addEventListener('pointercancel', stopDrag);
    handle.addEventListener('lostpointercapture', stopDrag);
}