import { initStorage } from './modules/storage.js';
import { initInjector } from './modules/injector.js';
import { initLauncher } from './modules/launcher.js';

const MODULE_NAME = 'st-prompt-image';

const defaultSettings = {
    enabled: true,
    compress: true,
    maxSide: 1024,
    images: {},
    panelPos: { x: 30, y: 70 },
};

let mounted = false;

function loadSettings() {
    var ext = SillyTavern.getContext().extensionSettings;
    if (!ext[MODULE_NAME]) {
        ext[MODULE_NAME] = {};
    }
    var keys = Object.keys(defaultSettings);
    for (var i = 0; i < keys.length; i++) {
        var key = keys[i];
        if (ext[MODULE_NAME][key] === undefined) {
            ext[MODULE_NAME][key] = defaultSettings[key];
        }
    }
}

async function mount() {
    if (mounted) return;

    loadSettings();
    initStorage(MODULE_NAME);
    initInjector(MODULE_NAME);
    await initLauncher(MODULE_NAME);

    mounted = true;
    console.log('[' + MODULE_NAME + '] 已启动');
}

jQuery(function () {
    var context = SillyTavern.getContext();

    context.eventSource.on(context.eventTypes.APP_READY, function () {
        if (document.getElementById('extensionsMenu')) {
            mount();
        } else {
            var timer = setInterval(function () {
                if (document.getElementById('extensionsMenu')) {
                    clearInterval(timer);
                    mount();
                }
            }, 200);
        }
    });
});