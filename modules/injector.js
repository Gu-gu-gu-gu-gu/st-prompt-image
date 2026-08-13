import { getImage } from './storage.js';

const PLACEHOLDER_REGEX = /\{\{img:([\w\-\u4e00-\u9fa5]+)\}\}/g;

let MODULE_NAME = '';

function ctx() {
    return SillyTavern.getContext();
}

function getSettings() {
    return ctx().extensionSettings[MODULE_NAME] || {};
}

function log(...args) {
    if (getSettings().debug) {
        console.log(`[${MODULE_NAME}]`, ...args);
    }
}

export function initInjector(moduleName) {
    MODULE_NAME = moduleName;
    const c = ctx();
    c.eventSource.on(c.eventTypes.CHAT_COMPLETION_PROMPT_READY, onPromptReady);
}

function splitTextByPlaceholder(text) {
    const parts = [];
    let lastIndex = 0;
    let match;
    let hasImage = false;
    const regex = new RegExp(PLACEHOLDER_REGEX.source, 'g');

    while ((match = regex.exec(text)) !== null) {
        const name = match[1].trim();
        const image = getImage(name);

        if (match.index > lastIndex) {
            parts.push({ type: 'text', text: text.substring(lastIndex, match.index) });
        }

        if (image && image.dataUrl) {
            parts.push({
                type: 'image_url',
                image_url: { url: image.dataUrl },
            });
            hasImage = true;
        } else {
            parts.push({ type: 'text', text: match[0] });
        }

        lastIndex = match.index + match[0].length;
    }

    if (lastIndex < text.length) {
        parts.push({ type: 'text', text: text.substring(lastIndex) });
    }

    return { parts, hasImage };
}

function processMessage(message) {
    if (!message || message.content == null) return;

    if (typeof message.content === 'string') {
        if (!message.content.includes('{{img:')) return;
        const { parts, hasImage } = splitTextByPlaceholder(message.content);
        if (hasImage) {
            message.content = parts;
        }
        return;
    }

    if (Array.isArray(message.content)) {
        const newContent = [];
        let changed = false;

        for (const part of message.content) {
            if (part && part.type === 'text' && typeof part.text === 'string' && part.text.includes('{{img:')) {
                const { parts, hasImage } = splitTextByPlaceholder(part.text);
                if (hasImage) {
                    newContent.push(...parts);
                    changed = true;
                    continue;
                }
            }
            newContent.push(part);
        }

        if (changed) {
            message.content = newContent;
        }
    }
}

function onPromptReady(eventData) {
    const settings = getSettings();
    if (!settings.enabled) return;
    if (!eventData || !Array.isArray(eventData.chat)) return;

    log('拦截到 CHAT_COMPLETION_PROMPT_READY，原始 messages:', JSON.parse(JSON.stringify(eventData.chat)));

    for (const message of eventData.chat) {
        processMessage(message);
    }

    log('替换后 messages:', eventData.chat);
}
