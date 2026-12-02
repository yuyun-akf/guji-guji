// Real Chromium DOM with a mocked host context, not a full SillyTavern install.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');
const {version} = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));

test('contact setup, tutorial, memory, and legacy world album open from their normal entry points', async () => {
    const browser = await chromium.launch({ headless: true,
        ...(process.env.GUJI_BROWSER_PATH ? { executablePath: process.env.GUJI_BROWSER_PATH } : {}) });
    try {
        const page = await browser.newPage({ viewport: { width: 360, height: 800 }, reducedMotion: 'reduce' });
        page.setDefaultTimeout(7000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('http://guji.test/**', route => {
            const file = new URL(route.request().url()).pathname.slice(1);
            if (['bootstrap.js', 'index.js', 'memory.js', 'album.js', 'style.css'].includes(file)) {
                return route.fulfill({ path: path.join(root, file) });
            }
            if (file) return route.fulfill({ status: 404 });
            return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/style.css"><div id="extensionsMenu"></div>' });
        });
        await page.goto('http://guji.test/');
        await page.evaluate(async () => {
            const picture = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
            const ctx = { characterId: 0, chatId: 'test-story', name1: '玩家',
                characters: [{ name: '角色甲', data: {} }], chat: [], chatMetadata: {},
                extensionSettings: { gujiguji: {
                    lock: { enabled: false }, desktopOrder: ['chat', 'settings', 'memory', 'album'],
                    albumSafetyWarningDisabled: true,
                    worldAlbumFolders: { modern: ['风景', '家居', '室外'] },
                    worldPhotoAlbums: { modern: [
                        { id: 'park', folder: '风景', title: '旧公园照片', image: picture },
                        { id: 'room', folder: '家居', title: '旧室内照片', image: picture + '#room' },
                    ] },
                    albumCovers: { 'world:modern:风景': 'room' },
                } },
                saveMetadata: async () => {}, saveSettingsDebounced() {} };
            window.SillyTavern = { getContext: () => ctx };
            await (await import('/bootstrap.js')).onActivate();
        });
        const control = key => page.locator('[data-lp="' + key + '"]');
        const screen = key => page.locator('[data-lp-screen="' + key + '"]');
        const openIn = (from, to) => screen(from).locator('[data-lp-open="' + to + '"]');
        await page.locator('.gujiguji-wand-button').click();
        await openIn('home', 'chatList').click();
        await openIn('chatList', 'contacts').click();
        await openIn('contacts', 'addNpc').click();
        assert.equal(await control('title').innerText(), '添加联系人');
        assert.equal(await control('viewPrimaryContact').innerText(), '角色甲');
        page.once('dialog', dialog => dialog.accept());
        await control('addPrimaryFriend').click();
        await screen('requests').getByRole('button', { name: '同意', exact: true }).click();
        await page.waitForFunction(() => SillyTavern.getContext().chatMetadata.st_little_phone_v1.friendship.state === 'friends');
        for (let i = 0; i < 3; i++) await control('back').click();
        await openIn('home', 'settings').click();
        assert.equal(await openIn('settings', 'memory').count(), 0);
        await screen('settings').getByRole('button', { name: /使用教程/ }).click();
        assert.equal(await control('title').innerText(), '使用教程');
        await control('back').click();
        await control('back').click();
        await openIn('home', 'memory').click();
        await screen('memory').getByText('暂无记忆', { exact: true }).waitFor();
        const search = await control('phoneMemorySearch').locator('..').boundingBox();
        const filter = await control('phoneMemoryFilter').boundingBox();
        assert.deepEqual([search.y, search.height], [filter.y, filter.height]);
        await control('phoneMemoryAdd').click();
        await control('phoneMemoryText').fill('下周一起看展。');
        await control('phoneMemoryEditSave').click();
        await control('phoneMemoryList').getByText('下周一起看展。', { exact: true }).first().waitFor();
        await control('back').click();
        await openIn('home', 'album').click();
        await page.locator('[data-album-action="owner"][data-album-id="world"]').click();
        const folder = id => page.locator('[data-album-action="folder"][data-album-id="' + id + '"]');
        assert.equal(await folder('室外').count(), 1);
        assert.equal(await folder('风景').count(), 0);
        assert.match(await folder('室外').innerText(), /室外\s*1 张/);
        assert.match(await folder('室内').innerText(), /室内\s*1 张/);
        assert.match(await folder('室外').locator('img').getAttribute('src'), /#room$/);
        await folder('室外').click();
        await screen('album').getByText('旧公园照片', { exact: true }).waitFor();
        await control('back').click();
        await folder('室内').click();
        await screen('album').getByText('旧室内照片', { exact: true }).waitFor();
        await control('back').click();
        await page.locator('[data-album-action="import"]').click();
        const manifest = { schema: 'gujiguji-album-v1', version: 1, photos: [
            { ownerId: 'world', folder: '家居', file: 'room.gif', title: '旧模板照片' },
        ] };
        await page.locator('[data-album-field="files"]').setInputFiles([
            { name: 'manifest.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(manifest)) },
            { name: 'room.gif', mimeType: 'image/gif', buffer: Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64') },
        ]);
        await page.locator('[data-album-action="upload"]').click();
        const selectedFolder = page.locator('[data-album-review="folder"]');
        await selectedFolder.waitFor();
        assert.equal(await selectedFolder.inputValue(), '室内');
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
});

test('magic-wand entry follows live host themes and opens by keyboard', async () => {
    const browser = await chromium.launch({ headless: true,
        ...(process.env.GUJI_BROWSER_PATH ? { executablePath: process.env.GUJI_BROWSER_PATH } : {}) });
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        await page.route('http://guji.test/**', route => {
            const file = new URL(route.request().url()).pathname.slice(1);
            if (['bootstrap.js', 'index.js', 'style.css'].includes(file)) {
                return route.fulfill({ path: path.join(root, file) });
            }
            if (file) return route.fulfill({ status: 404 });
            return route.fulfill({ contentType: 'text/html', body: `<!doctype html>
                <style>
                    :root { --SmartThemeBodyColor: #8d97b2; --icon-color: #7581a2; }
                    :root.changed { --SmartThemeBodyColor: #96735c; --icon-color: #a6826b; }
                    #extensionsMenu > .extension_container > div { color: var(--SmartThemeBodyColor); }
                    #extensionsMenu > .extension_container > div > .extensionsMenuExtensionButton::before {
                        content: '●'; color: var(--icon-color);
                    }
                    #extensionsMenu > .extension_container.alert > div,
                    #extensionsMenu > .extension_container.alert > div > .extensionsMenuExtensionButton::before { color: red; }
                </style>
                <link rel="stylesheet" href="/style.css">
                <div id="extensionsMenu">
                    <div class="extension_container" id="native-entry">
                        <div class="list-group-item flex-container flexGap5">
                            <div class="extensionsMenuExtensionButton"></div><span>翻译聊天</span>
                        </div>
                    </div>
                    <div class="extension_container alert">
                        <div class="list-group-item flex-container flexGap5">
                            <div class="extensionsMenuExtensionButton"></div><span>其他扩展</span>
                        </div>
                    </div>
                </div>` });
        });
        await page.goto('http://guji.test/');
        await page.evaluate(async () => {
            const ctx = { extensionSettings: {}, chatMetadata: {} };
            window.SillyTavern = { getContext: () => ctx };
            const boot = await import('/bootstrap.js');
            await boot.onActivate();
        });
        const entry = page.locator('.gujiguji-wand-button');
        await entry.waitFor();
        const colorsFor = element => [getComputedStyle(element.querySelector('span')).color,
            getComputedStyle(element.querySelector('.extensionsMenuExtensionButton'), '::before').color];
        const nativeEntry = page.locator('#native-entry .list-group-item');
        const before = await nativeEntry.evaluate(colorsFor);
        assert.deepEqual(await entry.evaluate(colorsFor), before);
        await page.evaluate(() => document.documentElement.classList.add('changed'));
        const after = await nativeEntry.evaluate(colorsFor);
        assert.notDeepEqual(after, before);
        assert.deepEqual(await entry.evaluate(colorsFor), after);
        await entry.press('Enter');
        assert.equal(await page.locator('dialog').evaluate(node => node.open), true);
    } finally {
        await browser.close();
    }
});

test('browser startup, delayed menu, lifecycle and old data', async () => {
    const browser = await chromium.launch({ headless: true,
        ...(process.env.GUJI_BROWSER_PATH ? { executablePath: process.env.GUJI_BROWSER_PATH } : {}) });
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('http://guji.test/**', route => {
            const file = new URL(route.request().url()).pathname.slice(1);
            if (['bootstrap.js', 'index.js', 'style.css','memory.js','album.js'].includes(file)) {
                return route.fulfill({ contentType: file.endsWith('.css') ? 'text/css' : 'text/javascript', body: fs.readFileSync(path.join(root, file)) });
            }
            return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><link rel="stylesheet" href="/style.css"></head><body><div id="extensions_settings"></div></body></html>' });
        });
        await page.goto('http://guji.test/');
        await page.evaluate(() => {
            window.saves = 0;
            window.ctx = { characterId: 0, chatId: 'old-story', name1: '测试玩家', name2: '角色',
                characters: [{ name: '角色', avatar: 'test.png', data: {} }], chat: [],
                chatMetadata: { st_little_phone_v1: { version: 1, messages: [{ id: 'old', from: 'user', text: '保留旧聊天' }], customField: 123 } },
                extensionSettings: {gujiguji:{lock:{enabled:false}}}, powerUserSettings: {persona_description:'当前玩家的人设'},
                saveSettingsDebounced() {},
                generateRaw: async () => '收到[[sticker:'+window.ctx.extensionSettings.gujiguji.worldPhotoAlbums.modern[0].id+']]',
                event_types: { CHAT_CHANGED: 'chat_changed' },
                eventSource: { on() {}, removeListener() {} },
                saveMetadata: async () => { window.saves++; } };
            window.SillyTavern = { getContext: () => window.ctx };
        });
        await page.evaluate(async () => { window.boot = await import('/bootstrap.js'); await boot.onActivate(); });
        assert.deepEqual(errors, [], 'full mount must not throw');
        assert.equal(await page.locator('#st-little-phone-root').count(), 1);
        assert.equal(await page.locator('#gujiguji-floating-launcher').isVisible(), false);
        assert.equal(await page.evaluate(() => ctx.chatMetadata.st_little_phone_v1.messages[0].text === '保留旧聊天' && ctx.chatMetadata.st_little_phone_v1.customField === 123), true);
        // Advance beyond the old 15-second deadline, then insert host menu.
        await page.clock.install();
        await page.clock.fastForward(20000);
        await page.evaluate(() => { const menu = document.createElement('div'); menu.id = 'extensionsMenu'; document.body.append(menu); });
        await page.waitForSelector('.gujiguji-wand-button');
        await page.locator('.gujiguji-wand-button').click();
        assert.equal(await page.locator('dialog').evaluate(node => node.open), true);
        await page.locator('[data-lp-open="chatList"]').first().click();
        for (const screen of ['chatList','contacts','discover','me']) {
            assert.ok(await page.locator(`[data-lp-open="${screen}"]`).count());
        }
        await page.locator('[data-lp-screen="chatList"] [data-lp-open="me"]').click();
        assert.equal(await page.locator('[data-lp="myIdentity"]').innerText(),'测试玩家');
        assert.equal(await page.locator('[data-lp="stickerLibrary"] img').count(),0);
        await page.locator('[data-lp-screen="me"] nav [data-lp-open="discover"]').click();
        await page.locator('[data-lp="momentCamera"]').click();
        await page.locator('[data-lp="momentsText"]').fill('朋友圈回归检查');
        await page.locator('[data-lp="momentsPost"]').click();
        await page.waitForFunction(() => ctx.chatMetadata.st_little_phone_v1.moments?.length === 1);
        assert.equal(await page.locator('[data-lp="momentsFeed"]').innerText().then(t => t.includes('朋友圈回归检查')), true);
        await page.locator('[data-lp-screen="discover"] nav [data-lp-open="me"]').click();
        await page.locator('[data-lp="stickerUpload"]').setInputFiles({name:'开心.gif',mimeType:'image/gif',buffer:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')});
        await page.waitForFunction(()=>ctx.extensionSettings.gujiguji?.worldPhotoAlbums?.modern?.length===1);
        await page.locator('[data-lp-screen="me"] [data-lp-open="chatList"]').click();
        await page.locator('[data-lp="recentChats"] .lp-conversation-row').first().click();
        await page.locator('[data-lp="input"]').fill('未发送草稿');
        await page.evaluate(()=>{
            const input=document.querySelector('[data-lp="chatImageInput"]');
            // Synthetic click exercises picker tracking without opening OS UI.
            input.addEventListener('click',e=>e.preventDefault(),{once:true});
            input.click();input.dispatchEvent(new Event('cancel',{bubbles:true}));
            document.querySelector('.lp-panel').dispatchEvent(new Event('cancel',{cancelable:true}));
        });
        assert.equal(await page.locator('dialog').evaluate(node=>node.open),true);
        assert.equal(await page.locator('[data-lp="input"]').inputValue(),'未发送草稿');
        assert.equal(await page.locator('#st-little-phone-root').getAttribute('data-screen'),'chat');
        await page.locator('[data-chat-tool="emoji"]').click();
        await page.locator('[data-lp="emojiPanel"] [data-sticker-action="send"]').click();
        await page.waitForFunction(()=>ctx.chatMetadata.st_little_phone_v1.messages.some(m=>m.from==='user'&&m.stickerImages?.length));
        await page.locator('[data-lp="send"]').click();
        await page.waitForFunction(()=>ctx.chatMetadata.st_little_phone_v1.messages.some(m=>m.from==='character'&&m.stickerImages?.length));
        assert.equal(await page.evaluate(() => ctx.chatMetadata.st_little_phone_v1.messages[0].text), '保留旧聊天');
        await page.evaluate(() => boot.onDisable());
        assert.equal(await page.locator('#st-little-phone-root, #gujiguji-wand-entry, #gujiguji-floating-launcher').count(), 0);
        await page.evaluate(async () => { await boot.onEnable(); await boot.onActivate(); });
        assert.equal(await page.locator('#st-little-phone-root').count(), 1);
        assert.equal(await page.locator('#gujiguji-wand-entry').count(), 1);
        await page.evaluate(() => { document.getElementById('extensionsMenu').replaceWith(Object.assign(document.createElement('div'), { id: 'extensionsMenu' })); });
        await page.waitForSelector('.gujiguji-wand-button');
        assert.equal(await page.locator('#gujiguji-wand-entry').count(), 1);
        // A transformed/scrolled host body makes ordinary fixed controls drift
        // away from the visible viewport on some Android WebViews.
        const launcherPosition=await page.evaluate(() => {
            document.body.style.minHeight='2400px';
            document.body.style.transform='translateZ(0)';
            const checkbox=document.getElementById('gujiguji-host-floating');
            checkbox.checked=true;
            checkbox.dispatchEvent(new Event('change',{bubbles:true}));
            window.scrollTo(0,950);
            const button=document.getElementById('gujiguji-floating-launcher');
            const rect=button.getBoundingClientRect();
            return {top:rect.top,bottom:rect.bottom,viewport:window.innerHeight,
                topLayer:button.matches(':popover-open'),scrollY:window.scrollY};
        });
        assert.equal(launcherPosition.topLayer,true,'launcher must use the viewport top layer');
        assert.ok(launcherPosition.scrollY>100,'test must exercise the scrolled host');
        assert.ok(launcherPosition.top>=0&&launcherPosition.bottom<=launcherPosition.viewport,
            `launcher escaped viewport: ${JSON.stringify(launcherPosition)}`);
        const beforeDrag=await page.locator('#gujiguji-floating-launcher').boundingBox();
        await page.mouse.move(beforeDrag.x+27,beforeDrag.y+27);
        await page.mouse.down();
        await page.mouse.move(65,150,{steps:5});
        await page.mouse.up();
        const dropped=await page.evaluate(()=>({
            rect:document.getElementById('gujiguji-floating-launcher').getBoundingClientRect().toJSON(),
            saved:ctx.extensionSettings.gujiguji.floatingLauncherPosition,
            open:document.querySelector('.lp-panel').open}));
        assert.ok(dropped.saved&&dropped.saved.x<0.4&&dropped.saved.y<0.3,'drag saves a near-top-left position');
        assert.equal(dropped.open,false,'drag must not generate an open-phone click');
        await page.evaluate(async()=>{boot.onDisable();await boot.onEnable();});
        const restored=await page.locator('#gujiguji-floating-launcher').boundingBox();
        assert.ok(Math.abs(restored.x-dropped.rect.x)<=2&&Math.abs(restored.y-dropped.rect.y)<=2,
            're-enable should restore the last dropped position');
        assert.deepEqual(errors, []);
    } finally { await browser.close(); }
});

test('mobile chat sends independent photos and voice, then forwards a favorite and files to a group', async () => {
    const browser = await chromium.launch({ headless: true,
        ...(process.env.GUJI_BROWSER_PATH ? { executablePath: process.env.GUJI_BROWSER_PATH } : {}) });
    try {
        const page = await browser.newPage({ viewport: { width: 360, height: 800 }, isMobile: true,
            hasTouch: true, reducedMotion: 'reduce' });
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('http://guji.test/**', route => {
            const file = new URL(route.request().url()).pathname.slice(1);
            if (/^(bootstrap|index|groups|memory|weibo)\.js$|^style\.css$/.test(file))
                return route.fulfill({ path: path.join(root, file) });
            if (file) return route.fulfill({ status: 404 });
            return route.fulfill({ contentType: 'text/html', body:
                '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>input[type="file"]{display:none}</style><link rel="stylesheet" href="/style.css"><div id="extensionsMenu"></div>' });
        });
        await page.goto('http://guji.test/');
        await page.evaluate(async version => {
            window.calls = 0;
            window.ctx = {
                characterId: 0, chatId: 'story-a', name1: '访客', characters: [{ name: '角色甲', avatar: 'a.png', data: {} }],
                powerUserSettings: { persona: 'mask-a' }, chat: [],
                extensionSettings: { gujiguji: { lock: { enabled: false }, theme: { palette: 'concept-violet' },
                    phoneVoicePreferences: { autoTranscribe: true } } },
                saveMetadata: async () => {}, saveSettingsDebounced() {},
                generateRaw: async () => {
                    window.calls++;
                    return window.groupReply ?? '收到［灯光下的窗户］';
                },
                chatMetadata: { st_little_phone_v1: { version: 1, storyTime: '2026-11-11T12:00',
                    friendship: { state: 'friends' }, messages: [{ id: 'old', from: 'character', text: '你好' },
                        { id: 'transfer', from: 'character', text: '[转账]', paymentId: 'mainline-transfer' }],
                    wallet: { transfers: [{ id: 'mainline-transfer', kind: 'transfer', from: 'contact', contactId: 'primary',
                        amountCents: 5000, status: 'invalidated', origin: 'mainline' }] },
                    contacts: [{ id: 'npc:a', name: '同伴乙', description: '同事' }],
                    conversations: { 'npc:a': { friendship: { state: 'friends' }, messages: [] } },
                    groupChats: [{ id: 'g', name: '读书群', members: ['primary', 'npc:a'], messages: [] }]
                }}
            };
            window.SillyTavern = { getContext: () => window.ctx };
            await (await import('/bootstrap.js')).onActivate();
            const { registerGujiVoiceProvider } = await import('/index.js?v=' + version);
            registerGujiVoiceProvider('fixture', { transcribe: async ({ audio }) => {
                if (!audio.startsWith('data:audio/')) throw Error('Expected audio');
                return { text: '音频转写结果' };
            }});
        }, version);
        const control = key => page.locator('[data-lp="' + key + '"]');
        const screen = key => page.locator('[data-lp-screen="' + key + '"]');
        const tool = key => screen('chat').locator('[data-chat-tool="' + key + '"]');
        const groupAction = key => screen('groups').locator('[data-group-action="' + key + '"]');
        const more = async key => { await tool('more').tap(); await tool(key).tap(); };
        const assertComposer = async (composer, viewportWidth) => {
            const controls = await composer.locator(':scope > *').evaluateAll(nodes => nodes.map(node => ({
                type: node.querySelector('svg')?.getAttribute('data-compose-icon') ?? node.tagName,
                text: node.textContent.trim(),
                ...node.getBoundingClientRect().toJSON(),
            })));
            assert.deepEqual(controls.map(({type}) => type), ['wave','TEXTAREA','emoji','more','generate']);
            assert.ok(controls.every(({text,bottom,right}, i) => text === '' && bottom === controls[0].bottom
                && right <= viewportWidth && (i === 0 || controls[i-1].right < controls[i].left)));
        };
        const assertComposeAction = async (action, mode, label) => {
            assert.equal(await action.getAttribute('aria-label'), label);
            assert.equal(await action.getAttribute('data-compose-action'), mode);
            assert.ok(await action.locator('[data-compose-icon="' + mode + '"]').isVisible());
            assert.equal(await action.locator('[data-compose-icon="' + (mode === 'send' ? 'generate' : 'send') + '"]').isVisible(), false);
        };
        const assertAligned = async fields => {
            const boxes = await fields.evaluateAll(elements => elements.map(el => el.getBoundingClientRect().toJSON()));
            assert.ok(boxes.length > 1);
            assert.ok(boxes.every(({left, right}) => left === boxes[0].left && right === boxes[0].right && right <= 360));
            return boxes;
        };
        await page.locator('.gujiguji-wand-button').tap();
        await screen('home').locator('[data-lp-open="settings"]').tap();
        await screen('settings').locator('[data-settings-nav="voice"]').tap();
        const voice = control('voiceProviders');
        const controls = await assertAligned(voice.locator('select, input'));
        assert.equal(controls.length, 6);
        assert.ok(controls.every(({height}) => height === 44));
        assert.equal(await control('voiceSaveServices').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(95, 80, 138)');
        assert.equal(await voice.locator('.lp-media-select').first().evaluate(el => getComputedStyle(el, '::after').borderRightColor),
            'rgb(95, 80, 138)');
        await voice.locator('[data-voice-provider="transcribe"]').selectOption('fixture');
        await voice.locator('[data-voice-model="transcribe"]').fill('fixture-model');
        await voice.locator('[data-voice-endpoint="transcribe"]').fill('https://voice.example.test');
        await control('voiceSaveServices').tap();
        assert.deepEqual(await page.evaluate(() => ctx.extensionSettings.gujiguji.phoneVoiceServices.transcribe),
            { provider: 'fixture', model: 'fixture-model', endpoint: 'https://voice.example.test' });
        await control('back').tap();
        await control('back').tap();
        await screen('home').locator('[data-lp-open="chatList"]').tap();
        await control('recentChats').getByText('角色甲', { exact: true }).tap();
        const invalidated = screen('chat').locator('.lp-payment-card').filter({ hasText: '¥50.00' });
        await invalidated.getByText('原正文记录已不匹配', { exact: true }).waitFor();
        assert.equal(await invalidated.getAttribute('data-payment-open'), null);
        await page.setViewportSize({ width: 320, height: 800 });
        await assertComposer(screen('chat').locator('.lp-composer-row'), 320);
        await assertComposeAction(control('send'), 'generate', '生成角色回复');
        await page.setViewportSize({ width: 360, height: 800 });
        await control('input').fill('到了［桌上一杯茶］［窗边的书］');
        await assertComposeAction(control('send'), 'send', '发送消息');
        await control('send').tap();
        await screen('chat').locator('.lp-virtual-photo').last().waitFor();
        assert.equal(await screen('chat').locator('.lp-virtual-photo').count(), 2);
        assert.equal(await page.evaluate(() => calls), 0);
        await assertComposeAction(control('send'), 'generate', '生成角色回复');
        await control('send').tap();
        await screen('chat').locator('.lp-virtual-photo').getByText('灯光下的窗户').waitFor();
        assert.equal(await page.evaluate(() => calls), 1);
        await control('voiceToggle').tap();
        assert.equal(await control('voiceToggle').getAttribute('aria-pressed'), 'true');
        assert.equal(await control('input').getAttribute('placeholder'), '输入要说的话');
        assert.ok(await control('voiceToggle').locator('[data-compose-icon="wave"]').isVisible());
        await control('input').fill('稍后见');
        await control('send').tap();
        await screen('chat').locator('.lp-voice-message summary').tap();
        await screen('chat').getByText('稍后见', { exact: true }).waitFor();

        const photo = screen('chat').locator('.lp-bubble').filter({ hasText: '桌上一杯茶' });
        await photo.dispatchEvent('pointerdown', { pointerType: 'touch', clientX: 25, clientY: 25 });
        await page.locator('[data-message-action="favorite"]').waitFor();
        await page.locator('[data-message-action="favorite"]').tap();
        await tool('more').tap();
        assert.equal(await control('morePanel').locator('button').count(), 8);
        await tool('favorites').tap();
        const favorite = control('libraryEntries').locator('.lp-favorite-entry');
        await favorite.getByText('桌上一杯茶', { exact: true }).waitFor();
        await favorite.getByRole('combobox').selectOption('group:g');
        await favorite.getByRole('button', { name: '转发', exact: true }).tap();
        await page.waitForFunction(() => ctx.chatMetadata.st_little_phone_v1.groupChats[0].messages.some(m => m.virtualPhoto));
        await control('back').tap();

        await more('files');
        const files = control('libraryFiles');
        await assertAligned(files.locator('.lp-library-picker, input[type="text"], textarea, button'));
        assert.equal(await control('libraryFileSend').evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(95, 80, 138)');
        await control('libraryFileName').fill('清单.pdf');
        await control('libraryFileDescription').fill('周末的采购清单');
        await control('libraryFileSend').tap();
        await screen('chat').getByText('清单.pdf', { exact: true }).waitFor();
        await more('files');
        const chooser = page.waitForEvent('filechooser');
        await control('libraryFileInput').tap();
        await (await chooser).setFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
        const attachment = screen('chat').locator('.lp-file-message').filter({ hasText: 'note.txt' });
        await attachment.waitFor();
        const download = page.waitForEvent('download');
        await attachment.getByRole('link', { name: '下载', exact: true }).click();
        const downloaded=await download;
        assert.equal(downloaded.suggestedFilename(), 'note.txt');
        assert.equal(fs.readFileSync(await downloaded.path(),'utf8'),'hello');

        const wav = Buffer.alloc(44 + 8000);
        wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
        wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
        wav.writeUInt32LE(8000,24);wav.writeUInt32LE(8000,28);wav.writeUInt16LE(1,32);
        wav.writeUInt16LE(8,34);wav.write('data',36);wav.writeUInt32LE(8000,40);
        await more('files');
        await control('libraryAudioInput').setInputFiles({name:'voice.wav',mimeType:'audio/wav',buffer:wav});
        await page.waitForFunction(() => ctx.chatMetadata.st_little_phone_v1.messages.some(
            m => m.transcript === '音频转写结果' && m.voiceDuration === 1));
        await screen('chat').locator('.lp-voice-message summary').last().tap();
        await screen('chat').getByText('音频转写结果',{exact:true}).waitFor();
        await control('back').tap();
        await control('recentChats').getByText('读书群', { exact: true }).tap();
        await screen('groups').getByText('桌上一杯茶', { exact: true }).waitFor();
        await assertComposer(screen('groups').locator('.lp-composer-row'), 360);
        await groupAction('voice').tap();
        assert.equal(await groupAction('voice').getAttribute('aria-pressed'), 'true');
        await groupAction('voice').tap();
        assert.equal(await groupAction('voice').getAttribute('aria-pressed'), 'false');
        await screen('groups').getByRole('textbox', { name: '群聊消息内容' }).fill('来［门边的鞋］');
        await assertComposeAction(groupAction('submit'), 'send', '发送消息');
        await groupAction('submit').tap();
        await screen('groups').getByText('门边的鞋', { exact: true }).waitFor();
        await assertComposeAction(groupAction('submit'), 'generate', '生成群成员回复');
        await page.evaluate(() => {window.groupReply=JSON.stringify({
            messages:[{speaker:'primary',text:'再看看［刚翻开的书］',replyTo:ctx.chatMetadata.st_little_phone_v1.groupChats[0].messages.at(-1).id}]
        });});
        await groupAction('submit').tap();
        await screen('groups').getByText('刚翻开的书',{exact:true}).waitFor();
        assert.match(await screen('groups').locator('.lp-inline-quote').last().innerText(),/门边的鞋/);
        await groupAction('more').tap();
        await groupAction('files').tap();
        await control('libraryFileName').fill('群文件.pdf');
        await control('libraryFileSend').tap();
        await screen('groups').getByText('群文件.pdf', { exact: true }).waitFor();
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
});

test('Qunxing account editors select scanned and manual identity knowers and reopen old names', async () => {
    const browser = await chromium.launch({ headless: true,
        ...(process.env.GUJI_BROWSER_PATH ? { executablePath: process.env.GUJI_BROWSER_PATH } : {}) });
    try {
        const page = await browser.newPage({ viewport: { width: 360, height: 800 }, isMobile: true,
            hasTouch: true, reducedMotion: 'reduce' });
        page.setDefaultTimeout(5000);
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.route('http://guji.test/**', route => {
            const file = new URL(route.request().url()).pathname.slice(1);
            if (['bootstrap.js', 'index.js', 'weibo.js', 'memory.js', 'style.css'].includes(file)) {
                return route.fulfill({ path: path.join(root, file) });
            }
            if (file) return route.fulfill({ status: 404 });
            return route.fulfill({ contentType: 'text/html', body:
                '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"><div id="extensionsMenu"></div>' });
        });
        await page.goto('http://guji.test/');
        await page.evaluate(async () => {
            window.ctx = {
                characterId: 0, chatId: 'story-a', name1: '玩家', chat: [],
                characters: [{ name: '角色甲', avatar: 'role.png', data: {} }],
                powerUserSettings: { persona: 'persona-a' },
                extensionSettings: { gujiguji: { lock: { enabled: false }, npcRoleScanCatalog: {
                    'avatar:role.png:name:角色甲': { version: 2, candidates: [{ name: '周明' }, { name: '顾川' }] },
                    'avatar:other.png:name:角色乙': { version: 2, candidates: [{ name: '宋乔' }] },
                } } },
                saveMetadata: async () => {}, saveSettingsDebounced() {},
                chatMetadata: { st_little_phone_v1: { version: 1, qunxing: {
                    generated: { attempted: { world: true } },
                    accounts: [{ id: 'legacy', source: 'manual', name: '旧账号', handle: 'legacy', followers: 20,
                        subject: { type: 'primary', name: '角色甲' }, identityVisibility: 'private',
                        identityKnownTo: '周明，余音' }],
                } } },
            };
            window.SillyTavern = { getContext: () => window.ctx };
            await (await import('/bootstrap.js')).onActivate();
        });
        const me = page.locator('[data-lp="weiboMe"]');
        const picker = me.getByRole('group', { name: '指定知情者' });
        const named = name => picker.getByRole('checkbox', { name, exact: true });
        const manual = picker.getByRole('textbox', { name: '手动输入知情者姓名' });
        const edit = me.locator('[data-wb-action="editAccount"][data-wb-post="legacy"]');
        const save = me.getByRole('button', { name: '保存群星账号', exact: true });

        await page.locator('.gujiguji-wand-button').tap();
        await page.locator('[data-lp-screen="home"] [data-lp-open="weibo"]').tap();
        await page.locator('[data-weibo-tab="me"]').tap();
        await me.getByRole('button', { name: /群星设置/ }).tap();
        await me.getByRole('button', { name: /管理群星账号/ }).tap();
        await edit.tap();
        await named('周明').waitFor();
        assert.equal(await named('周明').isChecked(), true);
        assert.equal(await named('余音').isChecked(), true);
        assert.equal(await named('顾川').isChecked(), false);
        assert.equal(await named('宋乔').count(), 0);
        await named('周明').uncheck();
        await named('顾川').check();
        await manual.fill('秦舟、顾川');
        await picker.getByRole('button', { name: '添加', exact: true }).tap();
        assert.equal(await named('秦舟').isChecked(), true);
        assert.equal(await named('顾川').count(), 1);
        assert.equal(await picker.getByRole('status').innerText(), '已选 3 人');
        await manual.fill('孟晓');
        await save.tap();
        await edit.tap();
        assert.equal(await named('周明').isChecked(), false);
        for (const name of ['余音', '顾川', '秦舟', '孟晓']) assert.equal(await named(name).isChecked(), true);
        await page.locator('[data-lp="back"]').tap();
        await me.locator('[data-wb-action="openAccount"][data-wb-post="legacy"]').tap();
        const profile = page.locator('[data-lp="weiboDetail"]');
        await profile.getByText('旧账号', { exact: true }).waitFor();
        assert.doesNotMatch(await profile.innerText(), /余音|顾川|秦舟|孟晓/);

        await page.evaluate(() => { ctx.extensionSettings.gujiguji.npcRoleScanCatalog = {}; });
        await page.locator('[data-lp="back"]').tap();
        await me.getByText('手动新建账号', { exact: true }).tap();
        await picker.getByText('暂无已读取的 NPC，可手动添加姓名。').waitFor();
        await me.locator('[data-wb-field="accountName"]').fill('私人新账号');
        await manual.fill('罗青');
        await manual.press('Enter');
        assert.equal(await named('罗青').isChecked(), true);
        await save.tap();
        const managed = me.locator('.lp-wb-managed-account').filter({ hasText: '私人新账号' });
        await managed.getByRole('button', { name: '编辑' }).tap();
        assert.equal(await named('罗青').isChecked(), true);
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
});
