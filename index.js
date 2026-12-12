/**
 * GujiGuji: a modular phone shell with isolated per-chat context.
 * No direct host-module imports; uses only the documented context surface.
 */

const ROOT_ID = 'st-little-phone-root';
const DATA_KEY = 'st_little_phone_v1';
const PRIMARY_CONTACT_ID = 'primary';
const MOMENT_USER_ID = 'user';
let activeContactId = PRIMARY_CONTACT_ID;
let selectedMessageId = null;
let lastOpenedRedpacketId='';
let quotedMessageId = null;
let npcCandidates = [];
let npcScanSession = null;
let npcScanning = false;
const SETTINGS_KEY = 'gujiguji';
const WAND_ENTRY_ID = 'gujiguji-wand-entry';
const EXTENSION_PANEL_ID = 'gujiguji-extension-settings';
const DEFAULT_PHONE_HISTORY_LIMIT = 0;
function phoneHistoryLimit(data) {
    const value=Number(data?.config?.phoneHistoryLimit ?? DEFAULT_PHONE_HISTORY_LIMIT);
    return Number.isSafeInteger(value)&&value>=0?value:DEFAULT_PHONE_HISTORY_LIMIT;
}
function limitPhoneHistory(history,limit) { return limit===0?history:history.slice(-limit); }
const CHARACTER_TEXT_LIMIT = 9000;
const PHONE_LORE_BUDGET = 12000;
const PHONE_PRESET_BUDGET = 30000;
const PHONE_MEMORY_BUDGET = 4800;
const MAINLINE_PROMPT_ID = 'gujiguji:phone-history';
const DIAGNOSTIC_LIMIT = 24;
const FRIEND_STATES = new Set(['friends', 'stranger', 'outgoing', 'incoming', 'blocked']);
const FRIEND_LABELS = {
    friends: '已是好友', stranger: '非好友', outgoing: '已发送好友申请',
    incoming: '收到好友申请', blocked: '已拉黑',
};

let root = null;
let nodes = null;
let mounted = false;
let busy = false;
let busyStartedAt = 0;
let activityTicker = null;
let busyJobId = 0;
let chatChangedHandler = null;
let listeningSource = null;
let listeningEvent = null;
let bootstrapTimer = null;
let wandObserver = null;
let wandEntry = null;
let extensionSettingsPanel = null;
let launcherProbeTimer = null;
let lastLauncherProbe = '';
let extensionEnabled = true;
let statusText = '';
let statusKind = 'info';
let busyKind = '';
let activeScreen = 'home';
let settingsCategory='';
let lifecycleToken = 0;
const diagnostics = [];
let lastMainlinePreview = '';
let configWriteQueue = Promise.resolve();
let momentWriteQueue = Promise.resolve();
let worldPickerRenderToken = 0;
let viewportListener = null;
let autonomousTicker = null;
let autonomousWorking = false;
let relationSyncWorking = false;
let bridgeSyncWorking=false;
let bridgeNeedsSync=false;
const bridgeListeners=[];
let autoRequestWorking = false;
let momentImageDraft = '';
let momentHistoryGenerating=false,momentHistoryMessage='',momentHistoryPhotoDraft='',momentHistoryEditingId='';
let pickerState = null;
let pickerReturnTimer = null;
let pickerGuardUntil = 0;
let pickerFocusListener = null;
let stickerUploading = false;
const STICKER_LIMIT = 100;
const STICKER_TOTAL_CHARS = 4000000;
const STICKER_PAGE_SIZE = 24;
const stickerPages = {manage:1,send:1};
let notificationTimer = null;
const transientApiKeys = new Map();
const transientApiKeyUrls = new Map();
const APP_CATALOG=[
 {key:'chat',screen:'chatList',name:'咕叽聊',ready:true},
 {key:'wallet',screen:'wallet',name:'吱付宝',ready:true},
 {key:'weibo',screen:'weibo',name:'群星',ready:true},
 {key:'calendar',screen:'calendar',name:'日历',ready:true},
 {key:'memory',screen:'memory',name:'往昔',ready:true},
 {key:'album',screen:'album',name:'相册',ready:true},
 {key:'settings',screen:'settings',name:'设置',ready:true},
 {key:'diagnostics',screen:'diagnostics',name:'运行日志',ready:true},
 {key:'shopping',screen:'shopping',name:'购物',ready:true},
 {key:'takeout',screen:'takeout',name:'外卖',ready:true},
 {key:'theme',screen:'theme',name:'主题',ready:true}
];
const APP_ICONS=Object.fromEntries(APP_CATALOG.map(item=>[item.key,item.key]));
const APP_SHAPES={
 chat:'<path d="M20 11.5a8 8 0 0 1-8 8c-1.3 0-2.6-.3-3.7-.9L3.5 20l1.4-4.7A8 8 0 1 1 20 11.5Z"/><circle cx="8" cy="11.5" r=".8" fill="currentColor"/><circle cx="12" cy="11.5" r=".8" fill="currentColor"/><circle cx="16" cy="11.5" r=".8" fill="currentColor"/>',
 wallet:'<path d="M12 2.5 15 5.5 12 8.5 9 5.5Z M5.5 9 8.5 12 5.5 15 2.5 12Z M18.5 9 21.5 12 18.5 15 15.5 12Z M12 15.5 15 18.5 12 21.5 9 18.5Z"/>',
 weibo:'<path d="M12 1.5 14.25 9.75 22.5 12l-8.25 2.25L12 22.5l-2.25-8.25L1.5 12l8.25-2.25L12 1.5Z"/><path d="m4 3 .55 1.45L6 5l-1.45.55L4 7l-.55-1.45L2 5l1.45-.55L4 3ZM20 3l.45 1.55L22 5l-1.55.45L20 7l-.45-1.55L18 5l1.55-.45L20 3ZM20 17l.55 1.45L22 19l-1.45.55L20 21l-.55-1.45L18 19l1.45-.55L20 17Z"/>',
 diagnostics:'<path d="m12 3 9.1 16a1.3 1.3 0 0 1-1.1 2H4a1.3 1.3 0 0 1-1.1-2L12 3Z"/><path d="M12 9v5"/><circle cx="12" cy="17.5" r=".85" fill="currentColor" stroke="none"/>',
 settings:'<circle cx="12" cy="12" r="7.3"/><circle cx="12" cy="12" r="3.15"/><path d="M12 1.9v2.3M12 19.8v2.3M1.9 12h2.3M19.8 12h2.3M4.86 4.86l1.63 1.63M17.51 17.51l1.63 1.63M4.86 19.14l1.63-1.63M17.51 6.49l1.63-1.63"/>',
 album:'<rect x="2.5" y="3" width="19" height="18" rx="2"/><circle cx="8" cy="9" r="2"/><path d="m4 18 6-6 4 3 3-4 4 5"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4M17 3v4M3 10h18M8 14h2M13 14h2M8 18h2"/>',
 memory:'<path d="M3 5.5h5a4 4 0 0 1 4 4v10a5 5 0 0 0-4-2H3zM21 5.5h-5a4 4 0 0 0-4 4v10a5 5 0 0 1 4-2h5zM6 9h2M16 9h2M6 12h2M16 12h2"/>',
 theme:'<path d="M12 3a9 9 0 1 0 0 18h2a2 2 0 0 0 1-3.7c-.5-.2-.8-.6-.8-1.1 0-.8.6-1.4 1.4-1.4H18A4 4 0 0 0 22 11c0-4.4-4.3-8-10-8Z"/><circle cx="7.5" cy="10" r=".8" fill="currentColor"/><circle cx="11" cy="7.5" r=".8" fill="currentColor"/><circle cx="16" cy="8.5" r=".8" fill="currentColor"/>',
 shopping:'<path d="M4 8h16l-1 13H5L4 8Z"/><path d="M8 9V6a4 4 0 0 1 8 0v3"/>',
 takeout:'<path d="M4 3v8c0 2 4 2 4 0V3M6 3v18M15 3c4 0 5 4 5 7 0 3-2 4-5 4V3ZM18 14v7"/>',
 phone:'<path d="M5 3h4l2 5-3 2c1 3 3 5 6 6l2-3 5 2v4c0 1-1 2-3 2A16 16 0 0 1 3 6c0-2 1-3 2-3Z"/>',
 profile:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2Z"/>'
};
function phoneIconMarkup(key){
 const icon=themeView().icons?.[key];
 if(typeof icon==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(icon))
  return '<img alt="" draggable="false" src="'+icon+'"/>';
 const shape=APP_SHAPES[key]||APP_SHAPES.settings;
 return '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+shape+'</svg>';
}
const COMPOSER_ICONS={
 wave:'<path d="M2 10v4m4-7v10m4-15v20m4-16v12m4-10v8m4-6v4"/>',
 emoji:'<circle cx="12" cy="12" r="9.5"/><path d="M8.3 13.8a4.3 4.3 0 0 0 7.4 0M9 9.5h.01m5.99 0h.01"/>',
 more:'<circle cx="12" cy="12" r="9.5"/><path d="M12 8v8M8 12h8"/>',
 generate:'<path d="M11 3.5c1.3 4.8 2.7 6.2 7.5 7.5-4.8 1.3-6.2 2.7-7.5 7.5C9.7 13.7 8.3 12.3 3.5 11 8.3 9.7 9.7 8.3 11 3.5Z"/><circle cx="19.4" cy="4.8" r="1.7"/>',
 send:'<path d="m21 3-6.4 18-3.7-7.9L3 9.4 21 3ZM11 13l5-5"/>'
};
function composerIconMarkup(key){
 return `<svg data-compose-icon="${key}" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${COMPOSER_ICONS[key]}</svg>`;
}
function updateComposerAction(button,hasDraft,{generating=false,sending=false,generationLabel='生成角色回复'}={}){
 const mode=generating||(!hasDraft&&!sending)?'generate':'send';
 const label=generating?'正在'+generationLabel:sending?'正在发送消息':mode==='send'?'发送消息':generationLabel;
 button.title=label;
 button.setAttribute?.('data-compose-action',mode);
 button.setAttribute?.('aria-label',label);
 button.setAttribute?.('aria-busy',String(generating||sending));
}
const DESKTOP_PAGE_SIZE=8;
let desktopPage=0;
let desktopEditMode=false;
let desktopTouchX=null;
let desktopLayoutSignature='';
let desktopTouchY=null;
let securityUnlocked=false;
let lockSetupStep=0;
let lockVerifyAttempt=0;
let desktopSwipedAt=0;
let weiboController=null;
let weiboLoadPromise=null;
let takeoutController=null;
let takeoutLoadPromise=null;
let shoppingController=null;
let shoppingLoadPromise=null;
let memoryController=null;
let memoryLoadPromise=null;
let albumController=null,albumLoadPromise=null,groupsController=null,groupsLoadPromise=null;
let profileReturnScreen='contacts';
let pendingSharedPost=null,sharedPostPreview=null,sharedPostOrigin='chat';
let chatPhotoDrafts=[];
let clockTicker=null;
let clockTickBusy=false;
const weiboState={scope:'',posts:[],trending:[],tab:'feed',loading:false,selectedId:'',generationId:0};
const SCREENS = new Set(['profileRole','lock', 'home', 'weibo', 'wallet', 'shopping', 'takeout', 'album', 'groups', 'chatLibrary', 'sharePicker', 'shareViewer', 'chat', 'chatList', 'contacts', 'requests', 'profile', 'addNpc', 'discoverNpc', 'discover', 'me', 'chatOptions', 'chatRecords', 'contactManage', 'meProfile', 'meSettings', 'momentHistory', 'roleFriends', 'momentCompose', 'settings', 'diagnostics', 'calendar', 'theme', 'memory', 'presetPicker', 'worldPicker']);

function context() {
    try {
        const host = window.SillyTavern ?? (typeof SillyTavern !== 'undefined' ? SillyTavern : null);
        return host?.getContext?.() ?? null;
    } catch {
        return null;
    }
}

function floatLauncherEnabled() {
    return context()?.extensionSettings?.[SETTINGS_KEY]?.floatingLauncher === true;
}

function launcherBounds() {
    const width=window.innerWidth||document.documentElement?.clientWidth||360;
    const height=window.innerHeight||document.documentElement?.clientHeight||720;
    return {left:8,top:8,spanX:Math.max(0,width-70),spanY:Math.max(0,height-70)};
}

function savedLauncherPosition() {
    const value=context()?.extensionSettings?.[SETTINGS_KEY]?.floatingLauncherPosition;
    if(!Number.isFinite(value?.x)||!Number.isFinite(value?.y))return null;
    return {x:Math.max(0,Math.min(1,value.x)),y:Math.max(0,Math.min(1,value.y))};
}

function positionLauncher(button=nodes?.launcher) {
    if(!button?.style||button.dataset?.dragging==='true')return;
    const position=savedLauncherPosition(),style=button.style;
    const force=(name,value)=>{
        if(typeof style.setProperty==='function')style.setProperty(name,value,'important');
        else style[name]=value;
    };
    if(position){
        const area=launcherBounds();
        force('left',`${Math.round(area.left+area.spanX*position.x)}px`);
        force('top',`${Math.round(area.top+area.spanY*position.y)}px`);
        force('right','auto');force('bottom','auto');
    }else{
        force('top','auto');force('left','auto');
        force('right','14px');force('bottom','84px');
    }
}

function enableLauncherDragging(button) {
    let drag=null,ignoreNextClick=false;
    button.addEventListener('pointerdown',event=>{
        if(event.isPrimary===false||(event.pointerType==='mouse'&&event.button!==0))return;
        const rect=button.getBoundingClientRect?.();
        if(!rect)return;
        ignoreNextClick=false;
        drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:rect.left,top:rect.top,moved:false};
        try{button.setPointerCapture?.(event.pointerId);}catch{/* WebView fallback */}
    });
    button.addEventListener('pointermove',event=>{
        if(!drag||event.pointerId!==drag.id)return;
        const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
        if(!drag.moved&&Math.hypot(dx,dy)<7)return;
        drag.moved=true;
        button.dataset.dragging='true';
        const area=launcherBounds();
        const left=Math.round(Math.max(area.left,Math.min(area.left+area.spanX,drag.left+dx)));
        const top=Math.round(Math.max(area.top,Math.min(area.top+area.spanY,drag.top+dy)));
        for(const [key,value] of [['left',`${left}px`],['top',`${top}px`],['right','auto'],['bottom','auto']]){
            if(typeof button.style.setProperty==='function')button.style.setProperty(key,value,'important');
            else button.style[key]=value;
        }
        event.preventDefault?.();
    });
    const finish=(event,cancelled=false)=>{
        if(!drag||event.pointerId!==drag.id)return;
        const moved=drag.moved;
        drag=null;delete button.dataset.dragging;
        if(moved&&!cancelled){
            ignoreNextClick=true;
            const rect=button.getBoundingClientRect();
            const area=launcherBounds();
            const pos={x:area.spanX?Math.max(0,Math.min(1,(rect.left-area.left)/area.spanX)):0,
                y:area.spanY?Math.max(0,Math.min(1,(rect.top-area.top)/area.spanY)):0};
            const ctx=context();
            if(ctx?.extensionSettings){
                (ctx.extensionSettings[SETTINGS_KEY]||={}).floatingLauncherPosition=pos;
                try{ctx.saveSettingsDebounced?.();}catch(error){recordError('保存悬浮按钮位置',error);}
            }
            positionLauncher(button);
            scheduleLauncherProbe('拖动后');
        }else if(cancelled)positionLauncher(button);
        try{button.releasePointerCapture?.(event.pointerId);}catch{/* Already released */}
    };
    button.addEventListener('pointerup',event=>finish(event));
    button.addEventListener('pointercancel',event=>finish(event,true));
    button.addEventListener('lostpointercapture',event=>finish(event,true));
    return event=>{
        const suppress=ignoreNextClick&&event?.detail!==0;
        ignoreNextClick=false;
        return suppress;
    };
}

function updateLauncherVisibility() {
    const enabled=floatLauncherEnabled();
    if (nodes?.launcher) {
        if(enabled && !nodes.launcher.isConnected && typeof document!=='undefined' && document.body)document.body.append(nodes.launcher);
        nodes.launcher.hidden=!enabled;
        // Keep the floating control usable even if Android WebView has cached old CSS
        // or a third-party SillyTavern theme overrides generic button styles.
        if(nodes.launcher.style){
            const style=nodes.launcher.style;
            const force=(name,value,property)=>{
                if(typeof style.setProperty==='function')style.setProperty(name,value,'important');
                else style[property]=value;
            };
            force('position','fixed','position');
            force('z-index','2147483645','zIndex');
            positionLauncher(nodes.launcher);
            force('transform','none','transform');
            force('margin','0','margin');
            force('display',enabled?'grid':'none','display');
            force('visibility',enabled?'visible':'hidden','visibility');
            force('opacity',enabled?'1':'0','opacity');
            force('pointer-events',enabled?'auto':'none','pointerEvents');
        }
        // Top-layer popovers are anchored to the viewport even when a host
        // theme transforms the document body (which re-bases position:fixed).
        if(typeof nodes.launcher.showPopover==='function'){
            try{
                if(enabled && !nodes.launcher.matches(':popover-open'))nodes.launcher.showPopover();
                else if(!enabled && nodes.launcher.matches(':popover-open'))nodes.launcher.hidePopover();
            }catch{/* Older Android WebViews keep the standard fixed fallback. */}
        }
    }
    if (nodes?.floatingLauncher) nodes.floatingLauncher.checked=enabled;
    const hostSwitch=typeof document!=='undefined'?document.getElementById?.('gujiguji-host-floating'):null;
    if(hostSwitch)hostSwitch.checked=enabled;
    const feedback=typeof document!=='undefined'?document.getElementById?.('gujiguji-host-floating-status'):null;
    if(feedback)feedback.textContent=enabled?'悬浮按钮已开启：关闭小手机后，可在酒馆页面右下角找到小手机图标。':'悬浮按钮目前关闭；魔法棒入口仍可使用。';
}

function setFloatLauncherEnabled(value) {
    const ctx = context();
    if (!ctx?.extensionSettings || typeof ctx.saveSettingsDebounced !== 'function') {
        setStatus('酒馆设置接口尚未就绪，请稍后再试。', 'error');
        updateLauncherVisibility();
        return;
    }
    if (!ctx.extensionSettings[SETTINGS_KEY] || typeof ctx.extensionSettings[SETTINGS_KEY] !== 'object') {
        ctx.extensionSettings[SETTINGS_KEY] = {};
    }
    const previous=ctx.extensionSettings[SETTINGS_KEY].floatingLauncher;
    ctx.extensionSettings[SETTINGS_KEY].floatingLauncher = Boolean(value);
    try{ctx.saveSettingsDebounced();}
    catch(error){ctx.extensionSettings[SETTINGS_KEY].floatingLauncher=previous;
        updateLauncherVisibility();return setStatus(recordError('保存悬浮按钮',error),'error');}
    updateLauncherVisibility();
    setStatus(value ? '悬浮按钮已开启；关闭小手机后可在酒馆页面右下角看到。' : '已关闭悬浮按钮；仍可从魔法棒或扩展设置打开。');
    scheduleLauncherProbe('切换悬浮开关');
}

function inspectLauncher(reason='状态检查') {
    if(typeof document==='undefined'||!mounted||!extensionEnabled)return null;
    const enabled=floatLauncherEnabled(),button=document.getElementById('gujiguji-floating-launcher');
    const connected=Boolean(button?.isConnected),owned=Boolean(button&&button===nodes?.launcher);
    let css=null,rect=null,hit=null,topLayer=false;
    if(connected){
        try{css=window.getComputedStyle?.(button)||null;}catch{/* WebView fallback */}
        try{rect=button.getBoundingClientRect?.()||null;}catch{/* WebView fallback */}
        try{topLayer=button.matches?.(':popover-open')===true;}catch{/* Older WebView */}
        if(rect?.width>0&&rect?.height>0){
            try{hit=document.elementFromPoint?.(rect.left+rect.width/2,rect.top+rect.height/2)||null;}catch{/* unsupported */}
        }
    }
    const display=css?.display||button?.style?.display||'未知';
    const visibility=css?.visibility||button?.style?.visibility||'未知';
    const visibleBox=Boolean(rect&&rect.width>0&&rect.height>0&&rect.bottom>0&&rect.right>0&&
        rect.top<(window.innerHeight||Infinity)&&rect.left<(window.innerWidth||Infinity));
    const covered=Boolean(hit&&button&&!button.contains(hit));
    const state=!enabled?'开关关闭':!connected?'按钮未挂载':button.hidden||display==='none'||visibility==='hidden'?'样式隐藏':
        rect&&!visibleBox?'尺寸为零或位置在屏幕外':covered?'按钮位置被其他元素占用':visibleBox?'几何位置正常':'无法判断尺寸';
    const box=rect?`${Math.round(rect.left)},${Math.round(rect.top)} ${Math.round(rect.width)}×${Math.round(rect.height)}`:'未取得';
    const top=covered?String(hit?.tagName||'元素').slice(0,18)+'#'+String(hit?.id||'').slice(0,40):hit?'按钮自身':'未取得';
    const detail=`${reason}：${state}；开关=${enabled?'开':'关'}，DOM=${connected?'存在':'缺失'}，引用=${owned?'一致':'不一致'}，顶层=${topLayer?'已启用':typeof button?.showPopover==='function'?'未启用':'不支持'}，display=${display}，visibility=${visibility}，位置=${box}，中心命中=${top}`;
    const signature=[enabled,state,connected,owned,topLayer,display,visibility,box,top].join('|');
    if(signature!==lastLauncherProbe){lastLauncherProbe=signature;recordActivity('悬浮按钮诊断',detail,state==='按钮位置被其他元素占用'||state==='按钮未挂载'||state==='样式隐藏'?'error':'info');}
    const hint=document.getElementById?.('gujiguji-host-floating-status');
    if(hint&&enabled){
        const message=`悬浮按钮：${state}。详细状态请看小手机「运行日志」。`;
        if(hint.textContent!==message)hint.textContent=message;
    }
    return {state,connected,owned,topLayer,display,visibility,visibleBox,covered};
}
function scheduleLauncherProbe(reason) {
    if(typeof setTimeout!=='function')return;
    if(launcherProbeTimer)clearTimeout(launcherProbeTimer);
    launcherProbeTimer=setTimeout(()=>{launcherProbeTimer=null;inspectLauncher(reason);},180);
}


function phoneSettings(ctx=context()) {
 return ctx?.extensionSettings?.[SETTINGS_KEY]||{};
}
function phoneLockSettings(ctx=context()) {
 const value=phoneSettings(ctx).lock;
 return {enabled:value?.enabled!==false,salt:value?.salt||'',hash:value?.hash||'',pinLength:Number(value?.pinLength)||0};
}
async function phonePinDigest(pin,salt){
 if(!/^\d{4,6}$/.test(String(pin||'')))throw new Error('密码须为 4～6 位数字');
 if(!globalThis.crypto?.subtle)return 'fallback:'+phoneStableHash(salt+':'+pin+':phone');
 const bytes=new TextEncoder().encode(salt+':'+pin);
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function phoneUnlock(){
 if(!nodes||busy)return;
 const ctx=context(),lock=phoneLockSettings(ctx);
 const pin=nodes.lockPin.value,repeat=nodes.lockRepeat.value;
 try{
  if(!lock.hash){
   if(lockSetupStep===0){
    if(!/^\d{4,6}$/.test(pin))throw Error('请设置 4～6 位数字密码');
    lockSetupStep=1;nodes.lockFeedback.textContent='请再次输入密码确认';
    renderLock();return;
   }
   if(pin!==repeat)throw Error('两次密码不一致，请重新输入');
   const random=globalThis.crypto?.getRandomValues?.(new Uint8Array(12));
   const salt=random?Array.from(random,b=>b.toString(16).padStart(2,'0')).join(''):Date.now().toString(36);
   const hash=await phonePinDigest(pin,salt);
   if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')throw Error('无法保存密码');
   (ctx.extensionSettings[SETTINGS_KEY]||={}).lock={enabled:true,salt,hash,pinLength:pin.length};
   ctx.saveSettingsDebounced();
  }else{
   if(await phonePinDigest(pin,lock.salt)!==lock.hash)throw Error('密码不正确');
  }
  lockVerifyAttempt++;
  nodes.lockPin.value='';nodes.lockRepeat.value='';
  lockSetupStep=0;securityUnlocked=true;nodes.lockFeedback.textContent='';
  setScreen('home');
 }catch(error){
  nodes.lockFeedback.textContent=String(error.message||error);
  if(!lock.hash&&lockSetupStep===1){lockSetupStep=0;nodes.lockPin.value='';nodes.lockRepeat.value='';}
  else if(lock.hash)nodes.lockPin.value='';
  updateLockDots();
 }
}

async function tryAutoUnlock(){
 if(!nodes||activeScreen!=='lock'||securityUnlocked)return;
 const lock=phoneLockSettings(),pin=String(nodes.lockPin.value||'');
 if(!lock.hash||pin.length<4)return; // setup/confirmation remains manual
 const serial=++lockVerifyAttempt;
 const knownLength=lock.pinLength>=4&&lock.pinLength<=6?lock.pinLength:0;
 if(knownLength&&pin.length<knownLength)return;
 const attempts=knownLength?[pin.slice(0,knownLength)]:
  Array.from({length:pin.length-3},(_,i)=>pin.slice(0,i+4));
 try{
  for(const candidate of attempts){
   const digest=await phonePinDigest(candidate,lock.salt);
   if(serial!==lockVerifyAttempt||securityUnlocked||activeScreen!=='lock')return;
   if(digest===lock.hash){
    lockVerifyAttempt++;
    nodes.lockPin.value='';nodes.lockFeedback.textContent='';
    securityUnlocked=true;setScreen('home');return;
   }
  }
  // Legacy passwords have no saved length. Try the 4/5-digit prefixes too.
  if(pin.length===6||(knownLength&&pin.length===knownLength)){
   if(serial!==lockVerifyAttempt||activeScreen!=='lock')return;
   nodes.lockFeedback.textContent='密码不正确，请重新输入';
   nodes.lockPin.value='';updateLockDots();
  }
 }catch(error){
  if(serial!==lockVerifyAttempt||activeScreen!=='lock')return;
  nodes.lockFeedback.textContent=String(error?.message||error);
  nodes.lockPin.value='';updateLockDots();
 }
}
function updateLockDots(){
 if(!nodes?.lockDots)return;
 const input=(!phoneLockSettings().hash&&lockSetupStep===1)?nodes.lockRepeat:nodes.lockPin;
 const count=input.value.length;
 nodes.lockDots.querySelectorAll('i').forEach((dot,i)=>dot.classList.toggle('filled',i<count));
}
function lockDigit(value){
 if(!nodes||securityUnlocked)return;
 const lock=phoneLockSettings();
 const field=(!lock.hash&&lockSetupStep===1)?nodes.lockRepeat:nodes.lockPin;
 const length=lock.hash&&lock.pinLength>=4&&lock.pinLength<=6?lock.pinLength:6;
 if(value==='del')field.value=field.value.slice(0,-1);
 else if(/^\d$/.test(value)&&field.value.length<length)field.value+=value;
 else return;
 lockVerifyAttempt++;
 nodes.lockFeedback.textContent='';updateLockDots();
 if(lock.hash&&value!=='del')void tryAutoUnlock();
}
function renderLock(){
 if(!nodes?.lockPin)return;
 const lock=phoneLockSettings(),data=readRootData(context());
 nodes.lockTime.textContent=String(data.storyTime||localDateTime()).slice(11,16);
 nodes.lockDate.textContent=String(data.storyTime||localDateTime()).slice(0,10);
 nodes.lockIntro.textContent=lock.hash?'输入密码':lockSetupStep?'再次输入新密码':'设置 4～6 位密码';
 nodes.lockAction.textContent=lockSetupStep?'确认并解锁':'下一步';
 nodes.lockAction.hidden=Boolean(lock.hash);
 updateLockDots();
}
async function changePhonePin(){
 const ctx=context(),lock=phoneLockSettings(ctx);
 const old=nodes.lockOldPin.value,newPin=nodes.lockNewPin.value,repeat=nodes.lockConfirmPin.value;
 try{
  if(lock.hash&&await phonePinDigest(old,lock.salt)!==lock.hash)throw Error('旧密码不正确');
  if(!/^\d{4,6}$/.test(newPin))throw Error('新密码必须是 4～6 位数字');
  if(newPin!==repeat)throw Error('两次新密码不一致');
  const random=globalThis.crypto?.getRandomValues?.(new Uint8Array(12));
  const salt=random?Array.from(random,b=>b.toString(16).padStart(2,'0')).join(''):Date.now().toString(36);
  if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')throw Error('当前无法保存密码');
  (ctx.extensionSettings[SETTINGS_KEY]||={}).lock={enabled:true,salt,hash:await phonePinDigest(newPin,salt),pinLength:newPin.length};
  ctx.saveSettingsDebounced();
  nodes.lockOldPin.value='';nodes.lockNewPin.value='';nodes.lockConfirmPin.value='';
  nodes.lockChangeFeedback.textContent='新密码已保存';
  nodes.lockEnabled.checked=true;
 }catch(e){nodes.lockChangeFeedback.textContent=String(e.message||e);}
}

function desktopOrder(){
 const order=phoneSettings().desktopOrder;
 const keys=APP_CATALOG.map(item=>item.key);
 return [...new Set([...(Array.isArray(order)?order:[]),...keys])].filter(key=>keys.includes(key));
}
function saveDesktopOrder(order){
 const ctx=context();
 if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')
   return setStatus('无法保存应用顺序','error');
 (ctx.extensionSettings[SETTINGS_KEY]||={}).desktopOrder=order;
 ctx.saveSettingsDebounced();
 renderDesktop();renderDesktopSort();
}
function moveDesktopApp(key,offset){
 const order=desktopOrder(),from=order.indexOf(key),to=from+offset;
 if(from<0||to<0||to>=order.length)return;
 [order[from],order[to]]=[order[to],order[from]];
 saveDesktopOrder(order);
}
function storyScenePreview(ctx,data){
 const explicit=data.storyScene||{};
 let location=typeof explicit.location==='string'?explicit.location.trim().slice(0,40):'';
 let weather=typeof explicit.weather==='string'?explicit.weather.trim().slice(0,30):'';
 // Read only explicitly labeled narrative metadata, never a guessed real-world
 // position or device GPS. Absence of a label means no weather/location widget.
 const recent=Array.isArray(ctx?.chat)?ctx.chat.slice(-35).reverse():[];
 for(const message of recent){
  if(location&&weather)break;
  const text=String(message?.mes||message?.text||'').slice(0,2000);
  if(!location){
   const match=/(?:当前地点|剧情地点|所在地点)[：:]\s*([^\n，。;；]{2,35})/.exec(text);
   if(match)location=match[1].trim();
  }
  if(!weather){
   const match=/(?:当前天气|剧情天气)[：:]\s*([^\n，。;；]{1,30})/.exec(text);
   if(match)weather=match[1].trim();
  }
 }
 return {location,weather};
}



const DESKTOP_EFFECTS=new Set(['slide','fade']);
function desktopEffect(){
 const v=themeData().desktopEffect;
 return DESKTOP_EFFECTS.has(v)?v:'slide';
}
function desktopVisual(page){
 if(!nodes?.homePages||!root)return;
 const pages=[...nodes.homePages.children],effect=desktopEffect();
 root.dataset.desktopPage=String(page);
 root.dataset.desktopEffect=effect;
 nodes.homePages.dataset.effect=effect;
 // Every page is equal-sized; the clock and search belong to page 1.
 pages.forEach((section,index)=>{
   const diff=index-page;
   section.classList.toggle('lp-desktop-first',index===0);
   section.classList.toggle('lp-desktop-later',index>0);
   section.style.pointerEvents=index===page?'auto':'none';
   section.style.zIndex=index===page?'4':'2';
   section.setAttribute('aria-hidden',index===page?'false':'true');
   // Pages fully disappear after CSS visibility transition.
   section.style.visibility=index===page?'visible':'hidden';
   if(effect==='fade'){
    section.style.transform='translate3d(0,0,0)';
    section.style.opacity=index===page?'1':'0';
   }else{
    section.style.transform='translate3d('+(diff*100)+'%,0,0)';
    section.style.opacity=Math.abs(diff)>1?'0':'1';
   }
  });
  nodes.homeDots?.querySelectorAll('button').forEach((btn,i)=>btn.classList.toggle('current',i===page));
}

function storyCompanionDays(data){
 const today=String(data?.storyTime||localDateTime()).slice(0,10);
 const dates=(Array.isArray(data?.messages)?data.messages:[])
  .map(m=>String(m?.storyTime||'').slice(0,10))
  .filter(v=>/^\d{4}-\d\d-\d\d$/.test(v));
 const first=dates.length?dates.sort()[0]:String(data?.companionStartDate||today).slice(0,10);
 const now=Date.parse(today+'T00:00:00Z'),start=Date.parse(first+'T00:00:00Z');
 return Number.isFinite(now)&&Number.isFinite(start)?Math.max(1,Math.floor((now-start)/86400000)+1):1;
}
function updateHomeHotSearch(){
 if(!nodes?.homeHotSearch)return;
 const topic=String(weiboController?.headline?.()||
  readRootData(context())?.qunxing?.hotHeadline||
  readRootData(context())?.qunxing?.trends?.[0]?.title||
  '今天有什么新鲜事').replace(/^#+|#+$/g,'').trim().slice(0,58);
 const button=nodes.homeHotSearch;
 const icon=button.querySelector('span')||document.createElement('span');
 icon.textContent='⌕';
 button.replaceChildren(document.createTextNode('#'+topic+'#'),icon);
 button.setAttribute('aria-label','查看群星热搜：'+topic);
 button.title='查看群星热搜：'+topic;
}
function renderDesktop(){
 if(!nodes?.homePages)return;
 const order=desktopOrder();
 const count=Math.max(1,Math.ceil(order.length/DESKTOP_PAGE_SIZE));
 desktopPage=Math.min(Math.max(0,desktopPage),count-1);
 const signature=order.join('|')+';'+count;
 const rebuild=nodes.homePages.children.length!==count||signature!==desktopLayoutSignature;
 if(rebuild){
  desktopLayoutSignature=signature;
  const landingWidget=root.querySelector('.lp-home-widget');
  const landingSearch=nodes.homeHotSearch;
  nodes.homePages.replaceChildren();
  nodes.homeDots.replaceChildren();
  for(let page=0;page<count;page++){
  const section=document.createElement('div');section.className='lp-desktop-page';
  section.setAttribute('aria-label','第 '+(page+1)+' 页');
  const grid=document.createElement('div');grid.className='lp-desktop-grid';
  for(const key of order.slice(page*DESKTOP_PAGE_SIZE,(page+1)*DESKTOP_PAGE_SIZE)){
   const app=APP_CATALOG.find(item=>item.key===key);
   const tile=document.createElement(app.ready?'button':'div');
   if(app.ready){tile.type='button';tile.dataset.lpOpen=app.screen;}
   tile.className='lp-desktop-app'+(app.ready?'':' lp-desktop-disabled');
   const pict=document.createElement('span');pict.className='lp-desktop-app-icon';pict.innerHTML=phoneIconMarkup(key);
   const name=document.createElement('span');name.className='lp-desktop-app-name';name.textContent=app.name;
   tile.append(pict,name);grid.append(tile);
  }
  if(page===0){
    const widget=landingWidget;
    const search=landingSearch;
    if(widget)section.append(widget);
    if(search)section.append(search);
   }
   section.append(grid);nodes.homePages.append(section);
  const dot=document.createElement('button');dot.type='button';
  dot.className='lp-desktop-page-dot'+(page===desktopPage?' current':'');
  dot.dataset.desktopPage=String(page);dot.setAttribute('aria-label','切换到第 '+(page+1)+' 页');
  nodes.homeDots.append(dot);
 }
  nodes.homePages.dataset.ready='false';
  const ready=()=>{if(nodes?.homePages)nodes.homePages.dataset.ready='true';};
  if(typeof requestAnimationFrame==='function')requestAnimationFrame(ready);else ready();
 }
 desktopVisual(desktopPage);
 const data=readRootData(context());
 const time=String(data.storyTime||localDateTime());
 const primary=selectedCharacter(context());
 nodes.homeCharacter.textContent=primary
  ?resolvePhonePlaceholders('与 {{char}} 相伴 '+storyCompanionDays(data)+' 天',context(),primary)
  :'等待进入角色存档';
 nodes.homeTime.textContent=time.slice(11,16);
 nodes.homeDate.textContent=time.slice(0,10).replaceAll('-',' / ');
 const scene=storyScenePreview(context(),data);
 const loc=scene.location;
 const weather=scene.weather;
 nodes.homeScene.textContent=[loc,weather].filter(Boolean).join(' · ');
 nodes.homeScene.hidden=!loc&&!weather;
 updateHomeHotSearch();
}
function renderDesktopSort(){
 if(!nodes?.desktopSortList)return;
 nodes.desktopSortList.replaceChildren();
 const order=desktopOrder();
 for(const [index,key] of order.entries()){
  const item=APP_CATALOG.find(app=>app.key===key);
  const row=document.createElement('div');row.className='lp-desktop-sort-row';
  const name=document.createElement('span');name.textContent=item.name;
  row.append(name);
  for(const [direction,label] of [[-1,'上移'],[1,'下移']]){
   const button=document.createElement('button');button.type='button';
   button.dataset.desktopMove=String(direction);button.dataset.desktopKey=key;
   button.textContent=label;button.disabled=(index===0&&direction===-1)||(index===order.length-1&&direction===1);
   row.append(button);
  }
  nodes.desktopSortList.append(row);
 }
}

function switchDesktopPage(page){
 const total=Math.max(1,Math.ceil(desktopOrder().length/DESKTOP_PAGE_SIZE));
 desktopPage=Math.max(0,Math.min(total-1,page));
 desktopVisual(desktopPage);
}

function phoneClockPreferences(){
 const pref=phoneSettings().clock||{};
 return {mode:['always','open','custom'].includes(pref.mode)?pref.mode:'open',
  rate:Math.min(120,Math.max(.1,Number(pref.rate)||5)),continueClosed:pref.continueClosed===true};
}
function advanceStoryMinutes(storyTime,clock,now=Date.now(),active=true,rate=1){
 const original=new Date(storyTime).getTime();
 if(!Number.isFinite(original))throw new Error('故事时间无效');
 const anchor=Number.isFinite(clock?.lastRealMs)?clock.lastRealMs:now;
 const remainder=Number.isFinite(clock?.remainderMs)?clock.remainderMs:0;
 const elapsed=active?Math.max(0,now-anchor):0;
 const total=remainder+elapsed*rate;
 const minutes=Math.floor(total/60000);
 return {storyTime:minutes?formatStoryTime(new Date(original+minutes*60000)):storyTime,
  lastRealMs:now,remainderMs:total-minutes*60000,minutes};
}
async function tickStoryClock({onOpen=false,onClose=false}={}){
 if(clockTickBusy||busy||bridgeSyncWorking||relationSyncWorking)return;
 const ctx=context();if(!selectedCharacter(ctx)||!ctx?.chatMetadata)return;
 const prefs=phoneClockPreferences(),rootData=structuredClone(readRootData(ctx));
 const open=Boolean(root?.classList.contains('lp-open')&&document.visibilityState!=='hidden');
 const allowsClosed=prefs.mode==='always'||(prefs.mode==='custom'&&prefs.continueClosed);
 const active=allowsClosed||open;
 const rate=prefs.mode==='custom'?prefs.rate:1;
 const clock=rootData.clock||{};
 // Once paused, reset the anchor without catching up for time spent outside.
 if(onOpen&&!allowsClosed){
   clock.lastRealMs=Date.now();clock.openAtLastTick=true;
 }
 const next=advanceStoryMinutes(rootData.storyTime||localDateTime(),clock,Date.now(),active,rate);
 if(!open&&!allowsClosed){
   next.lastRealMs=Date.now();
 }
 if(next.minutes===0&&!onOpen&&!onClose)return;
 rootData.storyTime=next.storyTime;
 rootData.clock={lastRealMs:next.lastRealMs,remainderMs:next.remainderMs,openAtLastTick:open&&!onClose};
 clockTickBusy=true;
 try{
  await writeData(ctx,{...rootData,__contactId:PRIMARY_CONTACT_ID});
  if(mounted&&root?.classList.contains('lp-open')){
    if(nodes?.homeTime)renderDesktop();
    if(nodes?.lockTime)renderLock();
  }
 }catch(error){recordError('故事时钟',error);}
 finally{clockTickBusy=false;}
}
async function savePhoneClockPrefs(){
 const ctx=context();if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')return;
 const mode=nodes.clockMode.value,rate=mode==='custom'?Number(nodes.clockRate.value):1;
 if(!['always','open','custom'].includes(mode)||!Number.isFinite(rate)||rate<.1||rate>120)
   return setStatus('请选择有效的时间流速','error');
 (ctx.extensionSettings[SETTINGS_KEY]||={}).clock={mode,rate,continueClosed:nodes.clockContinueClosed.checked};
 ctx.saveSettingsDebounced();
 const data=structuredClone(readRootData(ctx));
 data.clock={...(data.clock||{}),lastRealMs:Date.now(),remainderMs:0,openAtLastTick:false};
 try{await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});setStatus('时间流速已保存');}
 catch(error){setStatus(recordError('保存时间流速',error),'error');}
}
function loadPhoneClockPrefs(){
 if(!nodes?.clockMode)return;
 const pref=phoneClockPreferences();
 nodes.clockMode.value=pref.mode;nodes.clockRate.value=String(pref.rate);
 nodes.clockContinueClosed.checked=pref.continueClosed;
 nodes.clockCustomFields.hidden=pref.mode!=='custom';
 nodes.lockEnabled.checked=phoneLockSettings().enabled;
}
async function savePhoneLockEnabled(){
 const ctx=context();if(!ctx?.extensionSettings||!ctx.saveSettingsDebounced)return;
 const lock=phoneLockSettings(ctx);
 (ctx.extensionSettings[SETTINGS_KEY]||={}).lock={...lock,enabled:nodes.lockEnabled.checked};
 ctx.saveSettingsDebounced();
 setStatus('锁屏设置已保存');
}


const SWISS_THEME={white:'#ffffff',ice:'#e0e8f2',blush:'#f1d6d6',rose:'#e39f9f',slate:'#8b9bc1',navy:'#35568a'};
const BUILTIN_PALETTES={
 'concept-violet':{name:'鸢尾流光',colors:{white:'#ffffff',ice:'#d9deef',blush:'#f2edd0',rose:'#ead78f',slate:'#aca8cd',navy:'#5f508a'}},
 'concept-coral':{name:'海棠春信',colors:{white:'#ffffff',ice:'#cce2da',blush:'#f7e8e8',rose:'#df8d8e',slate:'#8ec9b7',navy:'#bc535d'}},
 'concept-amber':{name:'金盏朝露',colors:{white:'#ffffff',ice:'#e5f2fe',blush:'#f0e2cd',rose:'#f6d476',slate:'#ccd0e5',navy:'#dea246'}}
};
const isBuiltInPalette=id=>id==='swiss'||Object.prototype.hasOwnProperty.call(BUILTIN_PALETTES,id);
const WALLPAPER_STORAGE_KEY='gujiguji-wallpaper-v1';
function themeData(){
 const t=context()?.extensionSettings?.[SETTINGS_KEY]?.theme;
 return t&&typeof t==='object'?t:{};
}

function savedThemeProfile(raw=themeData()){
 const id=String(raw.palette||'').startsWith('saved:')?raw.palette.slice(6):'';
 return id?(Array.isArray(raw.savedThemes)?raw.savedThemes:[]).find(t=>t?.id===id)||null:null;
}
function themeView(){
 const raw=themeData(),saved=savedThemeProfile(raw);
 const base={font:'system',fontData:'',desktopEffect:'slide',icons:{},customCss:'',floatingIcon:'',
  desktopIconSize:34,desktopGap:25,chatBubbleRadius:15,colors:{...SWISS_THEME}};
 if(saved)return {...raw,...base,...saved,palette:raw.palette};
 if(raw.palette==='swiss'||!raw.palette)return {...raw,...base,palette:'swiss'};
 const builtin=BUILTIN_PALETTES[raw.palette];
 if(builtin)return {...raw,...base,colors:{...builtin.colors},palette:raw.palette};
 return raw;
}
const THEME_FONT_STYLE_ID='gujiguji-user-font';
const THEME_CSS_STYLE_ID='gujiguji-user-css';
function validThemeCss(source){
 const value=String(source||'').replace(/\/\*[\s\S]*?\*\//g,'').trim();
 if(value.length>40000||/@|url\s*\(|expression\s*\(|behavior\s*:/i.test(value))
  throw new Error('仅支持不超过 40 KB、无外部资源的普通 CSS 规则');
 if(!value)return '';
 const rule=/([^{}]+)\{([^{}]*)\}/g;
 const matched=[...value.matchAll(rule)];
 if(!matched.length||value.replace(rule,'').trim())throw new Error('CSS 格式不正确');
 for(const item of matched){
  if(!item[1].split(',').map(x=>x.trim()).every(x=>/^#st-little-phone-root(?:$|[\s.#:[>+~])/.test(x)))
   throw new Error('CSS 选择器必须从 #st-little-phone-root 开始，以免影响酒馆');
 }
 return value;
}
function applyImportedThemeStyle(theme){
 let css=document.getElementById(THEME_CSS_STYLE_ID);
 if(!css){css=document.createElement('style');css.id=THEME_CSS_STYLE_ID;document.head.append(css);}
 try{css.textContent=validThemeCss(theme.customCss||'');}
 catch(error){css.textContent='';recordError('自定义美化检查',error);}
 let font=document.getElementById(THEME_FONT_STYLE_ID);
 if(!font){font=document.createElement('style');font.id=THEME_FONT_STYLE_ID;document.head.append(font);}
 const data=String(theme.fontData||'');
 if(theme.font==='uploaded'&&/^data:(?:font\/(?:ttf|otf|woff|woff2)|application\/(?:x-font-ttf|font-woff)|application\/octet-stream);base64,[A-Za-z0-9+/=]+$/i.test(data)){
  font.textContent='@font-face{font-family:"GujiUserFont";src:url("'+data+'")}#st-little-phone-root[data-font="uploaded"]{font-family:"GujiUserFont",sans-serif!important;}';
 }else font.textContent='';
}
function editableThemePatch(partial){
 if(isBuiltInPalette(themeData().palette))changeTheme({palette:'custom',colors:{...themeView().colors},...partial});
 else changeTheme(partial);
}
function paletteValue(key,value){
 return /^#[0-9a-f]{6}$/i.test(String(value||''))?value:SWISS_THEME[key];
}
function applyTheme(){
 if(!root)return;
 const theme=themeView(),colors=theme.palette!=='swiss'?theme.colors||{}:{};
 root.dataset.themePalette=theme.palette;
 for(const [key,swatch] of Object.entries(SWISS_THEME))
  root.style.setProperty('--lp-'+key,paletteValue(key,colors[key]||swatch));
 root.style.setProperty('--lp-ink',theme.palette==='concept-amber'?'color-mix(in srgb,var(--lp-navy) 58%,black)':paletteValue('navy',colors.navy));
 root.style.setProperty('--lp-soft-ink','color-mix(in srgb,var(--lp-navy) 65%,black)');
 root.style.setProperty('--lp-lilac',paletteValue('slate',colors.slate));
 root.style.setProperty('--lp-paper',paletteValue('white',colors.white));
 root.style.setProperty('--lp-border',paletteValue('ice',colors.ice));
 root.dataset.font=['system','serif','rounded','uploaded'].includes(theme.font)?theme.font:'system';
 applyImportedThemeStyle(theme);
 root.style.setProperty('--lp-desktop-icon-size',String(Math.max(22,Math.min(52,Number(theme.desktopIconSize)||34)))+'px');
 root.style.setProperty('--lp-desktop-gap',String(Math.max(8,Math.min(45,Number(theme.desktopGap)||25)))+'px');
 root.style.setProperty('--lp-bubble-radius',String(Math.max(6,Math.min(30,Number(theme.chatBubbleRadius)||15)))+'px');
 let saved='';
 try{saved=window.localStorage.getItem(WALLPAPER_STORAGE_KEY)||'';}catch{}
 const themeKey=theme.palette;
 const bound=theme.bindWallpaper===true;
 const image=theme.palette.startsWith('saved:')?String(theme.wallpaper||''):(bound?String(theme.wallpapers?.[themeKey]||''):(typeof theme.wallpaper==='string'&&theme.wallpaper)||saved);
 const background=/^data:image\/(?:png|jpeg|webp);base64,/.test(image)?'url("'+image+'")':'none';
 root.style.setProperty('--lp-wallpaper',background);
 // Older home/lock backgrounds use !important; set both screens explicitly.
 for(const screen of root.querySelectorAll('.lp-home,.lp-lock')){
  screen.style.setProperty('background-image',background,'important');
  screen.style.setProperty('background-position','center','important');
  screen.style.setProperty('background-size','cover','important');
 }
 for(const span of root.querySelectorAll('[data-lp-icon]'))span.innerHTML=phoneIconMarkup(span.dataset.lpIcon);
 phoneInteraction?.sync();
 if(nodes?.themeFont)nodes.themeFont.value=root.dataset.font;
 renderThemeSelector(theme);
 if(nodes?.themeDesktopIconSize)nodes.themeDesktopIconSize.value=String(theme.desktopIconSize||34);
 if(nodes?.themeDesktopGap)nodes.themeDesktopGap.value=String(theme.desktopGap||25);
 if(nodes?.themeBubbleRadius)nodes.themeBubbleRadius.value=String(theme.chatBubbleRadius||15);
 if(nodes?.themeCssStatus)nodes.themeCssStatus.textContent=theme.customCss?'已应用自定义 CSS（'+String(theme.customCss).length+' 字符）':'当前无自定义 CSS';
 const art=nodes?.launcher?.querySelector('.lp-launcher-art');
 if(art){
  if(!art.dataset.defaultMarkup)art.dataset.defaultMarkup=art.innerHTML;
  const custom=String(theme.floatingIcon||'');
  if(/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(custom))art.innerHTML='<img alt="" src="'+custom+'"/>';
  else art.innerHTML=art.dataset.defaultMarkup;
 }
 if(nodes?.themeDesktopEffect)nodes.themeDesktopEffect.value=desktopEffect();
 for(const [key,value] of Object.entries(SWISS_THEME)){
  const input=root.querySelector('[data-theme-color="'+key+'"]');
  if(input)input.value=paletteValue(key,colors[key]||value);
 }
 if(nodes?.themeCustomColors)nodes.themeCustomColors.hidden=isBuiltInPalette(theme.palette);
 if(nodes?.themeBindWallpaper){nodes.themeBindWallpaper.checked=theme.palette.startsWith('saved:')?true:bound;nodes.themeBindWallpaper.disabled=theme.palette.startsWith('saved:');}
 if(nodes?.themeWallpaperPreview)nodes.themeWallpaperPreview.textContent=
 (bound?'壁纸已绑定当前主题。':'壁纸在所有主题之间共用。')+
 (background==='none'?' 当前：默认纯色':' 当前：已应用自定义壁纸（主页与锁屏）');
}
function changeTheme(partial){
 const ctx=context();
 if(!ctx?.extensionSettings||!ctx.saveSettingsDebounced)return setStatus('保存主题失败','error');
 const settings=ctx.extensionSettings[SETTINGS_KEY]||={};
 const old=settings.theme||{};
 if(!Object.prototype.hasOwnProperty.call(partial,'palette')&&savedThemeProfile(old)){
  const entry=savedThemeProfile(old);
  settings.theme={...old,savedThemes:old.savedThemes.map(t=>t.id===entry.id?{...t,...partial}:t)};
 }else settings.theme={...old,...partial};
 ctx.saveSettingsDebounced();applyTheme();setStatus('主题已保存');
}
function loadWallpaper(file){
 if(!file)return;
 if(!/^image\/(?:png|jpeg|webp)$/.test(file.type))return setStatus('请选择 PNG、JPEG 或 WebP 图片','error');
 if(file.size>12*1024*1024)return setStatus('图片不能超过 12MB','error');
 const reader=new FileReader();
 reader.onload=()=>{
  const img=new Image();
  img.onload=()=>{
   const scale=Math.min(1,1080/img.width,1920/img.height);
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
   canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
   const content=canvas.toDataURL('image/webp',.84);
   const t=themeData();
   if(t.palette?.startsWith('saved:')){
    changeTheme({wallpaper:content,bindWallpaper:true});
   }else if(t.bindWallpaper===true){
    const key=t.palette||'swiss';
    changeTheme({wallpapers:{...(t.wallpapers||{}),[key]:content}});
   }else{
    try{window.localStorage.setItem(WALLPAPER_STORAGE_KEY,content);}catch(e){recordError('壁纸本地缓存',e);}
    changeTheme({wallpaper:content});
   }
   setStatus('壁纸已应用于主页和锁屏');
  };
  img.onerror=()=>setStatus('图片解码失败','error');
  img.src=String(reader.result||'');
 };
 reader.onerror=()=>setStatus('无法读取壁纸','error');
 reader.readAsDataURL(file);
}
function resetWallpaper(){
 const t=themeData();
 if(t.palette?.startsWith('saved:'))changeTheme({wallpaper:'',bindWallpaper:true});
 else if(t.bindWallpaper===true){
  const key=t.palette||'swiss';
  changeTheme({wallpapers:{...(t.wallpapers||{}),[key]:''}});
 }else{
  try{window.localStorage.removeItem(WALLPAPER_STORAGE_KEY);}catch{}
  changeTheme({wallpaper:''});
 }
}
function toggleThemeWallpaperBinding(enabled){
 const t=themeData(),key=t.palette||'swiss';
 if(t.palette?.startsWith('saved:')){changeTheme({bindWallpaper:true});return;}
 let oldImage=String(t.wallpaper||'');
 if(!oldImage){try{oldImage=window.localStorage.getItem(WALLPAPER_STORAGE_KEY)||'';}catch{}}
 const activeImage=t.bindWallpaper?String(t.wallpapers?.[key]||''):oldImage;
 changeTheme({bindWallpaper:enabled,wallpapers:{...(t.wallpapers||{}),[key]:activeImage},
  ...(enabled?{}:{wallpaper:activeImage})});
}
function saveThemeColors(){
 const colors={};
 for(const key of Object.keys(SWISS_THEME)){
  const input=root.querySelector('[data-theme-color="'+key+'"]');
  colors[key]=paletteValue(key,input?.value);
 }
 if(themeData().palette?.startsWith('saved:'))changeTheme({colors});
 else changeTheme({palette:'custom',colors});
}


const MAX_NAMED_THEMES=20;
function renderThemeSelector(theme=themeView()){
 if(!nodes?.themePreset)return;
 const raw=themeData(),list=Array.isArray(raw.savedThemes)?raw.savedThemes:[];
 const signature=list.map(t=>t.id+':'+t.name).join('|');
 if(nodes.themePreset.dataset.library!==signature){
  nodes.themePreset.dataset.library=signature;
  nodes.themePreset.replaceChildren();
  for(const [value,label] of [
   ['swiss','琉璃繁缕（内置）'],
   ...Object.entries(BUILTIN_PALETTES).map(([key,item])=>[key,item.name+'（内置）']),
   ['custom','自定义主题']
  ]){
   const option=document.createElement('option');option.value=value;option.textContent=label;nodes.themePreset.append(option);
  }
  for(const item of list){
   const option=document.createElement('option');
   option.value='saved:'+item.id;option.textContent=item.name;nodes.themePreset.append(option);
  }
 }
 nodes.themePreset.value=[...nodes.themePreset.options].some(option=>option.value===theme.palette)?theme.palette:'swiss';
 const item=savedThemeProfile(raw);
 if(nodes.themeName)nodes.themeName.value=item?.name||'';
 if(nodes.themeDelete)nodes.themeDelete.disabled=isBuiltInPalette(theme.palette);
 if(nodes.themeRename)nodes.themeRename.disabled=!item;
}
function notifyTheme(message,error=false){
 if(nodes?.themeFeedback)nodes.themeFeedback.textContent=message;
 setStatus(message,error?'error':'');
}
function persistTheme(raw,info='主题已保存'){
 const ctx=context();
 if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function'){
  notifyTheme('无法保存当前酒馆主题设置',true);return false;
 }
 (ctx.extensionSettings[SETTINGS_KEY]||={}).theme=raw;
 ctx.saveSettingsDebounced();
 applyTheme();desktopLayoutSignature='';renderDesktop();
 notifyTheme(info);
 return true;
}
function currentThemeSnapshot(name){
 const v=themeView(),raw=themeData();
 const key=raw.palette||'swiss';
 const fromBinding=raw.bindWallpaper?raw.wallpapers?.[key]:null;
 const image=v.palette.startsWith('saved:')?v.wallpaper:(fromBinding||raw.wallpaper);
 return {
  name:String(name||'我的主题').trim().slice(0,36),
  colors:Object.fromEntries(Object.keys(SWISS_THEME).map(k=>[k,paletteValue(k,v.colors?.[k])])),
  wallpaper:typeof image==='string'?image:'',
  bindWallpaper:true,
  font:v.font||'system',fontData:v.fontData||'',
  desktopEffect:desktopEffect(),
  desktopIconSize:Number(v.desktopIconSize)||34,
  desktopGap:Number(v.desktopGap)||25,
  chatBubbleRadius:Number(v.chatBubbleRadius)||15,
  icons:{...(v.icons||{})},floatingIcon:v.floatingIcon||'',
  customCss:v.customCss||''
 };
}
function saveNamedTheme(){
 const raw=themeData(),list=Array.isArray(raw.savedThemes)?raw.savedThemes:[];
 if(list.length>=MAX_NAMED_THEMES)return notifyTheme('最多保存 20 套自定义主题',true);
 const name=String(nodes.themeName?.value||'').trim().slice(0,36)||'自定义主题 '+(list.length+1);
 const id='theme-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6);
 const item={id,...currentThemeSnapshot(name)};
 persistTheme({...raw,savedThemes:[...list,item],palette:'saved:'+id},'主题「'+name+'」已保存');
}
function renameNamedTheme(){
 const raw=themeData(),entry=savedThemeProfile(raw);
 if(!entry)return notifyTheme('请先选择已保存的主题',true);
 const name=String(nodes.themeName?.value||'').trim().slice(0,36);
 if(!name)return notifyTheme('请输入主题名称',true);
 persistTheme({...raw,savedThemes:raw.savedThemes.map(t=>t.id===entry.id?{...t,name}:t)},'已重命名为「'+name+'」');
}
function deleteSelectedTheme(){
 const raw=themeData(),entry=savedThemeProfile(raw);
 if(isBuiltInPalette(raw.palette)||!raw.palette)return notifyTheme('请先选择自定义主题再删除',true);
 if(!window.confirm('删除当前自定义主题？这不会影响聊天、订单和其他主题。'))return;
 if(entry){
  persistTheme({...raw,savedThemes:(raw.savedThemes||[]).filter(x=>x.id!==entry.id),palette:'swiss'},'已删除主题「'+entry.name+'」，切回琉璃繁缕');
 }else{
  persistTheme({...raw,palette:'swiss',colors:{},font:'system',fontData:'',wallpaper:'',customCss:'',
   icons:{},floatingIcon:'',desktopEffect:'slide',desktopIconSize:34,desktopGap:25,
   chatBubbleRadius:15,wallpapers:{...(raw.wallpapers||{}),custom:''}},'自定义配色已清除，切回琉璃繁缕');
 }
}
function exportNamedTheme(){
 const t=currentThemeSnapshot(savedThemeProfile()?.name||'我的咕叽主题');
 const data=JSON.stringify({format:'gujiguji-theme',version:1,theme:t},null,2);
 const blob=new Blob([data],{type:'application/json'});
 const url=URL.createObjectURL(blob);
 const a=document.createElement('a');a.href=url;a.download='GujiGuji-'+(t.name.replace(/[\\/:*?"<>|]/g,'_')||'theme')+'.json';
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),2000);
 notifyTheme('主题文件已导出');
}
function checkThemeImage(value,max=900000){
 const text=String(value||'');
 return text.length<=max&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(text)?text:'';
}
function importedThemeProfile(payload){
 if(!payload||typeof payload!=='object')throw Error('主题数据无效');
 const name=String(payload.name||'导入主题').trim().slice(0,36)||'导入主题';
 const src=payload.colors||{},colors={};
 for(const key of Object.keys(SWISS_THEME))colors[key]=paletteValue(key,src[key]);
 const font=['system','serif','rounded','uploaded'].includes(payload.font)?payload.font:'system';
 const f=String(payload.fontData||'');
 const fontData=f.length<800000&&/^data:(?:font\/(?:ttf|otf|woff|woff2)|application\/(?:x-font-ttf|font-woff)|application\/octet-stream);base64,[A-Za-z0-9+/=]+$/i.test(f)?f:'';
 const icons={};for(const key of Object.keys(APP_SHAPES))if(payload.icons?.[key])icons[key]=checkThemeImage(payload.icons[key],550000);
 return {name,colors,font:font==='uploaded'&&!fontData?'system':font,fontData,
  wallpaper:checkThemeImage(payload.wallpaper),bindWallpaper:true,
  desktopEffect:DESKTOP_EFFECTS.has(payload.desktopEffect)?payload.desktopEffect:'slide',
  desktopIconSize:Math.max(22,Math.min(52,Number(payload.desktopIconSize)||34)),
  desktopGap:Math.max(8,Math.min(45,Number(payload.desktopGap)||25)),
  chatBubbleRadius:Math.max(6,Math.min(30,Number(payload.chatBubbleRadius)||15)),
  icons,floatingIcon:checkThemeImage(payload.floatingIcon,550000),
  customCss:validThemeCss(payload.customCss||'')};
}
async function importNamedTheme(file){
 if(!file)return;
 if(!/\.json$/i.test(file.name)||file.size>2*1024*1024)return notifyTheme('请选择不超过 2 MB 的主题 JSON 文件',true);
 try{
  const parsed=JSON.parse(await file.text());
  if(parsed?.format!=='gujiguji-theme'||parsed.version!==1)throw Error('不是兼容的咕叽主题文件');
  const raw=themeData(),list=Array.isArray(raw.savedThemes)?raw.savedThemes:[];
  if(list.length>=MAX_NAMED_THEMES)throw Error('最多保存 20 套自定义主题');
  const item={id:'theme-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,6),...importedThemeProfile(parsed.theme)};
  persistTheme({...raw,savedThemes:[...list,item],palette:'saved:'+item.id},'已导入主题「'+item.name+'」');
 }catch(e){notifyTheme('导入失败：'+String(e.message||e),true);}
}
async function importThemeCssFile(file){
 if(!file)return;
 if(file.size>40000)return notifyTheme('CSS 文件不可超过 40 KB',true);
 try{
  const css=validThemeCss(await file.text());
  editableThemePatch({customCss:css});notifyTheme('已应用自定义 CSS，可在酒馆扩展设置中恢复默认');
 }catch(e){notifyTheme('CSS 未导入：'+String(e.message||e),true);}
}
function readThemeAsset(file,types,maxBytes,onData){
 if(!file)return;
 if(file.size>maxBytes||!types.test(file.name)||!file.size)return notifyTheme('文件格式或大小不符合要求',true);
 const reader=new FileReader();
 reader.onload=()=>{
  const data=String(reader.result||'');
  try{onData(data);}catch(error){notifyTheme(String(error.message||error),true);}
 };
 reader.onerror=()=>notifyTheme('无法读取文件',true);
 reader.readAsDataURL(file);
}
function importThemeFont(file){
 readThemeAsset(file,/\.(?:ttf|otf|woff|woff2)$/i,400000,data=>{
  if(!/^data:[^,]+;base64,[A-Za-z0-9+/=]+$/.test(data))throw Error('无法读取字体');
  editableThemePatch({font:'uploaded',fontData:data});
  notifyTheme('已导入字体：'+file.name);
 });
}
function importThemeIcon(file,floating=false){
 readThemeAsset(file,/\.(?:png|jpe?g|webp)$/i,400000,data=>{
  const image=checkThemeImage(data,550000);
  if(!image)throw Error('请上传有效的 PNG/JPEG/WebP 图标（上限 400 KB）');
  if(floating)editableThemePatch({floatingIcon:image});
  else{
   const key=nodes?.themeIconTarget?.value;
   if(!APP_SHAPES[key])throw Error('请先选择应用');
   editableThemePatch({icons:{...(themeView().icons||{}),[key]:image}});
   desktopLayoutSignature='';renderDesktop();
  }
  notifyTheme(floating?'已更换外部悬浮按钮图标':'应用图标已更新');
 });
}
function resetThemeIcon(floating=false){
 if(floating)editableThemePatch({floatingIcon:''});
 else{
  const icons={...(themeView().icons||{})};delete icons[nodes?.themeIconTarget?.value];
  editableThemePatch({icons});desktopLayoutSignature='';renderDesktop();
 }
 notifyTheme('已恢复内置图标');
}
async function copyThemeSelectors(){
 const lines=[
  '#st-little-phone-root  /* 手机根容器 */',
  '#st-little-phone-root .lp-desktop-grid  /* 桌面网格 */',
  '#st-little-phone-root .lp-desktop-app-icon  /* 应用图标 */',
  '#st-little-phone-root .lp-home-widget  /* 时间卡 */',
  '#st-little-phone-root .lp-bubble  /* 聊天气泡 */',
  '#st-little-phone-root .lp-mine .lp-bubble  /* 发出的消息 */',
  '#st-little-phone-root .lp-theirs .lp-bubble  /* 收到的消息 */',
  '#st-little-phone-root .lp-payment-card  /* 转账红包 */',
  '#st-little-phone-root .lp-weibo-screen  /* 群星 */',
  '#st-little-phone-root .lp-takeout-screen  /* 外卖 */'
 ];
 try{await navigator.clipboard.writeText(lines.join('\n'));notifyTheme('已复制常用 CSS 类名');}
 catch{notifyTheme('当前 WebView 不支持复制，请长按指南中的文本',true);}
}


/* 人物相册随角色卡保存；现代世界相册跨所有角色卡共享。 */
const ALBUM_IMAGE_RE=/^data:image\/(?:jpeg|png|webp|gif);base64,/;
const MODERN_WORLD_FOLDERS=['室外','室内','美食','游戏','角色图','表情包'];
const LEGACY_WORLD_FOLDERS=new Map([['风景','室外'],['家居','室内']]);
function worldAlbumFolderName(name) {
 return LEGACY_WORLD_FOLDERS.get(name)||name;
}
function characterPhotos(ctx=context()){
 const key=qunxingAccountCardKey(ctx);
 const photos=ctx?.extensionSettings?.[SETTINGS_KEY]?.characterPhotoAlbums?.[key];
 return Array.isArray(photos)?photos.filter(p=>p&&typeof p.id==='string'&&ALBUM_IMAGE_RE.test(p.image||'')).slice(0,120):[];
}
function saveCharacterPhotos(photos,ctx=context()){
 const key=qunxingAccountCardKey(ctx);
 if(!key||!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')
  throw Error('无法保存相册：酒馆扩展设置不可用');
 const selected=Array.isArray(photos)?photos.slice(0,120):[];
 if(selected.reduce((n,p)=>n+(p.image?.length||0),0)>12000000)throw Error('人物相册图片数据超过12MB的安全上限');
 const settings=ctx.extensionSettings[SETTINGS_KEY]||={};
 const albums=settings.characterPhotoAlbums||={};
 const old=albums[key];albums[key]=selected;
 try{ctx.saveSettingsDebounced();}catch(error){if(old===undefined)delete albums[key];else albums[key]=old;throw error;}
 return true;
}
function worldPhotos(ctx=context()){
 const photos=ctx?.extensionSettings?.[SETTINGS_KEY]?.worldPhotoAlbums?.modern;
 return Array.isArray(photos)?photos.filter(p=>p&&typeof p.id==='string'&&ALBUM_IMAGE_RE.test(p.image||'')).slice(0,150).map(p=>{
  const folder=worldAlbumFolderName(p.folder||MODERN_WORLD_FOLDERS[0]);
  return folder===p.folder?p:{...p,folder};
 }):[];
}
function saveWorldPhotos(photos,ctx=context()){
 if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')throw Error('酒馆扩展设置不可用');
 const selected=Array.isArray(photos)?photos.slice(0,150):[];
 if(selected.reduce((n,p)=>n+(p.image?.length||0),0)>15000000)throw Error('现代世界相册图片数据超过15MB的安全上限');
 const setting=ctx.extensionSettings[SETTINGS_KEY]||={};
 const old=setting.worldPhotoAlbums||{};
 setting.worldPhotoAlbums={...old,modern:selected};
 try{ctx.saveSettingsDebounced();}catch(e){setting.worldPhotoAlbums=old;throw e;}
 return true;
}
function worldAlbumFolders(ctx=context()){
 const list=ctx?.extensionSettings?.[SETTINGS_KEY]?.worldAlbumFolders?.modern;
 return [...new Set([...MODERN_WORLD_FOLDERS,...(Array.isArray(list)?list.map(worldAlbumFolderName):[])])]
  .filter(name=>typeof name==='string'&&name.length<=20).slice(0,35);
}
function saveWorldAlbumFolders(list,ctx=context()){
 if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')throw Error('无法保存世界子相册');
 const setting=ctx.extensionSettings[SETTINGS_KEY]||={};
 setting.worldAlbumFolders={...(setting.worldAlbumFolders||{}),modern:[...new Set([...MODERN_WORLD_FOLDERS,...list.map(worldAlbumFolderName)])].slice(0,35)};
 ctx.saveSettingsDebounced();
}
function albumCoverKey(owner,folder='',ctx=context()){
 return owner==='world'?'world:modern:'+String(folder||'root'):
  'card:'+qunxingAccountCardKey(ctx)+':'+String(owner)+':'+String(folder||'root');
}
function albumCoverFor(owner,folder='',ctx=context()){
 const covers=ctx?.extensionSettings?.[SETTINGS_KEY]?.albumCovers;
 const legacyFolder=owner==='world'?[...LEGACY_WORLD_FOLDERS].find(([,name])=>name===folder)?.[0]:null;
 const id=covers?.[albumCoverKey(owner,folder,ctx)]||(legacyFolder&&covers?.[albumCoverKey(owner,legacyFolder,ctx)]);
 if(!id)return '';
 const collection=owner==='world'?worldPhotos(ctx):characterPhotos(ctx);
 return collection.find(p=>p.id===id&&typeof p.image==='string')?.image||'';
}
function saveAlbumCover(owner,folder='',photoId,ctx=context()){
 if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')throw Error('无法保存相册封面');
 const collection=owner==='world'?worldPhotos(ctx):characterPhotos(ctx);
 if(!collection.some(p=>p.id===photoId))throw Error('照片不存在于当前人物或世界相册');
 const settings=ctx.extensionSettings[SETTINGS_KEY]||={};
 settings.albumCovers={...(settings.albumCovers||{}),[albumCoverKey(owner,folder,ctx)]:photoId};
 ctx.saveSettingsDebounced();return true;
}
function galleryPeople(ctx=context()){
 if(!selectedCharacter(ctx))return [];
 const r=readRootData(ctx);
 return [{id:'user',name:currentPersona(ctx)?.name||ctx?.name1||'我'},
  {id:PRIMARY_CONTACT_ID,name:getCharacterName(selectedCharacter(ctx))},
  ...r.contacts.map(p=>({id:p.id,name:p.name}))];
}
function photoFolder(photo){
 return photo.folder||(photo.access==='public'?'public':'daily');
}
function photoTextMatches(photo,text){
 const body=String(text||'').trim();if(!body)return false;
 const terms=[photo.title,photo.description,photo.ownerName].filter(Boolean).join(' ').slice(0,500);
 if(!terms)return false;
 const pieces=terms.split(/[\s，、。；：,.!！？\/｜|（）()]+/).filter(t=>t.length>=2);
 return pieces.some(t=>body.includes(t))||body.includes(photo.ownerName||'\u0000');
}
function photosForActor(actorId,access='chat',ctx=context()){
 const person=galleryPeople(ctx).find(p=>p.id===actorId);
 const own=characterPhotos(ctx).filter(p=>p.owner===actorId||(person&&p.ownerName===person.name&&p.owner!=='user'));
 const pool=characterPhotos(ctx).filter(p=>photoFolder(p)==='public');
 const world=worldPhotos(ctx).filter(p=>p.folder!=='表情包');
 // Public photos may be quoted by unrelated actors, provided the generated
 // message actually concerns the pictured subject. Authorization is by album,
 // not a relationship check. Private photos never enter public/group flows.
 const eligible=[...own,...pool,...world].filter((p,i,arr)=>arr.findIndex(x=>x.id===p.id)===i)
  .filter(p=>p.owner=== 'world'||photoFolder(p)==='public'||
   (own.includes(p)&&(access==='private'||access==='chat'||access==='group'&&photoFolder(p)!=='private')));
 return eligible.slice(0,50);
}
function albumIdentityPrompt(actorId,ctx=context()){
 const photos=characterPhotos(ctx).filter(p=>p.owner===actorId).slice(0,20);
 if(!photos.length)return '';
 return '[角色本人的照片文字资料，仅来源于用户填写，不意味着模型看过照片]\n'+
  photos.map(p=>((p.title||'照片')+'：'+(p.description||'暂无描述')).slice(0,280)).join('；');
}
function albumCatalogPrompt(actorId,access='chat'){
 const photos=photosForActor(actorId,access).slice(0,24);
 if(!photos.length)return '';
 return '【授权相册：只能根据正在表述的内容关联照片，绝不随机配图；公开相册/世界相册照片可以被任何角色在相关内容中引用，日常相册只有所属角色自己可用；私密照片仅所属角色与玩家私聊可用】'+photos.map(p=>
  p.id+'：'+(p.title||'照片')+'；'+(p.description||'尚无描述')+'；所属 '+(p.ownerName||'世界')).join('；')+
  '。只有内容确实涉及图片主体或场景时，才可输出 [[photo:照片ID]]；无相关照片就发文字；不得用别人的照片假冒自己的自拍。';
}
function photoByOwnerId(id,actorId,access='chat'){
 return photosForActor(actorId,access).find(p=>p.id===id)||null;
}
function isPhoneFriend(id){
 const ctx=context();return validContactId(readRootData(ctx),id)&&friendshipState(readData(ctx,id))==='friends';
}
async function albumSendToChat(photo){
 if(!isPhoneFriend(activeContactId))throw Error('当前联系人尚不是好友，不能发送照片');
 await sendUserMessage('[图片]'+(photo.description?' '+photo.description:''),'',null,{images:[photo.image]});
 setScreen('chat');
}
async function albumPostMoment(photo){
 const caption=window.prompt('朋友圈配文（可留空）','');
 if(caption===null)return;
 momentImageDraft=photo.image;nodes.momentsText.value=caption;
 await postMoment();setScreen('discover');
}
async function albumPostWeibo(photo){
 const caption=window.prompt('群星动态配文',photo.title||'分享照片');
 if(caption===null)return;
 const controller=await loadWeiboController();
 if(!controller)throw Error('群星尚未加载');
 await controller.publishAlbumPhoto(photo,caption);setScreen('weibo');
}
async function identifyAlbumPhotos(images,names,isSticker=false,ctx=context()){
 if(!images.length||images.length>10)throw Error('每次识图应选择1～10张图片');
 const payload=[{type:'text',text:'请识别以下 '+images.length+' 张图片。按下标顺序为每张生成具体名称、实际可见内容描述'+(isSticker?'和表情包情绪用途':'')+'，不得编造看不见的角色身份、剧情、拍摄原因；不得自行决定图片权限。只返回紧凑JSON：{"photos":[{"title":"名称","description":"可见内容描述","usage":"表情包用途（如适用）"}]}。图片依次为：'+names.map((n,i)=>(i+1)+'.'+n).join('；')}];
 for(const image of images)payload.push({type:'image_url',image_url:{url:image,detail:'auto'}});
 const raw=await phoneGenerate(ctx,{task:'chat',maxTokens:Math.min(5000,600+images.length*250),
  systemPrompt:'你是图片资料整理助手，必须实际阅读提供的视觉输入。按图片顺序返回合法JSON，不要输出Markdown或分析。',
  prompt:[{role:'user',content:payload}]},readData(ctx));
 const output=stripModelReasoning(String(raw||'')),start=output.indexOf('{'),end=output.lastIndexOf('}');
 if(start<0||end<=start)throw Error('模型没有返回有效识图 JSON');
 const parsed=JSON.parse(output.slice(start,end+1));
 return Array.isArray(parsed.photos)?parsed.photos.slice(0,images.length):[];
}
async function loadAlbumController(){
 if(albumController)return albumController;
 if(albumLoadPromise)return albumLoadPromise;
 albumLoadPromise=import('./album.js?v=0.39.4').then(mod=>{
  albumController=mod.createAlbumModule({context,getNodes:()=>nodes,
   sharedPhotos:()=>characterPhotos(),saveSharedPhotos:saveCharacterPhotos,
   safetyWarningDisabled:()=>context()?.extensionSettings?.[SETTINGS_KEY]?.albumSafetyWarningDisabled===true,
   saveSafetyWarningDisabled:async disabled=>{
    const ctx=context();if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')throw Error('酒馆设置无法保存相册偏好');
    (ctx.extensionSettings[SETTINGS_KEY]||={}).albumSafetyWarningDisabled=Boolean(disabled);
    ctx.saveSettingsDebounced();
   },
   worldPhotos,saveWorldPhotos,worldAlbumFolderName,legacyStickers:legacyAlbumStickers,
   deleteLegacyStickersFrom:deleteLegacyStickersFrom,deleteLegacySticker,worldFolders:worldAlbumFolders,saveWorldFolders:saveWorldAlbumFolders,
   coverFor:albumCoverFor,saveCover:saveAlbumCover,
   identifyPhotos:identifyAlbumPhotos,albumScope:()=>qunxingAccountCardKey(context()),
   galleryPeople,notifyInteraction,albumSendToChat,albumPostMoment,albumPostWeibo,
   resolveAlbumText:text=>resolvePhonePlaceholders(text,context(),contactCharacter(context()))});
  return albumController;
 }).catch(e=>{recordError('加载相册',e);albumLoadPromise=null;if(nodes?.albumContent)nodes.albumContent.textContent='相册加载失败：'+e.message;return null;});
 return albumLoadPromise;
}
async function loadGroupsController(){
 if(groupsController)return groupsController;
 if(groupsLoadPromise)return groupsLoadPromise;
 groupsLoadPromise=import('./groups.js?v=0.39.4').then(mod=>{
  groupsController=mod.createGroupsModule({context,getNodes:()=>nodes,readRootData,writeData,galleryPeople,
   isPhoneFriend,contactCharacter,phoneGenerate,stripModelReasoning,notifyInteraction,openSharedPost,encodeAvatarPhoto,
   stickerLibrary:()=>stickerLibrary(context()),stickerPrompt,chooseStickerCandidates,parseMessageStickers,renderLegacyPhoneSticker,
   messageQuoteText,visiblePhoneMessageText,canRecallMessage,recallPhoneMessage,renderVoiceMessage,
   composerIconMarkup,updateComposerAction,
   splitVirtualPhotos,renderChatMedia,attachMessageHold,saveChatFavorite,openChatLibrary,phoneAccountScope,phoneMemoryText,
   refreshChatList:()=>{if(mounted&&nodes&&selectedCharacter(context()))renderChatLists(context(),contactCharacter(context()),readData(context()));},
   userPhoneName:()=>phoneUserDisplayName(context()),
   memberRelationship:id=>phoneRelationshipPrompt(context(),id),
   memberAvatar:id=>{const ctx=context();return id==='user'?avatarSources(ctx,readRootData(ctx)).user:avatarSources(ctx,readData(ctx,id)).character;},
   setGroupTitle:title=>{if(activeScreen==='groups'&&nodes?.title)nodes.title.textContent=title;},
   setGroupOptionsVisible:visible=>{if(nodes?.groupOptions)nodes.groupOptions.hidden=!visible;},
   galleryPhotosForMember:id=>photosForActor(id,'group')});
  return groupsController;
 }).catch(e=>{recordError('加载群聊',e);groupsLoadPromise=null;if(nodes?.groupsContent)nodes.groupsContent.textContent='群聊加载失败：'+e.message;return null;});
 return groupsLoadPromise;
}

/* 群星分享采用内容快照，旧帖子刷新后聊天卡片也不会消失。 */
function makeShareSnapshot(post){
 return {id:String(post?.id||'').slice(0,85),author:String(post?.author||'群星用户').slice(0,50),
  handle:String(post?.handle||'').slice(0,50),text:String(post?.text||'').slice(0,1800),
  image:typeof post?.image==='string'&&/^data:image\/(?:jpeg|png|webp);base64,/.test(post.image)?post.image:''};
}
function openQunxingShare(post){
 pendingSharedPost=makeShareSnapshot(post);if(!pendingSharedPost.text)return;
 setScreen('sharePicker');
}
function renderQunxingSharePicker(){
 if(!nodes?.shareTargets)return;
 const list=nodes.shareTargets;list.replaceChildren();
 const post=pendingSharedPost;if(!post){list.textContent='没有可分享的群星动态';return;}
 const summary=document.createElement('p');summary.textContent=post.author+'：'+post.text.slice(0,180);list.append(summary);
 const ctx=context();
 const add=(type,id,label)=>{const b=document.createElement('button');b.type='button';b.className='lp-list-action';
  b.dataset.shareType=type;b.dataset.shareTarget=id;b.textContent=label;list.append(b);};
 for(const id of [PRIMARY_CONTACT_ID,...readRootData(ctx).contacts.map(c=>c.id)])
  if(isPhoneFriend(id))add('contact',id,'发给 '+contactDisplayName(ctx,id));
 for(const group of readRootData(ctx).groupChats||[])add('group',group.id,'发到群聊 '+group.name);
 if(!list.querySelector('button'))list.append(document.createTextNode('请先添加好友或创建群聊'));
}
async function completeQunxingShare(type,id){
 const post=pendingSharedPost;if(!post)return;
 const ctx=context(),meta=ctx?.chatMetadata;
 try{
  if(type==='contact'){
   if(!isPhoneFriend(id))throw Error('目标联系人不是好友');
   const data=structuredClone(readData(ctx,id));
   appendPhoneMessage(data,'user','[群星分享] '+post.author+'：'+post.text.slice(0,900),{sharePost:post});
   await writeData(ctx,data);
   if(ctx.chatMetadata!==meta)return;
   pendingSharedPost=null;activeContactId=id;render();setScreen('chat');
  }else if(type==='group'){
   const controller=await loadGroupsController();if(!controller)throw Error('群聊功能未加载');
   await controller.shareToGroup(id,post);
   if(ctx.chatMetadata!==meta)return;
   pendingSharedPost=null;setScreen('groups',{preserveGroup:true,groupReturn:'chatList'});
  }
 }catch(e){setStatus('分享失败：'+String(e.message||e),'error');}
}
function openSharedPost(post,origin=activeScreen){
 sharedPostPreview=makeShareSnapshot(post);sharedPostOrigin=origin;
 setScreen('shareViewer');
}
function renderSharedPostViewer(){
 const node=nodes?.sharePreview;if(!node)return;node.replaceChildren();
 const post=sharedPostPreview;if(!post)return;
 const author=document.createElement('strong');author.textContent=post.author;
 const body=document.createElement('p');body.textContent=post.text;node.append(author,body);
 if(post.image){const img=document.createElement('img');img.src=post.image;img.alt='群星动态配图';node.append(img);}
}

function apiSessionId(ctx) {
    return String(ctx?.characterId ?? 'none') + '::' + String(ctx?.chatId ?? ctx?.getCurrentChatId?.() ?? 'default');
}
const PHONE_API_TARGETS=[
 ['default','全部应用 · 默认连接'],['chat','咕叽聊（含群聊）'],['weibo','群星'],
 ['takeout','外卖 · 商户生成'],['autonomy','角色自主活动'],['memory','往昔 · 记忆总结']
];
const API_TARGET_IDS=new Set(PHONE_API_TARGETS.map(x=>x[0]));
function apiKeySlot(ctx,task='default'){
 return apiSessionId(ctx)+(task==='default'?'':'::'+task);
}
function readApiOptions(data,task='default'){
 const rawDefault=data?.config?.api||{},rawRoutes=data?.config?.apiRoutes||{};
 const selected=task==='default'?rawDefault:rawRoutes[task];
 const fallback=task!=='default'&&(!selected||selected.mode==='follow');
 const raw=fallback?rawDefault:selected||{};
 const mode=['inherit','custom','profile'].includes(raw.mode)?raw.mode:'inherit';
 return {mode,task:task||'default',override:!fallback&&task!=='default',
  routeMode:task==='default'?mode:fallback?'follow':mode,
  url:typeof raw.url==='string'?raw.url:'',
  model:typeof raw.model==='string'?raw.model:'',
  profileId:typeof raw.profileId==='string'?raw.profileId:'',
  maxTokens:Number.isFinite(+raw.maxTokens)?Math.max(32,Math.min(4096,+raw.maxTokens)):320};
}
function availableConnectionProfiles(ctx=context()){
 const service=ctx?.ConnectionManagerRequestService;
 if(typeof service?.getSupportedProfiles!=='function')return {profiles:[],error:'当前酒馆未开放连接配置请求接口'};
 try{
  const list=service.getSupportedProfiles();
  const profiles=(Array.isArray(list)?list:[]).filter(p=>p&&typeof p.id==='string')
   .map(p=>({id:p.id,name:String(p.name||p.id),model:String(p.model||''),mode:String(p.mode||'')}));
  return {profiles,error:profiles.length?'':'当前没有可直接请求的已保存连接档案'};
 }catch(e){return {profiles:[],error:'无法读取连接档案：'+String(e.message||e)};}
}

let tavernHeadersPromise=null;
async function getTavernRequestHeaders(omitContentType=false){
 const c=context();
 if(typeof c?.getRequestHeaders==='function')return c.getRequestHeaders(omitContentType?{omitContentType:true}:{});
 // The official frontend helper is available as a public ST module even if
 // getContext() does not expose it on a particular SillyTavern build.
 if(!tavernHeadersPromise)tavernHeadersPromise=import('/script.js').then(m=>m.getRequestHeaders);
 try{
  const fn=await tavernHeadersPromise;
  if(typeof fn==='function')return fn(omitContentType?{omitContentType:true}:{});
 }catch{tavernHeadersPromise=null;}
 throw Error('酒馆请求安全令牌接口不可用');
}
let savedSiteSecrets=null,savedSiteSecretsPromise=null;
async function loadSavedSiteSecretMetadata(){
 if(savedSiteSecrets)return savedSiteSecrets;
 if(savedSiteSecretsPromise)return savedSiteSecretsPromise;
 savedSiteSecretsPromise=(async()=>{
  try{
   const response=await fetch('/api/secrets/read',{
    method:'POST',headers:await getTavernRequestHeaders(true),cache:'no-store'
   });
   if(!response.ok)throw Error('酒馆密钥目录暂不可读');
   const data=await response.json();
   savedSiteSecrets=data&&typeof data==='object'?data:{};
   return savedSiteSecrets;
  }catch{return {};}finally{savedSiteSecretsPromise=null;}
 })();
 return savedSiteSecretsPromise;
}
function savedApiSites(ctx=context(),secrets=savedSiteSecrets||{}){
 const service=ctx?.ConnectionManagerRequestService;
 const groups=new Map(),profiles=availableConnectionProfiles(ctx).profiles;
 const customSecrets=Array.isArray(secrets.api_key_custom)?secrets.api_key_custom:[];
 for(const item of profiles){
  let profile;try{profile=service?.getProfile?.(item.id);}catch{}
  if(!profile)continue;
  const url=String(profile['api-url']||'').trim();
  if(!/^https?:\/\//i.test(url))continue;
  const keyId=String(profile['secret-id']||''),source=String(profile.api||'custom');
  const key=JSON.stringify([source,url,keyId]),existing=groups.get(key);
  if(existing){
   existing.profileIds.push(item.id);
   if(profile.model&&!existing.models.includes(profile.model))existing.models.push(profile.model);
   continue;
  }
  let hostname=url;try{hostname=new URL(url).hostname;}catch{}
  const secret=customSecrets.find(x=>x.id===keyId);
  const title=String(secret?.label||'').trim();
  groups.set(key,{id:'site:'+encodeURIComponent(key),label:title&&title!==hostname?title+' · '+hostname:hostname,
   url,secretId:keyId,source,profileId:item.id,profileIds:[item.id],
   models:profile.model?[profile.model]:[],defaultModel:String(profile.model||''),kind:'profile'});
 }
 // Include the native SillyTavern current custom API site even if no model-specific profile exists.
 const current=ctx?.chatCompletionSettings||{},url=String(current.custom_url||'').trim();
 const active=customSecrets.find(x=>x?.active);
 if(current.chat_completion_source==='custom'&&/^https?:\/\//i.test(url)&&active?.id){
  const key=JSON.stringify(['custom',url,String(active.id)]);
  if(!groups.has(key)){
   let hostname=url;try{hostname=new URL(url).hostname;}catch{}
   groups.set(key,{id:'site:'+encodeURIComponent(key),label:(active.label?active.label+' · ':'')+hostname,
    url,secretId:String(active.id),source:'custom',profileId:'',profileIds:[],
    models:current.custom_model?[String(current.custom_model)]:[],
    defaultModel:String(current.custom_model||''),kind:'active'});
  }
 }
 return [...groups.values()];
}
function resolveSavedSite(value,ctx=context(),secrets=savedSiteSecrets||{}){
 return savedApiSites(ctx,secrets).find(s=>s.id===value||s.profileIds.includes(value))||null;
}
function chooseApiTask(task){
 return API_TARGET_IDS.has(task)?task:'default';
}
function normalizeApiUrl(value) {
    let url;
    try { url = new URL(String(value || '').trim()); } catch { throw new Error('API 地址无效'); }
    if (!['https:','http:'].includes(url.protocol)) throw new Error('API 地址须以 HTTPS 开头');
    if (url.protocol === 'http:' && !['localhost','127.0.0.1','[::1]'].includes(url.hostname)) throw new Error('远程 API 请使用 HTTPS');
    if (url.search || url.hash) throw new Error('请填写不含查询参数的 API 地址');
    url.pathname = url.pathname.replace(/\/+$/,'').replace(/\/chat\/completions$/,'') || '/';
    return url.toString().replace(/\/$/,'');
}
// SillyTavern generateRaw() runs substituteParams() on each message content.
// Passing an image block array to that path coerces it into "[object Object]"
// and silently prevents vision. ChatCompletionService preserves content parts.
function buildPhoneRequestMessages(options) {
    const prompts=Array.isArray(options?.prompt)?options.prompt:[{role:'user',content:String(options?.prompt||'')}];
    return [{role:'system',content:String(options?.systemPrompt||'')},
        ...prompts.map(m=>({
            role:['assistant','system'].includes(m.role)?m.role:'user',
            content:Array.isArray(m.content)?m.content:String(m.content||'')
        }))];
}
function phoneRequestImageCount(messages) {
    return messages.reduce((count,msg)=>count+(Array.isArray(msg.content)?
        msg.content.filter(block=>block?.type==='image_url'&&/^data:image\/(?:png|jpeg|webp);base64,/.test(block?.image_url?.url||'')).length:0),0);
}
function currentPhoneModel(ctx) {
    const settings=ctx?.chatCompletionSettings||{};
    let detected='';
    try{detected=ctx?.getChatCompletionModel?.(settings)||'';}catch{/* fall through */}
    return detected||settings.vertexai_model||settings.google_model||settings.custom_model||
        settings.openrouter_model||settings.openai_model||settings.model||'';
}
async function phoneGenerate(ctx,options={},data){
 const task=chooseApiTask(options.task||'chat'),cfg=readApiOptions(data,task);
 const messages=buildPhoneRequestMessages(options);
 const imageCount=phoneRequestImageCount(messages);
 const budget=Number.isFinite(+options.maxTokens)&&+options.maxTokens>0
  ?Math.min(10000,Math.max(cfg.maxTokens,Math.floor(+options.maxTokens)))
  :cfg.maxTokens;
 if(cfg.mode==='profile'){
  await loadSavedSiteSecretMetadata();
  const site=resolveSavedSite(cfg.profileId,ctx);
  if(!site){
   // Previously saved provider profiles without a custom URL are still usable.
   // They are deliberately NOT offered as separate URL/Key "sites" to new users.
   const legacy=availableConnectionProfiles(ctx).profiles.find(p=>p.id===cfg.profileId);
   if(legacy){
    const service=ctx?.ConnectionManagerRequestService;
    const result=await service.sendRequest(legacy.id,messages,budget,
     {stream:false,extractData:true,includePreset:false,includeInstruct:false},
     cfg.model?.trim()?{model:cfg.model.trim()}:{});
    return typeof result==='string'?result:result?.content||'';
   }
   throw new Error('所选酒馆站点 URL/Key 已失效，请重新选择');
  }
  const model=cfg.model?.trim()||site.defaultModel;
  if(!model)throw new Error('请选择站点模型或手动填写模型 ID');
  if(site.kind==='active'){
   const service=ctx?.ChatCompletionService;
   if(typeof service?.sendRequest!=='function')throw new Error('酒馆未开放独立请求接口');
   const result=await service.sendRequest({chat_completion_source:'custom',custom_url:normalizeApiUrl(site.url),
    secret_id:site.secretId,model,messages,stream:false,max_tokens:budget});
   return typeof result==='string'?result:result?.content||'';
  }
  const service=ctx?.ConnectionManagerRequestService;
  if(typeof service?.sendRequest!=='function')throw new Error('酒馆未开放连接配置请求接口');
  const response=await service.sendRequest(site.profileId,messages,budget,
   {stream:false,extractData:true,includePreset:false,includeInstruct:false},{model});
  return typeof response==='string'?response:response?.content||'';
 }
 if(cfg.mode==='inherit'){
  if(imageCount){
   if(ctx?.mainApi!=='openai')throw new Error('酒馆当前不是支持图片的 Chat Completion 通道');
   const service=ctx?.ChatCompletionService;
   if(typeof service?.presetToGeneratePayload!=='function'||typeof service?.sendRequest!=='function')
    throw new Error('酒馆未开放照片请求接口');
   const model=currentPhoneModel(ctx);
   if(!model)throw new Error('酒馆当前模型名称不可用');
   const payload=await service.presetToGeneratePayload({}, {}, {messages,model,stream:false});
   if(phoneRequestImageCount(payload?.messages||[])!==imageCount)throw new Error('酒馆构建请求时丢失了图片');
   payload.stream=false;const response=await service.sendRequest(payload);
   return typeof response==='string'?response:response?.content||'';
  }
  if(typeof ctx?.generateRaw!=='function')throw new Error('酒馆当前生成接口不可用');
  // Inheriting the active connection can be serialized by SillyTavern; profile and
  // custom modes use independently dispatched requests and do not switch it.
  return ctx.generateRaw(options);
 }
 const service=ctx?.ChatCompletionService;
 if(typeof service?.sendRequest!=='function')throw new Error('酒馆独立 API 接口不可用');
 const key=transientApiKeys.get(apiKeySlot(ctx,cfg.override?task:'default'))||
  (task==='chat'&&!cfg.override?transientApiKeys.get(apiSessionId(ctx)):'');
 if(!key)throw new Error('此 API 的密钥未在本次会话中设置，请先打开 API 配置');
 const slot=apiKeySlot(ctx,cfg.override?task:'default');
 if(transientApiKeyUrls.has(slot)&&transientApiKeyUrls.get(slot)!==cfg.url)
  throw new Error('该 API 地址已变更，请重新输入对应密钥');
 const url=normalizeApiUrl(cfg.url);
 if(!cfg.model.trim())throw new Error('独立 API 尚未设置模型');
 const response=await service.sendRequest({
  chat_completion_source:'custom',custom_url:url,
  custom_include_headers:JSON.stringify({Authorization:'Bearer '+key}),
  model:cfg.model.trim(),messages,stream:false,max_tokens:budget,temperature:0.85
 });
 return typeof response==='string'?response:response?.content||'';
}
function currentApiTarget(){
 return chooseApiTask(nodes?.apiTask?.value||'default');
}
function showApiFields(){
 const task=currentApiTarget(),mode=nodes.apiMode.value;
 nodes.customApiFields.hidden=mode!=='custom';
 nodes.apiProfileFields.hidden=mode!=='profile';
 nodes.apiKeyState.textContent=mode==='custom'
  ?(transientApiKeys.has(apiKeySlot(context(),task))||
    (task==='default'&&transientApiKeys.has(apiSessionId(context())))?'密钥已在本次页面中设置':'密钥未设置（只保留在本次页面内）')
  :'独立连接不会更改酒馆当前使用的正文模型';
}
function renderSavedApiProfiles(selected=''){
 const n=nodes;if(!n?.apiProfile)return;
 const sites=savedApiSites(context());
 n.apiProfile.replaceChildren();
 const blank=document.createElement('option');blank.value='';
 blank.textContent='请选择酒馆已保存的 API 站点';n.apiProfile.append(blank);
 for(const site of sites){
  const opt=document.createElement('option');opt.value=site.id;opt.textContent=site.label;n.apiProfile.append(opt);
 }
 const resolved=resolveSavedSite(selected);
 const legacy=!resolved&&selected?availableConnectionProfiles(context()).profiles.find(p=>p.id===selected):null;
 if(legacy){
  const opt=document.createElement('option');opt.value=legacy.id;
  opt.textContent='旧配置（无独立站点 URL，继续可用）';n.apiProfile.append(opt);
 }
 n.apiProfile.value=resolved?.id||(legacy?legacy.id:'');
 n.apiProfileHint.textContent=sites.length
  ?'按 URL 与密钥分组：同一站点的不同模型不再作为多个站点显示。密钥由酒馆服务器保管。'
  :'没有发现带 URL 的已存站点。请在酒馆配置站点 URL，或选用当前自定义 API。';
}
async function loadSavedSiteModels(selectedModel=''){
 const n=nodes;if(!n?.apiProfileModel)return;
 const original=n.apiProfile?.value||'';
 await loadSavedSiteSecretMetadata();
 // Apply labels from SillyTavern's secret metadata, including its active custom API.
 renderSavedApiProfiles(original||readApiOptions(readRootData(context()),currentApiTarget()).profileId);
 const site=resolveSavedSite(n.apiProfile?.value||original);
 const select=n.apiProfileModel,manual=n.apiProfileModelManual;
 select.replaceChildren();
 const put=(model,label=model)=>{
  if(!model||[...select.options].some(o=>o.value===model))return;
  const opt=document.createElement('option');opt.value=model;opt.textContent=label;select.append(opt);
 };
 if(!site){
  const old=availableConnectionProfiles(context()).profiles.find(p=>p.id===(n.apiProfile?.value||original));
  if(old){
   put(old.model);
   select.disabled=false;select.value=selectedModel||old.model;
   n.apiProfileHint.textContent='这是旧版仅按模型保存的档案，仍可使用；新的站点列表只展示有 URL 的配置。';
   return;
  }
  put('','请先选择酒馆已保存的站点');select.disabled=true;return;
 }
 select.disabled=false;
 for(const model of site.models)put(model);
 if(selectedModel)put(selectedModel);
 select.value=selectedModel||site.defaultModel||select.options[0]?.value||'';
 if(manual)manual.value='';
 n.apiProfileHint.textContent='正在通过酒馆拉取 '+site.label+' 可用模型…';
 const service=context()?.ConnectionManagerRequestService;
 let source={selected:'openai',source:'custom'};
 if(site.profileId){
  try{source=service?.validateProfile?.(service.getProfile(site.profileId))||source;}catch{}
 }
 if(source?.selected!=='openai'||!source?.source){
  n.apiProfileHint.textContent='站点不支持模型查询，可使用已保存模型或手动填写模型 ID。';return;
 }
 const requested=site.id;
 try{
  const body={chat_completion_source:source.source,secret_id:site.secretId};
  if(source.source==='custom')body.custom_url=site.url;
  else if(site.url){
   if(source.source==='siliconflow')body.siliconflow_endpoint=site.url;
   if(source.source==='zai')body.zai_endpoint=site.url;
   if(source.source==='minimax')body.minimax_endpoint=site.url;
  }
  const response=await fetch('/api/backends/chat-completions/status',{
   method:'POST',headers:await getTavernRequestHeaders(),body:JSON.stringify(body),cache:'no-store'
  });
  if(!response.ok)throw Error('模型列表接口返回 '+response.status);
  const json=await response.json();
  if(n.apiProfile?.value!==requested)return;
  const remote=Array.isArray(json?.data)?json.data.map(v=>typeof v==='string'?v:v?.id)
   .filter(v=>typeof v==='string'&&v):[];
  for(const model of remote.slice(0,500))put(model);
  select.value=selectedModel||site.defaultModel||select.options[0]?.value||'';
  n.apiProfileHint.textContent=remote.length?'此站点返回 '+remote.length+' 个模型；可独立选择。':
   '此站点未返回模型列表；可使用已保存模型或手动填写 ID。';
 }catch(error){
  if(n.apiProfile?.value!==requested)return;
  n.apiProfileHint.textContent='站点模型列表不可用：'+String(error.message||error)+'；可以手动输入模型 ID。';
 }
}
async function savePhoneApi(){
 const c=context(),n=nodes;
 if(!c?.chatMetadata||!n)return false;
 const task=currentApiTarget(),mode=n.apiMode.value;
 if(!['follow','inherit','custom','profile'].includes(mode)||
   (task==='default'&&mode==='follow'))return setStatus('连接方式无效','error');
 const entry={mode,url:n.apiUrl.value.trim(),
  model:mode==='profile'?(n.apiProfileModelManual?.value.trim()||n.apiProfileModel?.value||''):n.apiModel.value.trim(),
  profileId:n.apiProfile.value,maxTokens:320};
 if(mode==='custom'){
  try{normalizeApiUrl(entry.url);}catch(e){setStatus(e.message,'error');return false;}
  if(!entry.model)return setStatus('请填写独立 API 模型名称','error');
  const keySlot=apiKeySlot(c,task),previous=readApiOptions(readRootData(c),task);
  if(previous.url!==entry.url&&!n.apiKey.value.trim())
   return setStatus('API 地址已变更，请输入新地址对应的密钥','error');
  if(!n.apiKey.value.trim()&&!transientApiKeys.has(keySlot)&&
    !(task==='default'&&transientApiKeys.has(apiSessionId(c))))
    return setStatus('请先填写此连接的 API 密钥','error');
 }
 if(mode==='profile'){
  await loadSavedSiteSecretMetadata();
  if(!resolveSavedSite(entry.profileId,c)&&!availableConnectionProfiles(c).profiles.some(p=>p.id===entry.profileId))
   return setStatus('所选站点的 URL/Key 不可用，请重新选择','error');
 }
 const data=structuredClone(readRootData(c));data.config||={};
 if(task==='default')data.config.api=entry;
 else{
  data.config.apiRoutes={...(data.config.apiRoutes||{})};
  if(mode==='follow')delete data.config.apiRoutes[task];
  else data.config.apiRoutes[task]=entry;
 }
 try{
  await writeData(c,{...data,__contactId:PRIMARY_CONTACT_ID});
  if(n.apiKey.value.trim()){
   transientApiKeys.set(apiKeySlot(c,task),n.apiKey.value.trim());
   transientApiKeyUrls.set(apiKeySlot(c,task),entry.url);
  }
  n.apiKey.value='';loadPhoneApiUI();
  setStatus('API 配置已保存：'+PHONE_API_TARGETS.find(x=>x[0]===task)?.[1]);
  return true;
 }catch(e){setStatus(recordError('保存 API 配置',e),'error');return false;}
}
function loadPhoneApiUI(){
 const n=nodes;if(!n?.apiMode)return;
 const task=currentApiTarget(),d=readRootData(context()),cfg=readApiOptions(d,task);
 n.apiMode.querySelector('option[value="follow"]').hidden=task==='default';
 n.apiMode.value=cfg.routeMode;
 n.apiUrl.value=cfg.url;n.apiModel.value=cfg.model;n.apiKey.value='';
 renderSavedApiProfiles(cfg.profileId);showApiFields();updateApiInfo();
 if(cfg.mode==='profile')void loadSavedSiteModels(cfg.model);
}
async function testPhoneApi(){
 if(!await savePhoneApi())return;
 setStatus('正在测试这条 API 连接…');
 try{
  const task=currentApiTarget(),d=readRootData(context());
  const response=await phoneGenerate(context(),{task,maxTokens:48,responseLength:48,
   systemPrompt:'只回复 OK 两个字母。',prompt:[{role:'user',content:'回复 OK'}]},d);
  if(!String(response||'').trim())throw new Error('连接未返回内容');
  setStatus('连接测试通过（不代表所有模型均支持图片或长文本）');
 }catch(e){setStatus(recordError('连接测试',e),'error');}
}
function loadPhoneMessageStyle() {
    if (!nodes?.messageStyle) return;
    nodes.messageStyle.value = readData(context())?.config?.messageStyle === 'unrestricted' ? 'unrestricted' : 'natural';
}
async function savePhoneMessageStyle() {
    const ctx = context();
    if (!selectedCharacter(ctx)) return;
    const data = structuredClone(readData(ctx));
    data.config ||= {};
    data.config.messageStyle = nodes.messageStyle.value === 'unrestricted' ? 'unrestricted' : 'natural';
    try { await writeData(ctx,data); setStatus('聊天风格已保存'); }
    catch (e) { setStatus(recordError('保存聊天风格',e),'error'); }
}
function updateApiInfo() {
    if (!nodes?.apiInfo) return;
    const ctx = context();
    const settings = ctx?.chatCompletionSettings || {};
    let detected = '';
    try { detected = ctx?.getChatCompletionModel?.(settings) || ''; } catch { /* Keep settings visible if model lookup fails */ }
    const model = detected || settings.custom_model || settings.openai_model || settings.model || '未识别';
    nodes.apiInfo.textContent = '连接：' + (ctx?.mainApi || '未连接') + ' · 模型：' + (typeof model === 'string' ? model : '当前所选模型');
}
function createCheckRow(entry, kind, checked) {
    const row = document.createElement('div');
    row.className = 'lp-picker-row';
    const label = document.createElement('label');
    label.className = 'lp-config-row';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.dataset.configKind = kind;
    input.dataset.configId = entry.id;
    input.checked = checked;
    const title = document.createElement('span');
    title.className = 'lp-picker-title';
    title.textContent = entry.name;
    label.append(input,title);
    row.append(label);
    if (entry.content) {
        const excerpt = document.createElement('div');
        excerpt.className = 'lp-picker-excerpt';
        excerpt.textContent = entry.content.slice(0,160);
        row.append(excerpt);
        if (entry.content.length > 160) {
            const detail = document.createElement('details');
            const summary = document.createElement('summary');
            summary.textContent = '展开条目全文';
            const full = document.createElement('div');
            full.className = 'lp-picker-full';
            full.textContent = entry.content;
            detail.append(summary,full);
            row.append(detail);
        }
    }
    row.dataset.searchText = (entry.name + ' ' + (entry.content || '')).toLocaleLowerCase();
    return row;
}
function filterPicker(kind) {
    const search = kind === 'preset' ? nodes.presetSearch : nodes.worldSearch;
    const container = kind === 'preset' ? nodes.presetEntries : nodes.worldEntries;
    if (!search || !container) return;
    const term = search.value.trim().toLocaleLowerCase();
    for (const row of container.querySelectorAll('.lp-picker-row')) {
        row.hidden = !!term && !row.dataset.searchText.includes(term);
    }
}
function availablePresetEntries(name, ctx) {
    if(!name)return [];
    const preset = ctx?.getPresetManager?.('openai')?.getCompletionPresetByName?.(name);
    const orders=Array.isArray(preset?.prompt_order)?preset.prompt_order:[];
    const group=orders.find(item=>String(item?.character_id)==='100001') || orders[0];
    const activeOrder=Array.isArray(group?.order)&&group.order.length
        ? new Map(group.order.map(item=>[String(item.identifier),item.enabled!==false])):null;
    return (preset?.prompts || []).filter(p=>typeof p.content==='string' && p.content.trim())
        .map(p=>{
            const id=String(p.identifier || p.name);
            return {id,name:p.name||p.identifier||'未命名条目',content:p.content,
                enabled:activeOrder?activeOrder.get(id)===true:p.enabled!==false};
        });
}
function presetEntryDefaults(ctx,name) {
    return availablePresetEntries(name,ctx).filter(entry=>entry.enabled).map(entry=>({preset:name,id:entry.id}));
}
function worldEntryDefaults(book,name) {
    return Object.entries(book?.entries||{}).filter(([,entry])=>entry&&typeof entry.content==='string'&&entry.content.trim()
        && entry.disable!==true && entry.enabled!==false)
        .map(([key,entry])=>({book:name,id:String(entry.uid??key)}));
}
function initializedChoice(config,kind,name) {
    const field=kind==='preset'?'presetInitialized':'worldInitialized';
    return Array.isArray(config?.[field]) && config[field].includes(name);
}
function ensureChoiceDefaults(config,kind,name,defaults) {
    const field=kind==='preset'?'presetEntries':'worldEntries';
    const property=kind==='preset'?'preset':'book';
    const initField=kind==='preset'?'presetInitialized':'worldInitialized';
    config[field]=Array.isArray(config[field])?config[field]:[];
    config[initField]=Array.isArray(config[initField])?config[initField]:[];
    if(!config[initField].includes(name)){
        if(!config[field].some(item=>item?.[property]===name))config[field].push(...defaults);
        config[initField].push(name);
    }
}
function selectedPresetForGeneration(ctx,config) {
    const source=configuredPhonePreset({config});
    if(!source)return [];
    const explicit=(Array.isArray(config?.presetEntries)?config.presetEntries:[])
        .filter(item=>item?.preset===source);
    if(initializedChoice(config,'preset',source)||explicit.length)return explicit;
    return presetEntryDefaults(ctx,source);
}
function configuredPhonePreset(data) {
    const source=data?.config?.presetSource;
    if(typeof source==='string')return source;
    const unique=[...new Set((data?.config?.presetEntries||[]).map(entry=>entry.preset).filter(Boolean))];
    return unique.length===1?unique[0]:'';
}
// These four choices belong to the role, not to a single mainline chat.
// Keep chat metadata as the old-format fallback; never migrate or clear messages.
function phoneSelectionKey(ctx) {
    const char=selectedCharacter(ctx);
    if(!char)return '';
    const avatar=String(char.avatar||char.data?.avatar||'').trim();
    return avatar ? 'avatar:'+avatar : 'character:'+String(ctx.characterId)+':'+getCharacterName(char);
}

/* Character-card-scoped public-account directory. Never contains story posts. */
function qunxingAccountCardKey(ctx=context()){
 const char=selectedCharacter(ctx);if(!char)return '';
 const name=getCharacterName(char);
 const avatar=String(char.avatar||char.data?.avatar||'').trim();
 // Default/blank avatars are shared by many unrelated cards: never use them
 // alone as an account-directory key.
 return avatar&&avatar!=='none'&&avatar!=='default'
  ?'avatar:'+avatar+':name:'+name
  :'character:'+String(ctx.characterId)+':name:'+name;
}
function phonePersonaId(ctx) {
    const settings=ctx?.powerUserSettings||{};
    let selected='';
    try {selected=document.querySelector('#user_avatar_block .selected[data-avatar-id]')?.getAttribute('data-avatar-id');}
    catch { /* Lightweight hosts may not expose the persona panel. */ }
    const names=Object.keys(settings.personas||{}).filter(id=>settings.personas[id]===ctx?.name1);
    return String(selected||settings.persona||ctx?.chatMetadata?.persona||(names.length===1?names[0]:'')||'name:'+String(ctx?.name1||'我'));
}

function phoneAccountScope(ctx=context()) {
    const character=selectedCharacter(ctx);
    const avatar=String(character?.avatar||character?.data?.avatar||'').trim();
    const card=avatar&&avatar!=='none'&&avatar!=='default'?'avatar:'+avatar:qunxingAccountCardKey(ctx);
    return card?JSON.stringify([card,phonePersonaId(ctx)]):'';
}

function npcAccountKey(contact,contacts=[]) {
    const name='npc:'+String(contact.name||'').normalize('NFKC').trim().toLowerCase();
    // Some old saves contain multiple manually added NPCs with the same name.
    return contacts.filter(person=>'npc:'+String(person.name||'').normalize('NFKC').trim().toLowerCase()===name).length>1
        ?name+':'+contact.id:name;
}

function savePhoneAccountStore(ctx,store) {
    if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')
        throw Error('当前酒馆未提供可用的扩展设置保存接口');
    const settings=ctx.extensionSettings[SETTINGS_KEY]||={};
    const previous=settings.phoneAccountProfiles;
    settings.phoneAccountProfiles=store;
    try {ctx.saveSettingsDebounced();}
    catch(error){
        if(previous===undefined)delete settings.phoneAccountProfiles;
        else settings.phoneAccountProfiles=previous;
        throw error;
    }
}

let lastAccountRead=null;
function readPhoneAccounts(ctx=context()) {
    const key=phoneAccountScope(ctx);
    if(!key)return {};
    const settings=ctx?.extensionSettings?.[SETTINGS_KEY]||{};
    const store=settings.phoneAccountProfiles||{};
    const saved=store.scopes?.[key]||{};
    const card=qunxingAccountCardKey(ctx);
    const raw=ctx?.chatMetadata?.[DATA_KEY];
    const storyKey=JSON.stringify([card,String(ctx.chatId??'')]);
    const revision=[ctx.chatMetadata,settings.phoneAccountProfiles,key,storyKey,raw?.avatars,raw?.primaryRemark,
        raw?.contacts,raw?.conversations,raw?.qunxing?.profile,raw?.qunxing?.accounts,
        settings.phoneUserNames,settings.phoneBios,settings.qunxingRoleAccounts];
    if(lastAccountRead&&revision.every((value,index)=>value===lastAccountRead.revision[index]))return lastAccountRead.accounts;
    const owners=store.legacyOwners||{};
    const storyAllowed=!owners[storyKey]||owners[storyKey]===key;
    const cardAllowed=!owners[card]||owners[card]===key;
    const story=storyAllowed?raw:undefined;
    const legacyAccounts=cardAllowed?settings.qunxingRoleAccounts?.[card]:undefined;
    const {profile,accounts:localAccounts}=story?.qunxing||{};
    const legacyProfile=Object.fromEntries(Object.entries(profile||{}).filter(([,value])=>Boolean(value)));
    const hasLegacyProfile=Object.keys(legacyProfile).length>0;
    const people=Object.fromEntries(Object.entries(saved.people||{}));
    const mergePerson=(id,fields)=>{
        const present=Object.fromEntries(Object.entries(fields).filter(([,value])=>typeof value==='string'&&value));
        if(Object.keys(present).length)people[id]={...present,...people[id]};
    };
    mergePerson('user',{avatar:story?.avatars?.user,name:settings.phoneUserNames?.[phonePersonaId(ctx)]||
        settings.phoneUserNames?.[String(ctx?.name1||'我')],bio:cardAllowed?settings.phoneBios?.[card]?.user:undefined});
    mergePerson('primary',{avatar:story?.avatars?.character,remark:story?.primaryRemark,
        bio:cardAllowed?settings.phoneBios?.[card]?.['person:'+getCharacterName(selectedCharacter(ctx))]:undefined});
    const contacts=Array.isArray(story?.contacts)?story.contacts.filter(c=>c?.id?.startsWith?.('npc:')):[];
    for(const contact of contacts){
        mergePerson(npcAccountKey(contact,contacts),{name:contact.name,description:contact.description,
            personality:contact.personality,remark:contact.remark,avatar:story.conversations?.[contact.id]?.avatars?.character,
            bio:cardAllowed?settings.phoneBios?.[card]?.['person:'+contact.name]:undefined});
    }
    const accounts=new Map((Array.isArray(saved.accounts)?saved.accounts:[]).map(account=>[account.id,account]));
    const source=Array.isArray(legacyAccounts)?legacyAccounts:Array.isArray(localAccounts)?localAccounts:[];
    const deleted=new Set(saved.deletedAccounts||[]);
    for(const account of source){
        if(account?.source==='manual'&&typeof account.id==='string'&&!deleted.has(account.id)&&!accounts.has(account.id))
            accounts.set(account.id,account);
    }
    const shared={
        ...saved,people,
        ...(hasLegacyProfile?{profile:{...legacyProfile,...saved.profile}}:{}),
        ...(saved.accounts||Array.isArray(legacyAccounts)||Array.isArray(localAccounts)&&source.some(a=>a?.source==='manual')?{accounts:[...accounts.values()]}:{})
    };
    const hasLegacyStory=Boolean(story&&(story.avatars?.user||story.avatars?.character||story.primaryRemark||
        contacts.length||hasLegacyProfile||localAccounts?.some?.(a=>a?.source==='manual')));
    const hasLegacyCard=Boolean(cardAllowed&&(Array.isArray(legacyAccounts)||settings.phoneBios?.[card]));
    const claimsStory=hasLegacyStory&&!owners[storyKey],claimsCard=hasLegacyCard&&!owners[card];
    const migrated=(hasLegacyStory||hasLegacyCard||Object.keys(people).length)&&JSON.stringify(shared)!==JSON.stringify(saved);
    if((migrated||claimsStory||claimsCard)&&typeof ctx?.saveSettingsDebounced==='function'){
        try {savePhoneAccountStore(ctx,{...store,scopes:{...store.scopes,[key]:shared},
            legacyOwners:{...owners,...(claimsStory?{[storyKey]:key}:{}),...(claimsCard?{[card]:key}:{})}});}
        catch(error){recordError('继承账号资料',error);return shared;}
    }
    revision[1]=ctx.extensionSettings?.[SETTINGS_KEY]?.phoneAccountProfiles;
    lastAccountRead={revision,accounts:shared};
    return shared;
}

function updatePhoneAccounts(ctx,update) {
    const key=phoneAccountScope(ctx);
    if(!key)throw Error('请先选择单人角色聊天');
    const previous=readPhoneAccounts(ctx);
    const store=ctx.extensionSettings?.[SETTINGS_KEY]?.phoneAccountProfiles||{};
    savePhoneAccountStore(ctx,{...store,scopes:{...store.scopes,[key]:update(previous)}});
}

function sharedQunxingAccounts(ctx=context()){
    return readPhoneAccounts(ctx).accounts??null;
}

async function commitSharedQunxingProfiles(ctx,changes,writeStory) {
    const key=phoneAccountScope(ctx);
    const previous=readPhoneAccounts(ctx);
    const updated={...previous,...changes};
    if(changes.accounts){
        const ids=new Set(changes.accounts.map(account=>account.id));
        const deleted=new Set(previous.deletedAccounts||[]);
        for(const account of previous.accounts||[])if(!ids.has(account.id))deleted.add(account.id);
        for(const id of ids)deleted.delete(id);
        updated.deletedAccounts=[...deleted];
    }
    updatePhoneAccounts(ctx,()=>updated);
    try {await writeStory();}
    catch(error){
        const store=ctx.extensionSettings[SETTINGS_KEY].phoneAccountProfiles;
        const current=store?.scopes?.[key];
        if(current){
            const restored={...current};
            const fields=[...Object.keys(changes),...(changes.accounts?['deletedAccounts']:[])];
            for(const field of fields){
                if(current[field]!==updated[field])continue;
                if(previous[field]===undefined)delete restored[field];
                else restored[field]=previous[field];
            }
            try {savePhoneAccountStore(ctx,{...store,scopes:{...store.scopes,[key]:restored}});}
            catch(rollback){recordError('恢复群星账号资料',rollback);}
        }
        throw error;
    }
}

function phoneContactAccountKey(ctx,id) {
    if(id===PRIMARY_CONTACT_ID||id==='user')return id;
    const contacts=ctx?.chatMetadata?.[DATA_KEY]?.contacts||[];
    const person=contacts.find?.(contact=>contact?.id===id);
    return person?npcAccountKey(person,contacts.filter(Boolean)):id;
}

function editPhoneAccount(ctx,id,fields) {
    const key=phoneContactAccountKey(ctx,id);
    updatePhoneAccounts(ctx,previous=>({...previous,
        people:{...previous.people,[key]:{...previous.people?.[key],...fields}}}));
}

/* A numeric count is used only when explicitly stated in the character data. */
function explicitAccountFollowers(text){
 const input=String(text||'').slice(0,22000);
 const expressions=[
  /(?:微博|群星|抖音|社交媒体|全平台|个人账号)[^\n。；]{0,16}?粉丝(?:数量|总量|数|量)?\s*(?:[:：为约达有超过]|达到|高达)?\s*([\d,.]+)\s*(亿|万|千|[kKmM])?/g,
  /(?:粉丝(?:数量|总量|数|量)|followers)\s*(?:[:：=为约达有超过]|达到|高达)?\s*([\d,.]+)\s*(亿|万|千|[kKmM])?/gi
 ];
 for(const re of expressions){
  for(const found of input.matchAll(re)){
   const raw=Number(found[1].replace(/,/g,'')),unit=found[2]||'';
   if(!Number.isFinite(raw)||raw<0)continue;
   const factor={'亿':100000000,'万':10000,'千':1000,k:1000,K:1000,m:1000000,M:1000000}[unit]||1;
   const count=Math.round(raw*factor);
   if(count>0&&count<=1000000000)return count;
  }
 }
 return null;
}

function savedPhoneSelections(ctx) {
    const key=phoneSelectionKey(ctx);
    const all=ctx?.extensionSettings?.[SETTINGS_KEY]?.phoneSelections;
    if(!key||!all||!Object.prototype.hasOwnProperty.call(all,key))return null;
    const profile=all[key];
    return profile&&typeof profile==='object'&&!Array.isArray(profile)?profile:null;
}
function selectionSnapshot(config) {
    const cfg=config&&typeof config==='object'?config:{};
    const entries=(items,key)=>Array.isArray(items)?items.filter(x=>x&&typeof x[key]==='string'&&typeof x.id==='string')
        .map(x=>({[key]:x[key],id:x.id})):[];
    const worldEntries=entries(cfg.worldEntries,'book');
    const strings=values=>Array.isArray(values)?[...new Set(values.filter(x=>typeof x==='string'&&x.trim()))]:[];
    return {
        selectionMode:cfg.selectionMode==='auto'?'auto':'manual',
        presetSource:typeof cfg.presetSource==='string'?cfg.presetSource:'',
        presetEntries:entries(cfg.presetEntries,'preset'),
        worldBooks:Array.isArray(cfg.worldBooks)?strings(cfg.worldBooks):
            [...new Set(worldEntries.map(x=>x.book))],
        worldEntries,
        presetInitialized:strings(cfg.presetInitialized),
        worldInitialized:strings(cfg.worldInitialized)
    };
}
function persistPhoneSelections(ctx,config) {
    const key=phoneSelectionKey(ctx);
    if(!key||!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')return false;
    const settings=ctx.extensionSettings[SETTINGS_KEY]||={};
    const all=settings.phoneSelections||={};
    const next=selectionSnapshot(config);
    if(JSON.stringify(all[key])===JSON.stringify(next))return true;
    const previous=all[key];
    all[key]=next;
    try{ctx.saveSettingsDebounced();}
    catch(error){if(previous===undefined)delete all[key];else all[key]=previous;throw error;}
    return true;
}
function inheritLegacyPhoneSelections(ctx) {
    if(savedPhoneSelections(ctx))return;
    const legacy=ctx?.chatMetadata?.[DATA_KEY]?.config;
    if(!legacy||!(legacy.presetSource||legacy.presetEntries?.length||legacy.worldBooks?.length||legacy.worldEntries?.length))return;
    try{persistPhoneSelections(ctx,{...legacy,selectionMode:'manual'});}
    catch(error){recordError('继承旧手机条目配置',error);}
}
function configScope(ctx) {
    return {characterId:ctx?.characterId,groupId:ctx?.groupId,
        chatId:ctx?.chatId??ctx?.getCurrentChatId?.()??null,metadata:ctx?.chatMetadata};
}
function sameConfigScope(scope,ctx) {
    if(!selectedCharacter(ctx)||ctx.characterId!==scope.characterId||ctx.groupId!==scope.groupId)return false;
    const chatId=ctx.chatId??ctx.getCurrentChatId?.()??null;
    return scope.chatId!=null&&chatId!=null ? String(chatId)===String(scope.chatId) :
        ctx.chatMetadata===scope.metadata;
}
async function populateConfigLists() {
    if (!nodes?.presetSource || !nodes?.worldBookList) return;
    const ctx = context();
    updateApiInfo();
    inheritLegacyPhoneSelections(ctx);
    const presets = ctx?.getPresetManager?.('openai')?.getAllPresets?.() || [];
    const worlds = ctx?.getWorldInfoNames?.() || [];
    const chosenPreset=configuredPhonePreset(readRootData(ctx));
    nodes.presetSource.replaceChildren();
    const empty=document.createElement('option');empty.value='';empty.textContent='请选择预设';nodes.presetSource.append(empty);
    for (const name of presets) {
        const option = document.createElement('option');
        option.value = name; option.textContent = name; nodes.presetSource.append(option);
    }
    nodes.presetSource.value=presets.includes(chosenPreset)?chosenPreset:'';
    if(nodes.saveSelections)nodes.saveSelections.title='将本角色当前选择写入聊天存档和酒馆扩展设置';
    if(nodes.presetInfo)nodes.presetInfo.textContent=readRootData(ctx).config?.selectionMode==='manual'
        ?'使用本角色保存的配置。'
        :resolvePhonePlaceholders('同步酒馆当前预设，以及 {{user}} 和 {{char}} 绑定的世界书。',ctx,selectedCharacter(ctx));
    renderWorldBookSelector(ctx,worlds);
    showPresetEntries();
}
function onPresetSourceChange() {
    const selected=nodes?.presetSource?.value||'';
    showPresetEntries();
    const scope=configScope(context());
    configWriteQueue=configWriteQueue.then(async()=>{
        const ctx=context();
        if(!sameConfigScope(scope,ctx))return;
        const data=structuredClone(readRootData(ctx));
        data.config||={};data.config.selectionMode='manual';data.config.presetSource=selected;
        if(selected)ensureChoiceDefaults(data.config,'preset',selected,presetEntryDefaults(ctx,selected));
        await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});
        const persisted=persistPhoneSelections(ctx,data.config);
        setStatus(persisted?(selected?`已保存手机预设：${selected}`:'已清除手机预设选择'):'已保存到当前存档；角色通用设置不可用');
    }).catch(error=>setStatus(recordError('保存手机预设',error),'error'));
}
function selectedWorldBookNames(data) {
    const config=data?.config || {};
    const names=Array.isArray(config.worldBooks) ? config.worldBooks :
        (Array.isArray(config.worldEntries) ? config.worldEntries.map(x=>x.book) : []);
    return [...new Set(names.filter(name=>typeof name==='string'&&name.trim()))];
}
function renderWorldBookSelector(ctx=context(),worlds=ctx?.getWorldInfoNames?.() || []) {
    if(!nodes?.worldBookList)return;
    const chosen=selectedWorldBookNames(readRootData(ctx));
    nodes.worldBookList.replaceChildren();
    if(!worlds.length)nodes.worldBookList.textContent='暂无可用世界书';
    for(const name of worlds){
        const label=document.createElement('label');label.className='lp-book-option';
        const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.dataset.worldBook=name;
        checkbox.checked=chosen.includes(name);
        const title=document.createElement('span');title.textContent=name;
        label.append(checkbox,title);nodes.worldBookList.append(label);
    }
    const count=chosen.filter(name=>worlds.includes(name)).length;
    nodes.openWorldPicker.textContent=`管理已选世界书的条目（${count} 本）`;
    nodes.openWorldPicker.disabled=count===0;
    if(nodes.worldSelectionSummary)nodes.worldSelectionSummary.textContent=count
        ? `已启用 ${count} 本：${chosen.join('、')}` : '请先返回设置，勾选需要使用的世界书。';
}
function onWorldBookChange(input) {
    const name=input?.dataset?.worldBook;
    if(!name)return;
    const enabled=input.checked;
    const scope=configScope(context());
    configWriteQueue=configWriteQueue.then(async()=>{
        const ctx=context();
        if(!sameConfigScope(scope,ctx))return;
        const data=structuredClone(readRootData(ctx));
        data.config||={};data.config.selectionMode='manual';
        const names=selectedWorldBookNames(data).filter(item=>item!==name);
        if(enabled){
            names.push(name);
            if(typeof ctx.loadWorldInfo==='function'){
                const book=await ctx.loadWorldInfo(name);
                if(!sameConfigScope(scope,context()))return;
                ensureChoiceDefaults(data.config,'world',name,worldEntryDefaults(book,name));
            }
        }
        data.config.worldBooks=names;
        await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});
        const persisted=persistPhoneSelections(ctx,data.config);
        renderWorldBookSelector(ctx);
        setStatus(`${name} 已${enabled?'启用':'暂停'}；条目勾选保留。`+(persisted?'':'（仅保存到当前存档）'));
    }).catch(error=>setStatus(recordError('保存世界书选择',error),'error'));
}
function showPresetEntries() {
    if (!nodes?.presetEntries) return;
    const ctx = context();
    const name = nodes.presetSource.value;
    const config=readData(ctx)?.config||{};
    const selected=selectedPresetForGeneration(ctx,{...config,presetSource:name});
    const entries = availablePresetEntries(name, ctx);
    nodes.presetEntries.replaceChildren();
    if (!entries.length) nodes.presetEntries.textContent = '没有可选的文本条目';
    nodes.presetPickerTitle.textContent = '预设：' + (name || '未选择');
    for (const entry of entries) nodes.presetEntries.append(createCheckRow(entry,'preset',selected.some(x=>x.preset===name && x.id===entry.id)));
    filterPicker('preset');
}
async function showWorldEntries() {
    if (!nodes?.worldEntries) return;
    const ctx = context();
    const request=++worldPickerRenderToken;
    const names=selectedWorldBookNames(readRootData(ctx));
    nodes.worldEntries.replaceChildren();
    nodes.worldPickerTitle.textContent=`管理 ${names.length} 本世界书的条目`;
    if(!names.length||!ctx?.loadWorldInfo){nodes.worldEntries.textContent='请先到设置中选择一本或多本世界书';return;}
    const config=readData(ctx)?.config||{};
    for(const name of names){
        try {
            const book=await ctx.loadWorldInfo(name);
            if(request!==worldPickerRenderToken||ctx.chatMetadata!==context()?.chatMetadata)return;
            const entries=Object.entries(book?.entries||{}).filter(([,value])=>typeof value?.content==='string'&&value.content.trim());
            const explicit=(Array.isArray(config.worldEntries)?config.worldEntries:[]).filter(item=>item?.book===name);
            const selected=initializedChoice(config,'world',name)||explicit.length?explicit:worldEntryDefaults(book,name);
            const group=document.createElement('section');group.className='lp-worldbook-group';
            const heading=document.createElement('h3');
            heading.textContent=`${name} · 已勾选 ${selected.filter(item=>item.book===name).length} 条`;
            group.append(heading);
            if(!entries.length){const empty=document.createElement('p');empty.textContent='这本书没有可用的文本条目';group.append(empty);}
            for(const [key,value] of entries){
                const id=String(value.uid??key);
                const row=createCheckRow({id,name:value.comment||value.key?.join('、')||id,content:value.content},'world',selected.some(x=>x.book===name&&x.id===id));
                row.querySelector('input').dataset.configBook=name;
                group.append(row);
            }
            nodes.worldEntries.append(group);
        } catch(error){
            if(request!==worldPickerRenderToken)return;
            const warning=document.createElement('p');warning.textContent=`${name} 读取失败：${redactDiagnostic(error?.message||error)}`;
            nodes.worldEntries.append(warning);
        }
    }
    filterPicker('world');
}
function onConfigChange(input) {
    const kind = input.dataset.configKind;
    const id = input.dataset.configId;
    const source = kind === 'preset' ? nodes.presetSource.value : input.dataset.configBook;
    if(!source)return;
    const field = kind === 'preset' ? 'presetEntries' : 'worldEntries';
    const key = kind === 'preset' ? 'preset' : 'book';
    const checked = input.checked;
    const scope=configScope(context());
    configWriteQueue = configWriteQueue.then(async () => {
        const ctx = context();
        if (!sameConfigScope(scope,ctx)) return;
        const data = structuredClone(readData(ctx));
        data.config ||= {};data.config.selectionMode='manual';
        if(kind==='preset')ensureChoiceDefaults(data.config,kind,source,presetEntryDefaults(ctx,source));
        else if(typeof ctx.loadWorldInfo==='function'){
            const book=await ctx.loadWorldInfo(source);
            if(!sameConfigScope(scope,context()))return;
            ensureChoiceDefaults(data.config,kind,source,worldEntryDefaults(book,source));
        }
        const selected = Array.isArray(data.config[field]) ? data.config[field] : [];
        data.config[field] = selected.filter(x=>!(x[key] === source && x.id === id));
        if (checked) data.config[field].push({[key]:source,id});
        await writeData(ctx,data);
        const persisted=persistPhoneSelections(ctx,data.config);
        setStatus(`${source} 的条目已${checked?'启用':'关闭'}`+(persisted?'':'（仅保存到当前存档）'));
    }).catch(e => setStatus(recordError('保存条目选择',e),'error'));
}
async function saveSelectionSettings(returnToSettings=false) {
    const scope=configScope(context());
    try {
        await configWriteQueue;
        const ctx=context();
        if(!sameConfigScope(scope,ctx))throw new Error('聊天存档已切换，请在当前角色中重新打开设置');
        const data=structuredClone(readRootData(ctx));
        data.config||={};data.config.selectionMode='manual';
        const source=nodes?.presetSource?.value||'';
        data.config.presetSource=source;
        if(source)ensureChoiceDefaults(data.config,'preset',source,presetEntryDefaults(ctx,source));
        const choices=nodes?.worldBookList?.querySelectorAll?.('input[data-world-book]')||[];
        const names=Array.from(choices).filter(input=>input.checked).map(input=>input.dataset.worldBook);
        // The settings checkboxes are the authoritative source when the player presses Save.
        data.config.worldBooks=names;
        for(const name of names){
            if(typeof ctx.loadWorldInfo==='function'){
                const book=await ctx.loadWorldInfo(name);
                if(!sameConfigScope(scope,context()))throw new Error('聊天存档已切换');
                ensureChoiceDefaults(data.config,'world',name,worldEntryDefaults(book,name));
            }
        }
        await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});
        const persisted=persistPhoneSelections(ctx,data.config);
        const presetCount=selectedPresetForGeneration(ctx,data.config).length;
        const worldCount=data.config.worldEntries?.filter(x=>names.includes(x.book)).length||0;
        const summary=`已保存：预设 ${source||'未选择'}（${presetCount} 条）；世界书 ${names.length} 本（${worldCount} 条已启用）。`;
        const feedback=summary+(persisted?'':' 当前酒馆无法跨存档保存，只保存到本存档。');
        setStatus(feedback);
        if(nodes?.selectionSaveStatus)nodes.selectionSaveStatus.textContent=feedback;
        recordActivity('配置保存',summary,persisted?'success':'info');
        if(returnToSettings)setScreen('settings');
        return true;
    }catch(error){
        const feedback=recordError('保存预设与世界书配置',error);
        setStatus(feedback,'error');
        if(nodes?.selectionSaveStatus)nodes.selectionSaveStatus.textContent=feedback;
        return false;
    }
}
function localDateTime() {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
}
function formatStoryTime(date) {
    const local=new Date(date.getTime()-date.getTimezoneOffset()*60000);
    return local.toISOString().slice(0,16);
}
function shiftStoryClock(time,amount,unit='minutes') {
    if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(String(time||'')))
        throw new Error('当前故事时间无效，请先在日历中设置时间');
    const value=Number(amount);
    const limits={minutes:525600,hours:8760,days:365};
    if(!Object.prototype.hasOwnProperty.call(limits,unit)||!Number.isInteger(value)||value<1||value>limits[unit])
        throw new Error('请输入有效的时间跨度（最大 365 天）');
    const when=new Date(time);
    if(!Number.isFinite(when.getTime())||formatStoryTime(when)!==time)
        throw new Error('当前故事日期无效，无法计算时间跳转');
    // Minutes and hours are elapsed time; days keep the in-story clock time,
    // including across daylight-saving transitions.
    if(unit==='days')when.setDate(when.getDate()+value);
    else when.setMinutes(when.getMinutes()+value*(unit==='hours'?60:1));
    const result=formatStoryTime(when);
    if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(result))
        throw new Error('跳转目标超出可支持的日期范围');
    return result;
}
function nextMessageStoryTime(data,minutes=1) {
    const cursor=String(data?.storyTime||localDateTime());
    // A running clock is the only source of elapsed minutes: several quick
    // messages may correctly share the same timestamp.
    if(phoneClockPreferences().mode!=='manual')return cursor;
    if(!Array.isArray(data?.messages)||!data.messages.length)return cursor;
    const latest=[...data.messages].reverse().find(message=>/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(message?.storyTime||''));
    // A manual calendar adjustment overrides the previous message's clock,
    // including when the player deliberately moves the story backwards.
    if(!latest||latest.storyTime!==cursor)return cursor;
    const time=new Date(latest.storyTime).getTime();
    return Number.isFinite(time)?formatStoryTime(new Date(time+Math.max(1,minutes)*60000)):cursor;
}

const phoneCalendarState={view:'month',selected:'',initialized:false};
const PHONE_CALENDAR_VIEWS=new Set(['year','month','week','day','agenda']);
const PHONE_CALENDAR_WEEK=['日','一','二','三','四','五','六'];
const PHONE_CALENDAR_FESTIVALS={'01-01':'元旦','02-14':'情人节','03-08':'妇女节','05-01':'劳动节','06-01':'儿童节','10-01':'国庆节','12-25':'圣诞节'};
function phoneCalendarISO(value){
    const year=String(value?.getFullYear?.()||'').padStart(4,'0');
    return year+'-'+String(value.getMonth()+1).padStart(2,'0')+'-'+String(value.getDate()).padStart(2,'0');
}
function phoneCalendarDate(iso){
    const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso||''));
    if(!match)return null;
    const [year,month,day]=match.slice(1).map(Number);
    if(year<100||year>9999||month<1||month>12||day<1||day>31)return null;
    const date=new Date(year,month-1,day,12);
    return phoneCalendarISO(date)===iso?date:null;
}
function phoneCalendarShift(iso,amount,unit='days'){
    const date=phoneCalendarDate(iso);
    if(!date||!Number.isInteger(amount)||Math.abs(amount)>3650)throw new Error('无效的日历日期');
    if(unit==='days')date.setDate(date.getDate()+amount);
    else if(unit==='months'||unit==='years'){
        const day=date.getDate();
        date.setDate(1);
        if(unit==='months')date.setMonth(date.getMonth()+amount);
        else date.setFullYear(date.getFullYear()+amount);
        const last=new Date(date.getFullYear(),date.getMonth()+1,0,12).getDate();
        date.setDate(Math.min(day,last));
    }else throw new Error('无效的日历单位');
    return phoneCalendarISO(date);
}
function phoneCalendarLunar(iso){
    const date=phoneCalendarDate(iso);
    if(!date||typeof Intl==='undefined')return '';
    try{
        const parts=new Intl.DateTimeFormat('zh-CN-u-ca-chinese',{month:'long',day:'numeric'}).formatToParts(date);
        const month=parts.find(part=>part.type==='month')?.value||'';
        const day=Number(parts.find(part=>part.type==='day')?.value);
        if(!Number.isInteger(day)||day<1||day>30)return '';
        if(day===1)return month;
        const numerals=['','一','二','三','四','五','六','七','八','九','十'];
        return day<=10?'初'+numerals[day]:day<20?'十'+numerals[day-10]:day===20?'二十':day<30?'廿'+numerals[day-20]:'三十';
    }catch{return '';}
}
function phoneCalendarMonthGrid(year,month){
    const first=new Date(year,month-1,1,12);
    if(first.getFullYear()!==year||first.getMonth()!==month-1)return [];
    const firstSunday=new Date(year,month-1,1-first.getDay(),12);
    const total=Math.ceil((first.getDay()+new Date(year,month,0,12).getDate())/7)*7;
    return Array.from({length:total},(_,i)=>{
        const date=new Date(firstSunday);date.setDate(firstSunday.getDate()+i);
        const iso=phoneCalendarISO(date);
        return {iso,date,day:date.getDate(),inside:date.getMonth()===month-1};
    });
}
function phoneCalendarReset(data) {
    const storyDate=String(data?.storyTime||localDateTime()).slice(0,10);
    phoneCalendarState.selected=phoneCalendarDate(storyDate)?storyDate:localDateTime().slice(0,10);
    phoneCalendarState.view='month';
    phoneCalendarState.initialized=true;
}
function phoneCalendarEvents(data,date){
    return (Array.isArray(data?.messages)?data.messages:[]).filter(message=>
        ['user','character'].includes(message?.from) && String(message.storyTime||'').slice(0,10)===date);
}
function phoneCalendarSelect(iso,view=null){
    if(!phoneCalendarDate(iso))return;
    phoneCalendarState.selected=iso;
    if(view&&PHONE_CALENDAR_VIEWS.has(view))phoneCalendarState.view=view;
    renderPhoneCalendar();
}
function phoneCalendarNavigate(direction){
    const view=phoneCalendarState.view;
    const unit=view==='year'?'years':view==='day'?'days':view==='week'?'days':'months';
    const count=view==='week'?7*direction:direction;
    phoneCalendarSelect(phoneCalendarShift(phoneCalendarState.selected,count,unit));
}
function renderPhoneCalendar(){
    if(!nodes?.calendarGrid||!selectedCharacter(context()))return;
    const data=readData(context());
    if(!phoneCalendarState.initialized)phoneCalendarReset(data);
    const selected=phoneCalendarState.selected,date=phoneCalendarDate(selected);
    if(!date)return;
    const storyDate=String(data.storyTime||localDateTime()).slice(0,10);
    const today=localDateTime().slice(0,10);
    const view=phoneCalendarState.view;
    nodes.calendarHeading.textContent=view==='year'?String(date.getFullYear())+' 年':
        date.getFullYear()+' 年 '+String(date.getMonth()+1).padStart(2,'0')+' 月';
    for(const button of nodes.calendarViews.querySelectorAll('button[data-calendar-view]')){
        button.classList.toggle('lp-calendar-current-view',button.dataset.calendarView===view);
        button.setAttribute('aria-pressed',String(button.dataset.calendarView===view));
    }
    nodes.calendarGrid.replaceChildren();
    nodes.calendarGrid.dataset.view=view;
    const addDay=(iso,inside=true)=>{
        const day=phoneCalendarDate(iso);
        const button=document.createElement('button');
        button.type='button';button.className='lp-calendar-day';
        if(!inside)button.classList.add('lp-calendar-outside');
        if(iso===selected)button.classList.add('lp-calendar-selected');
        if(iso===today)button.classList.add('lp-calendar-today');
        if(iso===storyDate)button.classList.add('lp-calendar-story-day');
        button.dataset.calendarDate=iso;
        button.setAttribute('aria-label',iso+'，周'+PHONE_CALENDAR_WEEK[day.getDay()]);
        button.setAttribute('aria-pressed',String(iso===selected));
        const number=document.createElement('span');number.className='lp-calendar-number';number.textContent=day.getDate();
        const label=document.createElement('small');label.textContent=PHONE_CALENDAR_FESTIVALS[iso.slice(5)]||phoneCalendarLunar(iso);
        if(PHONE_CALENDAR_FESTIVALS[iso.slice(5)])label.classList.add('lp-calendar-festival');
        button.append(number,label);
        if(phoneCalendarEvents(data,iso).length){const dot=document.createElement('i');dot.className='lp-calendar-dot';dot.setAttribute('aria-hidden','true');button.append(dot);}
        return button;
    };
    if(view==='year'){
        const year=document.createElement('div');year.className='lp-calendar-years';
        for(let month=1;month<=12;month++){
            const item=document.createElement('button');item.type='button';item.dataset.calendarMonth=String(month);
            item.textContent=month+' 月';
            if(date.getMonth()+1===month)item.classList.add('lp-calendar-month-active');
            year.append(item);
        }
        nodes.calendarGrid.append(year);
    }else if(view==='month'||view==='week'){
        const weekday=document.createElement('div');weekday.className='lp-calendar-weekdays';
        for(const day of PHONE_CALENDAR_WEEK){const text=document.createElement('span');text.textContent=day;weekday.append(text);}
        const grid=document.createElement('div');grid.className='lp-calendar-days';
        let days;
        if(view==='month')days=phoneCalendarMonthGrid(date.getFullYear(),date.getMonth()+1);
        else {
            const sunday=phoneCalendarShift(selected,-date.getDay());
            days=Array.from({length:7},(_,i)=>({iso:phoneCalendarShift(sunday,i),inside:true}));
        }
        for(const item of days)grid.append(addDay(item.iso,item.inside));
        nodes.calendarGrid.append(weekday,grid);
    }else if(view==='day'){
        const card=document.createElement('div');card.className='lp-calendar-day-focus';
        card.textContent=selected+' · 星期'+PHONE_CALENDAR_WEEK[date.getDay()]+' · '+phoneCalendarLunar(selected);
        nodes.calendarGrid.append(card);
    }else{
        const list=document.createElement('div');list.className='lp-calendar-agenda';
        const all=(data.messages||[]).filter(message=>['user','character'].includes(message.from)&&
            String(message.storyTime||'').slice(0,7)===selected.slice(0,7));
        const dates=[...new Set(all.map(item=>String(item.storyTime).slice(0,10)))].sort();
        if(!dates.length){const empty=document.createElement('p');empty.textContent='本月暂无手机聊天记录';list.append(empty);}
        for(const day of dates){
            const button=document.createElement('button');button.type='button';
            button.dataset.calendarDate=day;button.textContent=day+' · '+phoneCalendarEvents(data,day).length+' 条手机消息';
            list.append(button);
        }
        nodes.calendarGrid.append(list);
    }
    const detailDate=selected+' · 星期'+PHONE_CALENDAR_WEEK[date.getDay()];
    const lunar=phoneCalendarLunar(selected);
    const count=phoneCalendarEvents(data,selected).length;
    nodes.calendarSelected.textContent=detailDate+(lunar?' · 农历 '+lunar:'')+
        (selected===storyDate?' · 当前故事日期':'');
    nodes.calendarSummary.textContent=count?'这一天有 '+count+' 条手机聊天消息':'这一天暂无手机聊天消息';
    nodes.calendarSelectedTime.value=String(data.storyTime||localDateTime()).slice(11,16);
    nodes.time.value=selected+'T'+nodes.calendarSelectedTime.value;
}
async function saveCalendarSelectedTime(){
    if(!selectedCharacter(context())||busy)return;
    const hour=nodes.calendarSelectedTime.value;
    if(!/^\d\d:\d\d$/.test(hour))return setStatus('请先选择有效时间','error');
    nodes.time.value=phoneCalendarState.selected+'T'+hour;
    await saveStoryTime();
}

function storyHourLabel(time) {
    const match=String(time||'').match(/T(\d\d):/);
    if(!match)return '时间不明';
    const hour=Number(match[1]);
    return hour<5?'凌晨':hour<11?'早上':hour<14?'中午':hour<17?'下午':hour<19?'傍晚':hour<22?'晚上':'深夜';
}
function resolvePhonePlaceholders(value,ctx,char) {
    if(typeof value!=='string')return value;
    return value.replace(/\{\{\s*(user|char)\s*\}\}/gi,(_,key)=>key.toLowerCase()==='user'
        ?personaName(ctx):getCharacterName(char||contactCharacter(ctx)));
}
function personaName(ctx) {
    return String(ctx?.name1||'').trim()||'我';
}

function selectedCharacter(ctx) {
    if (!ctx || ctx.groupId) return null;
    if (ctx.characterId === undefined || ctx.characterId === null) return null;
    const index = Number(ctx.characterId);
    if (!Number.isInteger(index) || index < 0) return null;
    return ctx.characters?.[index] ?? null;
}

function newData() {
    return {version:1,storyTime:localDateTime(),messages:[],friendship:{state:'stranger'},contacts:[],conversations:{},storyEvents:[]};
}
function automaticPhoneSelections(ctx) {
 const manager=ctx?.getPresetManager?.('openai'),presets=manager?.getAllPresets?.()||[];
 const candidates=[manager?.getSelectedPresetName?.(),manager?.getSelectedPreset?.()?.name,ctx?.chatCompletionSettings?.preset,ctx?.chatCompletionSettings?.preset_name,ctx?.chatCompletionSettings?.presetName];
 const presetSource=candidates.find(x=>typeof x==='string'&&presets.includes(x))||'';
 const char=selectedCharacter(ctx),persona=currentPersona(ctx),available=ctx?.getWorldInfoNames?.()||[];
 const worldBooks=[...new Set([char?.data?.extensions?.world,char?.data?.world,char?.world,persona.lorebook].filter(x=>typeof x==='string'&&available.includes(x)))];
 return {selectionMode:'auto',presetSource,worldBooks,presetEntries:presetSource?presetEntryDefaults(ctx,presetSource):[],worldEntries:[],presetInitialized:[],worldInitialized:[]};
}
function effectivePhoneSelections(ctx,config) {
 const saved=savedPhoneSelections(ctx);
 if(saved?.selectionMode==='manual'||(saved&&!saved.selectionMode))return selectionSnapshot({...config,...saved,selectionMode:'manual'});
 if(!saved&&config?.selectionMode==='manual')return selectionSnapshot(config);
 return automaticPhoneSelections(ctx);
}
function restoreAutomaticPhoneSelections(){
 const ctx=context(),key=phoneSelectionKey(ctx);if(!key)return;
 const all=ctx?.extensionSettings?.[SETTINGS_KEY]?.phoneSelections;
 if(all)delete all[key];
 ctx?.saveSettingsDebounced?.();
 const root=ctx?.chatMetadata?.[DATA_KEY];
 if(root?.config){root.config={...root.config,...automaticPhoneSelections(ctx)};ctx?.saveMetadataDebounced?.();}
 void populateConfigLists();setStatus('已恢复自动同步');
}
function readRootData(ctx) {
    const value=ctx?.chatMetadata?.[DATA_KEY];
    const base=(!value||value.version!==1||!Array.isArray(value.messages))?newData():value;
    const accounts=readPhoneAccounts(ctx).people||{};
    const contacts=Array.isArray(base.contacts)?base.contacts.filter(c=>c&&typeof c.id==='string'&&c.id.startsWith('npc:')):[];
    const avatars={...base.avatars};
    if(phoneAccountScope(ctx)&&ctx?.extensionSettings){
        avatars.user=accounts.user?.avatar||'';
        avatars.character=accounts.primary?.avatar||'';
    }
    return {
        ...base,avatars,
        primaryRemark:accounts.primary?.remark??(ctx?.extensionSettings?'':base.primaryRemark),
        config:{...(base.config||{}),...effectivePhoneSelections(ctx,base.config)},
        friendship:FRIEND_STATES.has(base.friendship?.state)?base.friendship:(value?{state:'friends'}:{state:'stranger'}),
        contacts:contacts.map(contact=>{
            const {name,description,personality,remark}=accounts[npcAccountKey(contact,contacts)]||{};
            return {...contact,name:name??contact.name,description:description??contact.description,
                personality:personality??contact.personality,remark:remark??contact.remark};
        }),
        conversations:base.conversations&&typeof base.conversations==='object'&&!Array.isArray(base.conversations)?base.conversations:{}
    };
}

function socialConfig(root) {
    const saved=root.socialConfig||{};
    return {
        messages:{mode:['off','fixed','random'].includes(saved.messages?.mode)?saved.messages.mode:'off',days:Math.max(0.04,Math.min(30,Number(saved.messages?.days)||3))},
        moments:{mode:['off','fixed','random'].includes(saved.moments?.mode)?saved.moments.mode:'off',days:Math.max(0.04,Math.min(30,Number(saved.moments?.days)||3))},
        relationSync:saved.relationSync!==false,
        phoneInPast:saved.phoneInPast===true,
        characterRequests:saved.characterRequests===true,
        momentInteractions:saved.momentInteractions===true
    };
}
function nextActivityTime(config,now=Date.now(),random=Math.random) {
    if(!config||config.mode==='off')return 0;
    const duration=Math.round(Math.max(0.04,Math.min(30,Number(config.days)||3))*86400000);
    if(config.mode==='fixed')return now+duration;
    return now+Math.max(15*60000,Math.floor(random()*duration));
}
function knownOldFriend(text) {
    const t=String(text||'').slice(0,12000);
    return (/大[二三四]/.test(t)&&/室友|闺蜜|多年好友/.test(t)&&!/刚认识|新室友|刚成为室友/.test(t)) || /(从大[一二三四]|多年|好几年的|认识多年|认识很久|从小|青梅竹马|十几年|两年多|三年多|已婚|结婚多年|夫妻|闺蜜|发小|老朋友|多年好友|室友多年|大学以来|小学起|高中起)/.test(t)&&/(室友|朋友|闺蜜|好友|发小|青梅竹马|夫妻|伴侣|微信|联系|认识|结婚)/.test(t) ||
        /(?:已是好友|互加(?:了)?微信|双方微信好友|微信好友多年|早已交换联系方式)/.test(t);
}
function initialFriendState(ctx,id=PRIMARY_CONTACT_ID) {
    const person=getContactInfo(ctx,id);
    const name=person.name||'';
    const root=readRootData(ctx);
    const char=selectedCharacter(ctx);
    const current=currentPersona(ctx);
    const charText=String(char?.data?.description||char?.description||'')+'\n'+String(char?.data?.scenario||char?.scenario||'');
    const ptext=current.description;
    const info=[person.description||'',person.relationship||''].join('\n');
    // A long-standing relation must refer to this person, not another named NPC.
    const paragraphs=(ptext+'\n'+charText).split(/\n|[。！？]/).filter(v=>v.includes(name)&&v.length<1000);
    return knownOldFriend(info)||paragraphs.some(knownOldFriend);
}
function classifyStoryFriendEvent(text,name,primary=false,speaker='') {
    const chunks=String(text||'').slice(0,14000).split(/[。！？!?\n]/).map(v=>v.trim()).filter(Boolean);
    for(const clause of chunks){
        if(primary&&speaker==='character'){
            if(/我(?:刚刚|刚才|已经|刚)?(?:给你|向你)(?:发了|发送了|发出|提交了)(?:一条|一个|个)?好友申请/.test(clause)&&
                !/(?:没|如果|准备|打算|想|以后|要不要|假如|计划)/.test(clause.slice(0,18)))
                return {state:'incoming',evidence:clause};
            if(/我(?:已经|刚刚|刚才)?(?:接受|同意|通过)(?:了)?你(?:的)?好友申请/.test(clause))
                return {state:'friends',evidence:clause};
            if(/(?:我们|咱们)(?:已经|刚刚|刚才)?(?:加上了|加了|成为了|是)好友/.test(clause))
                return {state:'friends',evidence:clause};
        }
        if(primary&&speaker==='user'){
            if(/我(?:已经|刚刚|刚才)?(?:接受|同意|通过)(?:了)?你(?:的)?好友申请/.test(clause))
                return {state:'friends',evidence:clause};
        }
        if(!clause.includes(name)&&!(primary&&clause.includes('{{char}}')))continue;
        if(/(?:没有|没|尚未|还没|拒绝|假如|如果|打算|准备|想要|可能|也许|未曾|不会|不能)/.test(clause.slice(0,22)))continue;
        if(/(?:互(?:相)?加(?:了)?(?:微信|好友)|成为(?:了)?(?:微信|手机)好友|通过(?:了)?(?:对方|他|她)?(?:的)?好友申请|已添加.*好友|扫码后互相通过)/.test(clause))return {state:'friends',evidence:clause};
        if(/(?:发来(?:了)?好友申请|向(?:你|我|user|玩家)发送(?:了)?好友申请|申请添加(?:你|我|user|玩家)为好友|请求添加(?:你|我|user|玩家)为好友)/.test(clause))return {state:'incoming',evidence:clause};
    }
    return null;
}
async function syncStoryRelationships(ctx=context(),force=false) {
    if(relationSyncWorking||bridgeSyncWorking||autonomousWorking||busy)return {status:'busy'};
    if(!selectedCharacter(ctx)||!ctx?.chatMetadata)return {status:'unavailable'};
    const root=readRootData(ctx),options=socialConfig(root);
    if(!options.relationSync)return {status:'disabled'};
    if(options.phoneInPast)return {status:'past'};
    const messages=Array.isArray(ctx.chat)?ctx.chat:[];
    const saved=root.relationSync||{};
    const starting=force?Math.max(0,messages.length-450):
        (Number.isInteger(saved.cursor)&&saved.cursor<=messages.length?saved.cursor:Math.max(0,messages.length-450));
    const first=!saved.initialized;
    if(!first&&!force&&starting===messages.length)return {status:'unchanged',changed:0};
    relationSyncWorking=true;
    const meta=ctx.chatMetadata,charId=ctx.characterId,chatId=ctx.chatId;
    const work=structuredClone(root);
    let modified=false;
    let changes=0;
    try{
        for(const id of [PRIMARY_CONTACT_ID,...work.contacts.map(c=>c.id)]){
            const previous=readData(ctx,id),state=friendshipState(previous);
            const convo=id===PRIMARY_CONTACT_ID?work:(work.conversations[id]||={messages:[],friendship:{state:'stranger'}});
            if(state==='blocked'||state==='friends')continue;
            if(state==='stranger'&&first&&initialFriendState(ctx,id)) {
                convo.friendship={state:'friends'};
                (convo.friendEvents||=[]).push({at:new Date().toISOString(),state:'friends',notice:'初始化：设定中有明确的长期既有关系'});
                modified=true;changes++;continue;
            }
            const name=getContactInfo(ctx,id).name;
            for(const entry of messages.slice(starting)){
                const speaker=entry?.is_user===true?'user':entry?.is_user===false?'character':'';
                const ev=classifyStoryFriendEvent(messageText(entry),name,id===PRIMARY_CONTACT_ID,speaker);
                if(!ev)continue;
                if(state!=='stranger'&&ev.state!=='friends')continue;
                // An accepted request requires a first-person, completed action.
                if(state!=='stranger'&&id===PRIMARY_CONTACT_ID&&speaker==='user'&&
                    !/我(?:已经|刚刚|刚才)?(?:接受|同意|通过)/.test(ev.evidence))continue;
                convo.friendship={state:ev.state};
                (convo.friendEvents||=[]).push({at:new Date().toISOString(),state:ev.state,notice:'主线事件：'+ev.evidence.slice(0,140)});
                phonePublishEvent(work,{id:'mainline:friend:'+id+':'+phoneStableHash(ev.evidence),
                    type:'contact.'+ev.state,detail:'正文好友关系：'+ev.evidence.slice(0,140),
                    origin:'mainline',contactId:id});
                modified=true;changes++;
                break;
            }
        }
        work.relationSync={initialized:true,cursor:messages.length};
        // Only write once; never mutate saved messages or existing explicit statuses.
        if(modified||force||first||starting!==messages.length) {
            if(ctx.chatMetadata===meta&&ctx.characterId===charId&&ctx.chatId===chatId) {
                await writeData(ctx,{...work,__contactId:PRIMARY_CONTACT_ID});
                if(mounted&&ctx.chatMetadata===meta)render();
            }
        }
        return {status:'done',changed:changes,scanned:messages.length-starting};
    }catch(e){recordError('主线好友关系同步',e);return {status:'error'};}
    finally{relationSyncWorking=false;}
}

function validContactId(root,id) {
    return id===PRIMARY_CONTACT_ID || root.contacts.some(c=>c.id===id);
}
function readData(ctx,contactId=activeContactId) {
    const root=readRootData(ctx);
    if (contactId===PRIMARY_CONTACT_ID || !validContactId(root,contactId)) return {...root,__contactId:PRIMARY_CONTACT_ID};
    const conversation=root.conversations[contactId] || {};
    return {
        ...root,__contactId:contactId,
        messages:Array.isArray(conversation.messages)?conversation.messages:[],
        friendship:FRIEND_STATES.has(conversation.friendship?.state)?conversation.friendship:{state:'stranger'},
        friendEvents:Array.isArray(conversation.friendEvents)?conversation.friendEvents:[],
        chatDeleted:conversation.chatDeleted===true,
        contactAccess:conversation.contactAccess||'',
        avatars:{...root.avatars,...conversation.avatars,user:root.avatars?.user,
            character:ctx?.extensionSettings&&phoneAccountScope(ctx)
                ?readPhoneAccounts(ctx).people?.[phoneContactAccountKey(ctx,contactId)]?.avatar||''
                :conversation.avatars?.character||''}
    };
}
function getContactInfo(ctx,id=activeContactId) {
    if (id===PRIMARY_CONTACT_ID) return {id,name:getCharacterName(selectedCharacter(ctx)),remark:readRootData(ctx).primaryRemark||'',kind:'character'};
    const contact=readRootData(ctx).contacts.find(c=>c.id===id);
    return contact || {id:PRIMARY_CONTACT_ID,name:getCharacterName(selectedCharacter(ctx)),remark:'',kind:'character'};
}
function contactCharacter(ctx,id=activeContactId) {
    const primary=selectedCharacter(ctx);
    if (id===PRIMARY_CONTACT_ID) return primary;
    const contact=readRootData(ctx).contacts.find(c=>c.id===id);
    if (!contact) return primary;
    return {name:contact.name,data:{
        name:contact.name,
        description:contact.description || '',
        personality:contact.personality || '',
        scenario:contact.relationship ? '人物关系：'+contact.relationship : ''
    }};
}
function contactDisplayName(ctx,id=activeContactId) {
    const info=getContactInfo(ctx,id);
    return info.remark || info.name;
}

// A person's own contacts are not the user's phone contacts. These selections
// are keyed by character name and shared across saves of the same role card.
function roleFriendCatalog(ctx=context()){
 // This list belongs to the selected story card, not the user's phone contacts.
 const existing=galleryPeople(ctx);
 const people=existing.filter(p=>p.id!=='user');
 const names=new Set(existing.map(p=>p.name));
 const scanned=[...readSharedNpcScan(ctx),...visibleSharedNpcScan(ctx)];
 const savedAccounts=sharedQunxingAccounts(ctx)||[];
 for(const account of savedAccounts){
  const subject=account?.subject;
  if(subject?.type==='npc'&&subject.name)
   scanned.push({name:subject.name,description:account.roleBrief||account.profession||'',source:'saved-account'});
 }
 for(const character of scanned){
  const name=String(character?.name||'').trim();
  if(!name||names.has(name))continue;
  people.push({id:'scanned:'+name,name,description:String(character.description||''),scanned:true});
  names.add(name);
 }
 return people;
}
function roleFriendsStore(ctx=context()){
 const key=qunxingAccountCardKey(ctx);
 return ctx?.extensionSettings?.[SETTINGS_KEY]?.roleFriendsByCard?.[key]||{};
}
function roleFriendsOf(ctx,id){
 const owner=roleFriendCatalog(ctx).find(p=>p.id===id);
 const value=owner&&roleFriendsStore(ctx)[owner.name];
 return {known:Array.isArray(value?.known)?value.known.filter(v=>typeof v==='string'):[],
  custom:Array.isArray(value?.custom)?value.custom.filter(p=>p&&typeof p.name==='string'):[]};
}
function roleFriendName(ctx,id){
 const known=roleFriendCatalog(ctx).find(p=>p.id===id);return known?.name||'';
}
function roleFriendGuest(ctx,id){
 const match=String(id||'').match(/^(rolefriend|roleknown|ambient)\|([^|]+)\|(\d+)$/);
 if(!match)return null;
 const ownerName=decodeURIComponent(match[2]);
 if(match[1]==='ambient')return {name:'其他熟人',description:'与朋友圈作者有合理往来的未详细设定人物，可以由模型生成姓名及日常身份',ambient:true};
 const owner=roleFriendCatalog(ctx).find(p=>p.name===ownerName);
 if(!owner)return null;
 if(match[1]==='roleknown'){
  const name=roleFriendsOf(ctx,owner.id).known[Number(match[3])];
  if(!name)return null;
  const person=roleFriendCatalog(ctx).find(p=>p.name===name);
  return {name,description:person?.description||'已扫描的故事人物，按故事资料中已明确的关系进行互动'};
 }
 return roleFriendsOf(ctx,owner.id).custom[Number(match[3])]||null;
}
function roleFriendActorId(type,ownerName,index){
 return type+'|'+encodeURIComponent(ownerName)+'|'+index;
}
function roleFriendActorLabel(ctx,id){
 return roleFriendGuest(ctx,id)?.name||contactDisplayName(ctx,id);
}
function roleFriendKnownConnected(ctx,first,second){
 const a=roleFriendName(ctx,first),b=roleFriendName(ctx,second);
 return !!(a&&b&&(roleFriendsOf(ctx,first).known.includes(b)||roleFriendsOf(ctx,second).known.includes(a)));
}
function renderRoleFriends(selectedId){
 if(!nodes?.roleFriendsOwner||!nodes.roleFriendsContent)return;
 const ctx=context(),owners=roleFriendCatalog(ctx);
 const select=nodes.roleFriendsOwner,old=selectedId||select.value;
 select.replaceChildren();
 for(const person of owners){const o=document.createElement('option');o.value=person.id;o.textContent=person.name;select.append(o);}
 select.value=owners.some(p=>p.id===old)?old:owners[0]?.id||'';
 const owner=owners.find(p=>p.id===select.value),container=nodes.roleFriendsContent;
 container.replaceChildren();
 if(!owner){container.textContent='暂无可设置的角色';return;}
 const saved=roleFriendsOf(ctx,owner.id);
 const heading=document.createElement('strong');heading.textContent='绑定已知故事人物';container.append(heading);
 const filter=document.createElement('input');filter.type='search';
 filter.className='lp-role-friend-filter';filter.placeholder='搜索已扫描人物或通讯录联系人';
 filter.setAttribute('aria-label','搜索可绑定的故事人物');
 container.append(filter);
 const known=document.createElement('div');known.className='lp-role-friend-known';
 for(const person of owners.filter(p=>p.id!==owner.id)){
  const label=document.createElement('label');label.className='lp-checkline';
  label.dataset.personName=person.name.toLowerCase();
  const input=document.createElement('input');input.type='checkbox';input.dataset.roleFriendKnown=person.name;
  input.checked=saved.known.includes(person.name);
  const name=document.createElement('span');name.textContent=person.name;
  label.append(input,name);
  if(person.scanned){const tag=document.createElement('small');tag.textContent='已扫描';tag.className='lp-role-friend-source';label.append(tag);}
  known.append(label);
 }
 if(!known.children.length)known.textContent='暂未导入其他人物，可直接添加好友姓名。';
 container.append(known);
 filter.addEventListener('input',()=>{
  const query=filter.value.trim().toLowerCase();
  for(const label of known.querySelectorAll('[data-person-name]'))
   label.hidden=Boolean(query&&!label.dataset.personName.includes(query));
 });
 const save=document.createElement('button');save.type='button';save.dataset.roleFriendAction='saveKnown';
 save.textContent='保存已绑定好友';container.append(save);
 const sub=document.createElement('strong');sub.textContent='添加尚未导入咕叽聊的角色好友';container.append(sub);
 const name=document.createElement('input');name.type='text';name.maxLength=40;name.placeholder='好友姓名或称呼';name.dataset.roleFriendName='true';
 const description=document.createElement('textarea');description.maxLength=300;description.rows=2;
 description.placeholder='与该角色的关系／简短设定（选填）';description.dataset.roleFriendDescription='true';
 const add=document.createElement('button');add.type='button';add.dataset.roleFriendAction='addCustom';add.textContent='添加角色好友';
 container.append(name,description,add);
 const list=document.createElement('div');list.className='lp-role-friend-custom';
 saved.custom.forEach((person,index)=>{
  const row=document.createElement('div');row.className='lp-role-friend-item';
  const info=document.createElement('span');info.textContent=person.name+(person.description?' · '+person.description:'');
  const remove=document.createElement('button');remove.type='button';remove.dataset.roleFriendAction='removeCustom';
  remove.dataset.roleFriendIndex=String(index);remove.textContent='删除';
  row.append(info,remove);list.append(row);
 });
 container.append(list);
}
function saveRoleFriends(ctx,id,next){
 const owner=roleFriendCatalog(ctx).find(p=>p.id===id);
 if(!owner||!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')throw Error('无法保存好友列表');
 const settings=ctx.extensionSettings[SETTINGS_KEY]||={},key=qunxingAccountCardKey(ctx);
 const stored=settings.roleFriendsByCard||{};
 settings.roleFriendsByCard={...stored,[key]:{...(stored[key]||{}),[owner.name]:next}};
 ctx.saveSettingsDebounced();renderRoleFriends();notifyInteraction('角色好友列表已保存','success');
}
function handleRoleFriendsAction(event){
 const b=event.target.closest('[data-role-friend-action]');if(!b)return;
 const ctx=context(),id=nodes.roleFriendsOwner?.value;
 if(!id)return;
 const entry=roleFriendsOf(ctx,id),action=b.dataset.roleFriendAction;
 entry.known=[...nodes.roleFriendsContent.querySelectorAll('[data-role-friend-known]:checked')].map(node=>node.dataset.roleFriendKnown);
 if(action==='saveKnown'){
  // The selection is already captured above.
 }else if(action==='addCustom'){
  const name=nodes.roleFriendsContent.querySelector('[data-role-friend-name]')?.value.trim().slice(0,40);
  const description=nodes.roleFriendsContent.querySelector('[data-role-friend-description]')?.value.trim().slice(0,300)||'';
  if(!name)return notifyInteraction('请填写好友姓名','error');
  if(!entry.custom.some(p=>p.name===name)&&!entry.known.includes(name))entry.custom.push({name,description});
  else return notifyInteraction('该好友已经存在','error');
 }else if(action==='removeCustom'){
  entry.custom.splice(Number(b.dataset.roleFriendIndex),1);
 }else return;
 try{saveRoleFriends(ctx,id,entry);}catch(error){notifyInteraction('保存失败：'+String(error.message||error),'error');}
}
function contactLinkKey(first,second) {
    return [first,second].sort().join('|');
}
function charactersHaveContact(ctx,first,second) {
    if(!first||!second||first===second||first===MOMENT_USER_ID||second===MOMENT_USER_ID)return false;
    const data=readRootData(ctx);
    return validContactId(data,first)&&validContactId(data,second)&&
      (data.contactLinks?.[contactLinkKey(first,second)]===true||roleFriendKnownConnected(ctx,first,second));
}
function renderContactLinks(ctx=context()) {
    if(!nodes?.contactLinks)return;
    nodes.contactLinks.replaceChildren();
    const current=activeContactId,data=readRootData(ctx);
    const others=[PRIMARY_CONTACT_ID,...data.contacts.map(c=>c.id)].filter(id=>id!==current);
    if(!others.length){nodes.contactLinks.textContent='暂无其他已导入人物。';return;}
    for(const id of others){
        const label=document.createElement('label');label.className='lp-checkline';
        const checkbox=document.createElement('input');checkbox.type='checkbox';
        const saved=data.contactLinks?.[contactLinkKey(current,id)]===true;
        const linkedByRoleFriends=roleFriendKnownConnected(ctx,current,id);
        checkbox.dataset.linkOther=id;
        checkbox.checked=saved||linkedByRoleFriends;
        checkbox.disabled=linkedByRoleFriends&&!saved;
        const name=document.createElement('span');name.textContent=`与 ${contactDisplayName(ctx,id)} 互有联系方式`;
        label.append(checkbox,name);
        if(linkedByRoleFriends){
            const source=document.createElement('small');source.textContent='角色好友列表';
            label.append(source);
        }
        nodes.contactLinks.append(label);
    }
}
async function changeContactLink(otherId,enabled) {
    const ctx=context(),from=activeContactId,original=ctx?.chatMetadata;
    try {
        const action=momentWriteQueue.then(async()=>{
            if(ctx.chatMetadata!==original)return false;
            const data=structuredClone(readRootData(ctx));
            if(!validContactId(data,from)||!validContactId(data,otherId)||from===otherId)
                throw new Error('需要先导入两位人物');
            data.contactLinks={...(data.contactLinks||{})};
            const key=contactLinkKey(from,otherId);
            if(enabled)data.contactLinks[key]=true;
            else delete data.contactLinks[key];
            await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});
            return true;
        });
        momentWriteQueue=action.catch(()=>{});
        if(!await action)return;
        if(ctx.chatMetadata===original){renderContactLinks(ctx);renderMoments(ctx);}
        setStatus(enabled?'已确认两位角色互有联系方式':'已取消两位角色的联系关系');
    }catch(error){setStatus(recordError('保存角色间联系方式',error),'error');renderContactLinks(ctx);}
}
function friendshipState(data) {
    return FRIEND_STATES.has(data?.friendship?.state) ? data.friendship.state : 'stranger';
}


/**
 * Preserve newer generated Qunxing lists when another app saves an older copy
 * of the same story metadata. Only the three generated feed sections are
 * reconciled; authored posts, interactions and other app state remain owned
 * by their original writers.
 */
function preserveLatestQunxingFeeds(previous,payload){
 const source=previous?.qunxing;
 if(!source)return;
 if(!payload.qunxing){
  payload.qunxing=structuredClone(source);
  return;
 }
 const newer=source.generated;
 if(!newer||typeof newer!=='object')return;
 const incoming=payload.qunxing.generated;
 if(!incoming||typeof incoming!=='object'){
  payload.qunxing.generated=structuredClone(newer);
  if(source.hotHeadline)payload.qunxing.hotHeadline=source.hotHeadline;
  return;
 }
 const result={...incoming,feeds:{...(incoming.feeds||{})},
  revisions:{...(incoming.revisions||{})}};
 for(const part of ['home','nearby','hot']){
  const currentRev=Number(newer.revisions?.[part])||0;
  const payloadRev=Number(incoming.revisions?.[part])||0;
  if(currentRev<=payloadRev)continue;
  result.revisions[part]=currentRev;
  if(part==='hot'){
   result.trends=structuredClone(newer.trends||[]);
   result.hotBundles=structuredClone(newer.hotBundles||{});
  }else{
   result.feeds[part]=structuredClone(newer.feeds?.[part]||[]);
  }
  result.attempted={...(result.attempted||{}),
   [part==='home'?'world':part]:newer.attempted?.[part==='home'?'world':part]===true};
 }
 const lastHeadline=Number(newer.headlineRevision)||0;
 const staleHeadline=Number(incoming.headlineRevision)||0;
 if(lastHeadline>staleHeadline){
  result.headline=newer.headline||'';
  result.headlineRevision=lastHeadline;
  payload.qunxing.hotHeadline=source.hotHeadline||'';
 }
 payload.qunxing.generated=result;
}

async function writeData(ctx,data,{savePhoneMemory=false}={}) {
    if (!ctx?.chatMetadata||typeof ctx.saveMetadata!=='function')
        throw new Error('当前酒馆未提供可用的聊天存档接口。');
    const previous=ctx.chatMetadata[DATA_KEY];
    const root=readRootData(ctx);
    const id=data.__contactId || PRIMARY_CONTACT_ID;
    if (!validContactId(root,id) && id!==PRIMARY_CONTACT_ID)
        throw new Error('当前联系人不存在，无法保存聊天');
    const payload={...data};
    delete payload.__contactId;
    // Settlements expire on the story clock, never by the device's actual time.
    if(payload.wallet)walletExpireTransfers(payload);
    if (id!==PRIMARY_CONTACT_ID) {
        const thread=root.conversations[id] || {};
        payload.conversations={
            ...root.conversations,...payload.conversations,
            [id]:{
                ...thread,
                messages:data.messages,
                friendship:data.friendship,
                friendEvents:data.friendEvents || [],
                chatDeleted:data.chatDeleted===true,
                contactAccess:data.contactAccess||thread.contactAccess||'',
                avatars:{...(thread.avatars||{}),character:data.avatars?.character||''}
            }
        };
        payload.messages=root.messages;
        payload.friendship=root.friendship;
        payload.friendEvents=root.friendEvents;
        payload.chatDeleted=root.chatDeleted;
        payload.avatars={...(root.avatars||{})};
        if (data.avatars?.user) payload.avatars.user=data.avatars.user;
        else delete payload.avatars.user;
    }
    if(ctx.extensionSettings&&phoneAccountScope(ctx)){
        if(previous?.avatars)payload.avatars=previous.avatars;
        else delete payload.avatars;
        if(previous?.primaryRemark!==undefined)payload.primaryRemark=previous.primaryRemark;
        else delete payload.primaryRemark;
        const oldContacts=new Map((previous?.contacts||[]).filter(Boolean).map(contact=>[contact.id,contact]));
        payload.contacts=payload.contacts?.map(contact=>{
            const old=oldContacts.get(contact.id);
            return old?{...contact,name:old.name,description:old.description,personality:old.personality,remark:old.remark}:contact;
        })||[];
        if(id!==PRIMARY_CONTACT_ID){
            const thread=payload.conversations[id],legacy=previous?.conversations?.[id]?.avatars;
            if(legacy)thread.avatars=legacy;
            else delete thread.avatars;
        }
    }
    preserveLatestQunxingFeeds(previous,payload);
    if(!savePhoneMemory){
        if(previous?.phoneMemory)payload.phoneMemory=previous.phoneMemory;
        if(previous?.config?.phoneMemory)payload.config={...payload.config,phoneMemory:previous.config.phoneMemory};
    }
    ctx.chatMetadata[DATA_KEY]=payload;
    try {await ctx.saveMetadata();}
    catch(error){
        if(ctx.chatMetadata[DATA_KEY]===payload){
            if(previous===undefined)delete ctx.chatMetadata[DATA_KEY];
            else ctx.chatMetadata[DATA_KEY]=previous;
        }
        throw error;
    }
    syncMainlinePrompt(ctx);
    if(previous?.storyTime?.slice(0,10)!==payload.storyTime?.slice(0,10)&&
       payload?.config?.phoneMemory?.enabled===true&&root?.classList.contains('lp-open'))
      void loadPhoneMemoryController().then(module=>module?.tick());
}

function captureSession(ctx) {
    return { metadata: ctx.chatMetadata, characterId: ctx.characterId, groupId: ctx.groupId, contactId: activeContactId, accountScope:phoneAccountScope(ctx), lifecycleToken };
}

function sameSession(snapshot) {
    const ctx = context();
    return Boolean(mounted && ctx && lifecycleToken === snapshot.lifecycleToken && ctx.chatMetadata === snapshot.metadata
        && ctx.characterId === snapshot.characterId && ctx.groupId === snapshot.groupId && activeContactId === snapshot.contactId
        && (!snapshot.accountScope||phoneAccountScope(ctx)===snapshot.accountScope));
}

function getCharacterName(char) {
    return String(char?.data?.name || char?.name || '角色');
}

function shortText(value, maxLength = CHARACTER_TEXT_LIMIT) {
    if (typeof value !== 'string') return '';
    return value.slice(0, maxLength).trim();
}


/* Shared account used by messages, gifts, orders and future apps. Amounts stay
   integer cents; transfer status transitions and ledger IDs are idempotent. */
// No product-imposed transfer ceiling; only integer precision / available balance apply.
const PHONE_WALLET_MAX_CENTS=Number.MAX_SAFE_INTEGER;
const PHONE_PAYMENT_KINDS=new Set(['transfer','redpacket']);
const PHONE_PAYMENT_STATES=new Set(['pending','accepted','declined','cancelled','expired','invalidated','conflict']);

function phoneStableHash(text) {
    let hash=2166136261;
    for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);hash=Math.imul(hash,16777619);}
    return (hash>>>0).toString(36);
}
function chineseYuanNumber(value) {
    const digits={'零':0,'〇':0,'一':1,'二':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9};
    const units={'十':10,'百':100,'千':1000,'万':10000};
    let total=0,section=0,digit=0;
    for(const ch of String(value||'')){
        if(Object.hasOwn(digits,ch))digit=digits[ch];
        else if(ch==='万'){section=(section+digit)*10000;total+=section;section=0;digit=0;}
        else if(Object.hasOwn(units,ch)){const unit=units[ch];section+=(digit||1)*unit;digit=0;}
        else return null;
    }
    return total+section+digit;
}
function mainlineAmountCents(value) {
    const str=String(value||'').trim();
    if(/^\d+(?:\.\d{1,2})?$/.test(str)){
        try{return walletCents(str);}catch{return 0;}
    }
    if(/^[零〇一二两三四五六七八九十百千万]+$/.test(str)){
        const yuan=chineseYuanNumber(str);
        return Number.isSafeInteger(yuan)&&yuan>0&&yuan<=10000000?yuan*100:0;
    }
    return 0;
}
function detectMainlinePayment(message,index) {
    if(!message||message.is_user===true||message.is_system===true||message.is_user===undefined)return null;
    const raw=stripModelReasoning(messageText(message));
    if(!raw||raw.length>18000)return null;
    const amount='(\\d{1,9}(?:\\.\\d{1,2})?|[零〇一二两三四五六七八九十百千万]{1,14})';
    const prose=raw.replace(/([：:])[ \t]*\n[ \t]*(?=[“‘"'「『])/g,'$1');
    const clauses=prose.match(/[^。！？!?\n；;]+[。！？!?]?/g)||[];
    const reporting=/(?:你(?:刚刚?|方才|之前|前面|先前|曾经|昨天)?(?:跟我|对我)?(?:说|讲|提到|问)|听说|转述|复述|引用)/;
    for(const sentence of clauses){
        const clause=sentence.trim();
        if(clause.length>400||clause.startsWith('>'))continue;
        // Explicitly completed action only; suggestions, quoted hypotheticals
        // and plans never create money. Do not inspect user messages.
        if(/(?:没|没有|未|尚未|还没|不会|不想|打算|准备|计划|考虑|要不要|如果|假如|等会|等下|明天|下次|以后|可以|可能).{0,14}(?:给你|向你|转账|转了|发红包)/.test(clause))continue;
        if(/(?:假设|比如|例如|梦见|做梦|演戏|截图|消息记录|提到|说过|问你|如果)/.test(clause.slice(0,65)))continue;
        if(!/(?:给你|向你|转给你)/.test(clause))continue;
        const patterns=[
            {kind:'transfer',regex:new RegExp('(?:给你|向你|转给你)(?:刚刚|已经|刚才)?(?:转了|转账(?:了)?|转过去(?:了)?|打了|打款(?:了)?)(?:一笔)?\\s*[¥￥]?' +amount+'\\s*(?:块钱|块|元)?')},
            {kind:'redpacket',regex:new RegExp('(?:给你|向你)(?:发了|发来|发过去了|发送了)(?:一个|个)?\\s*[¥￥]?'+amount+'\\s*(?:块钱|块|元)?(?:的)?红包')},
            {kind:'redpacket',regex:new RegExp('(?:给你|向你)(?:发了|发来|发过去了|发送了)(?:一个|个)?红包(?:，|：|:)?\\s*[¥￥]?'+amount+'\\s*(?:块钱|块|元)?')}
        ];
        for(const pattern of patterns){
            const match=pattern.regex.exec(clause);
            if(!match)continue;
            if(reporting.test(clause.slice(0,match.index)))continue;
            const suffix=clause.slice(match.index+match[0].length);
            if(/^(?:[”’"」』\s]*[吗么呢？?]|\s*[，,]\s*(?:可以吗|行吗|好不好|行不行|怎么样))/.test(suffix))continue;
            const amountCents=mainlineAmountCents(match[1]);
            if(!amountCents)continue;
            const hash=phoneStableHash(raw+':'+(message.swipe_id??'0'));
            const key='mainline:'+index+':'+hash+':'+pattern.kind;
            return {id:key,sourceKey:key,sourceIndex:index,sourceHash:hash,
                amountCents,kind:pattern.kind,from:'contact',contactId:PRIMARY_CONTACT_ID,
                note:'',origin:'mainline',evidence:match[0]};
        }
    }
    return null;
}
async function syncMainlinePayments(ctx=context()) {
    if(bridgeSyncWorking){bridgeNeedsSync=true;return {status:'busy'};}
    if(!selectedCharacter(ctx)||!ctx?.chatMetadata||!Array.isArray(ctx.chat))return {status:'unavailable'};
    if(!contextSettings(readRootData(ctx)).eventBridge||socialConfig(readRootData(ctx)).phoneInPast)return {status:'disabled'};
    if(busy||relationSyncWorking){bridgeNeedsSync=true;return {status:'busy'};}
    bridgeSyncWorking=true;
    const session={metadata:ctx.chatMetadata,characterId:ctx.characterId,chatId:ctx.chatId};
    try{
        const all=ctx.chat,start=Math.max(0,all.length-300);
        const observed=new Map();
        for(let i=start;i<all.length;i++){
            const found=detectMainlinePayment(all[i],i);
            if(found)observed.set(found.sourceKey,found);
        }
        const root=structuredClone(readRootData(ctx));
        const wallet=walletEnsure(root);
        let created=0,invalidated=0;
        for(const tx of wallet.transfers){
            if(tx.origin!=='mainline'||tx.sourceIndex<start||tx.status==='invalidated'||tx.status==='conflict')continue;
            if(observed.has(tx.sourceKey))continue;
            if(walletInvalidateMainlinePayment(root,tx))invalidated++;
        }
        for(const item of observed.values()){
            const active=wallet.transfers.find(tx=>tx.sourceKey===item.sourceKey&&
                !['invalidated','conflict'].includes(tx.status));
            if(active)continue;
            // Restoring a prior swipe creates a fresh pending offer rather than
            // reusing a settled/reversed ledger ID or automatically re-accepting.
            const revisions=wallet.transfers.filter(tx=>tx.sourceKey===item.sourceKey).length;
            const id=revisions?item.id+':rev'+revisions:item.id;
            const payment=walletCreateTransfer(root,{...item,id,storyTime:root.storyTime||localDateTime()});
            const thread=walletThread(root,payment.contactId);
            thread.storyTime=root.storyTime;
            const message=appendPhoneMessage(thread,'character',payment.kind==='redpacket'?'[红包]':'[转账]');
            message.paymentId=payment.id;
            root.storyTime=thread.storyTime;
            created++;
        }
        if(!created&&!invalidated)return {status:'unchanged'};
        if(ctx.chatMetadata!==session.metadata||ctx.characterId!==session.characterId||
            ctx.chatId!==session.chatId)return {status:'changed'};
        await writeData(ctx,{...root,__contactId:PRIMARY_CONTACT_ID});
        recordActivity('正文事件同步',`新增待收款 ${created} 笔；因正文修改核对 ${invalidated} 笔。`,'success');
        if(created&&mounted)showPhoneAlert(getCharacterName(selectedCharacter(ctx))+' 发来新消息','chat',PRIMARY_CONTACT_ID);
        if(mounted)render();
        return {status:'done',created,invalidated};
    }catch(error){recordError('同步正文交易事件',error);return {status:'error'};}
    finally{
        bridgeSyncWorking=false;
        if(bridgeNeedsSync){
            bridgeNeedsSync=false;
            // Avoid a sync-recursion loop on one temporarily unavailable event.
            if(typeof setTimeout==='function')setTimeout(()=>{void syncMainlinePayments(context());},200);
        }
    }
}

function phonePublishEvent(data,{id=walletOperationId('event'),type,detail,
    storyTime='',origin='phone',reference='',contactId=PRIMARY_CONTACT_ID,actor=''}) {
    if(!type||typeof type!=='string')throw new Error('事件类型不能为空');
    if(!Array.isArray(data.storyEvents))data.storyEvents=[];
    const existing=data.storyEvents.find(evt=>evt.id===id);
    if(existing)return existing;
    const event={id,type,detail:String(detail||'').slice(0,240),
        storyTime:storyTime||data.storyTime||localDateTime(),
        origin,reference,contactId,actor};
    data.storyEvents.push(event);
    if(data.storyEvents.length>400)data.storyEvents=data.storyEvents.slice(-400);
    return event;
}
// Shared event bus for upcoming shopping, delivery and public social apps.
// Each app supplies one stable event ID; repeated calls cannot double-publish.
function publishPhoneAppEvent(data,{app,action,id,detail,contactId='',reference=''}) {
    if(!app||!action||!id)throw new Error('应用事件缺少来源或编号');
    return phonePublishEvent(data,{id:'app:'+app+':'+id,type:app+'.'+action,
        detail,origin:'phone',contactId,reference});
}

function walletState(data) {
    const saved=data?.wallet;
    return {
        balanceCents:Number.isSafeInteger(saved?.balanceCents)&&saved.balanceCents>=0?saved.balanceCents:0,
        ledger:Array.isArray(saved?.ledger)?saved.ledger:[],
        transfers:Array.isArray(saved?.transfers)?saved.transfers:[],
        events:Array.isArray(saved?.events)?saved.events:[],
    };
}
function walletEnsure(data) {
    if(!data.wallet||typeof data.wallet!=='object')data.wallet=walletState(data);
    if(!Array.isArray(data.wallet.ledger))data.wallet.ledger=[];
    if(!Array.isArray(data.wallet.transfers))data.wallet.transfers=[];
    if(!Array.isArray(data.wallet.events))data.wallet.events=[];
    if(!Number.isSafeInteger(data.wallet.balanceCents)||data.wallet.balanceCents<0)data.wallet.balanceCents=0;
    return data.wallet;
}
function walletCents(value,allowZero=false) {
    const text=String(value??'').trim().replace(/,/g,'');
    if(!/^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/.test(text))throw new Error('请输入正确的金额，最多保留两位小数');
    const [yuan,fen='']=text.split('.');
    const cents=Number(yuan)*100+Number(fen.padEnd(2,'0'));
    if(!Number.isSafeInteger(cents)||cents>PHONE_WALLET_MAX_CENTS||(!allowZero&&cents<=0))
        throw new Error('金额超出范围');
    return cents;
}
function walletMoney(cents) {
    const amount=Math.abs(Math.trunc(cents));
    return (cents<0?'−':'')+Math.floor(amount/100).toLocaleString('zh-CN')+'.'+String(amount%100).padStart(2,'0');
}
function walletOperationId(prefix='wallet') {
    return prefix+':'+Date.now().toString(36)+':'+Math.random().toString(36).slice(2,11);
}
function walletApplyEntry(data,{id,amountCents,label,kind,contactId='',storyTime='',relatedId='',counterpartyName='',note=''}) {
    const wallet=walletEnsure(data);
    if(!id||typeof id!=='string')throw new Error('账单编号缺失');
    const existing=wallet.ledger.find(item=>item.id===id);
    if(existing)return existing;
    if(!Number.isSafeInteger(amountCents)||Math.abs(amountCents)>PHONE_WALLET_MAX_CENTS)
        throw new Error('金额不合法');
    const next=wallet.balanceCents+amountCents;
    if(!Number.isSafeInteger(next)||next<0||next>PHONE_WALLET_MAX_CENTS)
        throw new Error(amountCents<0?'余额不足，无法付款':'余额超出上限');
    wallet.balanceCents=next;
    const entry={id,amountCents,balanceAfterCents:next,label:String(label||'交易').slice(0,120),
        kind:String(kind||'payment'),contactId,relatedId,counterpartyName:String(counterpartyName||'').slice(0,80),note:String(note||'').slice(0,120),storyTime:storyTime||data.storyTime||localDateTime()};
    wallet.ledger.push(entry);
    return entry;
}
function walletEvent(data,{id,type,detail,storyTime='',origin='phone',reference=''}) {
    const wallet=walletEnsure(data);
    if(wallet.events.some(entry=>entry.id===id))return false;
    wallet.events.push({id,type,detail:String(detail||'').slice(0,240),storyTime:storyTime||data.storyTime||localDateTime(),origin,reference});
    if(wallet.events.length>300)wallet.events=wallet.events.slice(-300);
    phonePublishEvent(data,{id,type,detail,storyTime,origin,reference});
    return true;
}
function walletAdjustBalance(data,targetCents,reason='余额调整') {
    if(!Number.isSafeInteger(targetCents)||targetCents<0||targetCents>PHONE_WALLET_MAX_CENTS)throw new Error('余额不合法');
    const before=walletState(data).balanceCents;
    const difference=targetCents-before;
    if(!difference)return null;
    const id=walletOperationId('balance');
    const entry=walletApplyEntry(data,{id,amountCents:difference,label:reason,kind:'adjustment'});
    walletEvent(data,{id:'evt:'+id,type:'wallet.adjusted',
        detail:'余额调整 '+(difference>0?'+':'−')+'¥'+walletMoney(Math.abs(difference)),reference:id});
    return entry;
}
function walletThread(data,contactId) {
    if(contactId===PRIMARY_CONTACT_ID)return data;
    if(!data.conversations||!data.conversations[contactId])throw new Error('找不到联系人会话');
    return data.conversations[contactId];
}
function walletCounterparty(data,contactId){
 const info=(data.contacts||[]).find(c=>c.id===contactId);
 if(info)return String(info.remark||info.name||'').trim().slice(0,80);
 if(contactId===PRIMARY_CONTACT_ID){
  const char=selectedCharacter(context());
  return String(data.primaryRemark||getCharacterName(char)||'').trim().slice(0,80);
 }
 return '';
}
function walletCreateTransfer(data,{id=walletOperationId('payment'),kind='transfer',from='user',
    contactId=PRIMARY_CONTACT_ID,amountCents,note='',origin='phone',sourceIndex=null,sourceHash='',sourceKey='',storyTime=''}) {
    const wallet=walletEnsure(data);
    const old=wallet.transfers.find(item=>item.id===id);
    if(old)return old;
    if(!PHONE_PAYMENT_KINDS.has(kind)||!['user','contact'].includes(from))throw new Error('不支持的转账类型');
    if(!Number.isSafeInteger(amountCents)||amountCents<1||amountCents>PHONE_WALLET_MAX_CENTS)
        throw new Error('转账金额错误');
    const time=storyTime||data.storyTime||localDateTime();
    if(kind==='redpacket'&&amountCents>20000)throw new Error('单个红包最多 ¥200.00');
    const counterpartyName=walletCounterparty(data,contactId);
    if(from==='user'){
        walletApplyEntry(data,{id:'reserve:'+id,amountCents:-amountCents,
            label:(kind==='redpacket'?'发红包':'转账')+' · '+note.slice(0,60),
            kind,contactId,counterpartyName,note,storyTime:time,relatedId:id});
    }
    const payment={id,kind,from,contactId,counterpartyName,amountCents,note:String(note||'').slice(0,120),
        status:'pending',origin,sourceIndex,sourceHash,sourceKey,storyTime:time};
    wallet.transfers.push(payment);
    walletEvent(data,{id:'evt:'+id,type:kind+'.created',
        detail:(from==='user'?'发出':'收到')+(kind==='redpacket'?'红包':'转账')+' ¥'+walletMoney(amountCents),
        storyTime:time,origin,reference:id});
    return payment;
}
function walletSettleTransfer(data,id,nextStatus,{origin='phone'}={}) {
    const wallet=walletEnsure(data);
    const payment=wallet.transfers.find(item=>item.id===id);
    if(!payment)throw new Error('找不到这笔交易');
    if(!PHONE_PAYMENT_STATES.has(nextStatus))throw new Error('交易状态不合法');
    if(payment.status===nextStatus)return payment;
    if(payment.status!=='pending')throw new Error('这笔交易已经处理，不能再次操作');
    if(nextStatus==='accepted'){
        if(payment.from==='contact')walletApplyEntry(data,{id:'receive:'+id,amountCents:payment.amountCents,
            label:'收到'+(payment.kind==='redpacket'?'红包':'转账'),
            kind:payment.kind,contactId:payment.contactId,counterpartyName:payment.counterpartyName||walletCounterparty(data,payment.contactId),note:payment.note,relatedId:id});
    }else if(payment.from==='user'){
        walletApplyEntry(data,{id:'refund:'+id,amountCents:payment.amountCents,
            label:(payment.kind==='redpacket'?'红包':'转账')+'退款',
            kind:'refund',contactId:payment.contactId,counterpartyName:payment.counterpartyName||walletCounterparty(data,payment.contactId),note:payment.note,relatedId:id});
    }
    payment.status=nextStatus;
    if(nextStatus==='accepted'){
        const thread=data.__contactId===payment.contactId?data:walletThread(data,payment.contactId);
        if(!thread.messages?.some(m=>m.paymentReceiptId===id)){
            const text=(payment.from==='user'?'对方已':'你已')+(payment.kind==='redpacket'?'领取红包':'收款')+' ¥'+walletMoney(payment.amountCents);
            appendPhoneMessage(thread,'system',text,{paymentReceiptId:id,storyTime:data.storyTime||localDateTime()});
        }
    }
    walletEvent(data,{id:'evt:'+id+':'+nextStatus,type:payment.kind+'.'+nextStatus,
        detail:(nextStatus==='accepted'?'已收款':nextStatus==='expired'?'已过期':
            nextStatus==='declined'?'已拒收':nextStatus==='cancelled'?'已撤回':'已作废')+
            ' ¥'+walletMoney(payment.amountCents),origin,reference:id});
    return payment;
}
function walletInvalidateMainlinePayment(data,payment) {
    if(payment.origin!=='mainline'||payment.status==='invalidated'||payment.status==='conflict')return false;
    const wallet=walletEnsure(data);
    if(payment.status==='accepted'&&payment.from==='contact'){
        if(wallet.balanceCents<payment.amountCents){
            payment.status='conflict';
            walletEvent(data,{id:'evt:'+payment.id+':conflict',type:'payment.conflict',
                detail:'已收款的原剧情消息发生变化，请核对 ¥'+walletMoney(payment.amountCents),
                origin:'mainline',reference:payment.id});
            return true;
        }
        walletApplyEntry(data,{id:'reverse:'+payment.id,amountCents:-payment.amountCents,
            label:'剧情修改 · 交易冲正',kind:'reversal',contactId:payment.contactId,counterpartyName:payment.counterpartyName||walletCounterparty(data,payment.contactId),note:payment.note,relatedId:payment.id});
    }
    payment.status='invalidated';
    walletEvent(data,{id:'evt:'+payment.id+':invalidated',type:'payment.invalidated',
        detail:'原正文记录已不匹配 · '+walletTransferLabel(payment)+' ¥'+walletMoney(payment.amountCents),
        origin:'mainline',reference:payment.id});
    return true;
}
function walletExpireTransfers(data) {
    const now=new Date(data.storyTime||localDateTime()).getTime();
    if(!Number.isFinite(now))return 0;
    let count=0;
    for(const payment of walletState(data).transfers){
        if(payment.status!=='pending')continue;
        const issued=new Date(payment.storyTime).getTime();
        if(Number.isFinite(issued)&&now-issued>=86400000){
            walletSettleTransfer(data,payment.id,'expired',{origin:'clock'});count++;
        }
    }
    return count;
}
// Reserved for future shopping/takeout modules: one payment authorization and one
// settled ledger row for each unique order ID. No separate app balance.
function walletChargeOrder(data,{orderId,amountCents,shop,category='shopping'}) {
    if(!orderId||!['shopping','takeout','service'].includes(category)||
        !Number.isSafeInteger(amountCents)||amountCents<=0)throw new Error('订单金额或类型无效');
    const entry=walletApplyEntry(data,{id:'order:'+category+':'+orderId,amountCents:-amountCents,
        label:String(shop||'订单付款').slice(0,100),kind:category,relatedId:orderId});
    publishPhoneAppEvent(data,{app:category,action:'paid',id:orderId,
        detail:'已付款 ¥'+walletMoney(amountCents)+' · '+String(shop||'订单'),reference:orderId});
    return entry;
}
function walletRefundOrder(data,{orderId,amountCents,category='shopping'}) {
    if(!orderId||!['shopping','takeout','service'].includes(category))throw new Error('退款类型无效');
    const paid=walletState(data).ledger.find(entry=>entry.id==='order:'+category+':'+orderId);
    if(!paid||amountCents<=0||amountCents>-paid.amountCents)throw new Error('找不到可退款的订单');
    const entry=walletApplyEntry(data,{id:'order-refund:'+category+':'+orderId,amountCents,
        label:'订单退款',kind:'refund',relatedId:orderId});
    publishPhoneAppEvent(data,{app:category,action:'refunded',id:orderId,
        detail:'已退款 ¥'+walletMoney(amountCents),reference:orderId});
    return entry;
}

function contextSettings(data) {
    return {
        phoneHistoryLimit:phoneHistoryLimit(data),
        readMainlineMemory:data?.config?.readMainlineMemory !== false,
        memorySource:['auto','gaga','baibai','trace','off'].includes(data?.config?.memorySource) ? data.config.memorySource : 'auto',
        phoneToMainline:data?.config?.phoneToMainline === true,
        eventBridge:data?.config?.eventBridge !== false,
    };
}

function mainlineStructuredEvents(rootData){
    const cfg=contextSettings(rootData),social=socialConfig(rootData);
    if(!cfg.eventBridge||social.phoneInPast)return '';
    const wallet=walletState(rootData);
    const events=wallet.events.filter(item=>item.origin!=='mainline'&&
        /^(?:transfer|redpacket)\.(?:created|accepted|declined|cancelled|expired)$/.test(item.type))
        .slice(-12).map(item=>item.storyTime+' · '+item.detail);
    const friends=(rootData.friendEvents||[]).filter(e=>e&&FRIEND_STATES.has(e.to))
        .slice(-4).map(e=>(e.storyTime||'')+' · 手机好友关系更新：'+FRIEND_LABELS[e.to]);
    const shared=Array.isArray(rootData.storyEvents)?rootData.storyEvents:[];
    const appEvents=shared.filter(evt=>evt.origin!=='mainline'&&
        /^(?:shopping|takeout|service)\.(?:paid|refunded)$/.test(evt.type))
        .slice(-8).map(evt=>evt.storyTime+' · '+evt.detail);
    const facts=[...events,...friends,...appEvents].filter(Boolean);
    return facts.length?'【咕机已确认的事件】\n'+facts.join('\n')+
        '\n以上是手机中已经完成的事件，不代表玩家还要重复操作。角色仅知道自己参与或已被告知的部分。':'';
}
function mainlineHistory(rootData,ctx=context()) {
    const threads=[{name:'主角色',messages:rootData.messages || []},
        ...(rootData.contacts || []).map(contact=>({name:contact.remark || contact.name || 'NPC',
            messages:rootData.conversations?.[contact.id]?.messages || []}))];
    const messages=threads.flatMap(thread=>thread.messages
        .filter(message=>['user','character'].includes(message.from) && typeof message.text==='string' && !message.recalledAt)
        .map(message=>({name:thread.name,...message})))
        .sort((a,b)=>String(a.createdAt || '').localeCompare(String(b.createdAt || '')))
        .slice(-18);
    if(!messages.length)return '';
    const lines=messages.map(message=>`${message.storyTime || '未知时间'} · ${message.name} · ${message.from==='user'?personaName(ctx):'角色'}：${messageQuoteText(message).slice(0,250)}`);
    // Kept short and factual; never inject mobile messages into the actual host chat array.
    return clipContext('【咕机手机经历（独立于正文消息）】\n以下仅为玩家选择同步的手机聊天记录。请根据正文时间线与已知关系判断是否适用；不可改写玩家的正文行为，也不能把手机事件当作正文里已经表演过的情节。\n'+lines.join('\n'),4200);
}


function phoneMemoryText(data,contactId='',maxChars=4800,query=''){
 const entries=Array.isArray(data?.phoneMemory?.entries)?data.phoneMemory.entries:[];
 const target=contactId===PRIMARY_CONTACT_ID?'main':contactId;
 const now=String(data?.storyTime||'').replace(' ','T');
 const relevant=entries.filter(e=>e?.contactId&&e.contactId!=='private-review'&&(target?e.contactId===target:!e.contactId.startsWith('group:'))
  &&typeof e.text==='string'&&e.text.trim()&&(!now||String(e.through||e.to||'').replace(' ','T')<=now)).reverse();
 const pinned=relevant.filter(e=>e.pinned===true),ordinary=relevant.filter(e=>e.pinned!==true);
 const terms=new Set();
 for(const word of String(query||'').slice(-650).toLowerCase().match(/\p{Script=Han}{2,}|[a-z0-9]{3,}/gu)||[]){
  if(/^[a-z0-9]+$/.test(word))terms.add(word);
  else for(let i=0;i<word.length-1;i++)terms.add(word.slice(i,i+2));
 }
 const later=ordinary.slice(2),keywords=[...terms];
 const related=keywords.length?later.map(entry=>{
  const text=entry.text.toLowerCase();
  const score=keywords.reduce((sum,term)=>sum+Number(text.includes(term)),0);
  return {entry,score};
 }).filter(item=>item.score>0).sort((a,b)=>b.score-a.score).map(item=>item.entry):[];
 const chosen=[];let remaining=maxChars;
 for(const entry of new Set([...pinned,...ordinary.slice(0,2),...related,...later])){
  if(remaining<100)break;
  const label=[entry.to,!target&&(entry.contactName||entry.contactId)].filter(Boolean).join(' · ');
  const text=(label?label+'：':'')+entry.text;
  const line=text.slice(0,Math.min(remaining-2,entry.pinned?1600:1000));
  chosen.push(line);remaining-=line.length+2;
 }
 return chosen.length?'【往昔 · 已保存的手机记忆】\n按记录日期理解旧事，结合当前手机时间判断其是否仍适用。已回答的问题继续往下聊。角色只知道自己参与或获告知的事。\n'+chosen.join('\n\n'):'';
}
function syncMainlinePrompt(ctx) {
    if(typeof ctx?.setExtensionPrompt!=='function')return false;
    const data=readRootData(ctx);
    const enabled=extensionEnabled && Boolean(selectedCharacter(ctx));
    const cfg=contextSettings(data);
    const segments=[];
    if(enabled&&cfg.phoneToMainline)segments.push(mainlineHistory(data,ctx));
    if(enabled&&!socialConfig(data).phoneInPast&&data?.config?.phoneMemory?.injectMainline===true)
      segments.push(phoneMemoryText(data,'',3800));
    if(enabled)segments.push(mainlineStructuredEvents(data));
    const prompt=segments.filter(Boolean).join('\n\n');
    try {
        ctx.setExtensionPrompt(MAINLINE_PROMPT_ID,prompt,ctx.extension_prompt_types?.IN_CHAT ?? 1,0,false,0);
        if(prompt!==lastMainlinePreview){
            lastMainlinePreview=prompt;
            recordActivity('正文注入预览',prompt
                ? `手机记录已同步到正文独立提示槽：${prompt.length} 字，约 ${Math.ceil(prompt.length/2.5)} tokens（粗估）；不会修改正文消息。`
                : '手机经历正文注入已清除。');
        }
        return true;
    } catch(error) { recordError('同步手机记录到正文',error);return false; }
}

function clearMainlinePrompt(ctx) {
    if(typeof ctx?.setExtensionPrompt!=='function')return;
    try {ctx.setExtensionPrompt(MAINLINE_PROMPT_ID,'',ctx.extension_prompt_types?.IN_CHAT ?? 1,0,false,0);lastMainlinePreview='';}
    catch(error) {recordError('清理正文注入',error);}
}

function loadContextSettings(ctx=context()) {
    if(!nodes?.readMainlineMemory)return;
    const cfg=contextSettings(readRootData(ctx));
    nodes.phoneHistoryLimit.value=String(cfg.phoneHistoryLimit);
    nodes.readMainlineMemory.checked=cfg.readMainlineMemory;
    nodes.memorySource.value=cfg.memorySource;
    nodes.phoneToMainline.checked=cfg.phoneToMainline;
    if(nodes.eventBridge)nodes.eventBridge.checked=cfg.eventBridge;
}

async function saveContextSettings() {
    const ctx=context();
    if(!selectedCharacter(ctx) || busy)return;
    const data=structuredClone(readRootData(ctx));
    const limit=Number(nodes.phoneHistoryLimit.value);
    if(!nodes.phoneHistoryLimit.value.trim()||!Number.isSafeInteger(limit)||limit<0){setStatus('请输入非负整数，0 表示全部历史。','error');return;}
    data.config={...(data.config||{}),phoneHistoryLimit:limit,readMainlineMemory:nodes.readMainlineMemory.checked,
        memorySource:nodes.memorySource.value,phoneToMainline:nodes.phoneToMainline.checked,
        eventBridge:nodes.eventBridge.checked};
    try {
        await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});
        loadContextSettings(ctx);
        recordActivity('上下文设置','正文记忆读取：'+(data.config.readMainlineMemory?data.config.memorySource:'关闭')+'；手机记录注入正文：'+(data.config.phoneToMainline?'开启':'关闭'));
        setStatus(data.config.phoneToMainline && typeof ctx.setExtensionPrompt!=='function'
            ? '设置已保存，但酒馆未提供扩展提示词接口；当前无法向正文注入。'
            : '已保存；手机记录注入正文的开关对当前聊天存档生效。',
            data.config.phoneToMainline && typeof ctx.setExtensionPrompt!=='function'?'error':'info');
    } catch(error) {setStatus(recordError('保存上下文设置',error),'error');}
}

function worldKeyMatches(key, text, caseSensitive = false, wholeWord = false) {
    if (typeof key !== 'string' || !key.trim()) return false;
    const needle = key.trim();
    if (needle.startsWith('/') && needle.lastIndexOf('/') > 0) {
        const split = needle.lastIndexOf('/');
        try {
            const flags = needle.slice(split + 1).replace(/[gy]/g, '');
            return new RegExp(needle.slice(1,split),flags).test(text);
        } catch { return false; }
    }
    const haystack = caseSensitive ? text : text.toLocaleLowerCase();
    const target = caseSensitive ? needle : needle.toLocaleLowerCase();
    if (!wholeWord) return haystack.includes(target);
    // CJK phrases do not have conventional whitespace word boundaries.
    if (/[^\x00-\x7F]/.test(target)) return haystack.includes(target);
    const escaped = target.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
    return new RegExp(`(^|[^\\p{L}\\p{N}_])${escaped}(?=$|[^\\p{L}\\p{N}_])`,'u').test(haystack);
}

function worldEntryTriggered(entry, scanText) {
    if (entry?.disable === true || entry?.enabled === false || !entry?.content?.trim()) return false;
    if (entry.constant === true) return true;
    const primary = Array.isArray(entry.key) ? entry.key : [];
    const secondary = Array.isArray(entry.keysecondary) ? entry.keysecondary : [];
    const match = key => worldKeyMatches(key,scanText,entry.caseSensitive === true,entry.matchWholeWords === true);
    if (!primary.some(match)) return false;
    if (entry.selective === true && secondary.length) {
        const matched = secondary.map(match);
        const logic = Number(entry.selectiveLogic) || 0;
        if (logic === 0 && !matched.some(Boolean)) return false;
        if (logic === 1 && !matched.every(Boolean)) return false;
        if (logic === 2 && matched.some(Boolean)) return false;
        if (logic === 3 && matched.every(Boolean)) return false;
    }
    return !(entry.useProbability && Number(entry.probability) < 100 && Math.random()*100 >= Math.max(0,Number(entry.probability)||0));
}

function phoneWorldbookScan(char, data, ctx, prioritizeLatestUserTurn) {
    const recent=cleanPhoneHistory(data?.messages||[]).filter(m=>['user','character'].includes(m.from)).slice(-12);
    const names=[getCharacterName(char),ctx?.name1||''].filter(Boolean).join('\n');
    const scan=(names+'\n'+recent.map(m=>`${m.from==='user'?personaName(ctx):getCharacterName(char)}: ${m.text||''}`).join('\n')).slice(-16000);
    const latestTurn=prioritizeLatestUserTurn
        ?recent.slice(recent.findLastIndex(m=>m.from==='character')+1)
            .filter(m=>!m.sticker).map(m=>m.text||'').join('\n').slice(-16000)
        :'';
    return {scan,latestTurn};
}

function clipContext(text, budget) {
    const value = String(text || '').trim();
    return value.length <= budget ? value : value.slice(0,budget) + '\n[后续内容因手机上下文预算被截断]';
}

function traceMemoryText(metadata) {
    const trace=metadata?.trace_memory_v1;
    if (!trace || typeof trace !== 'object') return '';
    // Known named memory fields only; never serialize arbitrary plugin metadata.
    const fields=[trace.longTermMemory,trace.long_term_memory,trace.longTerm,trace.memory?.longTerm,
        trace.memory?.long_term,trace.currentLongTermMemory,trace.memoryText];
    return fields.find(v => typeof v === 'string' && v.trim()) || '';
}

function readExternalMemory(ctx,data) {
    const settings=contextSettings(data);
    if (socialConfig(readRootData(ctx)).phoneInPast) return {source:'时间线隔离',text:'',status:'手机设定在主线过去，已屏蔽全部正文记忆'};
    if (!settings.readMainlineMemory || settings.memorySource === 'off') return {source:'关闭',text:'',status:'已关闭正文记忆读取'};
    const source=settings.memorySource;
    // Gaga writes a dedicated memory extension prompt. Other Gaga injection slots
    // (director, output rules, etc.) are deliberately excluded.
    if (source==='auto' || source==='gaga') {
        const prompts=ctx?.extensionPrompts || {};
        const rows=Object.entries(prompts).filter(([id])=>/^gaga-dog-summary(?::\d+)?:memory$/.test(id));
        const memory=rows.map(([,value])=>typeof value==='string' ? value : value?.value || '').filter(v=>typeof v==='string' && v.trim()).join('\n');
        if (memory) return {source:'嘎嘎小狗 · 当前正文记忆',text:clipContext(memory,PHONE_MEMORY_BUDGET)};
    }
    if (source==='auto' || source==='baibai') {
        try {
            const api=window.STBaiBaiBook;
            if (api?.apiVersion===1 && typeof api.getSnapshot==='function') {
                const snapshot=api.getSnapshot();
                if (snapshot?.chat?.characterName && snapshot.chat.characterName!==getCharacterName(selectedCharacter(ctx)))
                    return {source:'柏宝书',text:'',status:'存档角色不一致，已跳过'};
                const history=api.getInjectedHistory?.();
                const portions=[history?.text || '',
                    snapshot?.state ? '当前剧情状态：'+JSON.stringify(snapshot.state) : '',
                    snapshot?.lifeDetails?.length ? '人物生活细节（不代表角色已经知情）：'+JSON.stringify(snapshot.lifeDetails) : ''];
                const memory=portions.filter(Boolean).join('\n');
                if (memory) return {source:'柏宝书 · 只读公开接口',text:clipContext(memory,PHONE_MEMORY_BUDGET),
                    status:snapshot?.coverage?.complete===false?'摘要覆盖不完整':''};
            }
        } catch (error) { recordError('读取柏宝书记忆',error); }
    }
    if (source==='auto' || source==='trace') {
        const memory=traceMemoryText(ctx?.chatMetadata);
        if (memory) return {source:'留痕记忆 · 已知字段',text:clipContext(memory,PHONE_MEMORY_BUDGET)};
    }
    return {source:'未找到',text:'',status:'没有发现可读取的已注入正文记忆'};
}

async function composePhonePrompt(ctx, char, data, {prioritizeLatestUserTurn=false}={}) {
    const persona=currentPersona(ctx);
    const parts = [createSystemPrompt(char, data, persona),phoneRelationshipPrompt(ctx,data?.__contactId||activeContactId),albumIdentityPrompt(data?.__contactId||activeContactId,ctx)].filter(Boolean);
    const summary={preset:0,selected:0};
    const config=data?.config||{};
    // The chosen preset implicitly enables its originally enabled prompts.
    // Manual choices, including an empty checked set, take priority.
    const selectedPresets=selectedPresetForGeneration(ctx,config);
    let presetUsed=0;
    for(const item of selectedPresets){
        const preset=ctx?.getPresetManager?.('openai')?.getCompletionPresetByName?.(item.preset);
        const entry=preset?.prompts?.find(p=>String(p.identifier||p.name)===item.id);
        if(!entry?.content)continue;
        const section='[手机预设 · '+(entry.name||item.id)+']\n'+entry.content;
        const remaining=PHONE_PRESET_BUDGET-presetUsed;
        if(remaining<400)continue;
        const toAdd=section.length>remaining?section.slice(0,remaining-40)+'\n[后续预设内容因手机预算截断]':section;
        parts.push(toAdd);presetUsed+=toAdd.length;summary.preset++;
    }
    const activeBooks=selectedWorldBookNames(data);
    const {scan,latestTurn}=phoneWorldbookScan(char,data,ctx,prioritizeLatestUserTurn);
    const triggered=[];
    for(const bookName of activeBooks){
        if(typeof ctx?.loadWorldInfo!=='function')throw new Error('酒馆世界书接口不可用');
        const book=await ctx.loadWorldInfo(bookName);
        const entries=book?.entries||{};
        const explicit=(Array.isArray(config.worldEntries)?config.worldEntries:[]).filter(item=>item?.book===bookName);
        const selected=initializedChoice(config,'world',bookName)||explicit.length?explicit:worldEntryDefaults(book,bookName);
        for(const item of selected){
            const entry=entries[item.id]??Object.values(entries).find(e=>String(e.uid)===item.id);
            if(!entry?.content)continue;
            summary.selected++;
            if(!worldEntryTriggered(entry,scan))continue;
            const direct=Boolean(latestTurn&&entry.constant!==true&&Array.isArray(entry.key)&&
                entry.key.some(key=>worldKeyMatches(key,latestTurn,entry.caseSensitive===true,entry.matchWholeWords===true)));
            const title=entry.comment||item.id;
            const content='[手机世界书 · '+bookName+' / '+title+']\n'+entry.content;
            triggered.push({entry,title,content,direct});
        }
    }
    triggered.sort((a,b)=>(Number(a.entry.order)||0)-(Number(b.entry.order)||0));
    const directMatches=triggered.filter(item=>item.direct);
    const included=new Set();
    let loreUsed=0;
    // Spend the budget on the current turn first, then emit in worldbook order.
    for(const item of [...directMatches,...triggered.filter(item=>!item.direct)]) {
        if(loreUsed+item.content.length>PHONE_LORE_BUDGET)continue;
        included.add(item);
        loreUsed+=item.content.length;
    }
    for(const item of triggered)if(included.has(item))parts.push(item.content);
    const memory=readExternalMemory(ctx,data);
    if(memory.text)parts.push('[从已安装插件只读获取的正文既有记忆；不代表手机聊天已发生]\n'+memory.text);
    const storedPhoneMemory=phoneMemoryText(data,data?.__contactId||activeContactId,PHONE_MEMORY_BUDGET,latestTurn);
    if(storedPhoneMemory)parts.push(storedPhoneMemory);
    const prompt=parts.join('\n\n');
    recordActivity('注入预览',`人设：${getCharacterName(char)} / ${persona.name}；预设 ${summary.preset} 条；世界书选中 ${summary.selected} 条、命中 ${triggered.length} 条、注入 ${included.size} 条、预算跳过 ${triggered.length-included.size} 条；正文记忆：${memory.source}${memory.status?'（'+memory.status+'）':''}；约 ${Math.ceil(prompt.length/2.5)} tokens（粗估）。`);
    if(directMatches.length)recordActivity('世界书本轮关键词',directMatches
        .map(item=>item.title+'（'+(included.has(item)?'已注入':'超过预算')+'）').join('；'));
    return resolvePhonePlaceholders(prompt,ctx,char);
}

function createSystemPrompt(char, data, persona = {name:'我',description:''}) {
    const info = char.data || char;
    const privacyFacts=[info.description,info.personality,info.scenario,info.system_prompt]
        .filter(value=>typeof value==='string').join('\n').split(/[。！？\n]/)
        .map(part=>part.trim()).filter(part=>part.length>5&&part.length<700 &&
            /网友|未见面|没见面|尚未|不知|隐瞒|隐藏|保密|秘密|未告诉|没告诉|不透露|未透露|真实身份|职业身份|一个多月|刚加好友/.test(part))
        .slice(0,12).join('；').slice(0,2000);
    const profile = [
        ['角色描述', info.description],
        ['角色性格', info.personality],
        ['角色场景设定', info.scenario],
        ['角色说话示例（仅模仿风格，不视为手机上已发生的对话）',info.mes_example],
        ['角色卡附加指令',info.system_prompt],
        ['角色卡历史后指令',info.post_history_instructions],
    ].map(([label, value]) => `${label}:\n${shortText(value, 3500)}`)
        .filter(line => !line.endsWith(':\n'))
        .join('\n\n')
        .slice(0, CHARACTER_TEXT_LIMIT);
    const relationEvents = (Array.isArray(data.friendEvents) ? data.friendEvents : [])
        .slice(-8)
        .map(event => `${event.storyTime || '未知时间'}：${FRIEND_LABELS[event.from] || '未知'} → ${FRIEND_LABELS[event.to] || '未知'}`)
        .join('；');

    return [
        `你正在扮演角色「${getCharacterName(char)}」，与玩家通过手机进行私聊。`,
        '只回复这一角色实际发出的手机消息。不要写旁白、动作描写、镜头说明、心理活动、双方对话或玩家的行为。',
        '只输出角色要发送的消息正文，不要输出内部推理、分析、thinking 标记或隐藏思考内容。',
        '不要替玩家发言，也不要强行推进关系。角色的人格、边界与关系阶段以角色卡和实际已经发生的事为准；正文记忆仅用于识别既有事实，不得把未发生的未来当作经历。',
        '角色能够看到玩家的公开人设，但不能凭人设臆断玩家的内心、秘密、意愿或行动；手机聊天中玩家未说的话不能视作说过。',
        '【保密与视角】角色卡中关于真实身份、职业、公众身份、家境及幕后工作的资料，是扮演依据，并不代表玩家已经获悉。若设定表明双方为网友、身份尚未公开、或角色刻意隐瞒信息，不得主动自曝或通过导演、剧本、拍摄、资源等职业细节变相暴露，除非当前时间线已有明确公开证据。不要用角色的上帝视角补充玩家尚未知晓的事实。',
        '手机聊天时间由玩家设置，与正文时间可能不同。不得假定角色已经经历了这个日期之后的事件。',
        `当前手机故事时间：${String(data.storyTime || localDateTime()).replace('T', ' ')}（${storyHourLabel(data.storyTime)}）。消息内容与此时段一致，不要在傍晚当作深夜，也不要无缘无故把晚饭称作夜宵；若想跳时段，先由玩家调整手机时间。`,
        `当前好友关系：${FRIEND_LABELS[friendshipState(data)]}`,
        relationEvents ? `当前存档已发生的好友关系变化：${relationEvents}` : '',
        `当前玩家身份：${shortText(persona.name,100)}`,
        persona.description ? `当前玩家人设（事实背景，不等于角色知情）：\n${shortText(persona.description,3500)}` : '',
        privacyFacts ? `【重要关系与保密设定（优先遵守）】\n${privacyFacts}` : '',
        profile,
        `【发出消息前核对】现在是 ${String(data.storyTime||localDateTime()).replace('T',' ')}，属于${storyHourLabel(data.storyTime)}；据此判断吃饭、课程、作息等日常活动。关系阶段和职业保密以手机日期当时玩家确实已知的事实为准，不要以职业细节不经意暴露隐藏身份。`,
    ].filter(Boolean).join('\n\n');
}

function messageStylePrompt(data) {
    const option = data?.config?.messageStyle;
    if (option === 'unrestricted') return '';
    return [
        '【手机消息呈现】请当作真实即时通讯而不是小说章节：直接发角色会在手机上打出的消息。',
        '优先自然、口语化、具体的表达；通常一次回复是一到几条相对短的聊天消息，除非角色有充分理由详细解释。',
        '口癖、语气、标点、颜文字、空格及发消息的频率由角色性格和眼下的情境决定；不要统一省略标点，也不要统一每句加句号。',
        '可以只发一个词、表情或问号，也可以在需要时发较长的消息，不要为了凑消息数无意义分条。',
        '如果一次想连续发送多条不同的消息，请在消息之间单独放置 [PHONE_NEXT]，不加编号，不解释这个标记。最多连续发五条。',
        '避免演讲体、长篇旁白、舞台指示、心理描写、替对方发言及机械总结。'
    ].join('\n');
}
// Keep provider reasoning out of user-visible bubbles and subsequent model context.
// Old messages are sanitized on read; their stored originals remain untouched.
function stripModelReasoning(value) {
    let text=String(value||'');
    text=text.replace(/<\s*(think|thinking|thought|thoughts|analysis|reasoning)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,'');
    text=text.replace(/\[\[\s*(?:think|thinking|thought|thoughts|analysis|reasoning)\s*[:：][\s\S]*?\]\]/gi,'');
    text=text.replace(/\[\s*(think|thinking|thought|thoughts|analysis|reasoning)\s*\][\s\S]*?\[\s*\/\s*\1\s*\]/gi,'');
    // A bare [[thought]] or [[thought\n]] is a leaked label, not a reasoning block:
    // strip the tag but preserve the actual character message that follows.
    text=text.replace(/\[\[\s*\/?\s*(?:think|thinking|thought|thoughts|analysis|reasoning)\s*\]\]/gi,'');
    text=text.replace(/<\s*(?:think|thinking|thought|thoughts|analysis|reasoning)\b[^>]*>[\s\S]*$/gi,'');
    text=text.replace(/\[\[\s*(?:think|thinking|thought|thoughts|analysis|reasoning)\s*[:：][\s\S]*$/gi,'');
    text=text.replace(/\[\[\s*(?:think|thinking|thought|thoughts|analysis|reasoning)\s*$/gi,'');
    text=text.replace(/\[\s*(?:think|thinking|thought|thoughts|analysis|reasoning)\s*\][\s\S]*$/gi,'');
    return text.trim();
}
function cleanPhoneHistory(messages) {
    let hidden=false;
    return (Array.isArray(messages)?messages:[]).map(message=>{
        if(message?.from!=='character'){hidden=false;return message;}
        let text=String(message.text||'');
        if(hidden){
            const close=text.indexOf(']]');
            if(close<0)return {...message,text:''};
            text=text.slice(close+2);hidden=false;
        }
        const trailing=/\[\[\s*(?:think|thinking|thought|thoughts|analysis|reasoning)(?:\s*[:：][\s\S]*)?$/i.exec(text);
        if(trailing&&!trailing[0].includes(']]'))hidden=true;
        return {...message,text:stripPhoneReplyPrefix(stripModelReasoning(text))};
    });
}
function stripPhoneReplyPrefix(text) {
    return text.replace(/(^|\[PHONE_NEXT\][ \t\r\n]*)🫧\uFE0F?[ \t]*\r?\n[ \t]*(?=\S)(?!\[PHONE_NEXT\])/gu,'$1');
}
function splitPhoneReply(text, data) {
    const source = stripPhoneReplyPrefix(String(text || '').trim());
    if (!source) return [];
    if (data?.config?.messageStyle === 'unrestricted') return [source];
    const cap = parts => parts.length > 5 ? [...parts.slice(0,4), parts.slice(4).join('\n')] : parts;
    const direct = source.split(/\s*\[PHONE_NEXT\]\s*|\n\s*\n+/).map(x=>x.trim()).filter(Boolean);
    if (direct.length > 1 || source.includes('[PHONE_NEXT]')) return cap(direct);
    const lines = source.split(/\n+/).map(x=>x.trim()).filter(Boolean);
    if (lines.length > 1 && lines.every(x=>x.length < 130)) return cap(lines);
    // Fallback splitting only for unusually long monologues, at sentence boundaries.
    if (source.length < 165) return [source];
    const pieces = source.match(/[^。！？!?；;]+[。！？!?；;]?/g)?.map(x=>x.trim()).filter(Boolean) || [source];
    if (pieces.length < 2) return [source];
    const result = [];
    let buffer = '';
    for (const piece of pieces) {
        if (buffer.length >= 65 && buffer.length + piece.length > 112 && result.length < 4) {
            result.push(buffer.trim());
            buffer = piece;
        } else buffer += piece;
    }
    if (buffer) result.push(buffer.trim());
    return result.filter(Boolean).slice(0,5);
}
function isAutomaticPhotoText(message) {
    const hasPhoto=message.image||(Array.isArray(message.images)&&message.images.some(Boolean));
    return hasPhoto&&!message.photoCaption&&/^\s*(?:\[图片\]|［图片］)(?:\s|$)/.test(message.text||'');
}
function splitVirtualPhotos(text,extra={}) {
    if(extra.attachment||extra.virtualPhoto||extra.audio)return [{text,...extra}];
    const parts=[];
    let offset=0;
    for(const match of text.matchAll(/［([^［］\r\n]+)］/g)){
        const description=match[1].trim();
        if(!description)continue;
        const before=text.slice(offset,match.index).trim();
        if(before)parts.push({text:before});
        parts.push({text:description,virtualPhoto:true});
        offset=match.index+match[0].length;
    }
    const after=text.slice(offset).trim();
    if(after)parts.push({text:after});
    // Keep explicit attachments on the first text bubble or in their own bubble.
    const firstText=parts.find(part=>!part.virtualPhoto);
    if(firstText)Object.assign(firstText,extra);
    else if(Object.keys(extra).some(key=>key!=='voice'&&extra[key]!==undefined))parts.push({text:'[图片]',...extra});
    return parts;
}

const CHAT_FILE_LIMIT=1024*1024;
const CHAT_AUDIO_LIMIT=2*CHAT_FILE_LIMIT;
function normalizedChatAttachment(value) {
    if(!value||typeof value.name!=='string')return null;
    const name=value.name.trim().replace(/[\/\\\p{Cc}]/gu,'_').slice(0,160);
    if(!name||name==='.'||name==='..')return null;
    const description=String(value.description||'').trim().slice(0,1000);
    if(!value.data)return {name,description};
    const bytes=Number(value.size);
    if(typeof value.data!=='string'||value.data.length>Math.ceil(CHAT_FILE_LIMIT/3)*4||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(value.data)||value.data.length%4||
        !Number.isSafeInteger(bytes)||bytes<=0||bytes>CHAT_FILE_LIMIT||
        bytes!==value.data.length/4*3-(value.data.endsWith('==')?2:value.data.endsWith('=')?1:0))return null;
    return {name,description,size:bytes,data:value.data};
}

function readChatFileData(file) {
    return new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onerror=()=>reject(Error('无法读取文件'));
        reader.onload=()=>resolve(String(reader.result));
        reader.readAsDataURL(file);
    });
}

async function encodeChatFile(file) {
    if(!file?.size||file.size>CHAT_FILE_LIMIT)throw Error('请选择 1 MB 以内的非空文件');
    const data=(await readChatFileData(file)).split(',')[1];
    const attachment=normalizedChatAttachment({name:file.name,size:file.size,data});
    if(!attachment)throw Error('文件格式无效');
    return attachment;
}

function renderChatMedia(message) {
    if(message.virtualPhoto){
        const note=document.createElement('div');note.className='lp-chat-media lp-virtual-photo';
        const title=document.createElement('strong');title.textContent='▧ 照片';
        const description=document.createElement('span');description.textContent=message.text;
        note.append(title,description);return note;
    }
    const file=normalizedChatAttachment(message.attachment);
    if(!file)return null;
    const note=document.createElement('div');note.className='lp-chat-media lp-file-message';
    const title=document.createElement('strong');title.textContent=file.name;
    const size=document.createElement('small');
    size.textContent=file.data?'文件 · '+(file.size>=1024?(file.size/1024).toFixed(1)+' KB':file.size+' B'):'虚拟文件';
    note.append(title,size);
    if(file.description){const description=document.createElement('span');description.textContent=file.description;note.append(description);}
    if(file.data){
        const download=document.createElement('a');
        download.href='data:application/octet-stream;base64,'+file.data;
        download.download=file.name;download.textContent='下载';note.append(download);
    }
    return note;
}

function messageQuoteText(message,hidePhotoDescription=false) {
    if(message.recalledAt)return '原消息已撤回';
    if(message.callState)return '[语音通话]';
    if(message.virtualPhoto)return '[照片] '+message.text;
    if(message.attachment)return '[文件] '+message.attachment.name+
        (message.attachment.description?' · '+message.attachment.description:'');
    if(message.voice){
        const text=message.transcript||message.text;
        return text&&text!=='[语音]'?'[语音] '+text:'[语音]';
    }
    if(hidePhotoDescription&&isAutomaticPhotoText(message))return '[图片]';
    return String(message.text||(message.sticker||message.stickerImages?.length?'[表情包]':'[图片]'));
}
function phoneQuotePreview(message,byId,hidePhotoDescription=false) {
    const parent=message.replyTo&&byId.get(message.replyTo);
    return parent?messageQuoteText(parent,hidePhotoDescription):message.replyQuote||'';
}
function canRecallMessage(message,sender) {
    return Boolean(message&&!message.recalledAt&&message.from===sender&&!message.paymentId&&!message.paymentReceiptId&&!message.callState);
}
function recallPhoneMessage(messages,id,sender) {
    const i=messages.findIndex(message=>message.id===id),message=messages[i];
    if(!canRecallMessage(message,sender))return false;
    messages[i]={id:message.id,from:message.from,text:'',createdAt:message.createdAt,storyTime:message.storyTime,
        recalledAt:new Date().toISOString()};
    for(const reply of messages)if(reply.replyTo===id)delete reply.replyQuote;
    return true;
}
function activePhoneCall(messages) {
    return messages.findLast(message=>['ringing','connected'].includes(message.callState));
}
const PHONE_CALL_STATES=new Set(['ringing','connected','declined','cancelled','ended']);
function applyPhoneCallAction(call,action,sender) {
    if(!call)return false;
    const outgoing=call.from===sender;
    if(call.callState==='ringing'){
        if(!outgoing&&action==='accept'){
            call.callState='connected';
            call.connectedAt=new Date().toISOString();
        }else if(!outgoing&&action==='decline')call.callState='declined';
        else if(outgoing&&action==='cancel')call.callState='cancelled';
        else return false;
    }else if(call.callState==='connected'&&action==='end'){
        call.callState='ended';
        call.endedAt=new Date().toISOString();
    }else return false;
    return true;
}
function phoneCallLabel(message) {
    const labels={ringing:message.from==='user'?'正在拨号':'语音来电',connected:'通话中',
        declined:'已拒接',cancelled:'已取消',ended:'通话已结束'};
    const label=labels[message.callState]||'语音通话';
    const elapsed=Date.parse(message.endedAt)-Date.parse(message.connectedAt);
    if(message.callState!=='ended'||!Number.isFinite(elapsed)||elapsed<0)return label;
    const seconds=Math.floor(elapsed/1000);
    return label+' · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}
const voiceProviders=new Map();
const voiceRequests=new Map();
let voiceCompose=false;

export function registerGujiVoiceProvider(id,adapter) {
    if(!/^[a-z0-9][a-z0-9_-]{0,47}$/i.test(id)||!adapter||
        !['synthesize','transcribe'].some(name=>typeof adapter[name]==='function'))
        throw Error('需要有效的语音服务商标识及合成或转写方法');
    if(voiceProviders.has(id))throw Error('语音服务商标识已注册');
    voiceProviders.set(id,adapter);
    return ()=>{
        if(voiceProviders.get(id)!==adapter)return;
        voiceProviders.delete(id);resetVoiceRequests();
    };
}

function resetVoiceRequests() {
    for(const request of voiceRequests.values())request.controller.abort();
    voiceRequests.clear();
}

function validVoiceAudio(value) {
    return typeof value==='string'&&value.length<=Math.ceil(CHAT_AUDIO_LIMIT/3)*4+100&&
        /^data:audio\/(?:mpeg|mp3|wav|wave|x-wav|ogg|webm|mp4|x-m4a|aac|flac);base64,[A-Za-z0-9+/]+={0,2}$/i.test(value);
}

export function createGujiAudioMessage({audio,transcript='',duration}={}) {
    if(!validVoiceAudio(audio))throw Error('需要支持的 audio/* base64 数据，大小上限为 2 MB');
    const text=String(transcript).trim().slice(0,5000);
    const voiceDuration=Math.round(Number(duration));
    return {text:text||'[语音]',voice:true,audio,
        ...(text?{transcript:text}:{}),...(voiceDuration>0&&voiceDuration<=86400?{voiceDuration}:{})};
}

async function encodeVoiceFile(file) {
    if(!file?.size||file.size>CHAT_AUDIO_LIMIT)throw Error('请选择 2 MB 以内的音频');
    const audio=await readChatFileData(file);
    if(!validVoiceAudio(audio))throw Error('音频格式不受支持，请选择 MP3、WAV、OGG、M4A 或 WebM');
    const duration=await new Promise(resolve=>{
        const player=document.createElement('audio');
        const finish=seconds=>{
            clearTimeout(timeout);player.onloadedmetadata=null;player.onerror=null;player.removeAttribute('src');
            resolve(seconds);
        };
        const timeout=setTimeout(()=>finish(0),2000);
        player.onloadedmetadata=()=>finish(player.duration);
        player.onerror=()=>finish(0);
        player.preload='metadata';player.src=audio;
    });
    return createGujiAudioMessage({audio,duration});
}

function readVoiceSettings(ctx=context()) {
    const settings=phoneSettings(ctx);
    return {technical:settings.phoneVoiceServices||{},preferences:settings.phoneVoicePreferences||{}};
}

function voiceService(operation,ctx=context()) {
    const config=readVoiceSettings(ctx).technical[operation]||{};
    const adapter=voiceProviders.get(config.provider);
    return {config,adapter:typeof adapter?.[operation]==='function'?adapter:null};
}

function requestVoice(message,actor,operation,ctx=context()) {
    const {config,adapter}=voiceService(operation,ctx);
    if(!adapter)return Promise.reject(Error('尚未配置可用的语音服务'));
    const bindings=readPhoneAccounts(ctx).people?.[phoneContactAccountKey(ctx,actor)]?.voiceBindings;
    const voice=actor!=='user'&&typeof bindings?.[config.provider]==='string'?bindings[config.provider]:'';
    const key=JSON.stringify([phoneAccountScope(ctx),ctx?.chatId,message.id,actor,operation,config,voice,message.text,message.transcript]);
    if(voiceRequests.has(key))return voiceRequests.get(key).result;
    if(voiceRequests.size>=32){
        const oldest=voiceRequests.keys().next().value;
        voiceRequests.get(oldest).controller.abort();
        voiceRequests.delete(oldest);
    }
    const controller=new AbortController();
    const {model='',endpoint=''}=config;
    const input=operation==='synthesize'?{text:message.transcript||message.text,voice}:{audio:message.audio};
    const result=Promise.resolve().then(()=>adapter[operation]({...input,model,endpoint,signal:controller.signal}))
        .then(value=>{
            if(controller.signal.aborted)throw Error('语音请求已取消');
            if(operation==='synthesize'){
                if(!validVoiceAudio(value?.audio))throw Error('服务商返回了不支持的音频');
                return value.audio;
            }
            if(typeof value?.text!=='string'||!value.text.trim())throw Error('服务商未返回转写文字');
            return value.text.trim().slice(0,5000);
        });
    voiceRequests.set(key,{controller,result});
    void result.catch(()=>{if(voiceRequests.get(key)?.result===result)voiceRequests.delete(key);});
    return result;
}

async function saveVoiceTranscript(ctx,original,groupId,contactId,text) {
    const current=context();
    if(current?.chatMetadata!==ctx?.chatMetadata||!current?.chatMetadata)return;
    const data=structuredClone(groupId?readRootData(current):readData(current,contactId));
    const messages=groupId?data.groupChats?.find(group=>group.id===groupId)?.messages:data.messages;
    const message=messages?.find(item=>item.id===original.id&&!item.recalledAt&&item.audio===original.audio);
    if(!message||message.transcript)return;
    message.transcript=text;
    await writeData(current,data);
}

function renderVoiceMessage(value,actor=activeContactId,{groupId='',auto=false}={}) {
    const message=typeof value==='string'?{text:value}:value;
    const text=String(message.transcript||message.text||'');
    const hasAudio=validVoiceAudio(message.audio),hasTranscript=Boolean(message.transcript||text&&text!=='[语音]');
    const details=document.createElement('details');details.className='lp-voice-message';
    const tab=document.createElement('summary');
    const storedDuration=Number(message.voiceDuration);
    const duration=(Number.isFinite(storedDuration)&&storedDuration>0?Math.round(storedDuration):0)||Math.max(1,Math.min(60,Math.ceil(Array.from(text.replace(/\s/g,'')).length/5)));
    tab.textContent='语音消息 '+duration+'″';
    const line=document.createElement('div');line.className='lp-voice-transcript';
    line.textContent=hasTranscript?text:'暂无文字转写';
    details.append(tab,line);
    const player=document.createElement('audio');player.controls=true;player.preload='none';player.hidden=!hasAudio;
    if(hasAudio){player.src=message.audio;details.append(player);}
    const ctx=context(),scope=phoneAccountScope(ctx),contactId=activeContactId,metadata=ctx?.chatMetadata;
    const {preferences}=readVoiceSettings(ctx);
    const action=(operation,label,automatic,apply)=>{
        if(!voiceService(operation).adapter)return;
        const button=document.createElement('button');button.type='button';button.textContent=label;
        const load=async()=>{
            button.disabled=true;
            try {
                const result=await requestVoice(message,actor,operation,ctx);
                if(context()?.chatMetadata!==metadata||phoneAccountScope(context())!==scope)return;
                if(operation==='transcribe'&&message.id)await saveVoiceTranscript(ctx,message,groupId,contactId,result);
                apply(result);button.hidden=true;
            }catch {if(button.isConnected)button.textContent=label+' · 重试';}
            finally {button.disabled=false;}
        };
        button.addEventListener('click',()=>void load());details.append(button);
        if(auto&&automatic&&message.id&&typeof queueMicrotask==='function')queueMicrotask(()=>{if(details.isConnected&&!details.closest?.('[hidden]'))void load();});
    };
    if(hasAudio&&!hasTranscript)action('transcribe','转为文字',preferences.autoTranscribe,text=>{line.textContent=text;});
    if(!hasAudio&&hasTranscript&&voiceService('synthesize').adapter){
        details.append(player);
        action('synthesize','合成语音',preferences.autoSynthesize,audio=>{player.src=audio;player.hidden=false;});
    }
    return details;
}

function updateVoiceSettingsUI() {
    if(!nodes?.voiceProviders)return;
    const {technical,preferences}=readVoiceSettings();
    for(const operation of ['synthesize','transcribe']){
        const field=nodes.voiceProviders.querySelector('[data-voice-provider="'+operation+'"]');
        const selected=technical[operation]?.provider||'';
        const options=[['','关闭'],...Array.from(voiceProviders).filter(([,adapter])=>typeof adapter[operation]==='function')
            .map(([id,adapter])=>[id,String(adapter.label||id)])];
        if(selected&&!options.some(([id])=>id===selected))options.push([selected,selected+'（未注册）']);
        field.replaceChildren(...options.map(([id,name])=>{
            const option=document.createElement('option');option.value=id;option.textContent=name;return option;
        }));
        field.value=selected;
        for(const kind of ['model','endpoint'])
            nodes.voiceProviders.querySelector('[data-voice-'+kind+'="'+operation+'"]').value=technical[operation]?.[kind]||'';
    }
    nodes.voiceAutoTranscribe.checked=preferences.autoTranscribe===true;
    nodes.voiceAutoSynthesize.checked=preferences.autoSynthesize===true;
}

function saveVoiceSettings(technical=false) {
    const ctx=context();
    try {
        if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')throw Error('酒馆设置不可写入');
        const name=technical?'phoneVoiceServices':'phoneVoicePreferences';
        const settings=ctx.extensionSettings[SETTINGS_KEY]||={};
        const previous=settings[name];
        const value=technical?Object.fromEntries(['synthesize','transcribe'].map(operation=>{
            const read=kind=>nodes.voiceProviders.querySelector('[data-voice-'+kind+'="'+operation+'"]').value.trim().slice(0,500);
            return [operation,{provider:read('provider'),model:read('model'),endpoint:read('endpoint')}];
        })):{autoTranscribe:nodes.voiceAutoTranscribe.checked,autoSynthesize:nodes.voiceAutoSynthesize.checked};
        settings[name]=value;
        try {ctx.saveSettingsDebounced();}
        catch(error){if(previous===undefined)delete settings[name];else settings[name]=previous;throw error;}
        if(technical)resetVoiceRequests();
        notifyInteraction('语音设置已保存','success');
    }catch(error){notifyInteraction(error.message,'error');}
}

function editContactVoice() {
    const ctx=context(),id=activeContactId;
    const bindings=readPhoneAccounts(ctx).people?.[phoneContactAccountKey(ctx,id)]?.voiceBindings;
    const {config}=voiceService('synthesize',ctx);
    if(!config.provider)return notifyInteraction('请先在咕机语音服务中选择合成服务商','error');
    const voice=window.prompt('输入 '+config.provider+' 的音色标识，留空使用默认音色',bindings?.[config.provider]||'');
    if(voice===null)return;
    try {
        editPhoneAccount(ctx,id,{voiceBindings:{...bindings,[config.provider]:voice.trim().slice(0,150)}});
        resetVoiceRequests();render();notifyInteraction('联系人音色已保存','success');
    }catch(error){notifyInteraction(error.message,'error');}
}

function renderPhoneCall(message) {
    const card=document.createElement('div');card.className='lp-call-card';
    const label=document.createElement('strong');label.textContent='☎ '+phoneCallLabel(message);card.append(label);
    const controls=document.createElement('div');controls.className='lp-call-actions';
    const actions=message.callState==='ringing'
        ?(message.from==='user'?[['cancel','取消呼叫']]:[['accept','接听'],['decline','拒接']])
        :message.callState==='connected'?[['end','挂断']]:[];
    for(const [action,title] of actions){
        const node=document.createElement('button');node.type='button';node.dataset.callAction=action;
        node.dataset.callMessage=message.id;node.disabled=busy;node.textContent=title;controls.append(node);
    }
    if(actions.length)card.append(controls);
    return card;
}
function buildPrompt(data,ctx=null,char=null,{includeIds=false,limit=phoneHistoryLimit(data)}={}) {
    const history=cleanPhoneHistory(data.messages),byId=new Map(history.map(message=>[message.id,message]));
    return limitPhoneHistory(history,limit)
        .filter(message=>typeof message.text==='string'&&['user','character'].includes(message.from)&&
            (message.from==='user'||message.text.trim()||message.image||message.images?.length||message.recalledAt||message.callState))
        .map(message=>{
            const payment=message.paymentId?walletState(data).transfers.find(tx=>tx.id===message.paymentId):null;
            const body=message.recalledAt?'[撤回了一条消息]'
                :message.callState?'[语音通话 · '+phoneCallLabel(message)+']'
                :payment?'['+walletTransferLabel(payment)+' ¥'+walletMoney(payment.amountCents)+
                    ' · '+walletStatusLabel(payment.status)+(payment.note?' · '+payment.note:'')+']'
                :message.sharePost?'[群星分享 · '+message.sharePost.author+'] '+message.sharePost.text
                :(message.callSpeech?'[通话中说] ':'')+messageQuoteText(message)+
                    (message.stickerImages?.length&&!message.sticker?' [表情包：'+(message.stickerName||'表情包')+']':'');
            const prefix=includeIds&&message.id&&!message.recalledAt?'[消息ID：'+message.id+']\n':'';
            const quote=message.recalledAt?'':phoneQuotePreview(message,byId);
            const text=resolvePhonePlaceholders(prefix+(quote?'[引用：'+quote+']\n':'')+body,ctx,char);
            const images=message.sticker||message.recalledAt?[]:(message.images?.length?message.images:[message.image])
                .concat(message.sharePost?.image?[message.sharePost.image]:[])
                .filter(src=>typeof src==='string'&&/^data:image\/(?:jpeg|png|webp);base64,/.test(src));
            return {role:message.from==='character'?'assistant':'user',
                content:images.length?[{type:'text',text:text+'（请根据图片中实际可见内容回复，不要虚构看不到的细节）'},
                    ...images.map(url=>({type:'image_url',image_url:{url,detail:'auto'}}))]:text};
        });
}

let phoneStatusClearTimer=null;
function setStatus(message, kind = 'info') {
    if(phoneStatusClearTimer){clearTimeout(phoneStatusClearTimer);phoneStatusClearTimer=null;}
    statusText = message || '';
    statusKind = kind;
    if (nodes?.status) {
        nodes.status.textContent = statusText;
        nodes.status.dataset.kind = kind;
    }
    if (nodes?.chatError) {
        nodes.chatError.hidden = kind !== 'error' || !statusText;
        nodes.chatError.textContent = kind === 'error' ? statusText : '';
    }
    if (nodes?.npcStatus) { nodes.npcStatus.textContent=statusText; nodes.npcStatus.dataset.kind=kind; }
    if (nodes?.profileStatus) { nodes.profileStatus.textContent=statusText; nodes.profileStatus.dataset.kind=kind; }
    if (nodes?.settingsStatus) {
        nodes.settingsStatus.textContent = statusText;
        nodes.settingsStatus.dataset.kind = kind;
    }
    if (nodes && !busy) nodes.diagnosticState.textContent = statusText || '空闲';
    if(statusText)phoneInteraction?.fromStatus(statusText,kind);
    if(statusText)phoneStatusClearTimer=setTimeout(()=>{
      if(statusText!==message)return;
      statusText='';
      for(const el of [nodes?.status,nodes?.chatError,nodes?.npcStatus,nodes?.profileStatus,nodes?.settingsStatus]){
       if(el){el.textContent='';if(el===nodes?.chatError)el.hidden=true;}
      }
      phoneStatusClearTimer=null;
    },3500);
}

function redactDiagnostic(text) {
    return String(text || '未知错误')
        .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [已隐藏]')
        .replace(/\bsk-[A-Za-z0-9_-]{8,}/gi, '[已隐藏的密钥]')
        .replace(/(https?:\/\/)[^\s/@]+@/gi, '$1[已隐藏]@')
        .replace(/(["'](?:api[-_]?key|x-api-key|token|secret|password|authorization)["']\s*:\s*)(?:"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/gi, '$1[已隐藏的凭证]')
        .replace(/([?&](?:api[_-]?key|token|secret|password|authorization)=)[^&\s]+/gi, '$1[已隐藏]')
        .replace(/\b(?:api[_-]?key|token|secret|password|authorization)\s*[:=]\s*\S+/gi, '[已隐藏的凭证]')
        .slice(0, 600);
}

function recordActivity(stage, detail, kind = 'info', code = '') {
    const entry = {
        at: new Date().toLocaleTimeString(), stage,
        code: code ? redactDiagnostic(code) : '', detail: redactDiagnostic(detail), kind,
    };
    diagnostics.unshift(entry);
    diagnostics.length = Math.min(diagnostics.length, DIAGNOSTIC_LIMIT);
    renderDiagnostics();
    return entry;
}

function recordError(stage, error) {
    const message = String(error?.message || error);
    const cause = error?.cause;
    const reason = typeof cause?.message === 'string' && cause.message !== message
        ? cause.message.split(/\r?\n/, 1)[0].replace(/(["'](?:messages|prompt|content)["']\s*:).*$/i, '$1 [已隐藏的请求内容]')
        : '';
    const statusMatch = (message + ' ' + reason).match(/(?:response\s+status|HTTP\s*|status[:\s]+)([45]\d\d)/i);
    const code = error?.status ?? error?.statusCode ?? error?.code ?? cause?.status ?? cause?.statusCode ?? cause?.code ?? statusMatch?.[1] ?? '';
    const detail = redactDiagnostic(reason ? message + ' · ' + reason : message);
    const category = error?.name && error.name !== 'Error' ? ' [' + redactDiagnostic(error.name) + ']' : '';
    const stack = error?.stack ? '\n' + redactDiagnostic(String(error.stack).split('\n').slice(1, 3).join('\n')) : '';
    const entry = recordActivity(stage, detail + category + stack, 'error', code);
    console.error('[GujiGuji]', stage, entry.detail);
    notifyInteraction(stage+'失败：'+detail,'error');
    return `操作失败：${detail}${code ? `（${redactDiagnostic(code)}）` : ''}`;
}

function renderDiagnostics() {
    if (!nodes?.diagnostics) return;
    nodes.diagnostics.replaceChildren();
    const failures = diagnostics.filter(entry => entry.kind === 'error').length;
    // Log status is shown only in the separate diagnostics app.
    nodes.homeLogCount.textContent = failures ? `${failures} 条错误` : `${diagnostics.length} 条记录`;
    if (!diagnostics.length) {
        const empty = document.createElement('p');
        empty.textContent = '目前没有运行记录。发送消息后会显示请求开始、结束或错误。';
        nodes.diagnostics.append(empty);
        return;
    }
    for (const entry of diagnostics) {
        const item = document.createElement('p');
        item.className = `lp-log-${entry.kind}`;
        item.textContent = `[${entry.at}] ${entry.stage}${entry.code ? ` · ${entry.code}` : ''}\n${entry.detail}`;
        nodes.diagnostics.append(item);
    }
}

function weiboStoryContext(){
 const c=context();
 return (c?.chat||[]).slice(-16).map(m=>String(m?.mes||m?.text||'').slice(0,350)).join('\n').slice(-3200);
}

async function scanQunxingAccounts(extraWorld='',mode='rules'){
 const ctx=context(),main=selectedCharacter(ctx);
 if(!main)throw Error('请先打开角色卡的单人聊天');
 const result=await performSharedNpcScan(ctx,extraWorld,mode);
 return formatQunxingScan(ctx,{...result,candidates:readSharedNpcScan(ctx)});
}
function cachedQunxingAccounts(){
 const ctx=context();if(!selectedCharacter(ctx))return {candidates:[]};
 if(!readSharedNpcScan(ctx).length)return {candidates:[]};
 return formatQunxingScan(ctx,{candidates:readSharedNpcScan(ctx),scanned:0,worlds:0,failures:[]});
}
function formatQunxingScan(ctx,result){
 const main=selectedCharacter(ctx);
 const charName=getCharacterName(main);
 const mainInfo=main.data||main;
 const ownDescription=[mainInfo.description,mainInfo.personality,mainInfo.scenario,
  mainInfo.creator_notes,mainInfo.system_prompt,mainInfo.mes_example]
  .filter(x=>typeof x==='string').join('\n').slice(0,22000);
 const sameNameLore=(result.candidates||[]).find(c=>c?.name===charName);
 const loreDescription=String(sameNameLore?.description||'').slice(0,7500);
 // Merge explicit same-character lore details before de-duplicating candidates.
 // Character card wins if two sources state incompatible follower counts.
 const followers=explicitAccountFollowers(ownDescription)??explicitAccountFollowers(loreDescription);
 const primary={name:charName,kind:'角色',handle:'',bio:'',publicFigure:/(?:顶流|公众人物|艺人|演员|明星|歌手|爱豆|偶像|网红)/.test(ownDescription+'\n'+loreDescription),
  ...(followers!==null?{followers}:{}),
  reference:(ownDescription+'\n'+(loreDescription?'【关联世界书同名资料】'+loreDescription:'')).slice(0,6500),
  source:loreDescription?'当前角色卡与关联世界书':'当前角色卡'};
 const candidates=[primary,...result.candidates.map(c=>({
  name:c.name,kind:'NPC',handle:'',bio:'',publicFigure:false,
  ...(explicitAccountFollowers(c.description)!==null?{followers:explicitAccountFollowers(c.description)}:{}),
  reference:String(c.description||'').slice(0,2000),source:c.source||'故事资料'
 }))];
 const unique=new Set();
 return {...result,candidates:candidates.filter(a=>{
  if(!a.name||unique.has(a.name))return false;unique.add(a.name);return true;
 }).slice(0,45)};
}
async function loadWeiboController(){
 if(weiboController)return weiboController;
 if(weiboLoadPromise)return weiboLoadPromise;
 weiboLoadPromise=import('./weibo.js?v=0.39.4').then(module=>{
  weiboController=module.createWeiboModule({
   context,getNodes:()=>nodes,readRootData,writeData,readData,
   phoneGenerate:(ctx,options,data)=>phoneGenerate(ctx,{...options,task:options?.task||'weibo'},data),
   selectedCharacter,currentPersona,stripModelReasoning,publishPhoneAppEvent,
   recordActivity,recordError,notifyInteraction,updateHomeHotSearch,
   readSharedAccounts:()=>sharedQunxingAccounts(context()),
   ensureSharedAccounts:()=>readPhoneAccounts(context()),
   accountScope:phoneAccountScope,
   readSharedProfile:()=>readPhoneAccounts(context()).profile,
   commitSharedProfiles:commitSharedQunxingProfiles,
   storyContext:weiboStoryContext,scanAccounts:scanQunxingAccounts,cachedScanAccounts:cachedQunxingAccounts,
   clearScanCatalog:()=>clearSharedNpcScan(context()),
    accountSubjects:()=>{
     const ctx=context(),main=selectedCharacter(ctx);
     if(!main)return [];
     const people=[{id:'primary',name:getCharacterName(main)}];
     for(const person of readRootData(ctx).contacts||[]){
      if(person?.id?.startsWith('npc:')&&person?.name)people.push({id:person.id,name:person.name});
     }
     for(const [id,person] of Object.entries(readPhoneAccounts(ctx).people||{}))
      if(id.startsWith('npc:')&&person.name)people.push({id,name:person.name});
     for(const person of visibleSharedNpcScan(ctx))if(person?.name)people.push({id:'scanned:'+person.name,name:person.name});
     return people;
    },
    accountSubjectContext:subject=>{
     const ctx=context();
     if(subject?.type==='primary'){
      const char=selectedCharacter(ctx),info=char?.data||char||{};
      return [
       '人物背景：'+String(info.description||'').slice(0,1850),
       '性格与行为：'+String(info.personality||'').slice(0,1350),
       '故事场景：'+String(info.scenario||'').slice(0,600)
      ].join('\n').slice(0,3800);
     }
     if(subject?.type==='npc'){
      const npc=readRootData(ctx).contacts.find(p=>p.name===subject.name)||readPhoneAccounts(ctx).people?.[npcAccountKey(subject)];
      return [
       '人物资料：'+String(npc?.description||'').slice(0,1250),
       '性格：'+String(npc?.personality||'').slice(0,850),
       '关系与公开身份：'+String(npc?.relationship||'').slice(0,350)
      ].join('\n').slice(0,2450);
     }
     return '';
    },
    sharePost:openQunxingShare,
    publicPhotos:()=>{
     const publicRole=characterPhotos().filter(p=>photoFolder(p)==='public');
     const world=worldPhotos().filter(p=>p.folder!=='表情包');
     return [...publicRole,...world].slice(0,28);
    },
    photosForAccount:name=>{
     const person=galleryPeople().find(p=>p.name===name);
     return person?photosForActor(person.id,'public'):[...characterPhotos().filter(p=>photoFolder(p)==='public'),...worldPhotos().filter(p=>p.folder!=='表情包')].slice(0,28);
    }
  });return weiboController;
 }).catch(error=>{
  if(nodes?.weiboFeedback)nodes.weiboFeedback.textContent='群星加载失败：'+String(error.message||error);
  recordError('加载群星',error);weiboLoadPromise=null;return null;
 });
 return weiboLoadPromise;
}

async function loadShoppingController(){
 if(shoppingController)return shoppingController;
 if(shoppingLoadPromise)return shoppingLoadPromise;
 shoppingLoadPromise=import('./shopping.js?v=0.39.4').then(module=>{
  shoppingController=module.createShoppingModule({context,getNodes:()=>nodes});
  return shoppingController;
 }).catch(error=>{
  recordError('加载购物',error);
  shoppingLoadPromise=null;
  if(nodes?.shoppingContent)nodes.shoppingContent.textContent='购物加载失败：'+String(error.message||error);
  return null;
 });
 return shoppingLoadPromise;
}
async function loadTakeoutController(){
 if(takeoutController)return takeoutController;
 if(takeoutLoadPromise)return takeoutLoadPromise;
 takeoutLoadPromise=import('./takeout.js?v=0.39.4').then(module=>{
  takeoutController=module.createTakeoutModule({
   context,getNodes:()=>nodes,readRootData,writeData,readData,currentPersona,
   walletChargeOrder,walletRefundOrder,walletMoney,
   phoneGenerate:(ctx,options,data)=>phoneGenerate(ctx,{...options,task:options?.task||'takeout'},data),stripModelReasoning,
   storyScenePreview,recordError,notifyInteraction
  });
  return takeoutController;
 }).catch(error=>{
  recordError('加载外卖',error);
  takeoutLoadPromise=null;
  if(nodes?.takeoutContent)nodes.takeoutContent.textContent='外卖加载失败：'+String(error.message||error);
  return null;
 });
 return takeoutLoadPromise;
}

async function loadPhoneMemoryController(){
 if(memoryController)return memoryController;
 if(memoryLoadPromise)return memoryLoadPromise;
 memoryLoadPromise=import('./memory.js?v=0.39.4').then(module=>{
  memoryController=module.createPhoneMemoryModule({
   context,getNodes:()=>nodes,readRootData,recordError,recordActivity,
   writeData:(ctx,data)=>writeData(ctx,data,{savePhoneMemory:true}),
   stripModelReasoning,cleanPhoneHistory,notifyInteraction,
   phoneGenerate:(ctx,options,data)=>generateWithTimeout(ctx,{...options,task:'memory'},data),
   isPhoneOpen:()=>!!root?.classList.contains('lp-open')&&document.visibilityState!=='hidden',
   isMemoryVisible:()=>activeScreen==='memory'&&!!root?.classList.contains('lp-open'),
   lifecycle:()=>lifecycleToken,
   hasChat:()=>Boolean(selectedCharacter(context())),canSummarize:()=>!busy,
   primaryName:()=>getCharacterName(selectedCharacter(context())),
   personaName,messageQuoteText
  });
  return memoryController;
 }).catch(error=>{
  recordError('加载手机记忆',error);memoryLoadPromise=null;return null;
 });
 return memoryLoadPromise;
}
const SETTINGS_SECTIONS={system:'系统设置',api:'API 连接',presets:'预设与世界书',
 chat:'聊天方式',voice:'语音服务',tutorial:'使用教程'};
function showSettingsCategory(category=''){
 settingsCategory=Object.prototype.hasOwnProperty.call(SETTINGS_SECTIONS,category)?category:'';
 const menu=nodes?.settingsMenu;
 if(!menu)return;
 menu.hidden=Boolean(settingsCategory);
 const container=root?.querySelector?.('[data-lp-screen="settings"]');
 container?.querySelectorAll?.('[data-settings-category]').forEach(el=>{
  el.hidden=el.dataset.settingsCategory!==settingsCategory;
 });
 if(activeScreen==='settings')nodes.title.textContent=SETTINGS_SECTIONS[settingsCategory]||'设置';
 if(container)container.scrollTop=0;
 if(settingsCategory==='api')loadPhoneApiUI();
 if(settingsCategory==='voice')updateVoiceSettingsUI();
}
function goSettingsBack(){
 if(activeScreen!=='settings'||!settingsCategory)return false;
 showSettingsCategory('');return true;
}

/* Shared interaction system for every GujiGuji app. No SillyTavern data is modified here. */
const MOTION_OPTIONS=new Set(['off','gentle','standard']);

function createInteractionController({getRoot,getNodes,getMode,onError}){
 let boundRoot=null,pressed=null,toastTimer=null,portal=null,statusObserver=null;
 let lastToastText='',lastToastAt=0;
 const configured=()=>MOTION_OPTIONS.has(getMode?.())?getMode():'standard';
 const mode=()=>{
  try{if(typeof window!=='undefined'&&window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return 'off';}
  catch{}
  return configured();
 };
 function sync(){
  const root=getRoot();if(root)root.dataset.motion=mode();
  const select=getNodes()?.interactionMotion;if(select)select.value=configured();
 }
 function dismiss(){
  if(toastTimer){clearTimeout(toastTimer);toastTimer=null;}
  const el=getNodes()?.interactionFeedback;
  if(el){el.hidden=true;el.textContent='';}
 }
 function toast(message,kind='info'){
  const root=getRoot(),el=getNodes()?.interactionFeedback;
  if(!el||!root?.classList?.contains('lp-open'))return;
  const text=String(message||'').trim().slice(0,115);if(!text)return;
  // Only explicit outcomes warrant a toast. Ordinary toggles and loading states render in-place.
  if(kind==='pending')return;
  if(kind==='success'&&!/保存|失败|删除|清空|导入|导出|支付|付款|转账|领取|退款|重置|出错/.test(text))return;
  const now=Date.now();
  if(text===lastToastText&&now-lastToastAt<900)return;
  lastToastText=text;lastToastAt=now;
  if(toastTimer){clearTimeout(toastTimer);toastTimer=null;}
  el.hidden=false;el.textContent=text;
  el.dataset.kind=['success','pending','error'].includes(kind)?kind:'info';
  if(kind!=='pending')toastTimer=setTimeout(()=>{
   if(getNodes()?.interactionFeedback===el){el.hidden=true;el.textContent='';}
   toastTimer=null;
  },kind==='error'?2500:1200);
 }
 function fromStatus(message,kind='info'){
  if(!message)return;
  if(kind==='error'||/失败|错误|无效|无法|不足|超时|未就绪|请选择|请填写|输入有效|不能|必须/.test(message)){toast(message,'error');return;}
  if(/保存|导入|导出|重置/.test(message)&&/成功|已保存|完成|已更新|已导入|已导出/.test(message))toast(message,'success');
 }
 // CSS :active shading works immediately in Android WebView without JS animations.
 // A post-click flash covers touch environments which omit pointerdown.
 const target=e=>{
  const hit=e.target?.closest?.('button,summary,[role="button"],a[href],label,input[type="checkbox"],input[type="radio"],[data-lp-open]');
  if(!hit||!getRoot()?.contains?.(hit)||hit.disabled||hit.getAttribute?.('aria-disabled')==='true')return null;
  if(hit.matches?.('input[type="checkbox"],input[type="radio"]'))return hit.closest('label')||hit;
  return hit;
 };
 const primary=el=>el?.matches?.('button,[role="button"]')&&
  /保存|发送|生成|发布|支付|收款|领取|确认|确定|提交|刷新|结算/.test(el.textContent||el.getAttribute('aria-label')||'');
 function release(){
  if(pressed?.classList){pressed.classList.remove('lp-press-down','lp-primary-press');}
  pressed=null;
 }
 function bind(root=getRoot()){
  if(!root||root===boundRoot)return;
  boundRoot=root;
  root.addEventListener('pointerdown',e=>{
   if(e.button!==undefined&&e.button!==0)return;
   release();const el=target(e);
   if(el){
    pressed=el;el.classList.add('lp-press-down');
    if(primary(el))el.classList.add('lp-primary-press');
   }
  },true);
  for(const name of ['pointerup','pointercancel','pointerleave'])
   root.addEventListener(name,release,true);
  root.addEventListener('pointermove',e=>{if(e.buttons===0)release();},true);
  root.addEventListener('keydown',e=>{
   if(e.key!=='Enter'&&e.key!==' ')return;
   release();const el=target(e);
   if(el){pressed=el;el.classList.add('lp-press-down');}
  },true);
  root.addEventListener('keyup',release,true);
  root.addEventListener('click',e=>{
   const el=target(e);release();if(!el)return;
   el.classList.remove('lp-click-feedback');
   void el.offsetWidth;el.classList.add('lp-click-feedback');
   const isSocial=el.dataset?.wbAction==='like'||el.dataset?.wbAction==='favorite';
   setTimeout(()=>el.classList?.remove?.('lp-click-feedback'),isSocial&&mode()!=='off'?260:140);
  },true);
  const watch=['lockFeedback','lockChangeFeedback','themeFeedback','selectionSaveStatus',
   'stickerStatus','momentFeedback','autonomyFeedback','myAvatarStatus','npcScanState',
   'walletStatus','profileStatus','settingsStatus','weiboFeedback','npcStatus'];
  if(typeof MutationObserver!=='undefined'){
   const prior=new Map(),tracked=new Map();
   for(const name of watch){
    const node=getNodes()?.[name];
    if(node){tracked.set(node,name);prior.set(name,String(node.textContent||''));}
   }
   statusObserver=new MutationObserver(records=>{
    for(const record of records){
     const node=record.target?.nodeType===3?record.target.parentElement:record.target;
     const host=node?.closest?.('[data-lp]')||node;
     const name=host?.dataset?.lp;
     if(!watch.includes(name))continue;
     const text=String(host.textContent||'').trim();
     if(!text||text===prior.get(name))continue;
     prior.set(name,text);
     const flavor=/失败|报错|错误|不正确|无效|无法|不足/.test(text)?'error':
      /正在|加载中|保存中|生成中|处理中/.test(text)?'pending':
      /已|完成|成功|保存/.test(text)?'success':'info';
     if(flavor==='error')toast(text,'error');
     else if(/保存成功|已保存|保存完成/.test(text))toast(text,'success');
    }
   });
   for(const node of tracked.keys())statusObserver.observe(node,{
    childList:true,characterData:true,subtree:true
   });
  }
  sync();
 }
 function capture(tile){
  const icon=tile?.querySelector?.('.lp-desktop-app-icon');
  const rect=icon?.getBoundingClientRect?.();
  return rect?.width>=12&&rect?.height>=12?{rect,icon:icon.cloneNode(true)}:null;
 }
 function stopPortal(){
  if(!portal)return;
  const current=portal;portal=null;
  if(current.timer)clearTimeout(current.timer);
  try{current.animation?.cancel?.();}catch{}
  current.element?.remove?.();
  if(current.section?.style)current.section.style.opacity='';
  current.dialog?.classList?.remove?.('lp-portal-running');
 }
 function transition(origin,direction,screen){
  const root=getRoot();if(mode()==='off'||!origin||!root)return false;
  const dialog=root.querySelector?.('.lp-panel'),rect=dialog?.getBoundingClientRect?.();
  if(!rect?.width||!rect?.height||typeof dialog.animate!=='function')return false;
  const x=origin.rect.left-rect.left,y=origin.rect.top-rect.top;
  if(!Number.isFinite(x)||!Number.isFinite(y))return false;
  stopPortal();
  const el=document.createElement('div');el.className='lp-app-portal';
  el.setAttribute('aria-hidden','true');
  if(origin.icon){origin.icon.classList?.add?.('lp-app-portal-icon');el.append(origin.icon);}
  dialog.append(el);
  const section=direction==='open'?root.querySelector?.('[data-lp-screen="'+screen+'"]'):null;
  const ms=mode()==='gentle'?200:310;
  const small={left:Math.max(0,x)+'px',top:Math.max(0,y)+'px',
   width:origin.rect.width+'px',height:origin.rect.height+'px',borderRadius:'14px',opacity:1};
  const large={left:'0px',top:'0px',width:rect.width+'px',
   height:rect.height+'px',borderRadius:'22px',opacity:1};
  if(section?.style)section.style.opacity='0';
  dialog.classList?.add?.('lp-portal-running');
  let animation;
  try{animation=el.animate(direction==='open'
   ?[small,{...large,offset:.72},{...large,opacity:0,offset:1}]
   :[large,{...large,offset:.25},small],
   {duration:ms,easing:'cubic-bezier(.22,.72,.18,1)',fill:'forwards'});}
  catch(err){
   el.remove();if(section?.style)section.style.opacity='';
   dialog.classList.remove('lp-portal-running');
   onError?.('页面展开动画',err);return false;
  }
  const current={element:el,animation,section,dialog,timer:null};portal=current;
  if(section?.style)current.timer=setTimeout(()=>{
   if(portal===current)section.style.opacity='';
  },Math.round(ms*.7));
  const finish=()=>{
   if(portal!==current)return;
   portal=null;if(current.timer)clearTimeout(current.timer);
   el.remove();if(section?.style)section.style.opacity='';
   dialog.classList.remove('lp-portal-running');
  };
  animation.onfinish=finish;animation.oncancel=finish;
  return true;
 }
 function subScreen(screen){
  if(mode()==='off')return;
  const node=getRoot()?.querySelector?.('[data-lp-screen="'+screen+'"]');
  try{node?.animate?.([{opacity:0,transform:'translateY(9px)'},{opacity:1,transform:'translateY(0)'}],
   {duration:mode()==='gentle'?135:190,easing:'ease-out'});}catch{}
 }
 function navigate({previous,screen,origin}){
  if(previous===screen||screen==='lock'||previous==='lock')return;
  if(previous==='home'&&origin){if(transition(origin,'open',screen))return;}
  if(screen==='home'){
   const tile=getRoot()?.querySelector?.('.lp-home button[data-lp-open="'+previous+'"]');
   if(transition(capture(tile),'close',previous))return;
  }
  subScreen(screen);
 }
 function pause(){release();stopPortal();dismiss();}
 function shutdown(){pause();statusObserver?.disconnect?.();statusObserver=null;boundRoot=null;}
 return {bind,sync,toast,fromStatus,capture,navigate,dismiss,pause,shutdown,mode};
}

let phoneInteraction=null;
function notifyInteraction(text,kind='info'){phoneInteraction?.toast(text,kind);}
function saveInteractionMotion(){
 const ctx=context();
 if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')
  return setStatus('交互动画设置未保存','error');
 (ctx.extensionSettings[SETTINGS_KEY]||={}).interactionMotion=
  MOTION_OPTIONS.has(nodes.interactionMotion.value)?nodes.interactionMotion.value:'standard';
 ctx.saveSettingsDebounced();phoneInteraction?.sync();
 notifyInteraction('交互动画已保存','success');
}
let groupsReturnScreen='chatList';
let roleFriendsReturnScreen='me';
const phoneScrollPositions=new Map();
let phoneScrollChatMetadata=null;
function screenScrollers(screen){
 const section=root?.querySelector('[data-lp-screen="'+screen+'"]');
 if(!section)return [];
 return [section,...section.querySelectorAll('*')].filter(node=>{
  if(!node?.scrollHeight||node.scrollHeight<=node.clientHeight+3)return false;
  const mode=window.getComputedStyle?.(node)?.overflowY||'';
  return /auto|scroll/.test(mode);
 }).slice(0,60);
}
function saveScreenScroll(screen){
 const ctx=context();
 if(ctx?.chatMetadata!==phoneScrollChatMetadata){phoneScrollPositions.clear();phoneScrollChatMetadata=ctx?.chatMetadata;}
 if(!screen||screen==='lock')return;
 const scrolls=screenScrollers(screen);
 if(scrolls.length)phoneScrollPositions.set(screen,scrolls.map(node=>node.scrollTop));
}
function restoreScreenScroll(screen){
 const values=phoneScrollPositions.get(screen);if(!values)return;
 const restore=()=>{
  if(activeScreen!==screen)return;
  screenScrollers(screen).forEach((node,i)=>{if(Number.isFinite(values[i]))node.scrollTop=values[i];});
 };
 restore();
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(restore);
 if(typeof setTimeout==='function')setTimeout(restore,60);
}

let dismissPhoneConfirmation=null;
function confirmPhoneAction(title,detail,action) {
    const panel=root?.querySelector('.lp-panel');
    if(!panel||dismissPhoneConfirmation)return Promise.resolve(false);
    const dialog=document.createElement('dialog');
    dialog.className='lp-action-confirm';
    dialog.setAttribute('aria-labelledby','lp-action-confirm-title');
    dialog.setAttribute('aria-describedby','lp-action-confirm-detail');
    const heading=document.createElement('h2');
    heading.id='lp-action-confirm-title';heading.textContent=title;
    const message=document.createElement('p');
    message.id='lp-action-confirm-detail';message.textContent=detail;
    const buttons=document.createElement('div');
    const cancel=document.createElement('button');
    cancel.type='button';cancel.textContent='取消';cancel.autofocus=true;
    const accept=document.createElement('button');
    accept.type='button';accept.textContent=action;
    buttons.append(cancel,accept);dialog.append(heading,message,buttons);
    return new Promise(resolve=>{
        const finish=confirmed=>{
            dismissPhoneConfirmation=null;
            dialog.close();
            dialog.remove();
            resolve(confirmed);
        };
        dismissPhoneConfirmation=()=>finish(false);
        cancel.addEventListener('click',dismissPhoneConfirmation);
        accept.addEventListener('click',()=>finish(true));
        dialog.addEventListener('cancel',event=>{
            event.preventDefault();event.stopPropagation();
            finish(false);
        });
        dialog.addEventListener('keydown',event=>{
            if(event.key!=='Escape')return;
            event.preventDefault();event.stopPropagation();
            finish(false);
        });
        panel.append(dialog);
        dialog.showModal();
    });
}

function setScreen(screen, options={}) {
    if (!SCREENS.has(screen) || !nodes) return;
    if(root?.classList.contains('lp-open')&&phoneLockSettings().enabled&&!securityUnlocked&&screen!=='lock')screen='lock';
    const previous = activeScreen;
    if(screen==='profile'&&previous!=='profile')profileReturnScreen=['chatOptions','contacts','contactManage','chat','addNpc'].includes(previous)?previous:'contacts';
    if(previous!==screen){saveScreenScroll(previous);closePhoneThreadMenu();dismissPhoneConfirmation?.();}
    if(!['profile','profileRole'].includes(screen)&&nodes.profileRoleDialog){nodes.profileRoleDialog.hidden=true;nodes.profileAvatarSheet.hidden=true;}
    if(screen==='groups'&&previous!=='groups')groupsReturnScreen=options.groupReturn||(['contacts','home','chatList'].includes(previous)?previous:'chatList');
    if(previous!==screen)phoneInteraction?.dismiss();
    const source=previous==='home'?phoneInteraction?.capture(options?.sourceTile):null;
    activeScreen = screen;
    root.dataset.screen = screen;
    for (const section of root.querySelectorAll('[data-lp-screen]')) {
        section.hidden = section.dataset.lpScreen !== screen;
    }
    nodes.back.hidden = screen === 'home'||screen==='lock';
    if(nodes.close)nodes.close.hidden=true;
    const titles = {album:'相册',groups:'群聊',chatLibrary:'收藏',sharePicker:'分享动态',shareViewer:'动态详情',lock:'锁屏',home:'咕机',weibo:'群星',wallet:'吱付宝',shopping:'购物',takeout:'外卖',chat:'',chatList:'咕叽聊',contacts:'咕叽聊',discover:'咕叽聊',me:'咕叽聊',meProfile:'我的资料',meSettings:'咕叽聊设置',roleFriends:'角色好友列表',momentHistory:'历史朋友圈',momentCompose:'发布朋友圈',chatRecords:'管理聊天记录',contactManage:'管理联系人资料',requests:'新的朋友',profile:'联系人资料',profileRole:'角色设定',addNpc:'添加联系人',discoverNpc:'发现故事人物',chatOptions:'聊天设置',settings:'设置',diagnostics:'运行日志',calendar:'日历',theme:'主题',memory:'往昔',presetPicker:'选择预设条目',worldPicker:'选择世界书条目' };
    nodes.title.textContent = screen === 'chat' ? contactDisplayName(context()) : titles[screen];
    nodes.chatMenu.hidden = screen !== 'chat';
    if(nodes.albumOptions)nodes.albumOptions.hidden=screen!=='album';
    if(nodes.groupOptions)nodes.groupOptions.hidden=screen!=='groups';
    if(nodes.homeExit)nodes.homeExit.hidden=screen!=='home';
    if(nodes.lockExit)nodes.lockExit.hidden=screen!=='lock';
    if(screen==='discoverNpc')restoreSharedNpcPreview();
    if(screen==='lock')renderLock();
    if(screen==='home')renderDesktop();
    if(screen==='weibo'){
        if(weiboController)weiboController.open(options);
        else void loadWeiboController().then(w=>{if(w&&activeScreen==='weibo')w.open(options);});
    }
    if (screen === 'diagnostics') renderDiagnostics();
    if(screen==='memory'&&previous!==screen){
        const metadata=context()?.chatMetadata;
        loadContextSettings();
        void loadPhoneMemoryController().then(module=>{
            if(activeScreen==='memory'&&context()?.chatMetadata===metadata)module?.open();
        });
    }
    if (screen === 'chatList' && previous !== 'chatList') renderChatLists(context(),selectedCharacter(context()),readData(context()));
    if (screen === 'chat' && previous !== 'chat'){renderMessages(readData(context()));updateBusy();}
    if (screen === 'album'){
        try{migrateLegacyStickers(context());}
        catch(error){notifyInteraction('旧版表情包迁移失败：'+String(error.message||error),'error');}
        void loadAlbumController().then(m=>{if(activeScreen==='album')m?.open();});
    }
    if (screen === 'groups')void loadGroupsController().then(m=>{
      if(activeScreen!=='groups'||!m)return;
      if(previous!=='groups'&&!options.preserveGroup)m.open({origin:'directory'});
      else m.render();
    });
    if (screen === 'chatLibrary')renderChatLibrary();
    if (screen === 'sharePicker')renderQunxingSharePicker();
    if (screen === 'shareViewer')renderSharedPostViewer();
    if (screen === 'wallet')renderWallet(context());
    if(screen==='shopping'){
      if(shoppingController)shoppingController.open();
      else void loadShoppingController().then(mod=>{if(mod&&activeScreen==='shopping')mod.open();});
    }
    if(screen==='takeout'){
      if(takeoutController)takeoutController.open();
      else void loadTakeoutController().then(mod=>{if(mod&&activeScreen==='takeout')mod.open();});
    }
    if (screen === 'calendar'){
        if(previous!=='calendar')phoneCalendarReset(readData(context()));
        renderPhoneCalendar();
    }
    if (screen === 'me') { renderPersona(context()); }
    if (screen === 'meProfile')renderPersona(context());
    if (screen === 'meSettings'){loadAutonomyUI(context());updateVoiceSettingsUI();}
    if (screen === 'momentHistory')renderMomentHistory();
    if (screen === 'contactManage')renderContactLinks();
    if (screen === 'roleFriends'){
        if(previous!==screen)roleFriendsReturnScreen=previous==='contactManage'?'contactManage':'me';
        renderRoleFriends(options.roleFriendOwner);
    }
    if (screen === 'discover') renderMoments(context());
    if (screen === 'discover' && previous !== 'discover' && unreadMoments(readRootData(context())))
        void clearMomentsUnread();
    if (screen === 'addNpc') renderChatLists(context(),contactCharacter(context()),readData(context()));
    if (['chatList','contacts','discover','me'].includes(screen)) {
        root.querySelectorAll('.lp-tabbar button[data-lp-open]').forEach(button=>button.classList.toggle('lp-tab-active',button.dataset.lpOpen===screen));
    }
    if(screen==='settings'&&screen!==previous){
        if(!['presetPicker','worldPicker'].includes(previous))settingsCategory='';
        loadPhoneApiUI();loadPhoneMessageStyle();loadContextSettings();loadPhoneClockPrefs();void populateConfigLists();
        showSettingsCategory(settingsCategory);
    }
    if (screen === 'theme') {applyTheme();renderDesktopSort();}
    if (screen === 'discoverNpc' && screen !== previous) {populateNpcWorldSelect();renderNpcCandidates();}
    if (screen === 'presetPicker') {nodes.presetSearch.value=''; showPresetEntries();}
    if (screen === 'worldPicker') {nodes.worldSearch.value=''; void showWorldEntries();}
    if (screen === 'chat') {
        nodes.messages.scrollTop = nodes.messages.scrollHeight;
        updateTimeJumpUI(readData(context()));
    }
    if (screen === 'chat' && previous !== 'chat' && unreadCount(readRootData(context()),activeContactId))
        void clearContactUnread(activeContactId);
    if (nodes?.status) nodes.status.textContent = statusKind==='error' ? statusText : '';
    phoneInteraction?.navigate({previous,screen,origin:source});
    if(previous!==screen)restoreScreenScroll(screen);
}

function updateBusy() {
    if (!nodes) return;
    const ctx = context();
    const ready = Boolean(selectedCharacter(ctx));
    const data = ready ? readData(ctx) : null;
    const isFriend = data && friendshipState(data) === 'friends';
    nodes.input.disabled = busy || !isFriend;
    nodes.time.disabled = busy || !ready;
    if(nodes.addPrimaryFriend)nodes.addPrimaryFriend.disabled=busy||!ready;
    if(nodes.timeJumpApply)nodes.timeJumpApply.disabled=busy||!ready;
    if(nodes.timeJumpPanel)nodes.timeJumpPanel.querySelectorAll('button[data-jump-unit]').forEach(button=>{button.disabled=busy||!ready;});
    if(nodes.voiceToggle)nodes.voiceToggle.disabled=busy||!isFriend;
    const hasDraft=Boolean(nodes.input.value?.trim());
    const canGenerate=Boolean(isFriend&&canGenerateChatReply(data));
    nodes.send.disabled=busy||!isFriend||(!hasDraft&&!canGenerate);
    updateComposerAction(nodes.send,hasDraft,{generating:busy&&busyKind==='reply',sending:busy&&busyKind==='send'});
    if(nodes.voiceToggle){
        nodes.voiceToggle.setAttribute('aria-pressed',String(voiceCompose));
        nodes.voiceToggle.title=voiceCompose?'切换至文字输入':'切换至语音输入';
        nodes.input.placeholder=voiceCompose?'输入要说的话':'发送消息';
    }
    nodes.diagnosticState.textContent = busy
        ? `${busyKind === 'friend' ? '好友申请处理中' : busyKind === 'send' ? '正在保存玩家消息' : busyKind === 'time' ? '正在保存剧情时间' : '正在请求模型回复'} · ${Math.floor((Date.now() - busyStartedAt) / 1000)} 秒`
        : statusText || '空闲：当前没有正在运行的请求。';
}

function startBusy(kind) {
    const jobId = ++busyJobId;
    busy = true;
    busyKind = kind;
    busyStartedAt = Date.now();
    if (activityTicker) clearInterval(activityTicker);
    activityTicker = setInterval(updateBusy, 1000);
    updateBusy();
    return jobId;
}

function finishBusy(jobId) {
    if (jobId !== busyJobId) return;
    busy = false;
    busyKind = '';
    if (activityTicker) clearInterval(activityTicker);
    activityTicker = null;
    updateBusy();
    if(bridgeNeedsSync&&!bridgeSyncWorking){
        bridgeNeedsSync=false;
        void syncMainlinePayments(context());
    }
}

async function generateWithTimeout(ctx, options, data) {
    return await phoneGenerate(ctx, options, data);
}

function allowedAvatarSrc(src) {
    if (typeof src !== 'string' || !src.trim()) return '';
    const url = src.trim();
    if (/^data:image\/(png|jpeg|webp|gif);base64,/i.test(url)) return url;
    if (/^(https?:\/\/|\/|User Avatars\/)/i.test(url) && !/[<>]/.test(url)) return url;
    return '';
}
function avatarSources(ctx, data) {
    const char = contactCharacter(ctx,data?.__contactId||activeContactId);
    const custom = data?.avatars || {};
    let character = allowedAvatarSrc(custom.character);
    if (!character && char?.avatar && char.avatar !== 'none') {
        try { character = allowedAvatarSrc(ctx?.getThumbnailUrl?.('avatar',char.avatar)); } catch { /* default */ }
    }
    let user = allowedAvatarSrc(custom.user);
    if (!user) {
        const last = Array.isArray(ctx?.chat) ? [...ctx.chat].reverse().find(m => m?.is_user && m.force_avatar) : null;
        user = allowedAvatarSrc(last?.force_avatar);
    }
    if (!user) {
        try {
            const picked = document.querySelector('#user_avatar_block .selected img, #user_avatar_block .avatar-container.selected img, .mes[is_user="true"] .avatar img');
            user = allowedAvatarSrc(picked?.getAttribute('src'));
        } catch { /* default */ }
    }
    return {character:character || '/img/ai4.png',user:user || '/img/user-default.png'};
}
function makeAvatarElement(src, label) {
    const img = document.createElement('img');
    img.className = 'lp-person-avatar';
    img.alt = label || '头像';
    img.src = src;
    img.loading = 'lazy';
    img.addEventListener('error', () => {
        if (!img.dataset.fallback) { img.dataset.fallback='1'; img.src=label?.includes('我的') ? '/img/user-default.png' : '/img/ai4.png'; }
    });
    return img;
}
function makeListContact(char, data, label, action, displayName) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'lp-conversation-row';
    const avatars = avatarSources(context(), data);
    const image = makeAvatarElement(avatars.character, getCharacterName(char));
    const text = document.createElement('div');
    text.className = 'lp-conversation-text';
    const name = document.createElement('strong');
    name.textContent = displayName || getCharacterName(char);
    const small = document.createElement('small');
    small.textContent = label;
    text.append(name,small);
    const chevron = document.createElement('span');
    chevron.textContent = '›';
    chevron.className = 'lp-chevron';
    row.append(image,text,chevron);
    row.addEventListener('click',action);
    return row;
}
function switchContact(id,screen='profile') {
    if (busy) return setStatus('请等待当前消息处理完成','error');
    const ctx=context();
    const root=readRootData(ctx);
    if (!validContactId(root,id)) return setStatus('联系人不存在','error');
    dismissPhoneConfirmation?.();
    activeContactId=id;
    discardChatPhotoDraft();
    if(nodes?.timeJumpPanel)nodes.timeJumpPanel.hidden=true;
    if(nodes?.paymentPanel)nodes.paymentPanel.hidden=true;
    clearQuote();
    statusText='';
    statusKind='info';
    if (nodes?.input) nodes.input.value='';
    render();
    setScreen(screen);
}
function contactSummary(ctx,id) {
    const data=readData(ctx,id);
    const last=[...data.messages].reverse().find(m=>m.from!=='system');
    return {data,last,state:friendshipState(data)};
}
function unreadCount(data,id) {return Math.max(0,Math.min(99,Number(data?.unreadCounts?.[id])||0));}
function totalUnread(data) {return [PRIMARY_CONTACT_ID,...(data?.contacts||[]).map(c=>c.id)].reduce((sum,id)=>sum+unreadCount(data,id),0);}
function unreadMoments(data) {return Math.max(0,Math.min(99,Number(data?.unreadMoments)||0));}
async function clearContactUnread(id) {
    const ctx=context(),metadata=ctx?.chatMetadata;
    const old=readRootData(ctx);
    if(!unreadCount(old,id))return;
    const data=structuredClone(old);
    data.unreadCounts={...(data.unreadCounts||{}),[id]:0};
    try {
        await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});
        if(ctx.chatMetadata===metadata && activeContactId===id)render();
    }catch(error){recordError('清除消息未读标记',error);}
}
function openContactChat(id) {
    if(busy)return;
    switchContact(id,'chat');
}
function showIncomingAlert(id,amount=1) {
    const name=contactDisplayName(context(),id),message=`${name} 发来 ${amount} 条新消息`;
    recordActivity('新消息提醒',message,'success');
    showPhoneAlert(message,'chat',id);
}
function showMomentAlert(message) {
    recordActivity('朋友圈提醒',message,'success');
    showPhoneAlert(message,'discover','');
}
function messageBannersEnabled(ctx=context()){
    return ctx?.extensionSettings?.[SETTINGS_KEY]?.messageBanners!==false;
}
function dismissMessageBanner(){
    if(notificationTimer){clearTimeout(notificationTimer);notificationTimer=null;}
    if(nodes?.notification)nodes.notification.hidden=true;
    if(nodes?.inlineNotification)nodes.inlineNotification.hidden=true;
}
function setMessageBannersEnabled(enabled){
    const ctx=context();
    if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function'){
        if(nodes?.messageBannerToggle)nodes.messageBannerToggle.checked=messageBannersEnabled(ctx);
        if(nodes?.messageBannerStatus)nodes.messageBannerStatus.textContent='酒馆设置尚未就绪，消息通知选项未保存。';
        return;
    }
    const config=ctx.extensionSettings[SETTINGS_KEY]||={};
    const previous=config.messageBanners;
    config.messageBanners=!!enabled;
    try{ctx.saveSettingsDebounced();}
    catch(error){
       config.messageBanners=previous;
       if(nodes?.messageBannerToggle)nodes.messageBannerToggle.checked=messageBannersEnabled(ctx);
       if(nodes?.messageBannerStatus)nodes.messageBannerStatus.textContent='保存失败：'+String(error.message||error);
       return;
    }
    if(!enabled)dismissMessageBanner();
    if(nodes?.messageBannerStatus)nodes.messageBannerStatus.textContent=enabled
     ?'已开启：新私聊及朋友圈动态会在手机顶部或酒馆正文页顶部提醒。'
     :'已关闭：仍可到咕叽聊和朋友圈查看已有消息。';
}
function showPhoneAlert(message,screen,id) {
    if(!messageBannersEnabled()||!nodes?.notification||!nodes?.inlineNotification)return;
    const inside=Boolean(root?.classList.contains('lp-open'));
    const target=inside?nodes.inlineNotification:nodes.notification;
    const other=inside?nodes.notification:nodes.inlineNotification;
    other.hidden=true;
    const badge=document.createElement('span');
    badge.className='lp-message-banner-icon';
    badge.textContent=screen==='discover'?'◉':'✉';
    const text=document.createElement('span');
    text.className='lp-message-banner-text';
    const title=document.createElement('strong');
    title.textContent=screen==='discover'?'朋友圈 · 新动态':'咕叽聊 · 新消息';
    const detail=document.createElement('small');
    detail.textContent=String(message||'').slice(0,130);
    text.append(title,detail);target.replaceChildren(badge,text);
    target.hidden=false;
    target.dataset.contactId=id;
    target.dataset.alertScreen=screen;
    if(notificationTimer)clearTimeout(notificationTimer);
    notificationTimer=setTimeout(()=>{dismissMessageBanner();},5600);
}
async function clearMomentsUnread(ctx=context()) {
    const old=readRootData(ctx);
    if(!unreadMoments(old))return;
    const data=structuredClone(old);data.unreadMoments=0;
    try {await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});if(mounted)render();}
    catch(error){recordError('清除朋友圈未读提醒',error);}
}

function messageText(message) {
    return typeof message?.mes==='string' ? message.mes : typeof message?.text==='string' ? message.text : '';
}
function storyExchangeEvidence(ctx,id=activeContactId) {
    const person=getContactInfo(ctx,id);
    const main=getCharacterName(selectedCharacter(ctx));
    const messages=Array.isArray(ctx?.chat)?ctx.chat:[];
    const positive=/(?:交换(?:了|过)?(?:微信|联系(?:方式|号码)?|手机号|电话号|号码)|互加(?:了|过)?(?:微信|好友|联系方式)|加(?:了|上|过)?(?:微信|好友)|扫码(?:加|通过)|通过了好友申请|添加了.*?好友|把(?:微信|联系方式|号码)给(?:了)?(?:我|你|他|她)|留下了(?:微信|联系方式|电话))/;
    const negation=/(?:没有|没|未|不曾|尚未|还没|不能|不会|拒绝|想要|打算|准备|如果|假如|能否|要不要|可以|希望|问(?:他|她)?(?:要|拿)).{0,16}(?:加微信|交换|联系方式|号码|加好友)/;
    const identity=String(person.name||'');
    for (const msg of messages.slice(-500)) {
        const body=messageText(msg);
        if(!body||body.length>12000)continue;
        const clauses=body.split(/[。！？!?\n]/).filter(Boolean);
        for(const clause of clauses){
            if(!positive.test(clause)||negation.test(clause))continue;
            if(identity&&!clause.includes(identity)&&!clause.includes(person.remark||'\u0000')){
                // "我们交换了联系方式" can safely refer to the primary pair,
                // but not to an arbitrary NPC with the same mainline history.
                if(id!==PRIMARY_CONTACT_ID || !/(?:我们|我和你|你和我|彼此)/.test(clause))continue;
            }
            return clause.slice(0,180);
        }
    }
    return '';
}

async function maybeAutoFriendRequest(ctx=context()) {
    if(autoRequestWorking||relationSyncWorking||autonomousWorking||busy||document.visibilityState==='hidden'||!selectedCharacter(ctx))return;
    const saved=readRootData(ctx),cfg=socialConfig(saved);
    if(!cfg.relationSync||cfg.phoneInPast||!cfg.characterRequests)return;
    const eligible=[PRIMARY_CONTACT_ID,...saved.contacts.map(c=>c.id)].find(id=>{
        if(friendshipState(readData(ctx,id))!=='stranger')return false;
        const evidence=storyExchangeEvidence(ctx,id);
        if(!evidence)return false;
        return saved.storyRequestDecisions?.[id]!==evidence;
    });
    if(!eligible)return;
    const evidence=storyExchangeEvidence(ctx,eligible);
    const metadata=ctx.chatMetadata,cid=ctx.characterId,chatid=ctx.chatId;
    const same=()=>ctx.chatMetadata===metadata&&ctx.characterId===cid&&ctx.chatId===chatid;
    autoRequestWorking=true;
    const job=startBusy('friend');
    try{
        // Persist a decision marker before generation so a refresh never duplicates a request.
        const root=structuredClone(readRootData(ctx));
        root.storyRequestDecisions={...root.storyRequestDecisions,[eligible]:evidence};
        await writeData(ctx,{...root,__contactId:PRIMARY_CONTACT_ID});
        if(!same())return;
        const data=structuredClone(readData(ctx,eligible));
        const person=contactCharacter(ctx,eligible);
        const system=await composePhonePrompt(ctx,person,data);
        const answer=await generateWithTimeout(ctx,{
            task:'autonomy',systemPrompt:system+'\n\n【是否主动申请好友】主线里这两个人已经交换联系方式，但尚未互加好友。请按当前角色的自主意愿决定是否向玩家发起好友申请。可以不申请。只输出 APPLY 或 SKIP。',
            prompt:[...buildPrompt(data,ctx,person).slice(-8),{role:'user',content:'【主线已发生】'+evidence+'\n是否由你主动发起好友申请？'}]
        },data);
        if(!same()||!/^APPLY$/i.test(stripModelReasoning(answer)))return;
        const latest=structuredClone(readData(ctx,eligible));
        if(friendshipState(latest)!=='stranger')return;
        rememberFriendship(latest,'incoming','对方已向 {{user}} 发送好友申请。');
        await writeData(ctx,{...latest,__contactId:eligible});
        recordActivity('收到好友申请',getContactInfo(ctx,eligible).name+' 已向 '+personaName(ctx)+' 发送好友申请','success');
        if(mounted)render();
    }catch(e){recordError('角色主动好友申请',e);}
    finally{autoRequestWorking=false;finishBusy(job);}
}

function contactAccess(ctx,id=activeContactId) {
    const info=getContactInfo(ctx,id);
    const data=readData(ctx,id);
    const state=friendshipState(data);
    if(['friends','incoming','outgoing'].includes(state)) return {allowed:true,source:'已建立联系'};
    if(id!==PRIMARY_CONTACT_ID && info.source==='manual') return {allowed:true,source:'玩家手动添加'};
    if(info.contactAccess==='manual'||data.contactAccess==='manual')return {allowed:true,source:'手动确认拥有联系方式'};
    const scene=storyExchangeEvidence(ctx,id);
    return scene?{allowed:true,source:'正文中已交换联系方式',evidence:scene}:{allowed:false,source:'尚无交换联系方式的剧情证据'};
}
async function markContactExchanged() {
    if(busy)return;
    const ctx=context();
    if(!selectedCharacter(ctx)||contactAccess(ctx).allowed)return;
    const session=captureSession(ctx),id=activeContactId;
    const detail=resolvePhonePlaceholders('{{user}} 与 ',ctx)+contactDisplayName(ctx,id)+' 已交换联系方式。';
    if(!await confirmPhoneAction('确认交换联系方式',detail,'确认')||!sameSession(session)||busy||contactAccess(ctx,id).allowed)return;
    const data=structuredClone(readData(ctx,id));
    data.contactAccess='manual';
    try {
        if(id!==PRIMARY_CONTACT_ID){
            const root=structuredClone(readRootData(ctx));
            const info=root.contacts.find(x=>x.id===id);
            if(info)info.contactAccess='manual';
            data.contacts=root.contacts;
        }
        await writeData(ctx,data);
        if(sameSession(session))render();
    }catch(e){if(sameSession(session))setStatus(recordError('保存联系方式',e),'error');}
}


function validStickerImage(image) {
    return typeof image==='string' && image.length<=500000 && /^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=\r\n]+$/.test(image);
}
function stickerLibrary(ctx=context()) {
 const saved=worldPhotos(ctx).filter(p=>p.folder==='表情包'&&validStickerImage(p.image))
  .map(p=>({...p,label:String(p.label||p.title||'表情包').slice(0,60)}));
 // Previous versions saved stickers globally under "stickers". Keep them
 // available until the user next changes the library, then migrate in one save.
 const legacy=ctx?.extensionSettings?.[SETTINGS_KEY]?.stickers;
 const old=Array.isArray(legacy)?legacy.filter(item=>item&&typeof item.id==='string'&&validStickerImage(item.image)&&typeof item.label==='string'):[];
 const seen=new Set(saved.map(p=>p.image));
 return [...saved,...old.filter(p=>!seen.has(p.image))].slice(0,STICKER_LIMIT);
}
function legacyAlbumStickers(ctx=context()){
 const source=ctx?.extensionSettings?.[SETTINGS_KEY]?.stickers;
 return Array.isArray(source)?source.filter(item=>item&&typeof item.id==='string'&&validStickerImage(item.image))
  .map(item=>({...item,legacySticker:true,owner:'world',ownerName:'世界相册',folder:'表情包',
   title:String(item.label||item.title||'表情包').slice(0,60)})):[];
}
function deleteLegacySticker(id,ctx=context()){
 const settings=ctx?.extensionSettings?.[SETTINGS_KEY],list=settings?.stickers;
 if(!Array.isArray(list)||typeof ctx.saveSettingsDebounced!=='function')throw Error('旧版表情包数据不可用');
 const index=list.findIndex(item=>item.id===id);
 if(index<0)throw Error('找不到旧版表情包');
 const previous=settings.stickers;
 settings.stickers=list.filter(item=>item.id!==id);
 try{ctx.saveSettingsDebounced();}catch(error){settings.stickers=previous;throw error;}
 return true;
}
function deleteLegacyStickersFrom(id,ctx=context()){
 const settings=ctx?.extensionSettings?.[SETTINGS_KEY],list=settings?.stickers;
 if(!Array.isArray(list)||typeof ctx.saveSettingsDebounced!=='function')throw Error('旧版表情包数据不可用');
 const index=list.findIndex(item=>item.id===id);
 if(index<0)throw Error('未找到所选旧版表情包');
 const removed=list.length-index;
 settings.stickers=list.slice(0,index);
 ctx.saveSettingsDebounced();
 return removed;
}
function migrateLegacyStickers(ctx=context()){
 const legacy=ctx?.extensionSettings?.[SETTINGS_KEY]?.stickers;
 if(!Array.isArray(legacy)||!legacy.length)return false;
 const library=stickerLibrary(ctx),existing=worldPhotos(ctx);
 if(library.length+existing.filter(p=>p.folder!=='表情包').length>150)
  throw Error('世界相册空间不足，请先清理相册');
 // Only clear legacy storage after successfully persisting the migrated images.
 saveStickerLibrary(library,ctx);
 return true;
}
function saveStickerLibrary(list,ctx=context()){
 if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')
  throw Error('酒馆设置尚未就绪');
 if(list.length>STICKER_LIMIT||list.reduce((n,item)=>n+(item.image?.length||0),0)>STICKER_TOTAL_CHARS)
  throw Error('表情包库达到安全上限（100张、合计约3MB），请分批导入更小的图片');
 const all=worldPhotos(ctx),rest=all.filter(p=>p.folder!=='表情包');
 const stickers=list.map(item=>({
  ...item,owner:'world',ownerName:'世界相册',folder:'表情包',access:'public',
  title:String(item.label||item.title||'表情包').slice(0,60),
  label:String(item.label||item.title||'表情包').slice(0,60),
  description:String(item.description||'').slice(0,500),
  usage:String(item.usage||'').slice(0,160)
 }));
 saveWorldPhotos([...rest,...stickers],ctx);
 // Remove the legacy copy after successfully saving; no duplicate storage.
 const settings=ctx.extensionSettings[SETTINGS_KEY];
 if(settings&&Object.prototype.hasOwnProperty.call(settings,'stickers')){
  delete settings.stickers;ctx.saveSettingsDebounced();
 }
}
function saveSticker(image,label,ctx=context(),usage=''){
 if(!validStickerImage(image))throw Error('请使用350KB以内的PNG、JPG、WebP或GIF图片');
 label=String(label||'').trim().slice(0,60);
 if(!label)throw Error('请填写表情包名称／关键词，方便角色选用');
 const list=stickerLibrary(ctx),duplicate=list.find(item=>item.image===image);
 if(duplicate)return duplicate;
 const item={id:'s-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10),
  owner:'world',ownerName:'世界相册',folder:'表情包',access:'public',
  label,title:label,description:'',image,...(usage?{usage:String(usage).slice(0,120)}:{})};
 saveStickerLibrary([...list,item],ctx);return item;
}
function chooseStickerCandidates(catalog,data){
    if(!catalog.length)return [];
    const recent=(data?.messages||[]).slice(-7).map(m=>String(m?.text||'')).join(' ').slice(-850);
    const emotions={开心:['笑','哈哈','开心','高兴','好耶','快乐'],难过:['哭','伤心','难过','呜呜','委屈'],生气:['气','骂','烦','无语'],害羞:['害羞','脸红','亲亲','爱你'],疑惑:['疑惑','为什么','不懂','问号','？'],震惊:['震惊','惊讶','我靠','救命'],撒娇:['撒娇','抱抱','贴贴'],得意:['得意','哼','骄傲']};
    return catalog.map((item,index)=>{
        const tags=String(item.label||'')+' '+String(item.usage||'');
        let score=item.usage?1:0;
        for(const [emotion,words] of Object.entries(emotions))
            if(tags.includes(emotion)&&words.some(word=>recent.includes(word)))score+=5;
        for(const token of tags.split(/[，,、/／；;\s（）()·._-]+/).filter(v=>v.length>=2).slice(0,15))
            if(recent.includes(token))score+=4;
        return {item,index,score};
    }).sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,18).map(x=>x.item);
}
function stickerPrompt(catalog) {
    if(!catalog.length)return '';
    return '你可以像真人聊天一样，自然地主动选择以下表情包（并非必须发送）。参考当前语境、人物性格及名称/用途的情绪标签，契合时可与文字搭配，也可只发表情包；无需等待玩家提起，也不要每轮机械发送。名称和用途仅是标签，不能推断未描述的图像细节。'+
        '用 [[sticker:ID]] 表示角色选择发送图片。仅可使用下列 ID，玩家发过的图片归玩家。\n'+
        JSON.stringify(catalog.map(({id,label,usage})=>({id,label,...(usage?{usage}:{})})));
}
function parseMessageStickers(source,catalog,{keepUnknown=false}={}) {
    const stickers=[];
    const key=value=>String(value||'').normalize('NFKC').trim().toLowerCase();
    const text=String(source||'').replace(/\[\[sticker\s*[:：]\s*([^\]\r\n]+)\]\]|\[表情包\s*[:：]\s*([^\]\r\n]+)\]/gi,
        (token,id,label)=>{
            const query=key(id??label);
            const named=catalog.filter(item=>key(item.label)===query);
            const match=catalog.find(item=>key(item.id)===query)||(named.length===1?named[0]:null);
            if(!match)return keepUnknown?token:'';
            if(stickers.length<5)stickers.push(match);
            return '';
        }).trim();
    if(!stickers.length)return {text};
    const stickerName=stickers.map(item=>item.label).join('、').slice(0,180);
    if(!text&&stickers.length===1)return {text:'[表情包：'+stickerName+']',image:stickers[0].image,sticker:true,stickerName};
    return {text:text||'[表情包：'+stickerName+']',stickerImages:stickers.map(item=>item.image),stickerName,...(!text?{sticker:true}:{})};
}
function renderLegacyPhoneSticker(message,catalog) {
    if(!catalog.length||message.recalledAt||message.sticker||message.stickerImages?.length||
        !/\[\[sticker\s*[:：]|\[表情包\s*[:：]/i.test(message.text))return message;
    return {...message,...parseMessageStickers(message.text,catalog,{keepUnknown:true})};
}
function parseStickerReply(reply,data,catalog,photos=[]) {
    const source=reply.replace(/(\[\[(?:reply:[^\]\r\n]+|voice)\]\])[ \t]*\r?\n(?!\s*\[PHONE_NEXT\])/gi,'$1 ');
    const photosInText=[];
    const masked=source.replace(/［[^［］\r\n]+］/g,photo=>{photosInText.push(photo);return '\uE000'+(photosInText.length-1)+'\uE001';});
    const parts=data?.config?.messageStyle==='unrestricted'
        ?masked.split(/\s*\[PHONE_NEXT\]\s*/).map(part=>part.trim()).filter(Boolean).slice(0,5)
        :splitPhoneReply(masked,data);
    return parts.flatMap(chunk=>{
        const part=chunk.replace(/\uE000(\d+)\uE001/g,(token,id)=>photosInText[id]??token);
        const action=/^\[\[(?:recall:([^\]\r\n]+)|(call|accept-call|decline-call|cancel-call|end-call))\]\]$/i.exec(part);
        if(action)return [{text:'',...(action[1]?{recallId:action[1].trim()}:{callAction:action[2].toLowerCase()})}];
        let replyTo='',voice=false;
        const body=part.replace(/^(?:\s*\[\[(?:reply:[^\]\r\n]+|voice)\]\])+/i,tags=>{
            for(const tag of tags.matchAll(/\[\[(?:reply:([^\]\r\n]+)|(voice))\]\]/gi)){
                if(tag[1])replyTo=tag[1].trim();
                if(tag[2])voice=true;
            }
            return '';
        });
        const takeQuote=()=>{
            const quote=replyTo?{replyTo}:{};
            replyTo='';return quote;
        };
        return splitVirtualPhotos(body).flatMap(part=>{
            if(part.virtualPhoto)return [{...part,...takeQuote()}];
            const images=[];let description='';
            const message=parseMessageStickers(part.text.replace(/\[\[photo:([^\]\r\n]+)\]\]/g,(token,id)=>{
                const photo=photos.find(item=>item.id===id.trim());
                if(photo&&images.length<9){images.push(photo.image);description||=photo.description||photo.title||'';}
                return '';
            }),catalog);
            if(!message.text&&!images.length)return [];
            if(images.length&&message.sticker){
                message.stickerImages=message.stickerImages||[message.image];
                delete message.image;delete message.sticker;message.text='';
            }
            return [{...message,text:message.text||('[图片] '+description).trim(),...(images.length?{images}:{}),
                ...takeQuote(),...(voice&&message.text&&!message.sticker?{voice:true}:{})}];
        });
    });
}
function phoneMessageActionPrompt(data) {
    const call=activePhoneCall(data.messages);
    const instructions=call?.callState==='connected'
        ?'通话已接通。通话中说的话用 [[voice]]，可单独输出 [[end-call]] 挂断。'
        :call?.from==='user'?'用户正在拨号，可单独输出 [[accept-call]] 接听或 [[decline-call]] 拒接。'
        :call?'你正在呼叫用户，可单独输出 [[cancel-call]] 取消。'
        :'适合打电话时可单独输出 [[call]] 发起来电。';
    return '【聊天动作】引用实际消息时用 [[reply:消息ID]] 放在回复开头，只有需要时才引用。'+
        '虚拟照片写成 ［照片描述］，每一对全角括号形成独立照片。语音以 [[voice]] 开头，后接说话原文，可以与引用搭配。撤回自己发出的消息用 [[recall:消息ID]] 单独发送。'+
        instructions+' 连续消息或动作之间用 [PHONE_NEXT] 分开。';
}
function phoneReplyTargets(data,limit=phoneHistoryLimit(data)) {
    return new Set(limitPhoneHistory(data.messages,limit).filter(m=>m.id&&!m.recalledAt&&['user','character'].includes(m.from)).map(m=>m.id));
}
function applyCharacterChatMessages(data,parts,ctx,char,targets) {
    let sent=0,changed=false;
    for(const {recallId,callAction,replyTo,...part} of parts){
        if(recallId){
            if(targets.has(recallId)&&recallPhoneMessage(data.messages,recallId,'character'))changed=true;
        }else if(callAction){
            const call=activePhoneCall(data.messages);
            if(callAction==='call'){
                if(!call){appendPhoneMessage(data,'character','[语音通话]',{callState:'ringing'});sent++;}
            }else if(applyPhoneCallAction(call,callAction.replace('-call',''),'character'))changed=true;
        }else{
            const target=targets.has(replyTo)&&data.messages.find(m=>m.id===replyTo&&!m.recalledAt);
            const callSpeech=part.voice&&activePhoneCall(data.messages)?.callState==='connected';
            appendPhoneMessage(data,'character',resolvePhonePlaceholders(part.text,ctx,char),
                {...part,...(target?{replyTo:target.id}:{}),...(callSpeech?{callSpeech:true}:{})});
            sent++;
        }
    }
    return {sent,changed};
}
function visiblePhoneMessageText(message) {
    if(!message||message.sticker||message.virtualPhoto||message.attachment||isAutomaticPhotoText(message))return '';
    return message.text||'';
}
function renderStickerLibrary() {
    if(!nodes?.stickerLibrary||!nodes?.emojiPanel)return;
    const list=stickerLibrary();
    for(const [container,manage] of [[nodes.stickerLibrary,true],[nodes.emojiPanel,false]]) {
        container.replaceChildren();
        if(!list.length) {
            const empty=document.createElement('p');empty.textContent=manage?'还没有表情包，可到「相册 → 世界相册 → 表情包」添加':'还没有表情包，请到世界相册添加';container.append(empty);
        }
        const pageKey=manage?'manage':'send';
        for(const item of list.slice(0,stickerPages[pageKey]*STICKER_PAGE_SIZE)) {
            const card=document.createElement('div');card.className='lp-sticker-card';
            const picture=document.createElement('img');picture.src=item.image;picture.alt=item.label;picture.loading='lazy';
            const label=document.createElement('span');label.textContent=item.label;
            const button=document.createElement('button');button.type='button';button.dataset.stickerId=item.id;
            button.dataset.stickerAction=manage?'rename':'send';button.setAttribute('aria-label',(manage?'修改名称：':'发送表情包：')+item.label);
            button.append(picture);
            if(manage)button.append(label); // Names/usage are model metadata, not visible picker captions.
            card.append(button);
            if(manage){const remove=document.createElement('button');remove.type='button';remove.textContent='删除';remove.dataset.stickerId=item.id;remove.dataset.stickerAction='delete';card.append(remove);}
            container.append(card);
        }
        if(stickerPages[pageKey]*STICKER_PAGE_SIZE<list.length){
            const more=document.createElement('button');more.type='button';more.dataset.stickerMore=pageKey;
            more.className='lp-sticker-more';more.textContent=`显示更多（剩余 ${list.length-stickerPages[pageKey]*STICKER_PAGE_SIZE} 张）`;
            container.append(more);
        }
    }
}
async function useSticker(id,action) {
    const ctx=context(),list=stickerLibrary(ctx),item=list.find(sticker=>sticker.id===id);
    if(!item)return;
    if(action==='send'){
        recordActivity('表情包发送','已保存表情包消息');
        const draft=nodes.input.value.trim();
        if(draft)return sendUserMessage(draft,'',null,{stickerImages:[item.image],stickerName:item.label});
        return sendUserMessage('[表情包：'+item.label+']',item.image,item);
    }
    try{
        if(action==='delete') {
            if(!window.confirm('删除这个表情包？已发送的图片仍保留在聊天记录中。'))return;
            saveStickerLibrary(list.filter(sticker=>sticker.id!==id),ctx);
        } else if(action==='rename') {
            const label=window.prompt('表情包名称／关键词',item.label);
            if(label===null)return;
            if(!label.trim())throw new Error('名称不能为空');
            saveStickerLibrary(list.map(sticker=>sticker.id===id?{...sticker,label:label.trim().slice(0,60)}:sticker),ctx);
        }
        renderStickerLibrary();nodes.stickerStatus.textContent='已保存';
    }catch(error){nodes.stickerStatus.textContent=error.message;}
}
async function uploadStickers(files) {
    if(stickerUploading)return;
    stickerUploading=true;
    try{
        await importStickerAssets(files.map(file=>({file,label:file.name.replace(/\.[^.]+$/,'').trim()||'表情包'})));
    }catch(error){if(nodes)nodes.stickerStatus.textContent=redactDiagnostic(error.message);}
    finally{stickerUploading=false;if(nodes)renderStickerLibrary();}
}
async function importStickerAssets(assets,ctx=context()) {
    const old=stickerLibrary(ctx),added=[],seen=new Set(old.map(item=>item.image));
    let total=old.reduce((n,item)=>n+item.image.length,0),skipped=0;
    for(const asset of assets){
        const {label,usage}=asset;
        if(old.length+added.length>=STICKER_LIMIT){skipped++;continue;}
        const file=typeof asset.getFile==='function'?await asset.getFile():asset.file;
        if(!asset.image&&(!['image/png','image/jpeg','image/webp','image/gif'].includes(file?.type)||file.size>350*1024)){skipped++;continue;}
        const image=typeof asset.image==='string'?asset.image:await new Promise((resolve,reject)=>{
            const reader=new FileReader();reader.onload=()=>resolve(reader.result);
            reader.onerror=()=>reject(new Error('读取表情包图片失败'));
            reader.readAsDataURL(file);
        });
        if(!validStickerImage(image)||seen.has(image)||total+image.length>STICKER_TOTAL_CHARS){skipped++;continue;}
        const name=String(label||'表情包').trim().slice(0,60)||'表情包';
        added.push({id:'s-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10),
            image,label:name,...(usage?{usage:String(usage).trim().slice(0,120)}:{})});
        seen.add(image);total+=image.length;
        if(added.length%10===0){
            if(nodes?.stickerStatus)nodes.stickerStatus.textContent=`已读取 ${added.length} 张，正在准备一次性保存…`;
            await new Promise(resolve=>setTimeout(resolve,0));
        }
    }
    // One settings save per batch: never serialize the whole growing library per image.
    if(added.length)saveStickerLibrary([...old,...added],ctx);
    if(nodes?.stickerStatus)nodes.stickerStatus.textContent=`已新增 ${added.length} 张，跳过 ${skipped} 张（重复、超限或格式不符）。`+
        (skipped?'可分批导入更小的图片；现有表情包没有被替换。':'');
    return {added:added.length,skipped};
}
function parseStickerCatalogCsv(text) {
    const rows=[],current=[];let cell='',quoted=false;
    const input=String(text||'').replace(/^\uFEFF/,'');
    for(let i=0;i<input.length;i++){
        const ch=input[i];
        if(ch==='"'){
            if(quoted&&input[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;
        }else if(ch===','&&!quoted){current.push(cell);cell='';}
        else if((ch==='\n'||ch==='\r')&&!quoted){
            if(ch==='\r'&&input[i+1]==='\n')i++;
            current.push(cell);if(current.some(value=>value.trim()))rows.push(current.slice());current.length=0;cell='';
        }else cell+=ch;
    }
    current.push(cell);if(current.some(value=>value.trim()))rows.push(current);
    const [header,...records]=rows,items=new Map();if(!header)return items;
    const at=name=>header.indexOf(name),pathOf=row=>String(row[at('相对路径')]||row[at('原文件名')]||'').replace(/^\.\//,'').replaceAll('\\','/');
    for(const row of records){
        const path=pathOf(row);if(!path)continue;
        const info={label:String(row[at('内容')]||'').trim(),usage:String(row[at('用途')]||'').trim()};
        items.set(path,info);
        const filename=path.split('/').at(-1);if(!items.has(filename))items.set(filename,info);
    }
    return items;
}
async function zipStickerEntries(file) {
    if(file.size>30*1024*1024)throw new Error('ZIP 超过30MB，请拆成较小的表情包文件');
    const bytes=new Uint8Array(await file.arrayBuffer()),view=new DataView(bytes.buffer);
    let end=-1;
    for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--){
        if(view.getUint32(i,true)===0x06054b50){end=i;break;}
    }
    if(end<0)throw new Error('没有找到有效的 ZIP 目录');
    const count=view.getUint16(end+10,true),offset=view.getUint32(end+16,true),entries=[];
    if(count>1500||count===65535)throw new Error('ZIP 文件条目过多或使用了不支持的 ZIP64 格式');
    let cursor=offset,total=0;
    for(let i=0;i<count;i++){
        if(cursor+46>bytes.length||view.getUint32(cursor,true)!==0x02014b50)throw new Error('ZIP 文件目录不完整');
        const method=view.getUint16(cursor+10,true),compressed=view.getUint32(cursor+20,true),uncompressed=view.getUint32(cursor+24,true);
        const nameSize=view.getUint16(cursor+28,true),extra=view.getUint16(cursor+30,true),comment=view.getUint16(cursor+32,true);
        const local=view.getUint32(cursor+42,true),next=cursor+46+nameSize+extra+comment;
        if(next>bytes.length||local+30>bytes.length)throw new Error('ZIP 条目边界无效');
        const path=new TextDecoder('utf-8').decode(bytes.slice(cursor+46,cursor+46+nameSize)).replaceAll('\\','/');
        cursor=next;
        if(path.endsWith('/')||path.startsWith('/')||path.split('/').includes('..'))continue;
        total+=uncompressed;if(total>55*1024*1024)throw new Error('ZIP 解压后的内容过大，已停止导入');
        if(view.getUint32(local,true)!==0x04034b50)throw new Error('ZIP 图片数据不完整');
        const start=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
        if(start+compressed>bytes.length)throw new Error('ZIP 图片数据长度无效');
        entries.push({path,method,compressed,uncompressed,start});
    }
    return {entries,async read(entry){
        if(entry.uncompressed>1024*1024)throw new Error('单个 ZIP 条目超过1MB，不适合表情包导入');
        const data=bytes.slice(entry.start,entry.start+entry.compressed);
        if(entry.method===0)return data;
        if(entry.method!==8||typeof DecompressionStream!=='function')throw new Error('此浏览器无法解压该 ZIP，请先解压后批量选择图片和 CSV');
        let raw;
        try{raw=new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());}
        catch{throw new Error('ZIP 解压失败；请尝试解压后导入图片与目录 CSV');}
        if(raw.length!==entry.uncompressed)throw new Error('ZIP 解压长度不匹配');
        return raw;
    }};
}
async function uploadStickerPack(files) {
    if(stickerUploading)return;
    stickerUploading=true;
    try{
        const zip=files.find(file=>/\.zip$/i.test(file.name));
        let catalog=new Map(),assets=[];
        if(zip){
            const archive=await zipStickerEntries(zip);
            const index=archive.entries.find(entry=>/\.(?:csv)$/i.test(entry.path)&&/目录|catalog/i.test(entry.path));
            if(index)catalog=parseStickerCatalogCsv(new TextDecoder('utf-8').decode(await archive.read(index)));
            assets=archive.entries.filter(entry=>/\.(?:png|jpe?g|webp|gif)$/i.test(entry.path)&&entry.uncompressed<=350*1024)
                .map(entry=>{
                    const name=entry.path.split('/').at(-1),info=catalog.get(entry.path)||catalog.get(name)||{};
                    const type=/\.png$/i.test(name)?'image/png':/\.gif$/i.test(name)?'image/gif':/\.webp$/i.test(name)?'image/webp':'image/jpeg';
                    return {label:info.label||name.replace(/\.[^.]+$/,''),usage:info.usage,
                        getFile:async()=>new Blob([await archive.read(entry)],{type})};
                });
        }else{
            const csv=files.find(file=>/\.csv$/i.test(file.name));
            if(csv)catalog=parseStickerCatalogCsv(await csv.text());
            const json=files.find(file=>/\.json$/i.test(file.name));
            if(json){
                const content=JSON.parse(await json.text());
                assets=(Array.isArray(content)?content:content.stickers||[]).map(item=>({image:item.image,label:item.label,usage:item.usage}));
            }else assets=files.filter(file=>file.type.startsWith('image/')).map(file=>{
                const info=catalog.get(file.webkitRelativePath)||catalog.get(file.name)||{};
                return {file,label:info.label||file.name.replace(/\.[^.]+$/,''),usage:info.usage};
            });
        }
        if(!assets.length)throw new Error('没有找到可导入的图片；请选择含图片的 ZIP、JSON，或同时选择图片与目录 CSV');
        await importStickerAssets(assets);
    }catch(error){if(nodes?.stickerStatus)nodes.stickerStatus.textContent=redactDiagnostic(error.message);}
    finally{stickerUploading=false;if(nodes)renderStickerLibrary();}
}

// Native Android pickers can dispatch dialog cancel/Escape while returning.
// Keep the current panel and draft alive until that return sequence finishes.
function beginFilePicker() {
    pickerState={screen:activeScreen,scroll:nodes?.messages?.scrollTop||0};
    pickerGuardUntil=0;
}
function filePickerReturning() { return Boolean(pickerState)||Date.now()<pickerGuardUntil; }
function finishFilePicker() {
    if(!pickerState)return;
    const saved=pickerState;pickerState=null;pickerGuardUntil=Date.now()+2800;
    if(!mounted||!extensionEnabled)return;
    const panel=root.querySelector('.lp-panel');
    if(panel && !panel.open && typeof panel.showModal==='function')panel.showModal();
    if(activeScreen!==saved.screen)setScreen(saved.screen);
    if(nodes?.messages)nodes.messages.scrollTop=saved.scroll;
}
function currentPersona(ctx) {
    const settings = ctx?.powerUserSettings || {};
    let avatar = '';
    try { avatar = allowedAvatarSrc(document.querySelector('#user_avatar_block .avatar-container.selected img, #user_avatar_block .selected img')?.getAttribute('src')); } catch { /* host not mounted */ }
    if(!avatar) {
        const chat=Array.isArray(ctx?.chat)?ctx.chat:[];
        const userMessage=[...chat].reverse().find(m=>m?.is_user&&m?.force_avatar);
        avatar=allowedAvatarSrc(userMessage?.force_avatar);
    }
    if(!avatar) {
        const matches=Object.entries(settings.personas||{}).filter(([id,name])=>name===ctx?.name1);
        if(matches.length===1)avatar='/User Avatars/'+encodeURIComponent(matches[0][0]);
    }
    return { name: personaName(ctx), description: String(settings.persona_description || ''),
        lorebook: String(settings.persona_description_lorebook || '').trim(), avatar: avatar || '/img/user-default.png' };
}
const PHONE_RELATION_LABELS={
 unfamiliar:'不熟',acquaintance:'熟人',friend:'朋友',classmate:'同学',roommate:'室友',alumni:'校友',coworker:'同事',boss:'老板',patron:'金主',ambiguous:'暧昧',lover:'恋人',
 family:'家人',hostile:'敌对',enemy:'仇人',ex:'前任',crush:'暗恋对象',custom:'自定义',unknown:'待确认'
};
function phoneRelationshipFor(ctx=context(),id=activeContactId){
 const saved=readRootData(ctx)?.phoneRelationshipStates?.[id]||{};
 return {
  mode:saved.mode==='manual'?'manual':'auto',
  relation:String(saved.relation||'unknown'),
  custom:String(saved.custom||''),
  details:String(saved.details||''),
  source:String(saved.source||''),
  direction:saved.direction==='user'?'user':'char',
  updatedAt:String(saved.updatedAt||''),
  checkedMessages:Number(saved.checkedMessages)||0,
  checkedMainline:Number(saved.checkedMainline)||0
 };
}
function phoneRelationshipDescription(ctx=context(),id=activeContactId){
 const saved=phoneRelationshipFor(ctx,id);
 const name=saved.relation==='custom'?(saved.custom||'未指定'):(PHONE_RELATION_LABELS[saved.relation]||saved.relation);
 const direction=['boss','patron'].includes(saved.relation)?
  '（'+(saved.direction==='user'?currentPersona(ctx).name+'是'+getContactInfo(ctx,id).name:
   getContactInfo(ctx,id).name+'是'+currentPersona(ctx).name)+'的'+name+'）':'';
 return name+(saved.relation==='crush'?'（角色暗恋 '+currentPersona(ctx).name+'）':direction)+(saved.details?'；'+saved.details:'');
}
function phoneRelationshipPrompt(ctx=context(),id=activeContactId){
 const saved=phoneRelationshipFor(ctx,id),label=phoneRelationshipDescription(ctx,id);
 if(saved.relation==='unknown'&&!saved.details)return '';
 return '【咕叽聊关系资料】当前 '+getContactInfo(ctx,id).name+' 与 '+currentPersona(ctx).name+
  ' 的关系：'+label+'。来源：'+(saved.mode==='manual'?'用户明确设定':'依据设定及已发生剧情自动识别')+
  '。按角色本人性格、世界书关系阶段／好感度阈值、当前时间线和已发生事实决定态度。关系不等于微信好友状态；不得把未来关系当作当前事实，不得替玩家补写心理或言行。';
}
function renderPhoneRelationshipChoices(){
 const grid=nodes?.relationChoiceGrid,select=nodes?.relationChoice;
 if(!grid||!select)return;
 grid.replaceChildren();
 for(const option of [...select.options].filter(item=>item.value!=='unknown')){
  const btn=document.createElement('button');btn.type='button';
  btn.dataset.relationOption=option.value;
  btn.className='lp-relation-option'+(select.value===option.value?' selected':'')+
   (option.value==='crush'?' wide':'');
  btn.textContent=option.textContent;grid.append(btn);
 }
 const directed=['boss','patron'].includes(select.value);
 nodes.relationDirectionFields.hidden=!directed;
 if(directed){
  const ctx=context(),name=PHONE_RELATION_LABELS[select.value];
  nodes.relationDirectionCharText.textContent=getContactInfo(ctx).name+'是'+currentPersona(ctx).name+'的'+name;
  nodes.relationDirectionUserText.textContent=currentPersona(ctx).name+'是'+getContactInfo(ctx).name+'的'+name;
 }
}
function showPhoneRelationTab(tab='relation'){
 if(!nodes?.profileRoleDialog)return;
 const details=tab==='details';
 nodes.profileDetailsPane.hidden=!details;nodes.profileRelationPane.hidden=details;
 nodes.profileTabDetails.classList.toggle('selected',details);
 nodes.profileTabRelation.classList.toggle('selected',!details);
 if(details)return;
 const ctx=context(),saved=phoneRelationshipFor(ctx),persona=currentPersona(ctx),contact=getContactInfo(ctx);
 nodes.profileRelationNames.textContent=contact.name+' 与 '+persona.name+' 的关系';
 const crushOption=nodes.relationChoice.querySelector('option[value="crush"]');if(crushOption)crushOption.textContent='暗恋对象（'+contact.name+'暗恋'+persona.name+'）';
 nodes.relationManual.checked=saved.mode==='manual';nodes.relationAuto.checked=saved.mode!=='manual';
 nodes.relationManualFields.hidden=saved.mode!=='manual';
 nodes.relationChoice.value=Object.prototype.hasOwnProperty.call(PHONE_RELATION_LABELS,saved.relation)&&saved.relation!=='unknown'?saved.relation:'custom';
 nodes.relationCustom.value=saved.custom||(nodes.relationChoice.value==='custom'&&saved.relation!=='unknown'?saved.relation:'');
 nodes.relationCustomLabel.hidden=nodes.relationChoice.value!=='custom';
 nodes.relationDirectionUser.checked=saved.direction==='user';nodes.relationDirectionChar.checked=saved.direction!=='user';
 renderPhoneRelationshipChoices();
 nodes.relationDetails.value=saved.details;
 nodes.relationCurrent.textContent='当前：'+phoneRelationshipDescription(ctx);
 nodes.relationStatus.textContent='';
 if(saved.mode==='auto'){
  const count=readData(ctx,activeContactId).messages?.length||0,mainline=ctx?.chat?.length||0;
  const changed=!saved.updatedAt||saved.updatedAt!==readRootData(ctx).storyTime||
   count!==saved.checkedMessages||mainline!==saved.checkedMainline;
  if(changed)void detectPhoneRelationship();
 }
}
function confirmPhoneManualRelationship(relation,custom,details,direction='char'){
 const old=root.querySelector('.lp-relation-confirm-overlay');old?.remove();
 const overlay=document.createElement('div');overlay.className='lp-relation-confirm-overlay';
 const dialog=document.createElement('section');dialog.className='lp-relation-confirm-dialog';
 dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
 const title=document.createElement('strong');title.textContent='建议开启自动识别';
 const text=document.createElement('p');text.textContent='手动关系不会随剧情自动更新，建议开启自动识别。';
 const actions=document.createElement('div');
 const b=(label,handler)=>{const node=document.createElement('button');node.type='button';node.textContent=label;node.addEventListener('click',handler);return node;};
 actions.append(
  b('保持手动',()=>{overlay.remove();void savePhoneRelationship('manual',relation,custom,details,'手动设定',direction);}),
  b('保存并开启自动更新',()=>{overlay.remove();void savePhoneRelationship('auto',relation,custom,details,'用户指定的初始关系',direction);})
 );
 dialog.append(title,text,actions,b('取消',()=>overlay.remove()));
 overlay.append(dialog);root.querySelector('.lp-panel')?.append(overlay);
}
async function savePhoneRelationship(mode,relation,custom='',details='',source='',direction='char'){
 const ctx=context(),id=activeContactId,session=captureSession(ctx),data=structuredClone(readRootData(ctx));
 data.phoneRelationshipStates||={};
 data.phoneRelationshipStates[id]={mode,relation,direction,custom:custom.slice(0,80),details:details.slice(0,800),source,updatedAt:data.storyTime||'',checkedMessages:readData(ctx,id).messages?.length||0,checkedMainline:ctx?.chat?.length||0};
 await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});
 if(sameSession(session)){render();showPhoneRelationTab('relation');notifyInteraction('人物关系已保存','success');}
}
async function detectPhoneRelationship(){
 if(busy||autonomousWorking||nodes.relationDetect.disabled)return;
 const ctx=context(),char=contactCharacter(ctx),id=activeContactId,snapshot=captureSession(ctx);
 const data=readData(ctx,id),sceneTime=readRootData(ctx).storyTime;
 nodes.relationDetect.disabled=true;nodes.relationStatus.textContent='正在读取设定与记忆并识别关系…';
 try{
  const modelContext=await composePhonePrompt(ctx,char,data);
  const raw=await phoneGenerate(ctx,{
   task:'default',maxTokens:750,
   systemPrompt:'你是人物关系状态提取器。只根据给出的真实角色资料、已触发世界书、预设及可信剧情记忆提取当前关系，不编造进度、数值和未来事件。只输出合法JSON。',
   prompt:[{role:'user',content:[
    '当前小手机故事时间：'+sceneTime,
    '注意：小手机时间可能早于或晚于酒馆正文；不得根据正文晚于该时间的事件推定当前关系，未来事件若无可确认的过去日期则不能采用。',
    '如果世界书有关系阶段和好感度阈值，必须遵循既有条件，未满足或资料不明则返回 unknown。若只有角色暗恋用户，则关系为 crush，不意味着用户也喜欢角色。',
    '允许关系：'+Object.keys(PHONE_RELATION_LABELS).join(', '),
    '返回JSON：{"relation":"unknown","custom":"","details":"不超过100字的可核实当前关系摘要","source":"设定/剧情/记忆的简要依据"}。没有明确证据关系为 unknown。',
    modelContext.slice(0,15000)
   ].join('\n')}]},data);
  if(!sameSession(snapshot))return;
  const cleaned=stripModelReasoning(String(raw||'')),first=cleaned.indexOf('{'),last=cleaned.lastIndexOf('}');
  if(first<0||last<=first)throw Error('模型未返回可用的关系数据');
  const parsed=JSON.parse(cleaned.slice(first,last+1));
  const relation=Object.prototype.hasOwnProperty.call(PHONE_RELATION_LABELS,parsed.relation)?parsed.relation:'unknown';
  await savePhoneRelationship('auto',relation,String(parsed.custom||''),String(parsed.details||''),String(parsed.source||''));
 }catch(error){nodes.relationStatus.textContent='';notifyInteraction('识别失败：'+String(error.message||error),'error');}
 finally{nodes.relationDetect.disabled=false;}
}
function phoneUserDisplayName(ctx=context()){
    return readPhoneAccounts(ctx).people?.user?.name||personaName(ctx);
}
function editPhoneUserName(){
    const ctx=context();
    const next=window.prompt(resolvePhonePlaceholders('修改咕叽聊显示名称（留空恢复为 {{user}}）',ctx),phoneUserDisplayName(ctx));
    if(next===null)return;
    try{
        editPhoneAccount(ctx,'user',{name:next.trim().slice(0,30)});
        renderPersona(ctx);renderMomentCover(ctx);
        notifyInteraction('咕叽聊名字已保存','success');
    }catch(error){notifyInteraction('修改名字失败：'+String(error.message||error),'error');}
}
function personaNames(ctx) {
    const persona = currentPersona(ctx);
    const names = new Set([persona.name, 'user', '玩家', '用户', '{{user}}']);
    for (const match of persona.description.matchAll(/(?:^|\n)\s*(?:姓名|名字|昵称|别名|化名)[：:]\s*([^\n。；]+)/g)) {
        for (const name of match[1].split(/[、，,／/|]/)) if (name.trim()) names.add(name.trim());
    }
    return names;
}
function phoneBio(id,ctx=context()){
    return readPhoneAccounts(ctx).people?.[phoneContactAccountKey(ctx,id)]?.bio||'';
}
function savePhoneBio(id,text,ctx=context()){
    editPhoneAccount(ctx,id,{bio:String(text||'').trim().slice(0,150)});
}
function editPhoneBio(id){
 const current=phoneBio(id),message=id==='user'?'编辑自己的个性签名':'编辑角色个性签名';
 const next=window.prompt(message+'（清空即可删除签名）',current);
 if(next===null)return;
 try{savePhoneBio(id,next);render();notifyInteraction('个性签名已保存','success');}
 catch(error){notifyInteraction('保存个性签名失败：'+String(error.message||error),'error');}
}
function renderContactMoments(ctx=context()){
 const wrap=nodes?.contactMomentList;if(!wrap)return;
 wrap.replaceChildren();
 const posts=(readRootData(ctx).moments||[]).filter(p=>momentAuthorId(ctx,p)===activeContactId).slice(-25).reverse();
 for(const post of posts){
  const item=document.createElement('div');item.className='lp-contact-moment-preview';
  const date=document.createElement('small');date.textContent=String(post.storyTime||'').replace('T',' ').slice(0,16);
  const text=document.createElement('p');text.textContent=String(post.text||'').slice(0,240);
  item.append(date,text);
  if(post.image&&ALBUM_IMAGE_RE.test(post.image)){
   const image=document.createElement('img');image.src=post.image;image.alt='朋友圈配图';item.append(image);
  }
  wrap.append(item);
 }
 if(!posts.length)wrap.textContent='暂无公开给你的朋友圈动态';
}
function renderPersona(ctx) {
    const persona=currentPersona(ctx);
    nodes.myIdentity.textContent=phoneUserDisplayName(ctx);
    if(nodes.myBio)nodes.myBio.textContent=phoneBio('user',ctx)||'编辑个性签名';
    nodes.myPersona.textContent=resolvePhonePlaceholders(persona.description||'尚未填写人设',ctx,contactCharacter(ctx));
    nodes.myAvatarFallback.textContent=(phoneUserDisplayName(ctx)||'U').slice(0,1);
    const image=nodes.myAvatar;
    const source=allowedAvatarSrc(readRootData(ctx).avatars?.user)||persona.avatar;
    if(image.dataset.currentSource===source)return;
    image.dataset.currentSource=source;
    image.classList.remove('lp-avatar-loaded');
    image.onload=()=>{
        if(image.dataset.currentSource!==source)return;
        image.classList.add('lp-avatar-loaded');
    };
    image.onerror=()=>{
        if(image.dataset.currentSource!==source)return;
        image.classList.remove('lp-avatar-loaded');
        if(nodes?.myAvatarStatus)nodes.myAvatarStatus.textContent='未能加载头像，可点击「更换」重新上传。';
        recordActivity('头像显示','图片无法加载：'+(source.startsWith('data:')?'本地图片数据':'酒馆图片路径'),'error');
    };
    image.src=source;
    if(image.complete&&image.naturalWidth>0)image.classList.add('lp-avatar-loaded');
}

function loadAutonomyUI(ctx=context()) {
    if(!nodes?.autoMessagesMode)return;
    const cfg=socialConfig(readRootData(ctx));
    nodes.autoMessagesMode.value=cfg.messages.mode;
    nodes.autoMessagesDays.value=String(cfg.messages.days);
    nodes.autoMomentsMode.value=cfg.moments.mode;
    nodes.autoMomentsDays.value=String(cfg.moments.days);
    nodes.relationAutoSync.checked=cfg.relationSync;
    nodes.phoneInPast.checked=cfg.phoneInPast;
    nodes.characterRequests.checked=cfg.characterRequests;
    nodes.momentInteractions.checked=cfg.momentInteractions;
    if(nodes.messageBannerToggle)nodes.messageBannerToggle.checked=messageBannersEnabled(ctx);
    if(nodes.messageBannerStatus)nodes.messageBannerStatus.textContent=messageBannersEnabled(ctx)
      ?'已开启：酒馆正文页和咕机内均可显示顶部新消息横幅。'
      :'已关闭新消息横幅提醒。';
    const next=readRootData(ctx).socialSchedule||{};
    const due=key=>cfg[key].mode==='off'?'未启用':Number(next[key]?.nextDue)>0?new Date(next[key].nextDue).toLocaleString():'未设定';
    nodes.autonomyStatus.textContent='下次私聊：'+due('messages')+'；下次朋友圈：'+due('moments')+'。计时使用现实时间，只有酒馆页面运行并可见时才会触发。';
}
async function saveAutonomySettings() {
    if(busy){if(nodes?.autonomyFeedback)nodes.autonomyFeedback.textContent='生成中无法保存，请稍后再试。';return;}
    const ctx=context();
    if(!selectedCharacter(ctx))return;
    const old=readRootData(ctx),previous=socialConfig(old);
    const cfg={
        messages:{mode:nodes.autoMessagesMode.value,days:Number(nodes.autoMessagesDays.value)},
        moments:{mode:nodes.autoMomentsMode.value,days:Number(nodes.autoMomentsDays.value)},
        relationSync:nodes.relationAutoSync.checked,phoneInPast:nodes.phoneInPast.checked,
        characterRequests:nodes.characterRequests.checked,momentInteractions:nodes.momentInteractions.checked
    };
    const verified=socialConfig({socialConfig:cfg});
    const next=structuredClone(old);
    next.socialConfig=verified;
    // Enabling this option must not replay every historical moment with paid model calls.
    if(verified.momentInteractions&&!previous.momentInteractions)
        next.momentInteractionSeen=(next.moments||[]).map(post=>post.id).filter(Boolean).slice(-150);
    if(!verified.momentInteractions)next.pendingMomentReplies=[];
    next.socialSchedule={...(old.socialSchedule||{})};
    for(const kind of ['messages','moments']){
        const before=previous[kind],after=verified[kind];
        if(before.mode!==after.mode||before.days!==after.days||!next.socialSchedule[kind]?.nextDue){
            next.socialSchedule[kind]={nextDue:nextActivityTime(after),cursor:0};
        }
    }
    if(nodes?.autonomyFeedback)nodes.autonomyFeedback.textContent='正在保存活动设置…';
    try {
        await writeData(ctx,{...next,__contactId:PRIMARY_CONTACT_ID});
        loadAutonomyUI(ctx);
        if(nodes?.autonomyFeedback)nodes.autonomyFeedback.textContent='✓ 活动设置保存成功（当前故事存档）';
        recordActivity('保存活动设置','已保存消息间隔、朋友圈间隔及同步选项','success');
        setStatus('活动设置保存成功');
    }catch(e){const message=recordError('保存自主活动设置',e);if(nodes?.autonomyFeedback)nodes.autonomyFeedback.textContent=message;setStatus(message,'error');}
}
async function rescanStoryRelationships() {
    if(!nodes?.autonomyFeedback)return;
    nodes.autonomyFeedback.textContent='正在重新检查主线关系…';
    const result=await syncStoryRelationships(context(),true);
    const explanation={busy:'当前有其他生成或同步任务，稍后再试。',unavailable:'没有可用的单人角色存档。',
        disabled:'「根据正文同步好友关系和申请」尚未启用。',past:'当前启用了主线过去模式，关系同步已暂停。',
        unchanged:'已检查，无新的关系变化。',error:'检查发生错误，请打开运行日志查看。'};
    const message=result?.status==='done'
        ?`✓ 已检查 ${result.scanned} 条正文消息，${result.changed?`识别到 ${result.changed} 项关系变化`:'未发现新的关系变化'}。`
        :(explanation[result?.status]||'检查未完成，请稍后重试。');
    nodes.autonomyFeedback.textContent=message;
    recordActivity('重新检查主线关系',message,result?.status==='error'?'error':'info');
}
async function testAutonomousMessage() {
    if(busy||autonomousWorking)return;
    if(!window.confirm('现在测试一次角色主动发私聊？将立即调用模型，可能消耗 API；不会重置已设置的一天发送间隔。'))return;
    await tickAutonomousActivity('messages');
}
function autonomyContacts(ctx) {
    const root=readRootData(ctx);
    return [PRIMARY_CONTACT_ID,...root.contacts.map(c=>c.id)].filter(id=>friendshipState(readData(ctx,id))==='friends');
}
async function tickAutonomousActivity(manualChannel='') {
    if(autonomousWorking||relationSyncWorking||busy||!extensionEnabled||document.visibilityState==='hidden')return;
    const ctx=context();
    if(!selectedCharacter(ctx)||!ctx?.chatMetadata)return;
    const base=readRootData(ctx),cfg=socialConfig(base);
    const now=Date.now();
    const channel=manualChannel==='messages'||manualChannel==='moments'?manualChannel:
        ['messages','moments'].find(kind=>cfg[kind].mode!=='off'&&
            Number(base.socialSchedule?.[kind]?.nextDue)>0&&base.socialSchedule[kind].nextDue<=now);
    if(!channel)return;
    const friends=autonomyContacts(ctx);
    if(!friends.length){
        if(!manualChannel){
            const updated=structuredClone(base);
            updated.socialSchedule={...(updated.socialSchedule||{})};
            updated.socialSchedule[channel]={...(updated.socialSchedule[channel]||{}),nextDue:nextActivityTime(cfg[channel],now)};
            try{await writeData(ctx,{...updated,__contactId:PRIMARY_CONTACT_ID});}
            catch(e){recordError('调整自主活动计划',e);}
        }
        const msg='没有已添加的好友，无法主动发消息；请先根据剧情建立好友关系';
        recordActivity('角色自主活动',msg,'info');
        if(manualChannel&&nodes?.autonomyStatus)nodes.autonomyStatus.textContent=msg;
        return;
    }
    autonomousWorking=true;
    const job=startBusy('autonomy');
    const origMetadata=ctx.chatMetadata,origChar=ctx.characterId,origChat=ctx.chatId;
    const schedule={...(base.socialSchedule||{})},current=schedule[channel]||{};
    const id=friends[(current.cursor||0)%friends.length];
    if(!manualChannel)schedule[channel]={nextDue:nextActivityTime(cfg[channel],now),cursor:(current.cursor||0)+1,lastAttempt:now};
    else schedule[channel]={...current,lastAttempt:now};
    // Persist the next due *before* requesting model output, so refreshes never replay missed occurrences.
    const work=structuredClone(base);work.socialSchedule=schedule;
    try {
        await writeData(ctx,{...work,__contactId:PRIMARY_CONTACT_ID});
        const same=()=>ctx.chatMetadata===origMetadata&&ctx.characterId===origChar&&ctx.chatId===origChat;
        if(!same())return;
        const contact=contactCharacter(ctx,id);
        let data=structuredClone(readData(ctx,id));
        const system=await composePhonePrompt(ctx,contact,data);
        const stickerCatalog=stickerLibrary(ctx),suggestedStickers=chooseStickerCandidates(stickerCatalog,data);
        const rolePhotos=photosForActor(id,'chat',ctx),publicPhotos=photosForActor(id,'group',ctx);
        const plannedPost={authorId:id,author:contactDisplayName(ctx,id),text:''};
        const batchActors=channel==='moments'?momentBatchActors(ctx,plannedPost):[];
        const previousMoments=(base.moments||[]).filter(post=>momentAuthorId(ctx,post)===id)
         .slice(-20).map(post=>({
          time:post.storyTime||'',text:String(post.text||'').slice(0,230)
         }));
        let answer;
        if(channel==='messages'){
            answer=await generateWithTimeout(ctx,{
                task:'autonomy',systemPrompt:[system,messageStylePrompt(data),stickerPrompt(suggestedStickers),albumCatalogPrompt(id),paymentReplyInstructions(data,id),phoneMessageActionPrompt(data),
                    '【主动发消息】请你作为当前联系人，结合关系、角色性格、现有私聊和最近生活，自然地给玩家发一条主动消息。不是回复正在等待的提问。可以决定不打扰，此时只输出 [SKIP]。不得替玩家说话，也不要虚构已经发生的事件。'].join('\n\n'),
                prompt:[...buildPrompt(data,ctx,contact,{includeIds:true,limit:10}),{role:'user',content:'【系统触发：主动发消息时机】可以自主决定是否联系 user。'}]
            },data);
        }else{
            answer=await generateWithTimeout(ctx,{
                task:'autonomy',systemPrompt:system+'\n\n【角色朋友圈】写一条此角色愿意公开的朋友圈动态，不代替玩家发言，不虚构重大事件；不想发布只输出 [SKIP]。此前已发布的同一人物朋友圈：'+JSON.stringify(previousMoments).slice(0,4300)+'。必须延续其中明确的事实：借来的宠物不能突然变成自己养的，物品所有权和相识过程不得无故改变。如有合适的本人日常或公开相册图片、以及相关世界素材，可在朋友圈正文末尾添加 [[photo:照片ID]]，只能使用以下ID：'+publicPhotos.map(p=>p.id+'（'+(p.description||p.title||'照片')+'）').join('；')+'。'+
                    (batchActors.length?'\n\n'+momentBatchTask(ctx,plannedPost,batchActors,{writePost:true}):'不超过120字。'),
                prompt:[{role:'user',content:'【系统触发：朋友圈发布时机】请按角色性格自行决定。'}]
            },data);
        }
        if(!same())return;
        answer=stripModelReasoning(answer);
        if(!answer||/^\s*\[SKIP\]\s*$/i.test(answer)){
            recordActivity('角色自主活动',contactDisplayName(ctx,id)+' 选择这次不发送','info');
            if(manualChannel&&nodes?.autonomyStatus)nodes.autonomyStatus.textContent='已连接模型，角色选择本次不发送（SKIP）';
            return;
        }
        if(channel==='messages'){
            const targets=phoneReplyTargets(data,10);
            data=structuredClone(readData(ctx,id));
            const afterReceipt=applyPaymentModelTags(data,String(answer),id);
            const paymentResult=applyCharacterPaymentSendTag(data,afterReceipt,id);
            const messages=paymentResult.text?parseStickerReply(paymentResult.text,data,stickerCatalog,rolePhotos).slice(0,4):[];
            const delivery=applyCharacterChatMessages(data,messages,ctx,contact,targets);
            if(paymentResult.created){
                const card=appendPhoneMessage(data,'character',
                    paymentResult.created.kind==='redpacket'?'[红包]':'[转账]');
                card.paymentId=paymentResult.created.id;
            }
            const total=delivery.sent+(paymentResult.created?1:0);
            if(!total&&!delivery.changed&&!/\[\[PAYMENT_(?:ACCEPT|DECLINE):/i.test(String(answer)))return;
            const currentlyReading=root?.classList.contains('lp-open')&&activeScreen==='chat'&&activeContactId===id;
            if(!currentlyReading&&total){
                data.unreadCounts={...(data.unreadCounts||{}),[id]:Math.min(99,unreadCount(data,id)+total)};
            }
            await writeData(ctx,{...data,__contactId:id});
            if(same()&&total)showIncomingAlert(id,total);
        }else{
            const parsed=batchActors.length?parseMomentBatch(answer):null;
            const postText=batchActors.length?parsed?.post:String(answer).slice(0,450);
            const photoTag=String(postText||'').match(/\[\[photo:([^\]\r\n]+)\]\]/);
            const selectedPhoto=photoTag?publicPhotos.find(p=>p.id===photoTag[1]):null;
            const publishedText=String(postText||'').replace(/\[\[photo:[^\]\r\n]+\]\]/g,'').trim();
            if(!publishedText){recordActivity('角色朋友圈','未解析出有效动态；不会再次请求模型以避免额外费用','info');return;}
            const fresh=structuredClone(readRootData(ctx));
            fresh.moments=Array.isArray(fresh.moments)?fresh.moments:[];
            const created={id:'moment-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),
                authorId:id,author:contactDisplayName(ctx,id),
                contactId:id,text:publishedText,...(selectedPhoto?{image:selectedPhoto.image}:{}),storyTime:fresh.storyTime,createdAt:new Date().toISOString()};
            fresh.moments.push(created);
            const reactions=parsed?applyMomentBatch(ctx,fresh,created,batchActors,parsed.actions):0;
            if(parsed?.likeCount!=null)created.likeCount=Math.max(created.likes?.length||0,parsed.likeCount);
            if(batchActors.length)fresh.momentInteractionSeen=[...new Set([...(fresh.momentInteractionSeen||[]),created.id])].slice(-150);
            fresh.moments=fresh.moments.slice(-100);
            const viewing=root?.classList.contains('lp-open')&&activeScreen==='discover';
            if(!viewing)fresh.unreadMoments=Math.min(99,unreadMoments(fresh)+1);
            await writeData(ctx,{...fresh,__contactId:PRIMARY_CONTACT_ID});
            if(same()&&!viewing)showMomentAlert(`${contactDisplayName(ctx,id)} 发布了新朋友圈`);
            if(reactions)recordActivity('角色朋友圈',`发布与 ${reactions} 位角色互动合并为同一次请求`,'success');
        }
        if(mounted&&same()){render();loadAutonomyUI(ctx);}
        const success=contactDisplayName(ctx,id)+' '+(channel==='messages'?'发来私聊':'发布了朋友圈');
        recordActivity('自主活动',success,'success');
        if(manualChannel&&nodes?.autonomyStatus)nodes.autonomyStatus.textContent='测试成功：'+success;
    }catch(e){
        const msg=recordError('角色自主活动',e);
        if(manualChannel&&nodes?.autonomyStatus)nodes.autonomyStatus.textContent=msg;
    }
    finally{autonomousWorking=false;finishBusy(job);}
}

function momentAuthorId(ctx,post) {
    if(post?.authorId===MOMENT_USER_ID)return MOMENT_USER_ID;
    if(typeof post?.authorId==='string'&&validContactId(readRootData(ctx),post.authorId))return post.authorId;
    if(post?.author===ctx?.name1)return MOMENT_USER_ID;
    const data=readRootData(ctx),ids=[PRIMARY_CONTACT_ID,...data.contacts.map(c=>c.id)];
    const matching=ids.filter(id=>[getContactInfo(ctx,id).name,contactDisplayName(ctx,id)].includes(post?.author));
    return matching.length===1?matching[0]:'';
}
function momentCandidates(ctx,post) {
    const author=momentAuthorId(ctx,post),data=readRootData(ctx);
    if(!author)return [];
    const registered=[PRIMARY_CONTACT_ID,...data.contacts.map(c=>c.id)].filter(id=>
        id!==author&&(author===MOMENT_USER_ID?
         friendshipState(readData(ctx,id))==='friends':charactersHaveContact(ctx,id,author)));
    if(author===MOMENT_USER_ID)return registered;
    // Include established friends outside the phonebook before inventing acquaintances.
    const name=roleFriendName(ctx,author),known=roleFriendsOf(ctx,author);
    const guest=known.custom.slice(0,12).map((_,i)=>roleFriendActorId('rolefriend',name,i));
    const knownOutsideContacts=known.known.flatMap((personName,i)=>
        galleryPeople(ctx).some(p=>p.name===personName)?[]:[roleFriendActorId('roleknown',name,i)]);
    const knownActors=[...new Set([...registered,...knownOutsideContacts,...guest])];
    return knownActors.length?knownActors:[0,1].map(i=>roleFriendActorId('ambient',name,i));
}
function momentBatchActors(ctx,post,replyComments=[]) {
    const eligible=momentCandidates(ctx,post);
    if(!replyComments.length)return eligible.slice(0,4);
    const author=momentAuthorId(ctx,post);
    const requested=replyComments.map(comment=>
        (post.comments||[]).find(old=>old.id===comment.replyTo))
        .filter(target=>canReplyToMomentComment(ctx,post,target)).map(target=>target.actorId);
    // Replies to the user's comment go to the post's author (or to the
    // particular already-friended commenter the user explicitly quoted).
    // Never pull unrelated acquaintances into that private exchange.
    const choices=author===MOMENT_USER_ID?[...requested,...eligible]:
        [...requested,author];
    return [...new Set(choices)].filter(id=>
        id!==MOMENT_USER_ID&&(id===author||eligible.includes(id))).slice(0,2);
}
function momentActorBrief(ctx,id) {
    const guest=roleFriendGuest(ctx,id);
    if(guest)return id+'｜'+guest.name+'：'+(guest.description||'角色已有的日常好友，独立决定是否互动')+
      (guest.ambient?'；此人暂无详细设定，请生成符合作者生活圈的普通姓名，使用 action.name 字段，不制造重大关系。':'');
    const char=contactCharacter(ctx,id),description=[char?.data?.scenario,char?.data?.personality,char?.data?.description,char?.personality,char?.description]
        .filter(Boolean).join('\n').slice(0,1300);
    return id+'｜'+contactDisplayName(ctx,id)+'：'+(description||'按当前角色的人设与关系行动');
}
function momentBatchTask(ctx,post,actors,{writePost=false,replyComments=[]}={}){
 const existing=(Array.isArray(post.comments)?post.comments:[]);
 const actorGuide=actors.map(id=>{
  const visible=visibleMomentComments(ctx,post,id).slice(-12);
  return momentActorBrief(ctx,id)+'\n此角色可见评论：'+
   (visible.length?visible.map(c=>c.id+' '+c.author+'：'+String(c.text||'').slice(0,100)).join('；'):'无');
 }).join('\n');
 const targets=replyComments.map(c=>c.id+' '+c.author+'：'+String(c.text||'').slice(0,120)).join('；');
 return [
  '【朋友圈一次性批量生成】这是角色真实社交圈的互动，不是群聊，不得代替玩家发言或生成其心理活动。',
  '只能使用提供的角色ID发言。未详写但合理存在的作者熟人可用 ambient ID，普通姓名写在 name 字段；不能把他们设为玩家的好友。',
  '朋友圈作者：'+post.author+'。'+(writePost?'请同时创作一条符合人物设定、剧情时间的朋友圈正文。':'原动态：'+String(post.text||'').slice(0,800)),
  existing.length?'目前已有评论：'+existing.slice(-12).map(c=>c.id+' '+c.author+'：'+String(c.text||'').slice(0,100)).join('；'):'',
  targets?personaName(ctx)+' 刚发表的评论，角色可合理回应：'+targets:'',
  post.image?'此动态附有图片；需根据实际可见图片生成互动，看不到则返回 {"actions":[],"visionUnavailable":true}，不得猜测。':'',
  '允许互动的角色及其已知资料：\n'+actorGuide,
  '固定角色身份、职业、年龄、关系与时间线必须服从已知设定。只能回忆实际参与或有合理信息来源的事件，不为接梗编造同学、同事、摄影者等共同经历。',
  '事件与因果符合现实及剧情逻辑；幽默程度由人物性格和语境决定，不强迫所有角色活泼接梗。信息不足时只回应可见内容或点赞。',
  '仅可使用以下 actorId：'+actors.join('、')+'。每名角色可以连续说不止一句，但评论应有真实对话逻辑，可自然回应已有评论，不要机械刷屏。',
  writePost?'请为新动态附上符合角色关系和语境的评论，可同时生成点赞；如果确实没有人会评论，可以只发布动态。':
   '按角色关系和语境自然生成评论或回复，没有最低评论条数；不要为了凑数重复发言。',
  '可以在同一次输出中加入多个点赞。likeCount 是合理的累计点赞人数（非角色名单），要符合作者生活圈和可见范围，不能凭空设定网红级热度。',
  '仅返回一个 JSON 对象：'+(writePost?'{"post":"正文",':'{')+'"likeCount":7,"actions":[{"actorId":"角色ID","name":"仅临时熟人填写姓名","kind":"comment","text":"自然评论"},'+
   '{"actorId":"角色ID","kind":"reply","replyTo":"前面可见评论ID","text":"自然回复"},'+
   '{"actorId":"角色ID","kind":"like"}]}。',
  '允许 replyToActor 指向本次之前刚评论的角色，也允许 replyToIndex 指向本次 actions 中更早的评论索引。仅回复当前可见的评论，不虚构联系关系。',
  '每条回复独立计数，避免重复措辞；尽量由不同的人物自然接话，同一人可以多句；不生成玩家的文字。'
 ].filter(Boolean).join('\n');
}
function parseMomentBatch(value){
 const raw=stripModelReasoning(value),first=raw.indexOf('{'),last=raw.lastIndexOf('}');
 if(first<0||last<=first)return null;
 try{
  const parsed=JSON.parse(raw.slice(first,last+1));
  if(!parsed||!Array.isArray(parsed.actions))return null;
  return {post:typeof parsed.post==='string'?parsed.post.trim().slice(0,450):'',
   likeCount:Number.isSafeInteger(Number(parsed.likeCount))&&Number(parsed.likeCount)>=0?
    Math.min(100000,Number(parsed.likeCount)):null,
   actions:parsed.actions.slice(0,32)};
 }catch{return null;}
}
function applyMomentBatch(ctx,data,post,actors,actions){
 const allowed=new Set(actors),newComments=new Map(),batch=new Map(),names=new Map();
 let count=0;
 for(const [actionIndex,action] of actions.entries()){
  const id=action?.actorId;
  if(!allowed.has(id))continue;
  const guest=roleFriendGuest(ctx,id);
  const name=guest?.ambient?
   (names.get(id)||String(action.name||'').trim().slice(0,40)):
   guest?.name||contactDisplayName(ctx,id);
  if(!name)continue;
  names.set(id,name);
  const kind=action?.kind,now=new Date().toISOString();
  if(kind==='like'){
   post.likes=Array.isArray(post.likes)?post.likes:[];
   if(post.likes.some(like=>like.actorId===id))continue;
   post.likes.push({actorId:id,name,at:now});
   count++;continue;
  }
  if(kind!=='comment'&&kind!=='reply')continue;
  const value=typeof action.text==='string'?action.text.trim().slice(0,120):'';
  if(!value)continue;
  post.comments=Array.isArray(post.comments)?post.comments:[];
  if(post.comments.some(c=>c.actorId===id&&c.text===value))continue;
  let parent=post.comments.find(c=>c.id===action.replyTo);
  if(!parent&&typeof action.replyToActor==='string')parent=newComments.get(action.replyToActor);
  if(!parent&&Number.isInteger(action.replyToIndex))parent=batch.get(action.replyToIndex);
  if(kind==='reply'){
   if(!parent)continue;
   const author=momentAuthorId(ctx,post);
   if(!(parent.actorId===MOMENT_USER_ID||parent.actorId===id||parent.actorId===author||
    charactersHaveContact(ctx,id,parent.actorId)))continue;
   if(!visibleMomentComments(ctx,post,id).includes(parent))continue;
  }
  const entry={id:'comment-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),
   actorId:id,author:name,text:value,replyTo:kind==='reply'?parent.id:'',at:now};
  post.comments.push(entry);newComments.set(id,entry);batch.set(actionIndex,entry);count++;
 }
 return count;
}
function visibleMomentComments(ctx,post,viewerId) {
    const comments=Array.isArray(post?.comments)?post.comments:[];
    if(post?.historical)return comments; // historical posts display their preserved original conversation
    const author=momentAuthorId(ctx,post);
    return comments.filter(comment=>
        comment.actorId===MOMENT_USER_ID||comment.actorId===viewerId||
        (viewerId===author&&Boolean(roleFriendGuest(ctx,comment.actorId)))||
        charactersHaveContact(ctx,viewerId,comment.actorId));
}
function canReplyToMomentComment(ctx,post,comment){
 if(!comment)return false;
 const author=momentAuthorId(ctx,post),actor=comment.actorId;
 if(actor===MOMENT_USER_ID)return true;
 if(actor===author)return author!==MOMENT_USER_ID&&friendshipState(readData(ctx,author))==='friends';
 return typeof actor==='string'&&validContactId(readRootData(ctx),actor)&&
  friendshipState(readData(ctx,actor))==='friends';
}
function momentButton(label,click) {
    const button=document.createElement('button');button.type='button';button.textContent=label;
    button.addEventListener('click',click);return button;
}
function renderMomentCover(ctx=context()){
 if(!nodes?.momentCoverImage)return;
 const settings=ctx?.extensionSettings?.[SETTINGS_KEY]||{};
 const cover=settings.momentCovers?.[qunxingAccountCardKey(ctx)]||'';
 const image=nodes.momentCoverImage;
 image.src=typeof cover==='string'&&ALBUM_IMAGE_RE.test(cover)?cover:'';
 image.hidden=!cover;
 nodes.momentCoverName.textContent=phoneUserDisplayName(ctx);
 nodes.momentCoverAvatar.src=avatarSources(ctx,readRootData(ctx)).user;
}
async function uploadMomentCover(file){
 if(!file)return;
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024)
  return setStatus('朋友圈封面只支持12MB以内的JPG、PNG或WebP','error');
 const ctx=context(),session=captureSession(ctx),key=qunxingAccountCardKey(ctx);
 try{
  const original=await new Promise((resolve,reject)=>{
   const r=new FileReader();r.onload=()=>resolve(r.result);
   r.onerror=()=>reject(Error('封面图片读取失败'));r.readAsDataURL(file);
  });
  const picture=await new Promise((resolve,reject)=>{
   const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('无法解码封面图片'));i.src=original;
  });
  const canvas=document.createElement('canvas'),scale=Math.min(1,1000/Math.max(picture.width,picture.height));
  canvas.width=Math.max(1,Math.round(picture.width*scale));
  canvas.height=Math.max(1,Math.round(picture.height*scale));
  canvas.getContext('2d').drawImage(picture,0,0,canvas.width,canvas.height);
  let image='';
  for(const q of [.8,.65,.5]){
   const data=canvas.toDataURL('image/jpeg',q);
   if(data.length<490000){image=data;break;}
  }
  if(!image)throw Error('封面图片压缩后仍过大');
  if(!sameSession(session))return;
  if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')
   throw Error('酒馆设置不可保存朋友圈封面');
  const settings=ctx.extensionSettings[SETTINGS_KEY]||={};
  settings.momentCovers={...(settings.momentCovers||{}),[key]:image};
  ctx.saveSettingsDebounced();
  renderMomentCover(ctx);notifyInteraction('朋友圈封面已保存','success');
 }catch(error){setStatus('更换朋友圈封面失败：'+String(error.message||error),'error');}
}
function momentActorAvatar(ctx,id){
 if(id==='user')return avatarSources(ctx,readRootData(ctx)).user;
 return id?avatarSources(ctx,readData(ctx,id)).character:'/img/ai4.png';
}
function showMomentImageUnavailable(message=''){
 const old=root?.querySelector('.lp-moment-vision-warning');if(old)old.remove();
 const overlay=document.createElement('div');overlay.className='lp-moment-vision-warning';
 const dialog=document.createElement('section');dialog.className='lp-moment-vision-dialog';
 dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
 const title=document.createElement('strong');title.textContent='当前模型无法读取图片';
 const body=document.createElement('p');body.textContent='该模型未能识别图片，请先前往相册补录图片资料，或改用支持视觉的模型。';
 const actions=document.createElement('div');
 const cancel=momentButton('取消',()=>overlay.remove());
 const album=momentButton('前往相册',()=>{overlay.remove();setScreen('album');});
 actions.append(cancel,album);dialog.append(title,body,actions);
 if(message){const note=document.createElement('small');note.textContent=String(message).slice(0,140);dialog.append(note);}
 overlay.append(dialog);root.querySelector('.lp-panel')?.append(overlay);
}
function renderMoments(ctx){
 if(!nodes?.momentsFeed)return;
 nodes.momentsFeed.replaceChildren();
 const posts=readRootData(ctx).moments||[];
 renderPersona(ctx);renderMomentCover(ctx);
 for(const post of [...posts].reverse()){
  const authorId=momentAuthorId(ctx,post);
  if(authorId&&authorId!=='user'&&friendshipState(readData(ctx,authorId))!=='friends')continue;
  const item=document.createElement('article');item.className='lp-moment';
  const head=document.createElement('div');head.className='lp-moment-author-row';
  const avatar=document.createElement('img');avatar.className='lp-moment-author-avatar';
  avatar.src=momentActorAvatar(ctx,authorId);avatar.alt='头像';
  const author=document.createElement('strong');author.textContent=authorId==='user'?phoneUserDisplayName(ctx):(post.author||'联系人');
  head.append(avatar,author);
  const menu=document.createElement('div');menu.className='lp-moment-owner-menu';menu.hidden=true;
  const more=momentButton('⋮',()=>{menu.hidden=!menu.hidden;});
  more.className='lp-moment-more';more.setAttribute('aria-label','朋友圈操作');
  head.append(more);
  const candidates=momentCandidates(ctx,post);
  if(candidates.length)menu.append(momentButton('生成角色互动',
   ()=>{menu.hidden=true;void runMomentBatch(post.id,true);}));
  menu.append(
   momentButton('编辑该条帖子',()=>{menu.hidden=true;openMomentEditDialog(ctx,post);}),
   momentButton('删除此条朋友圈',()=>{menu.hidden=true;openMomentEditDialog(ctx,post,'delete');}));

  head.append(menu);
  item.append(head);
  if(post.text){const body=document.createElement('p');body.textContent=resolvePhonePlaceholders(post.text,ctx,contactCharacter(ctx));item.append(body);}
  if(post.repostOf){
   const forwarded=document.createElement('div');forwarded.className='lp-moment-repost';
   const original=posts.find(p=>p.id===post.repostOf.id);
   forwarded.textContent='转发自 '+(post.repostOf.author||'原作者')+'：'+String(original?.text||post.repostOf.text||'原动态已不可用').slice(0,360);
   item.append(forwarded);
  }
  if(typeof post.image==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(post.image)){
   const img=document.createElement('img');img.className='lp-moment-photo';img.src=post.image;img.alt='朋友圈图片';item.append(img);
  }
  const date=document.createElement('small');date.textContent=String(post.storyTime||post.createdAt||'').replace('T',' ').slice(0,16);item.append(date);
  const likes=Array.isArray(post.likes)?post.likes:[],comments=Array.isArray(post.comments)?post.comments:[];
  const likeCount=Math.max(likes.length,Math.max(0,Number(post.likeCount)||0));
  const liked=likes.some(like=>like.actorId===MOMENT_USER_ID);
  if(likeCount){
   const line=document.createElement('div');line.className='lp-moment-likes';
   line.textContent='♥ '+likeCount;line.setAttribute('aria-label','点赞 '+likeCount+' 次');
   item.append(line);
  }
  let replyTo='';
  const commentList=document.createElement('div');commentList.className='lp-moment-comments';
  const editor=document.createElement('div');editor.className='lp-moment-comment-input';
  const input=document.createElement('input');input.type='text';input.maxLength=300;input.placeholder='写一条评论…';
  const publish=momentButton('发送',async()=>{
   const value=input.value.trim();if(!value)return;
   if(await addMomentComment(post.id,value,replyTo)){input.value='';replyTo='';input.placeholder='写一条评论…';}
  });
  editor.append(input,publish);
  input.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();publish.click();}});
  for(const comment of comments){
   const row=document.createElement('div');row.className='lp-moment-comment';
   const parent=comments.find(c=>c.id===comment.replyTo);
   const name=comment.actorId===MOMENT_USER_ID?phoneUserDisplayName(ctx):(comment.author||'朋友');
   const parentName=parent?.actorId===MOMENT_USER_ID?phoneUserDisplayName(ctx):(parent?.author||'朋友');
   // One inline wrapper, rather than separate flex children, keeps the
   // author's name, colon and message naturally adjacent on narrow screens.
   const line=document.createElement('span');line.className='lp-moment-comment-line';
   const nameNode=document.createElement('strong');nameNode.className='lp-moment-comment-author';
   nameNode.textContent=name+(parent&&parent.actorId!==comment.actorId?' 回复 '+parentName:'')+'：';
   line.append(nameNode,document.createTextNode(String(comment.text||'')));
   row.append(line);
   if(canReplyToMomentComment(ctx,post,comment)){
    nameNode.classList.add('lp-moment-comment-quotable');
    nameNode.title='长按引用这条评论';
    nameNode.setAttribute('aria-label','长按引用 '+name+' 的评论');
    nameNode.tabIndex=0;
    let holdTimer=null,startX=0,startY=0,triggered=false;
    const stop=()=>{if(holdTimer){clearTimeout(holdTimer);holdTimer=null;}};
    const quote=()=>{triggered=true;replyTo=comment.id;input.placeholder='回复 '+name+'…';input.focus();};
    nameNode.addEventListener('pointerdown',event=>{
     if(!['touch','pen','mouse'].includes(event.pointerType))return;
     stop();triggered=false;startX=event.clientX;startY=event.clientY;
     holdTimer=setTimeout(()=>{holdTimer=null;quote();},480);
    });
    nameNode.addEventListener('pointermove',event=>{
     if(Math.abs(event.clientX-startX)>9||Math.abs(event.clientY-startY)>9)stop();
    });
    for(const type of ['pointerup','pointerleave','pointercancel'])nameNode.addEventListener(type,stop);
    nameNode.addEventListener('contextmenu',event=>{event.preventDefault();stop();if(!triggered)quote();});
    nameNode.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();quote();}});
   }
   commentList.append(row);
  }
  if(comments.length)item.append(commentList);
  const actions=document.createElement('div');actions.className='lp-moment-actions lp-moment-actions-inline';
  actions.append(momentButton(liked?'♥ 已赞':'♡ 点赞',()=>void toggleMomentLike(post.id)),
   momentButton('↗ 转发',()=>void repostMoment(post.id)),editor);
  item.append(actions);nodes.momentsFeed.append(item);
 }
 if(!posts.length)nodes.momentsFeed.textContent='还没有动态';
}
function openMomentEditDialog(ctx,post,action='edit'){
 const old=root.querySelector('.lp-moment-edit-overlay');if(old)old.remove();
 const overlay=document.createElement('div');overlay.className='lp-moment-edit-overlay';
 const dialog=document.createElement('section');dialog.className='lp-moment-edit-dialog';
 dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
 const title=document.createElement('strong');title.textContent=action==='delete'?'删除朋友圈':'编辑朋友圈';
 dialog.append(title);
 let picture=post.image||'';
 let textArea=null;
 if(action==='delete'){
  const note=document.createElement('p');note.textContent='确定删除这条朋友圈？删除后无法恢复。';dialog.append(note);
 }else{
  textArea=document.createElement('textarea');textArea.rows=5;textArea.maxLength=1000;textArea.value=post.text||'';
  textArea.placeholder='编辑朋友圈内容';dialog.append(textArea);
  const label=document.createElement('label');label.className='lp-moment-edit-photo-picker';label.textContent='更换图片';
  const file=document.createElement('input');file.type='file';file.accept='image/jpeg,image/png,image/webp';label.append(file);
  file.addEventListener('change',async()=>{try{if(file.files?.[0])picture=await encodeMomentPhoto(file.files[0]);}
   catch(error){notifyInteraction('读取照片失败：'+String(error.message||error),'error');}});
  dialog.append(label,momentButton('移除配图',()=>{picture='';}));
 }
 const actions=document.createElement('div');actions.className='lp-moment-edit-actions';
 actions.append(momentButton('取消',()=>overlay.remove()));
 actions.append(momentButton(action==='delete'?'确定删除':'保存修改',async()=>{
  if(action==='edit'&&!textArea.value.trim()&&!picture)return notifyInteraction('朋友圈不能同时没有文字和图片','error');
  const result=await editMoments(ctx,data=>{
   const idx=(data.moments||[]).findIndex(p=>p.id===post.id);
   if(idx<0)return false;
   if(action==='delete'){
    data.moments.splice(idx,1);
    data.pendingMomentReplies=(data.pendingMomentReplies||[]).filter(p=>p.postId!==post.id);
    data.momentInteractionSeen=(data.momentInteractionSeen||[]).filter(id=>id!==post.id);
   }
   else{data.moments[idx].text=textArea.value.trim().slice(0,1000);data.moments[idx].image=picture;}
   return true;
  });
  if(result)overlay.remove();
 }));
 dialog.append(actions);overlay.append(dialog);root.querySelector('.lp-panel')?.append(overlay);
}
async function editMoments(ctx,edit) {
    if(busy||autonomousWorking)return false;
    const session=captureSession(ctx);
    try {
        const action=momentWriteQueue.then(async()=>{
            if(ctx.chatMetadata!==session.metadata||ctx.characterId!==session.characterId)return false;
            const data=structuredClone(readRootData(ctx));
            if(!edit(data))return false;
            await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});
            if(sameSession(session)){renderMoments(ctx);renderChatLists(ctx,contactCharacter(ctx),readData(ctx));}
            return true;
        });
        momentWriteQueue=action.catch(()=>{});
        return await action;
    }catch(error){setStatus(recordError('保存朋友圈互动',error),'error');return false;}
}
async function toggleMomentLike(id) {
    const ctx=context();
    return editMoments(ctx,data=>{
        const post=(data.moments||[]).find(item=>item.id===id);if(!post)return false;
        post.likes=Array.isArray(post.likes)?post.likes:[];
        const exists=post.likes.some(like=>like.actorId===MOMENT_USER_ID);
        const previousTotal=Math.max(post.likes.length,Number(post.likeCount)||0);
        post.likes=post.likes.filter(like=>like.actorId!==MOMENT_USER_ID);
        if(!exists)post.likes.push({actorId:MOMENT_USER_ID,name:phoneUserDisplayName(ctx),at:new Date().toISOString()});
        if(post.likeCount!=null)post.likeCount=Math.max(post.likes.length,previousTotal+(exists?-1:1));
        return true;
    });
}
async function addMomentComment(id,text,replyTo='') {
    const ctx=context(),message=String(text||'').trim().slice(0,300);
    if(!message)return false;
    const saved=await editMoments(ctx,data=>{
        const post=(data.moments||[]).find(item=>item.id===id);if(!post)return false;
        post.comments=Array.isArray(post.comments)?post.comments:[];
        if(replyTo){
          const original=post.comments.find(item=>item.id===replyTo);
          if(!canReplyToMomentComment(ctx,post,original))return false;
        }
        const comment={id:'comment-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),
            actorId:MOMENT_USER_ID,author:phoneUserDisplayName(ctx),text:message,
            replyTo:post.comments.some(comment=>comment.id===replyTo)?replyTo:'',at:new Date().toISOString()};
        post.comments.push(comment);
        if(socialConfig(data).momentInteractions&&momentBatchActors(ctx,post,[comment]).length){
            data.pendingMomentReplies=[...(data.pendingMomentReplies||[]),{postId:id,commentId:comment.id}].slice(-30);
        }
        return true;
    });
    if(saved&&socialConfig(readRootData(ctx)).momentInteractions)scheduleMomentReply();
    return saved;
}
async function repostMoment(id) {
    const ctx=context(),post=(readRootData(ctx).moments||[]).find(item=>item.id===id);
    if(!post)return;
    const caption=window.prompt('转发到自己的朋友圈（可填写想说的话，留空可直接转发）','');
    if(caption===null)return;
    const done=await editMoments(ctx,data=>{
        data.moments||=[];
        const source=data.moments.find(item=>item.id===id);if(!source)return false;
        data.moments.push({id:'moment-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),
            authorId:MOMENT_USER_ID,author:phoneUserDisplayName(ctx),text:caption.slice(0,1000),
            repostOf:{id:source.id,author:source.author,text:String(source.text||'').slice(0,360)},
            storyTime:data.storyTime,createdAt:new Date().toISOString()});
        data.moments=data.moments.slice(-100);return true;
    });
    if(done){setStatus('已转发到你的朋友圈');void tickMomentInteractions();}
}
let momentReplyTimer=null;
function scheduleMomentReply() {
    if(momentReplyTimer)clearTimeout(momentReplyTimer);
    momentReplyTimer=setTimeout(()=>{momentReplyTimer=null;void tickMomentInteractions();},2500);
}
async function runMomentBatch(postId,manual=false,commentIds=[]) {
    if(busy||autonomousWorking)return;
    const ctx=context(),post=(readRootData(ctx).moments||[]).find(p=>p.id===postId);
    const newComments=(post?.comments||[]).filter(c=>c.actorId===MOMENT_USER_ID&&commentIds.includes(c.id));
    const actors=post?momentBatchActors(ctx,post,newComments):[];
    if(!post||!actors.length){
        if(nodes?.momentFeedback)nodes.momentFeedback.textContent='没有符合联系方式条件的角色可互动。';
        return;
    }
    if(manual&&!window.confirm('生成这一条朋友圈的角色互动？最多四位符合条件的角色合并为一次模型请求，可能消耗 API。'))return;
    const session=captureSession(ctx),char=contactCharacter(ctx,PRIMARY_CONTACT_ID),thread=readData(ctx,PRIMARY_CONTACT_ID);
    const job=startBusy('moment');
    if(nodes?.momentFeedback)nodes.momentFeedback.textContent=`正在一次生成 ${actors.length} 位角色的朋友圈反应…`;
    try {
        {
            const marked=structuredClone(readRootData(ctx));
            marked.momentInteractionSeen=[...new Set([...(marked.momentInteractionSeen||[]),postId])].slice(-150);
            if(commentIds.length)marked.pendingMomentReplies=(marked.pendingMomentReplies||[])
                .filter(item=>!(item.postId===postId&&commentIds.includes(item.commentId)));
            // Consume the event before the paid request, so reloads and retries cannot double-charge it.
            await writeData(ctx,{...marked,__contactId:PRIMARY_CONTACT_ID});
        }
        if(!sameSession(session))return;
        const system=await composePhonePrompt(ctx,char,thread);
        const task=momentBatchTask(ctx,post,actors,{replyComments:newComments});
        const content=post.image&&/^data:image\/(?:png|jpeg|webp);base64,/.test(post.image)?
          [{type:'text',text:'【系统触发：结合用户上传的真实配图生成本条朋友圈允许的角色反应】'},
           {type:'image_url',image_url:{url:post.image,detail:'auto'}}]:
          '【系统触发：一次生成本条朋友圈允许的全部角色反应】';
        const answer=await generateWithTimeout(ctx,{task:'autonomy',systemPrompt:system+'\n\n'+task,
            prompt:[{role:'user',content}]},thread);
        if(post.image&&/visionUnavailable\s*["']?\s*:\s*true|无法读取图片|cannot (?:read|view|see) (?:the )?image/i.test(String(answer||''))){
         showMomentImageUnavailable();return;
        }
        if(!sameSession(session))return;
        const decision=parseMomentBatch(answer),fresh=structuredClone(readRootData(ctx));
        const target=(fresh.moments||[]).find(item=>item.id===postId);
        if(!target)return;
        const count=decision?applyMomentBatch(ctx,fresh,target,actors,decision.actions):0;
        if(decision?.likeCount!=null)target.likeCount=Math.max(target.likes?.length||0,target.likeCount||0,decision.likeCount);
        const viewing=root?.classList.contains('lp-open')&&activeScreen==='discover';
        if(count){
            if(!viewing)fresh.unreadMoments=Math.min(99,unreadMoments(fresh)+1);
            await writeData(ctx,{...fresh,__contactId:PRIMARY_CONTACT_ID});
        }
        if(!sameSession(session))return;
        if(count&&!viewing)showMomentAlert(`${count} 位角色互动了朋友圈`);
        if(nodes?.momentFeedback)nodes.momentFeedback.textContent=decision?`✓ 一次模型请求完成，${count} 位角色进行了互动。`:'模型未返回有效的互动 JSON，本次未自动重试以避免额外费用。';
        recordActivity('朋友圈互动',`一次请求，${count} 位角色有反应${decision?'':'；输出格式无效'}`,count?'success':'info');
     }catch(error){
     const message=recordError('生成朋友圈互动',error);
     if(post?.image&&/image|vision|multimodal|media|unsupported|图片|视觉|多模态/i.test(message))showMomentImageUnavailable();
     if(nodes?.momentFeedback)nodes.momentFeedback.textContent=message;
    }
    finally{finishBusy(job);if(mounted&&sameSession(session))render();}
}
async function tickMomentInteractions() {
    if(busy||autonomousWorking||!extensionEnabled||document.visibilityState==='hidden')return;
    const ctx=context(),data=readRootData(ctx);
    if(!socialConfig(data).momentInteractions||!selectedCharacter(ctx))return;
    for(const pending of [...(data.pendingMomentReplies||[])].reverse()){
        const post=(data.moments||[]).find(item=>item.id===pending.postId);
        if(!post)continue;
        const commentIds=(data.pendingMomentReplies||[]).filter(item=>item.postId===post.id).map(item=>item.commentId);
        const comments=(post.comments||[]).filter(item=>item.actorId===MOMENT_USER_ID&&commentIds.includes(item.id));
        if(comments.length&&momentBatchActors(ctx,post,comments).length){
            await runMomentBatch(post.id,false,commentIds);return;
        }
    }
    const seen=new Set(data.momentInteractionSeen||[]);
    const post=(data.moments||[]).findLast(item=>item?.id&&!seen.has(item.id)&&momentCandidates(ctx,item).length);
    if(!post)return;
    await runMomentBatch(post.id,false);
}

async function importHistoricMomentPhoto(file){
 if(!file)return;
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024)
  return setStatus('历史朋友圈配图请使用12MB以内的JPG、PNG或WebP','error');
 const session=captureSession(context());
 try{
  const raw=await new Promise((resolve,reject)=>{
   const reader=new FileReader();reader.onload=()=>resolve(reader.result);
   reader.onerror=()=>reject(Error('图片读取失败'));reader.readAsDataURL(file);
  });
  const image=await new Promise((resolve,reject)=>{
   const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('图片无法解码'));img.src=raw;
  });
  const canvas=document.createElement('canvas'),scale=Math.min(1,920/Math.max(image.width,image.height));
  canvas.width=Math.max(1,Math.round(image.width*scale));
  canvas.height=Math.max(1,Math.round(image.height*scale));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  let output='';
  for(const quality of [.78,.6,.45]){
   const next=canvas.toDataURL('image/jpeg',quality);
   if(next.length<=450000){output=next;break;}
  }
  if(!output)throw Error('配图压缩后仍然过大');
  if(!sameSession(session))return;
  momentHistoryPhotoDraft=output;
  const preview=nodes?.momentHistoryPhotoPreview;
  if(preview){
   const img=document.createElement('img');img.src=output;img.alt='历史朋友圈待上传图片';preview.replaceChildren(img);
  }
 }catch(e){setStatus('导入历史朋友圈图片失败：'+String(e.message||e),'error');}
}
function historicTime(source,days=1){
 const m=String(source||'').match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/);
 if(!m)return '';
 const date=new Date(Number(m[1]),Number(m[2])-1,Number(m[3]),Number(m[4]),Number(m[5]));
 if(!Number.isFinite(date.getTime()))return '';
 date.setDate(date.getDate()-Math.max(0,Number(days)||0));
 const pad=n=>String(n).padStart(2,'0');
 return date.getFullYear()+'-'+pad(date.getMonth()+1)+'-'+pad(date.getDate())+'T'+pad(date.getHours())+':'+pad(date.getMinutes());
}
function renderMomentHistory(){
 if(!nodes?.momentHistoryOwner)return;
 const ctx=context(),rootData=readRootData(ctx),select=nodes.momentHistoryOwner;
 const last=select.value;
 select.replaceChildren();
 for(const p of galleryPeople(ctx)){
  const option=document.createElement('option');option.value=p.id;option.textContent=p.name;
  select.append(option);
 }
 if([...select.options].some(x=>x.value===last))select.value=last;
 else select.value=PRIMARY_CONTACT_ID;
 if(!nodes.momentHistoryTime.value)nodes.momentHistoryTime.value=historicTime(rootData.storyTime,1);
 nodes.momentHistoryGenerate.disabled=momentHistoryGenerating;
 nodes.momentHistoryGenerate.textContent=momentHistoryGenerating?'正在生成历史朋友圈…':'按要求生成过去的朋友圈（一次 API 调用）';
 nodes.momentHistoryStatus.textContent='';
 const list=nodes.momentHistoryList;list.replaceChildren();
 const posts=(rootData.moments||[]).filter(p=>p.historical===true).slice(-70).reverse();
 for(const p of posts){
  const article=document.createElement('div');article.className='lp-moment-history-item';
  const title=document.createElement('strong');title.textContent=(p.author||'角色')+' · '+String(p.storyTime||'').replace('T',' ').slice(0,16);
  const body=document.createElement('p');body.textContent=p.text||'（图片动态）';
  if(p.image&&ALBUM_IMAGE_RE.test(p.image)){
   const img=document.createElement('img');img.src=p.image;img.alt='历史朋友圈配图';
   article.append(img);
  }
  const actions=document.createElement('div');actions.className='lp-moment-history-actions';
  for(const [type,label] of [['edit','编辑'],['delete','删除']]){
   const b=document.createElement('button');b.type='button';b.textContent=label;
   b.dataset.momentHistoryAction=type;b.dataset.momentHistoryId=p.id;actions.append(b);
  }
  article.append(title,body,actions);
  if(momentHistoryEditingId===p.id){
   const editor=document.createElement('div');editor.className='lp-moment-history-edit';
   const textLabel=document.createElement('label');textLabel.textContent='朋友圈正文';
   const textInput=document.createElement('textarea');textInput.rows=4;textInput.maxLength=1000;
   textInput.dataset.momentEditField='text';textInput.value=p.text||'';textLabel.append(textInput);
   const dateLabel=document.createElement('label');dateLabel.textContent='发布时间';
   const dateInput=document.createElement('input');dateInput.type='datetime-local';
   dateInput.dataset.momentEditField='time';dateInput.value=p.storyTime||'';
   dateLabel.append(dateInput);editor.append(textLabel,dateLabel);
   const controls=document.createElement('div');controls.className='lp-moment-history-actions';
   for(const [type,label] of [['save','保存修改'],['cancel','取消']]){
    const btn=document.createElement('button');btn.type='button';btn.textContent=label;
    btn.dataset.momentHistoryAction=type;btn.dataset.momentHistoryId=p.id;controls.append(btn);
   }
   editor.append(controls);article.append(editor);
  }
  list.append(article);
 }
 if(!posts.length)list.textContent='尚无补录的历史朋友圈';
}
async function changeHistoricMoment(type,id){
 const ctx=context(),p=(readRootData(ctx).moments||[]).find(x=>x.id===id&&x.historical===true);
 if(!p)return;
 if(type==='edit'){momentHistoryEditingId=id;renderMomentHistory();return;}
 if(type==='cancel'){momentHistoryEditingId='';renderMomentHistory();return;}
 let text=p.text,time=p.storyTime;
 if(type==='save'){
  const editor=[...(nodes?.momentHistoryList?.querySelectorAll('.lp-moment-history-edit')||[])]
   .find(node=>node.parentElement?.querySelector('[data-moment-history-id]')?.dataset.momentHistoryId===id);
  if(!editor)return;
  text=editor.querySelector('[data-moment-edit-field="text"]')?.value?.trim().slice(0,1000)||'';
  time=editor.querySelector('[data-moment-edit-field="time"]')?.value||'';
  const current=readRootData(ctx).storyTime;
  if(!historicTime(time,0)||Date.parse(time)>=Date.parse(current))
   return setStatus('发布时间必须早于当前剧情时间','error');
  }else if(type==='delete'){
  if(!window.confirm('删除这条补录的历史朋友圈？'))return;
 }else return;
 await editMoments(ctx,data=>{
  data.moments=(data.moments||[]).filter(x=>type!=='delete'||x.id!==id);
  const target=data.moments.find(x=>x.id===id);
  if(type==='save'&&target){target.text=text;target.storyTime=time;}
  return true;
 });
 momentHistoryEditingId='';momentHistoryMessage=type==='save'?'历史朋友圈已修改':'历史朋友圈已删除';
 renderMomentHistory();notifyInteraction(momentHistoryMessage,'success');
}
async function manualHistoricMoment(){
 const ctx=context(),id=nodes.momentHistoryOwner.value,
  text=nodes.momentHistoryText.value.trim().slice(0,1000),
  time=nodes.momentHistoryTime.value;
 if(!text&&!momentHistoryPhotoDraft)return setStatus('请填写历史朋友圈正文或添加配图','error');
 if(!historicTime(time,0)||Date.parse(time)>=Date.parse(readRootData(ctx).storyTime))
  return setStatus('历史朋友圈发布时间必须早于当前剧情','error');
 const author=id==='user'?phoneUserDisplayName(ctx):contactDisplayName(ctx,id);
 const added=await editMoments(ctx,data=>{
  data.moments=Array.isArray(data.moments)?data.moments:[];
  data.moments.push({id:'moment-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),
   authorId:id,author,text,...(momentHistoryPhotoDraft?{image:momentHistoryPhotoDraft}:{}),storyTime:time,comments:[],likes:[],historical:true});
  data.moments=data.moments.slice(-130);return true;
 });
 if(added){nodes.momentHistoryText.value='';momentHistoryPhotoDraft='';nodes?.momentHistoryPhotoPreview?.replaceChildren();momentHistoryMessage='历史朋友圈已补录';renderMomentHistory();notifyInteraction(momentHistoryMessage,'success');}
}
async function generateHistoricMoments(){
 if(momentHistoryGenerating||busy)return;
 const ctx=context(),rootData=readRootData(ctx),count=Math.max(1,Math.min(5,Number(nodes.momentHistoryCount.value)||3));
 const randomMode=nodes.momentHistoryMode?.value==='random';
 const registered=galleryPeople(ctx).filter(p=>p.id!=='user'&&
  (p.id===PRIMARY_CONTACT_ID||rootData.contacts.some(c=>c.id===p.id))&&
  friendshipState(readData(ctx,p.id))==='friends');
 const selectedId=nodes.momentHistoryOwner.value;
 const selected=galleryPeople(ctx).find(p=>p.id===selectedId);
 if(!randomMode&&(!selected||selected.id==='user'))return setStatus('请选择一位已有联系人生成历史朋友圈','error');
 if(randomMode&&registered.length<2)return setStatus('随机生成至少需要两位已添加的好友','error');
 const pool=randomMode?registered.sort(()=>Math.random()-.5)
  .slice(0,Math.min(registered.length,count,5,Math.max(2,Math.round(Math.random()*4)+2))):[selected];
 const options=pool.map(actor=>{
  const char=contactCharacter(ctx,actor.id);
  const details=[char?.data?.description,char?.data?.personality,char?.description,char?.personality,
   rootData.contacts.find(x=>x.id===actor.id)?.description].filter(Boolean).join('\n').slice(0,2000);
  const prior=(rootData.moments||[]).filter(p=>momentAuthorId(ctx,p)===actor.id).slice(-8).map(p=>p.text);
  const post={authorId:actor.id,author:actor.name,comments:[]};
  const linked=momentCandidates(ctx,post).filter(id=>id!=='user'&&!id.startsWith('ambient|'))
   .map(id=>({id,name:roleFriendActorLabel(ctx,id)}));
  const allowedPhotos=photosForActor(actor.id,'group',ctx).filter(p=>p.folder!=='表情包').slice(0,18);
  return {id:actor.id,name:actor.name,details,prior,linked,allowedPhotos};
 });
 const session=captureSession(ctx),instructions=nodes.momentHistoryInstructions.value.trim().slice(0,1000);
 momentHistoryGenerating=true;momentHistoryMessage='';renderMomentHistory();
 try{
  const authorBrief=options.map(p=>({id:p.id,name:p.name,character:p.details,priorPosts:p.prior,
   allowedCommenters:p.linked,photoCatalog:p.allowedPhotos.map(photo=>({id:photo.id,title:photo.title,description:String(photo.description||'').slice(0,100)}))}));
  const raw=await phoneGenerate(ctx,{
   task:'autonomy',maxTokens:Math.min(13000,1700+count*1600),
   systemPrompt:'你根据当前角色设定编写过去已发生的朋友圈。严格只返回 JSON，不替用户发言、心理或参与评论，不虚构重大事件。未详写的日常熟人可以合理补全，但不得改写已经设定的人际关系。各角色保持独立语言风格。',
   prompt:[{role:'user',content:[
    '小手机当前剧情时间：'+rootData.storyTime,
    '模式：'+(randomMode?'随机多个已有联系人':'指定单个角色'),
    '作者资料和可互动联系人：'+JSON.stringify(authorBrief),
    '生成 '+count+' 条此前不同日期的朋友圈，每条至少5条真实且内容不同的评论（可由同一联系人多次回复或由作者回复，不需5个不同人物）。',
    '每条必须指定上面的 authorId；随机模式需要覆盖尽量多位作者并交错分配；单人模式只使用指定作者。',
    '优先使用作者的 allowedCommenters。也可以创作未明确设定的普通朋友、同事、网友等，actorId 写 guest 并提供 name 及自然评论；他们不是用户的好友，也不必建立咕叽聊账号。不可虚构已经写明的人物关系。作者本人只可回复其他人。replyToIndex 指向同帖更早评论索引。',
    '照片必须使用该作者已允许的 photoCatalog 中匹配内容的 photoId，否则留空。不得拿别人的照片冒充自拍。',
    '本次补充要求：'+(instructions||'日常自然生活'),
    'JSON格式：{"posts":[{"authorId":"作者ID","text":"正文","daysAgo":2,"likes":["允许点赞的联系人ID"],"photoId":"","comments":[{"actorId":"联系人ID/作者ID/guest","name":"访客姓名（guest必填）","text":"评论正文","replyToIndex":0}]}]}',
    'daysAgo为1到90。每条comments最少5条，至少一位非作者评论，其他评论可以自然回应；人数和用词不可机械凑数。'
   ].join('\n')}]},readData(ctx,selectedId||PRIMARY_CONTACT_ID));
  if(!sameSession(session))return;
  const cleaned=stripModelReasoning(String(raw||'')),start=cleaned.indexOf('{'),end=cleaned.lastIndexOf('}');
  if(start<0||end<=start)throw Error('模型没有返回有效的 JSON');
  const parsed=JSON.parse(cleaned.slice(start,end+1));
  const posts=Array.isArray(parsed.posts)?parsed.posts.slice(0,count):[],created=[];
  const optionsById=new Map(options.map(x=>[x.id,x]));
  for(const item of posts){
   const author=optionsById.get(item?.authorId)||(randomMode?null:options[0]);if(!author)continue;
   const text=String(item.text||'').trim().slice(0,1000);if(!text)continue;
   const date=historicTime(rootData.storyTime,Math.max(1,Math.min(90,Number(item.daysAgo)||1)));
   if(!date)continue;
   const allowed=new Map(author.linked.map(p=>[p.id,p.name]));
   const comments=[];
   for(const c of (Array.isArray(item.comments)?item.comments:[]).slice(0,22)){
    if(!c?.text)continue;
    const guest=c.actorId==='guest'||String(c.actorId||'').startsWith('guest:');
    const guestName=guest?String(c.name||'').trim().slice(0,40):'';
    if(!allowed.has(c.actorId)&&c.actorId!==author.id&&!(guest&&guestName))continue;
    const parent=Number.isInteger(c.replyToIndex)&&c.replyToIndex>=0?comments[c.replyToIndex]:null;
    if(c.actorId===author.id&&!parent)continue;
    const actorId=guest?'guest:'+guestName:c.actorId;
    comments.push({id:'comment-'+Math.random().toString(36).slice(2,9),
     actorId,author:guest?guestName:c.actorId===author.id?author.name:allowed.get(c.actorId),
     text:String(c.text).trim().slice(0,120),...(parent?{replyTo:parent.id}:{}),at:date});
   }
   if(comments.length<5||!comments.some(c=>c.actorId!==author.id))continue;
   const likes=(Array.isArray(item.likes)?item.likes:[]).filter(v=>allowed.has(v))
    .map(actorId=>({actorId,name:allowed.get(actorId),at:date}));
   const image=author.allowedPhotos.find(p=>p.id===item.photoId)?.image;
   created.push({id:'moment-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),
    authorId:author.id,author:author.name,text,...(image?{image}:{}),
    storyTime:date,likes,comments,historical:true});
  }
  if(created.length<count)throw Error('模型只生成 '+created.length+' 条符合评论与身份要求的动态（目标 '+count+' 条），本次未保存；可重新尝试');
  await editMoments(ctx,data=>{data.moments=[...(data.moments||[]),...created].slice(-130);return true;});
  momentHistoryMessage='已生成 '+created.length+' 条历史朋友圈';
  notifyInteraction(momentHistoryMessage,'success');
 }catch(error){momentHistoryMessage='历史朋友圈生成失败：'+String(error.message||error);notifyInteraction(momentHistoryMessage,'error');}
 finally{momentHistoryGenerating=false;if(sameSession(session))renderMomentHistory();}
}
async function postMoment() {
    if(busy)return;
    const ctx=context();
    if(!selectedCharacter(ctx))return setStatus('请先打开剧情存档','error');
    const session=captureSession(ctx);
    const value=nodes.momentsText.value.trim();
    if(!value&&!momentImageDraft)return;
    const data=structuredClone(readRootData(ctx));
    data.moments=Array.isArray(data.moments)?data.moments:[];
    data.moments.push({id:'moment-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),
        authorId:MOMENT_USER_ID,author:phoneUserDisplayName(ctx),text:value.slice(0,1000),image:momentImageDraft||'',storyTime:data.storyTime,createdAt:new Date().toISOString()});
    data.moments=data.moments.slice(-100);
    try {
        await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});
        if(!sameSession(session))return;
        nodes.momentsText.value='';momentImageDraft='';nodes?.momentsPreview?.replaceChildren();setScreen('discover');
        void tickMomentInteractions();
    }catch(e){setStatus(recordError('发布动态',e),'error');}
}


async function encodeMomentPhoto(file){
 if(!['image/jpeg','image/png','image/webp'].includes(file?.type)||file.size>12*1024*1024)
  throw Error('请选择不超过12MB的 JPG、PNG 或 WebP 照片');
 const image=await new Promise((resolve,reject)=>{
  const url=URL.createObjectURL(file),img=new Image();
  img.onload=()=>{URL.revokeObjectURL(url);resolve(img);};
  img.onerror=()=>{URL.revokeObjectURL(url);reject(Error('无法解码上传图片'));};
  img.src=url;
 });
 const canvas=document.createElement('canvas'),scale=Math.min(1,1100/Math.max(image.width,image.height));
 canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
 canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
 for(const quality of [.86,.74,.63,.52,.4]){
  const result=canvas.toDataURL('image/jpeg',quality);
  if(result.length<450000)return result;
 }
 throw Error('图片压缩后仍超过朋友圈存储限制');
}
async function importMomentPhoto(file){
 if(!file)return;
 const session=captureSession(context());
 try{
  const image=await encodeMomentPhoto(file);
  if(!sameSession(session))return;
  momentImageDraft=image;
  nodes.momentsPreview.replaceChildren();
  const img=document.createElement('img');img.src=image;img.alt='待发布的图片';img.className='lp-moment-photo';
  nodes.momentsPreview.append(img);
 }catch(error){setStatus('朋友圈图片读取失败：'+String(error.message||error),'error');}
}
async function encodeAvatarPhoto(file) {
    if(!file||!/^image\/(?:png|jpeg|webp|gif)$/.test(file.type))
        throw new Error('请选择 JPG、PNG、WebP 或 GIF 图片');
    if(file.size>12*1024*1024)throw new Error('图片超过 12MB，请选择较小的图片');
    const dataUrl=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onerror=()=>reject(new Error('手机文件读取失败'));
        reader.onload=()=>resolve(reader.result);
        reader.readAsDataURL(file);
    });
    if(typeof dataUrl!=='string'||!allowedAvatarSrc(dataUrl))throw new Error('图片数据不符合格式要求');
    // Save a compact square thumbnail in chat metadata. Normal phone photos are usually much bigger than 350KB.
    if(typeof Image!=='function'||typeof document.createElement!=='function'){
        if(dataUrl.length<=280000)return dataUrl;
        throw new Error('当前浏览器无法缩小大图，请换一张较小的图片');
    }
    try{
        const picture=await new Promise((resolve,reject)=>{
            const img=new Image();
            img.onload=()=>resolve(img);
            img.onerror=()=>reject(new Error('图片解码失败'));
            img.src=dataUrl;
        });
        const canvas=document.createElement('canvas');
        const edge=256,ratio=Math.min(1,edge/Math.max(picture.width,picture.height));
        canvas.width=Math.max(1,Math.round(picture.width*ratio));
        canvas.height=Math.max(1,Math.round(picture.height*ratio));
        const paint=canvas.getContext('2d');
        if(!paint)throw new Error('当前浏览器不支持图片缩放');
        paint.drawImage(picture,0,0,canvas.width,canvas.height);
        const encoded=canvas.toDataURL('image/jpeg',0.8);
        if(encoded.length>280000)throw new Error('头像压缩后仍然过大，请换一张图片');
        return encoded;
    }catch(error){
        if(dataUrl.length<=280000)return dataUrl;
        throw error;
    }
}
async function uploadMyAvatar(file) {
    if(!file){finishFilePicker();return;}
    if(busy){finishFilePicker();nodes.myAvatarStatus.textContent='正在处理其他操作，请稍后再试';return;}
    const ctx=context(),session=captureSession(ctx);
    nodes.myAvatarStatus.textContent='正在处理头像…';
    try{
        const image=await encodeAvatarPhoto(file);
        finishFilePicker();
        if(!sameSession(session))return;
        editPhoneAccount(ctx,'user',{avatar:image});
        nodes.myAvatarStatus.textContent='头像已保存到当前角色与人设';
        recordActivity('头像上传','已保存用户自定义头像','success');
        renderPersona(ctx);
    }catch(error){
        finishFilePicker();
        if(nodes?.myAvatarStatus&&sameSession(session))nodes.myAvatarStatus.textContent='头像上传失败：'+String(error?.message||error);
        recordError('用户头像上传',error);
    }
}

const phoneThreadPinKey=(kind,id)=>kind+':'+id;
let phonePinQueue=Promise.resolve();
function pinnedChatIds(data){
 return Array.isArray(data?.pinnedChats)?[...new Set(data.pinnedChats.filter(x=>typeof x==='string'))]:[];
}
async function togglePhoneThreadPin(key){
 if(busy)return;
 const ctx=context(),metadata=ctx?.chatMetadata;
 phonePinQueue=phonePinQueue.catch(()=>{}).then(async()=>{
  if(!selectedCharacter(ctx)||ctx.chatMetadata!==metadata||context()?.chatMetadata!==metadata)return;
  const data=structuredClone(readRootData(ctx));
  const previous=pinnedChatIds(data);
  data.pinnedChats=previous.includes(key)?previous.filter(x=>x!==key):[key,...previous];
  await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});
  if(mounted&&context()?.chatMetadata===metadata)
   renderChatLists(ctx,contactCharacter(ctx),readData(ctx));
 });
 try{await phonePinQueue;}catch(e){setStatus(recordError('会话置顶',e),'error');}
}
let activePhoneThreadMenu=null;
function closePhoneThreadMenu(){
 if(activePhoneThreadMenu){activePhoneThreadMenu.remove();activePhoneThreadMenu=null;}
}
function phoneThreadWrap(openRow,key,pinned){
 const wrap=document.createElement('div');
 wrap.className='lp-thread-wrap'+(pinned?' is-pinned':'');
 wrap.append(openRow);
 let timer=null,startX=0,startY=0,ignoreClick=false;
 const cancel=()=>{if(timer!==null){clearTimeout(timer);timer=null;}};
 const openMenu=()=>{
  closePhoneThreadMenu();ignoreClick=true;
  const menu=document.createElement('div');menu.className='lp-thread-context-menu';
  menu.setAttribute('role','menu');
  const item=document.createElement('button');item.type='button';item.className='lp-thread-context-item';
  item.setAttribute('role','menuitem');
  item.textContent=pinned?'取消置顶':'置顶聊天';
  item.addEventListener('click',e=>{
   e.preventDefault();e.stopPropagation();closePhoneThreadMenu();void togglePhoneThreadPin(key);
  });
  menu.append(item);wrap.append(menu);activePhoneThreadMenu=menu;
  const area=wrap.closest('.lp-list-body')?.getBoundingClientRect?.();
  const boundary=area?.bottom||window.innerHeight;
  if(wrap.getBoundingClientRect().bottom+65>boundary)menu.classList.add('opens-up');
  // A native long-press/context menu may not dispatch a follow-up click.
  // Reset suppression so the next ordinary tap still opens the conversation.
  if(typeof setTimeout==='function')setTimeout(()=>{ignoreClick=false;},750);
 };
 openRow.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.target.closest('input,select,textarea'))return;
  cancel();startX=e.clientX;startY=e.clientY;
  timer=setTimeout(()=>{timer=null;openMenu();},520);
 });
 openRow.addEventListener('pointermove',e=>{
  if(Math.abs(e.clientX-startX)>12||Math.abs(e.clientY-startY)>12)cancel();
 });
 for(const event of ['pointerup','pointerleave','pointercancel'])openRow.addEventListener(event,cancel);
 openRow.addEventListener('contextmenu',e=>{e.preventDefault();cancel();openMenu();});
 // Suppress the short-tap/open behavior after a long-press.
 openRow.addEventListener('click',e=>{
  if(!ignoreClick)return;
  e.preventDefault();e.stopImmediatePropagation();ignoreClick=false;
 },true);
 return wrap;
}
async function openGroupFromChatList(id){
 const ctx=context(),metadata=ctx?.chatMetadata;
 if(busy||!id)return;
 try{
  const controller=await loadGroupsController();
  if(!controller||context()?.chatMetadata!==metadata)return;
  controller.open({groupId:id,origin:'messages'});
  setScreen('groups',{preserveGroup:true,groupReturn:'chatList'});
 }catch(error){setStatus(recordError('打开群聊',error),'error');}
}
function chatListMessagePreview(message){
 if(!message)return '';
 if(message.recalledAt)return '撤回了一条消息';
 if(message.callState)return phoneCallLabel(message);
 if(message.voice)return '[语音消息]';
 if(message.virtualPhoto)return '[照片]';
 if(message.attachment)return '[文件] '+message.attachment.name;
 if(message.sticker||message.image||(Array.isArray(message.images)&&message.images.length))return '[图片]';
 const value=String(message.text||'').trim();
 if(/^\[(?:表情包|图片)[^\]]*\]/.test(value))return '[图片]';
 return value.slice(0,64);
}
function renderChatLists(ctx,char,data) {
 for(const key of ['recentChats','contactsList','requestsList','storyPeopleList'])nodes[key]?.replaceChildren();
 if(!char||!data)return;
 const story=readRootData(ctx);
 const present=new Set(story.contacts.map(person=>npcAccountKey(person)));
 for(const [key,profile] of Object.entries(readPhoneAccounts(ctx).people||{})){
  if(!key.startsWith('npc:')||!profile.name||present.has(npcAccountKey(profile)))continue;
  const button=document.createElement('button');button.type='button';
  button.textContent='添加共享资料：'+(profile.remark||profile.name);
  button.addEventListener('click',()=>void addSharedNpcProfile(key));
  nodes.storyPeopleList?.append(button);
 }
 const ids=[PRIMARY_CONTACT_ID,...story.contacts.map(c=>c.id)];
 const pins=pinnedChatIds(story),threads=[];
 const orderFor=key=>{const index=pins.indexOf(key);return index<0?Number.POSITIVE_INFINITY:index;};
 const timestamp=message=>{
  const date=message?.createdAt||message?.at||message?.storyTime||'';
  const value=Date.parse(date);return Number.isFinite(value)?value:0;
 };
 let requests=0;
 for(const id of ids){
  const person=contactCharacter(ctx,id),view=readData(ctx,id),info=getContactInfo(ctx,id);
  const label=info.remark||info.name,{last,state}=contactSummary(ctx,id);
  const summary=last?chatListMessagePreview(last):(state==='friends'?'点击开始聊天':FRIEND_LABELS[state]);
  if(!view.chatDeleted&&state==='friends'){
   const row=makeListContact(person,view,summary,()=>void openContactChat(id),label);
   const unread=unreadCount(story,id);
   if(unread){const badge=document.createElement('span');badge.className='lp-unread-badge';badge.textContent=String(unread);row.append(badge);}
   const key=phoneThreadPinKey('contact',id);
   threads.push({key,when:timestamp(last),row:phoneThreadWrap(row,key,pins.includes(key)),order:threads.length});
  }
  if(state==='friends')nodes.contactsList.append(makeListContact(person,view,FRIEND_LABELS[state],()=>switchContact(id,'profile'),label));
  else if(id!==PRIMARY_CONTACT_ID)nodes.storyPeopleList.append(makeListContact(person,view,'',()=>switchContact(id,'profile'),label));
  if(state==='incoming'||state==='outgoing'){
   if(state==='incoming'){
    const group=document.createElement('div');group.className='lp-request-entry';
    group.append(makeListContact(person,view,'对方向你发送了好友申请',()=>switchContact(id,'profile'),label));
    const choices=document.createElement('div');choices.className='lp-request-actions';
    for(const [action,title]of [['friends','同意'],['stranger','拒绝']]){
     const button=document.createElement('button');button.type='button';button.textContent=title;
     button.addEventListener('click',async()=>{
      if(busy)return;
      activeContactId=id;
      const notice=action==='friends'?'你同意了对方的好友申请':'你拒绝了对方的好友申请';
      if(await changeFriendship(action,notice))setScreen('requests');
     });choices.append(button);
    }
    group.append(choices);nodes.requestsList.append(group);
   }else nodes.requestsList.append(makeListContact(person,view,'我已发送申请',()=>switchContact(id,'profile'),label));
   requests++;
  }
 }
 // Group conversations are first-class message threads, not just entries in
 // the separate group-management screen. Groups stay within this story save.
 for(const group of Array.isArray(story.groupChats)?story.groupChats:[]){
  if(!group||!group.id)continue;
  const row=document.createElement('button');row.type='button';row.className='lp-conversation-row lp-thread-group-open';
  row.setAttribute('aria-label','打开群聊 '+(group.name||'群聊'));
  const avatar=group.avatar?makeAvatarElement(group.avatar,group.name||'群聊'):document.createElement('span');
  if(!group.avatar){avatar.className='lp-thread-group-avatar';avatar.textContent='群';}
  const info=document.createElement('div');info.className='lp-conversation-text';
  const name=document.createElement('strong');name.textContent=group.name||'群聊';
  const last=Array.isArray(group.messages)?group.messages.at(-1):null;
  const preview=document.createElement('small');
  const speaker=last?.from==='user'?'我':last?.from&&validContactId(story,last.from)?getContactInfo(ctx,last.from).name:'成员';
  preview.textContent=last?(speaker+(last.recalledAt?'':'：')+(chatListMessagePreview(last)||'[分享]')):(group.members?.length||0)+'位群成员 · 暂无消息';
  const chevron=document.createElement('span');chevron.textContent='›';chevron.className='lp-chevron';
  info.append(name,preview);row.append(avatar,info,chevron);
  row.addEventListener('click',()=>void openGroupFromChatList(group.id));
  const key=phoneThreadPinKey('group',group.id);
  threads.push({key,when:timestamp(last)||timestamp(group),row:phoneThreadWrap(row,key,pins.includes(key)),order:threads.length});
 }
 threads.sort((a,b)=>{
  const pa=orderFor(a.key),pb=orderFor(b.key);
  if(pa!==pb)return pa-pb;
  if(Number.isFinite(pa))return a.order-b.order;
  return b.when-a.when||a.order-b.order;
 });
 for(const thread of threads)nodes.recentChats.append(thread.row);
 const incomingCount=ids.filter(id=>friendshipState(readData(ctx,id))==='incoming').length;
 nodes.requestBadge.textContent=incomingCount?String(incomingCount):'';
 nodes.requestBadge.hidden=!incomingCount;
 root.querySelectorAll('.lp-tabbar button[data-lp-open="contacts"]').forEach(button=>button.classList.toggle('lp-has-requests',incomingCount>0));
 root.querySelectorAll('[data-lp-open="requests"]').forEach(button=>button.classList.toggle('lp-has-requests',incomingCount>0));
 const unread=totalUnread(story);
 if(nodes.homeUnreadCount){nodes.homeUnreadCount.textContent=unread?unread+' 条未读':'可使用';nodes.homeUnreadCount.classList.toggle('lp-has-unread',unread>0);}
 root.querySelectorAll('.lp-tabbar button[data-lp-open="chatList"]').forEach(button=>button.classList.toggle('lp-has-unread',unread>0));
 const news=unreadMoments(story);
 root.querySelectorAll('.lp-tabbar button[data-lp-open="discover"]').forEach(button=>button.classList.toggle('lp-has-unread',news>0));
 if(!nodes.requestsList.children.length)nodes.requestsList.textContent='暂无好友申请';
 if(!nodes.contactsList.children.length)nodes.contactsList.textContent='暂无好友';
 if(!threads.length)nodes.recentChats.textContent='还没有聊天，去通讯录找朋友或创建群聊吧';
}

const NPC_RELATIONS = '父亲|母亲|爸爸|妈妈|养父|养母|哥哥|姐姐|弟弟|妹妹|兄长|兄弟|妻子|丈夫|老师|导师|教授|同学|室友|朋友|闺蜜|同事|上司|下属|邻居|管家|助理|经纪人|秘书|儿子|女儿|表哥|表姐|舅舅|姑姑|叔叔|阿姨|恋人|未婚夫|未婚妻';
const NPC_COMMON_WORDS = new Set(['人物','角色','背景','故事','正文','世界','设定','学校','老师','学生','朋友','同学','室友','父亲','母亲','爸爸','妈妈','其他','玩家','用户','主角','姓名','年龄','性格','描述','关系','身份','简介','经历','小说','人物设定','个人资料','角色介绍','个人信息','主要人物','背景资料','角色设定','男主','女主','女主角','男主角','职业','特长','喜好','偏好','爱好','兴趣','职业经历','人物身份','教育背景','家庭','父母','性别','身高','体重','外貌','长相','服装','着装','声音','身份信息','家庭关系','成长经历','背景故事','联系方式','备注','与同学','与朋友','与室友','范畴内','范畴外','同学们','朋友们','老师们','老师们','同伴','称呼','职位']);
function cleanNpcName(name) {
    const value=String(name||'').replace(/[“”"'「」『』【】<>()（）]/g,'').trim().replace(/^(?:名叫|名为|叫)/,'');
    if (!/^[\u3400-\u9fff·]{2,8}$/.test(value)||NPC_COMMON_WORDS.has(value)) return '';
    if (/^(?:这位|那位|一个|两个|他的|她的|我的|你的|他们|她们|自己|没有|任何|所有|其它|与|和|跟|对|在|于|将|已|有|被|是|由|把|范畴|范围|目前|现在)/.test(value)) return '';
    return value;
}
// The fallback detector uses surnames only for ambiguous prose matches. Explicit
// names and user-edited names are not restricted to Han surnames.
const NPC_SURNAMES=new Set('赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜戚谢邹喻柏水窦章云苏潘葛奚范彭郎鲁韦昌马苗凤花方俞任袁柳酆鲍史唐费廉岑薛雷贺倪汤滕殷罗毕郝邬安常乐于时傅皮卞齐康伍余元卜顾孟平黄和穆萧尹姚邵湛汪祁毛禹狄米贝明臧计伏成戴谈宋茅庞熊纪舒屈项祝董梁杜阮蓝闵席季麻强贾路娄危江童颜郭梅盛林刁钟徐邱骆高夏蔡田樊胡凌霍虞万支柯昝管卢莫经房裘缪干解应宗丁宣贲邓郁单杭洪包诸左石崔吉钮龚程嵇邢滑裴陆荣翁荀羊甄家封芮羿储靳汲邴糜松井段富巫乌焦巴弓牧隗山谷车侯宓蓬全郗班仰秋仲伊宫宁仇栾暴甘钭厉戎祖武符刘景詹束龙叶幸司韶郜黎蓟薄印宿白怀蒲邰从鄂索咸籍赖卓蔺屠蒙池乔阴胥能苍双闻莘党翟谭贡劳逄姬申扶堵冉宰郦雍却璩桑桂濮牛寿通边扈燕冀郏浦尚农温别庄晏柴瞿阎充慕连茹习宦艾鱼容向古易慎戈廖庾终暨居衡步都耿满弘匡国文寇广禄阙东欧利蔚越夔隆师巩厍聂晁勾敖融冷訾辛阚那简饶空曾毋沙乜养鞠须丰巢关蒯相查后荆红游竺权逯盖益桓公'.split(''));
const NPC_COMPOUND_SURNAMES=['欧阳','司马','上官','诸葛','夏侯','东方','皇甫','尉迟','公孙','慕容','令狐','司徒','司空','宇文','独孤','南宫','闻人','长孙','轩辕','百里','东郭','西门','呼延','端木','公冶','赫连'];
function likelyNpcPersonalName(raw){
 const name=cleanNpcName(raw);
 if(!name||name.includes('同学')||name.includes('室友')||name.includes('朋友')||name.includes('老师')||name.includes('关系'))return '';
 return NPC_COMPOUND_SURNAMES.some(s=>name.startsWith(s))&&name.length>=3&&name.length<=5
  ?name:NPC_SURNAMES.has(name[0])&&name.length>=2&&name.length<=4?name:'';
}
function npcEntryKeywords(entry){
 const values=[entry?.key,entry?.keysecondary,entry?.keys,entry?.secondary_keys].flatMap(v=>Array.isArray(v)?v:typeof v==='string'?[v]:[]);
 return [...new Set(values.map(v=>String(v||'').trim()).filter(Boolean))].slice(0,30);
}
// A keyword is an activation alias, not evidence that a person exists.
function npcExplicitNames(content){
 const names=[];
 const reg=/(?:^|\n)\s*(?:姓名|本名|真实姓名|角色姓名)[：:]\s*([\u3400-\u9fff·]{2,8})(?=\s|[，,；;。()（）]|$)/g;
 let m;
 while((m=reg.exec(String(content||'')))!==null){
  const name=cleanNpcName(m[1]);
  if(name&&!names.includes(name))names.push(name);
 }
 return names;
}
function npcEntryHeaderCandidates(source,mainName){
 if(!source.profileEntry)return [];
 const title=String(source.title||''),content=String(source.content||'');
 const explicit=npcExplicitNames(content).filter(name=>name!==mainName);
 if(explicit.length)return explicit.map(name=>({
  name,relation:'',description:content.slice(0,3500),source:source.name,confidence:'姓名字段'
 }));
 // Only a biographical entry with a name anchored in its own contents may
 // create an identity. Never promote title fragments or key/secondary keys.
 const parts=title.split(/[｜|]/).map(x=>x.trim());
 const marker=parts.findIndex(x=>/^(?:NPC|人物|角色|人物档案|室友|大学室友|同学|关系)$/i.test(x));
 if(marker<0||marker+1>=parts.length)return [];
 const word=parts[marker+1].split(/[／/]/)[0].trim();
 const name=cleanNpcName(word.match(/^([\u3400-\u9fff·]{2,5})(?=[（(]|$)/)?.[1]);
 if(!name||name===mainName)return [];
 const startsName=new RegExp('(?:^|[\\n。])\\s*'+name+'(?:[（(，,：:]|(?:是|为|现年|今年|性格))');
 const bio=/(?:\d{1,3}岁|男[，,；;]|女[，,；;]|大学|就读|从事|工作|性格|身份|职业|经纪人|演员|同学|室友|朋友|父亲|母亲)/;
 if(!startsName.test(content)||!bio.test(content))return [];
 if(new RegExp('(?:^|\\n)\\s*'+name+'\\s*(?:又叫|即|就是|是.*?(?:外号|昵称|绰号))').test(content.slice(0,150)))return [];
 return [{name,relation:'',description:content.slice(0,3500),source:source.name,confidence:'人物档案标题'}];
}
function extractNpcCandidatesFromText(sourceText,source,mainName){
 const lines=String(sourceText||'').slice(0,40000).split(/\r?\n|(?<=[。！？；])(?=[^\s])/).map(x=>x.trim()).filter(Boolean);
 const found=[];
 const add=(raw,relation,line,i,confidence)=>{
  const name=confidence==='姓名字段'?cleanNpcName(raw):likelyNpcPersonalName(raw);
  if(!name||name===mainName)return;
  const surrounding=[lines[Math.max(0,i-1)]||'',line,lines[i+1]||''].join('\n').slice(0,900);
  if(surrounding.replace(/\s/g,'').length<8)return;
  found.push({name,relation,description:surrounding,source,confidence});
 };
 for(let i=0;i<lines.length&&i<850;i++){
  const line=lines[i].slice(0,1200);
  let m;
  const named=line.match(/^(?:[-*#\s\d.、]+)?(?:姓名|真实姓名|本名|角色姓名)[：:]\s*([\u3400-\u9fff·]{2,8})(?=\s|[，,；;。()（）]|$)/);
  if(named)add(named[1],'',line,i,'姓名字段');
  // Explicit roster labels have an unambiguous name delimiter.
  const labeled=/(?:^|[，,；;。\s])(?:父亲|母亲|哥哥|姐姐|弟弟|妹妹|老师|导师|教授|同学|室友|朋友|经纪人|执行经纪|生活助理|安保司机|公关负责人|法务顾问|造型师|律师|助理|秘书|导演|司机)[：:]\s*([\u3400-\u9fff·]{2,4})(?=[（(，,；;。\s—\-]|$)/g;
  while((m=labeled.exec(line))!==null)add(m[1],'',line,i,'明确关系');
  // Avoid arbitrary "XX的室友兼同学" continuations.
  const kinship=/(?:[\u3400-\u9fff·]{2,6}|他|她|我|你|user|\{\{user\}\}|\{\{char\}\})的(?:父亲|母亲|养父|养母|哥哥|姐姐|弟弟|妹妹|妻子|丈夫|儿子|女儿)([\u3400-\u9fff·]{2,4})(?=[（(，,；;。\s]|$)/g;
  while((m=kinship.exec(line))!==null)add(m[1],'亲属',line,i,'明确关系');
  const profile=/(?:^|[，,；;：:\s])([\u3400-\u9fff·]{2,4})[（(](?:男|女)\s*[,，；;]/g;
  while((m=profile.exec(line))!==null)add(m[1],'',line,i,'具名人物资料');
  const withAlias=/(?:^|[，,；;：:\s])([\u3400-\u9fff·]{2,4})[（(][^()（）]{1,8}[）)]\s*[,，]\s*(?:男|女)\s*[,，]/g;
  while((m=withAlias.exec(line))!==null)add(m[1],'',line,i,'具名人物资料');
 }
 return found;
}
function mergeNpcCandidates(candidates,root,primaryName) {
 const existing=new Set([primaryName,...(root?.contacts||[]).map(x=>x.name)].map(x=>String(x).trim().toLocaleLowerCase()));
 const unique=new Map();
 for(const c of candidates){
  const name=cleanNpcName(c?.name);
  if(!name||existing.has(name.toLocaleLowerCase()))continue;
  const key=name.toLocaleLowerCase();
  const next={...c,name,description:String(c.description||'').slice(0,3500),
   relation:String(c.relation||'').slice(0,180)};
  if(!unique.has(key)){unique.set(key,next);continue;}
  const prior=unique.get(key);
  const strength=v=>v.confidence==='姓名字段'?3:v.confidence==='人物档案标题'?2:1;
  if(strength(next)>strength(prior)){
   // A dedicated character record supersedes earlier group-roster snippets.
   unique.set(key,{...next,relation:next.relation||prior.relation});continue;
  }
  if(!prior.relation&&next.relation)prior.relation=next.relation;
  if(strength(next)===strength(prior)&&prior.description.length<400&&
     next.description.length>prior.description.length&&!next.description.includes(prior.description)){
   prior.description=next.description;
   prior.source=next.source;
  }
 }
 return [...unique.values()].slice(0,45);
}
function embeddedCharacterLore(char) {
    const info=char?.data||char||{};
    const entries=info.character_book?.entries||char?.character_book?.entries||[];
    return Array.isArray(entries)?entries:[];
}
async function scanNpcSources(ctx,extraWorld='',mode='rules') {
    const char=selectedCharacter(ctx);
    if(!char)throw new Error('请先打开角色卡的单人聊天');
    const info=char.data||char;
    const sources=[];
    const selfNames=personaNames(ctx);
    const persona=currentPersona(ctx);
    if(persona.description)sources.push({name:'{{user}} 的人设',text:persona.description});
    const fields=['description','personality','scenario','mes_example','first_mes'];
    const cardText=fields.map(k=>typeof info[k]==='string'?info[k]:'').filter(Boolean).join('\n');
    if(cardText)sources.push({name:'当前角色卡',text:cardText.slice(0,40000)});
    for(const entry of embeddedCharacterLore(char).slice(0,160)){
        if(entry.enabled===false||entry.disable===true)continue;
        const title=String(entry.name||entry.comment||'');
        const content=String(entry.content||'');
        if(content)sources.push({name:'角色卡内嵌世界书 · '+title,text:title+'\n'+content,title,content,keys:npcEntryKeywords(entry),profileEntry:true});
    }
    const names=new Set();
    if(typeof info.extensions?.world==='string'&&info.extensions.world.trim())names.add(info.extensions.world.trim());
    if(persona.lorebook)names.add(persona.lorebook);
    if(extraWorld)names.add(extraWorld);

    let loaded=0,failures=[];
    for(const name of [...names]){
        if(typeof ctx.loadWorldInfo!=='function'){failures.push('世界书接口不可用');break;}
        try {
            const book=await ctx.loadWorldInfo(name);
            if(!book?.entries){failures.push(name+'：没有返回条目');continue;}
            loaded++;
            const entries=Array.isArray(book.entries)?book.entries:Object.values(book.entries);
            for(const entry of entries.slice(0,280)){
                if(entry?.disable===true||entry?.enabled===false)continue;
                const title=String(entry?.comment||entry?.name||'');
                const content=String(entry?.content||'');
                if(content)sources.push({name:'世界书「'+name+'」 · '+title,text:title+'\n'+content,title,content,keys:npcEntryKeywords(entry),profileEntry:true});
            }
        }catch(e){failures.push(name+'：'+String(e?.message||e).slice(0,90));}
    }
    const usableSources=sources.filter(source=>!(source.profileEntry&&(
        /文风|写作|叙事|排版|格式|提示词|系统指令|输出规则|示例/.test(source.title)||
        /文风要求|写作风格|写作要求|叙事规则|输出格式|扮演规则/.test(source.text.slice(0,300)))));
    // Validate identities BEFORE ranking, rather than filling the 45 slots with
    // surname-prefixed keywords, aliases or abstract descriptions.
    const extracted=[];
    for(const source of usableSources){
        extracted.push(...npcEntryHeaderCandidates(source,getCharacterName(char)));
        extracted.push(...extractNpcCandidatesFromText(source.text,source.name,getCharacterName(char)));
    }
    const verified=mergeNpcCandidates(extracted.filter(c=>!selfNames.has(c.name)),
        {contacts:[]},getCharacterName(char));
    if(mode!=='ai')return {candidates:verified,scanned:sources.length,worlds:loaded,failures};
    // Full character profiles must be sent first. Formerly later NPC dossiers
    // were completely omitted after low-value background entries exhausted
    // the single-request character budget.
    const ordered=usableSources.slice().sort((a,b)=>{
        const priority=item=>npcExplicitNames(item.content).length?100:
            /(?:^|[｜|])NPC[｜|]/i.test(item.title)?90:
            item.profileEntry&&/(?:室友|同学|人物|关系)/.test(item.title)?50:0;
        return priority(b)-priority(a);
    });
    const pieces=[];let used=0;
    for(const source of ordered){
        const segment=('[资料来源] '+source.name+'\n'+
            '[关键词（仅供关联别名，不构成新人物）] '+(source.keys||[]).join('、')+'\n'+
            source.text.slice(0,1450)).slice(0,1700);
        if(used+segment.length>23000)continue;
        pieces.push(segment);used+=segment.length;
    }
    if(!pieces.length)throw Error('没有可供 AI 识别的人物资料');
    const response=await phoneGenerate(ctx,{
        task:'default',maxTokens:5200,
        systemPrompt:'你是虚构世界书的具名人物档案整理器。明确区分真实姓名、昵称、群体、机构、公众标签、恋爱/亲密偏好、XP、叙事规则。昵称只是别名，不可另建角色。只能根据给定资料确认人物，不得补造姓名、关系、账号或粉丝数。优先读取“姓名：”字段，多个称呼同属一人时只输出姓名。严格输出 JSON：{"people":[{"name":"姓名","relation":"与主角或user的明确关系，未知留空","description":"基于原文的简要人物设定"}]}。最多45人，不写当前主角本人，不使用 Markdown。',
        prompt:'当前主角：'+getCharacterName(char)+'\n核对下列世界书中的具名人物。别把触发关键词当作人物。\n'+pieces.join('\n\n')
    },readRootData(ctx));
    const output=stripModelReasoning(response);
    const first=output.indexOf('{'),last=output.lastIndexOf('}');
    if(first<0||last<=first)throw Error('AI 未返回有效 JSON 人物名单');
    let decoded;
    try{decoded=JSON.parse(output.slice(first,last+1));}
    catch{throw Error('AI 返回的 JSON 无法解析，请重试或使用规则检索');}
    const raw=Array.isArray(decoded?.people)?decoded.people:[];
    const verifiedNames=new Map(verified.map(c=>[c.name,c]));
    const aiCandidates=raw.slice(0,70).flatMap(item=>{
        const name=cleanNpcName(item?.name);
        if(!name||name===getCharacterName(char)||selfNames.has(name))return [];
        const established=verifiedNames.get(name);
        // AI can still find names missed by the deterministic parser, but
        // must prove they appear in source TEXT as a person, not merely a
        // keyword or nickname.
        const isVerified=source=>{
            const text=String(source.content||source.text||'');
            if(!text.includes(name))return false;
            const bare=name;
            const identityField=new RegExp('(?:姓名|本名|名叫|名字叫|名为|全名)[：:\\s]*'+bare+'(?=[，,；;。\\s（(]|$)');
            const biography=new RegExp('(?:^|\\n)\\s*'+bare+'\\s*[，,]\\s*(?:男|女|\\d{1,3}岁)');
            const roleLabel=new RegExp('(?:经纪人|执行经纪|助理|老师|教授|父亲|母亲|室友|同学|朋友)[：:]\\s*'+bare+'(?=[（(，,；;。\\s—-]|$)');
            return identityField.test(text)||biography.test(text)||roleLabel.test(text);
        };
        const linked=usableSources.find(source=>source.profileEntry&&npcExplicitNames(source.content).includes(name))||
            usableSources.find(isVerified);
        if(!established&&!linked)return [];
        const description=String(linked?.content||established?.description||'').slice(0,3500);
        if(!description)return [];
        return [{name,relation:established?.relation||'',description,
            source:linked?.name||established?.source||'AI 补充识别',
            confidence:linked&&npcExplicitNames(linked.content).includes(name)?'姓名字段':'AI 具名证据'}];
    });
    return {candidates:mergeNpcCandidates([...aiCandidates,...verified],{contacts:[]},getCharacterName(char)),
        scanned:sources.length,worlds:loaded,failures,aiSources:pieces.length,
        aiTruncated:pieces.length<usableSources.length};
}
const NPC_SCAN_CATALOG_VERSION=2;
function readSharedNpcScan(ctx=context()){
 const key=qunxingAccountCardKey(ctx);
 const all=ctx?.extensionSettings?.[SETTINGS_KEY]?.npcRoleScanCatalog;
 const record=key&&all&&Object.prototype.hasOwnProperty.call(all,key)?all[key]:null;
 // Old version stored surname-based keyword guesses as identities.
 // Invalidate that unverified cache; do NOT touch actual contacts/accounts.
 if(record?.version!==NPC_SCAN_CATALOG_VERSION)return [];
 return Array.isArray(record?.candidates)?record.candidates.filter(c=>c&&typeof c.name==='string'):[];
}
function saveSharedNpcScan(candidates,ctx=context()){
 const key=qunxingAccountCardKey(ctx);
 if(!key||!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')
  throw Error('角色卡共享目录无法保存：酒馆扩展设置接口不可用');
 const settings=ctx.extensionSettings[SETTINGS_KEY]||={};
 const catalog=settings.npcRoleScanCatalog||={};
 const combined=mergeNpcCandidates(candidates||[],{contacts:[]},getCharacterName(selectedCharacter(ctx)))
  .map(c=>({name:c.name,relation:String(c.relation||'').slice(0,180),
   description:String(c.description||'').slice(0,3500),source:String(c.source||'').slice(0,180),
   confidence:String(c.confidence||'').slice(0,50)}));
 const old=catalog[key];
 if(old?.version===NPC_SCAN_CATALOG_VERSION&&JSON.stringify(old.candidates)===JSON.stringify(combined))return combined;
 // Each completed scan REPLACES the previous candidates; old errors cannot
 // accumulate forever and displace real people in the 45-person cap.
 catalog[key]={version:NPC_SCAN_CATALOG_VERSION,candidates:combined,updatedAt:new Date().toISOString()};
 try{ctx.saveSettingsDebounced();}catch(error){if(old===undefined)delete catalog[key];else catalog[key]=old;throw error;}
 return combined;
}
function clearSharedNpcScan(ctx=context()){
 const key=qunxingAccountCardKey(ctx);
 const catalog=ctx?.extensionSettings?.[SETTINGS_KEY]?.npcRoleScanCatalog;
 if(!key||!catalog||!Object.prototype.hasOwnProperty.call(catalog,key))return false;
 if(typeof ctx.saveSettingsDebounced!=='function')throw Error('酒馆扩展设置无法保存');
 const previous=catalog[key];delete catalog[key];
 try{ctx.saveSettingsDebounced();}catch(error){catalog[key]=previous;throw error;}
 return true;
}
function visibleSharedNpcScan(ctx=context()){
 return mergeNpcCandidates(readSharedNpcScan(ctx),readRootData(ctx),getCharacterName(selectedCharacter(ctx)))
  .filter(c=>!personaNames(ctx).has(c.name));
}
async function performSharedNpcScan(ctx,extraWorld='',mode='rules'){
 const result=await scanNpcSources(ctx,extraWorld,mode);
 // Preserve the last verified directory if every linked worldbook failed.
 if(result.failures.length&&result.worlds===0&&readSharedNpcScan(ctx).length)
  return {...result,candidates:visibleSharedNpcScan(ctx),cachePreserved:true};
 saveSharedNpcScan(result.candidates,ctx);
 return {...result,candidates:visibleSharedNpcScan(ctx)};
}
function sameNpcScanSession(snapshot) {
    const ctx=context();
    return ctx?.chatMetadata===snapshot.metadata &&
           ctx?.characterId===snapshot.characterId &&
           ctx?.chatId===snapshot.chatId &&
           lifecycleToken===snapshot.lifecycleToken;
}
function makeNpcScanSnapshot(ctx) {
    return {metadata:ctx.chatMetadata,characterId:ctx.characterId,chatId:ctx.chatId,lifecycleToken};
}
function renderNpcCandidates() {
    if(!nodes?.npcCandidates)return;
    const ctx=context();
    nodes.npcCandidates.replaceChildren();
    if(!npcCandidates.length) {
        nodes.npcCandidates.textContent='没有找到可确认的人物；可以改为手动创建，或额外指定一部世界书。';
        return;
    }
    for(const [index,c] of npcCandidates.entries()){
        const row=document.createElement('div');
        row.className='lp-npc-candidate';
        const header=document.createElement('label');
        const input=document.createElement('input');input.type='checkbox';input.dataset.npcCandidate=String(index);
        const title=document.createElement('strong');title.textContent=c.name;
        header.append(input,title);row.append(header);
        const source=c.source==='当前 user 人设'?'{{user}} 的人设':c.source;
        const meta=document.createElement('small');meta.textContent=c.confidence+' · '+resolvePhonePlaceholders(source,ctx);row.append(meta);
        for(const [field,value,placeholder,max] of [['name',c.name,'姓名',60],['relation',c.relation,'人物关系（可修改）',180]]){
            const edit=document.createElement('input');
            edit.type='text';edit.maxLength=max;edit.dataset.npcField=field;edit.dataset.npcIndex=String(index);
            edit.value=value;edit.placeholder=placeholder;row.append(edit);
        }
        const summary=document.createElement('details');
        const st=document.createElement('summary');st.textContent='查看并编辑人物资料';
        const note=document.createElement('textarea');note.dataset.npcField='description';note.dataset.npcIndex=String(index);
        note.maxLength=3500;note.rows=5;note.value=c.description;
        summary.append(st,note);row.append(summary);
        nodes.npcCandidates.append(row);
    }
}
function confirmClearNpcScan(){
 if(!window.confirm('清空当前角色卡共享的人物检索目录？已加入的联系人、群星账号和剧情数据不会删除。'))return;
 try{
  clearSharedNpcScan(context());
  restoreSharedNpcPreview();
  setStatus('已清空当前角色卡的共享检索目录');
 }catch(error){setStatus(recordError('清空人物检索目录',error),'error');}
}
async function scanNpcUI(mode='rules') {
    if(npcScanning||busy)return;
    const ctx=context();
    if(!selectedCharacter(ctx))return setStatus('请先进入一条角色聊天存档','error');
    npcScanning=true;
    const snapshot=makeNpcScanSnapshot(ctx);
    npcScanSession=snapshot;
    nodes.npcScanButton.disabled=true;
    nodes.npcAiScanButton.disabled=true;
    nodes.npcScanState.textContent=mode==='ai'?'正在调用 API 识别人物…':'正在读取角色卡和世界书…';
    try {
        const result=await performSharedNpcScan(ctx,nodes.npcWorldSelect.value,mode);
        if(!sameNpcScanSession(snapshot))return;
        npcCandidates=result.candidates;
        renderNpcCandidates();
        nodes.npcScanState.textContent=(mode==='ai'?'AI 智能检索':'本地规则检索')+'：扫描 '+result.scanned+' 段资料、'+result.worlds+' 本世界书，角色卡共享 '+readSharedNpcScan(ctx).length+' 位人物；当前可添加 '+npcCandidates.length+' 位。'+(result.aiTruncated?' API 输入过长，部分资料未发送。':'')+(result.failures.length?' 未读取：'+result.failures.join('；'):'');
        recordActivity('NPC 扫描','候选 '+npcCandidates.length+'，未自动添加任何好友','success');
    }catch(e){
        if(sameNpcScanSession(snapshot)){
            nodes.npcScanState.textContent='扫描失败：'+String(e.message||e);
            recordError('扫描 NPC',e);
        }
    }finally{npcScanning=false;if(nodes?.npcScanButton)nodes.npcScanButton.disabled=false;if(nodes?.npcAiScanButton)nodes.npcAiScanButton.disabled=false;}
}
function restoreSharedNpcPreview(){
 const ctx=context();if(!selectedCharacter(ctx))return;
 npcCandidates=visibleSharedNpcScan(ctx);
 npcScanSession=makeNpcScanSnapshot(ctx);
 renderNpcCandidates();
 if(nodes?.npcScanState)nodes.npcScanState.textContent=readSharedNpcScan(ctx).length
  ?'已加载当前角色卡共享的 '+readSharedNpcScan(ctx).length+' 位人物；当前可添加 '+npcCandidates.length+' 位。'
  :'尚未保存新版具名人物目录。旧版误识别结果已停用；重新检索一次即可建立共享目录。';
}
async function saveSelectedNpcCandidates() {
    if(busy||npcScanning||!npcScanSession||!sameNpcScanSession(npcScanSession))return setStatus('请重新扫描当前存档','error');
    const selected=[...nodes.npcCandidates.querySelectorAll('input[data-npc-candidate]:checked')];
    if(!selected.length)return setStatus('请先勾选要加入的人物','error');
    const ctx=context();const root=structuredClone(readRootData(ctx));
    const existing=new Set([getCharacterName(selectedCharacter(ctx)),...root.contacts.map(c=>c.name)].map(v=>v.toLocaleLowerCase()));
    const additions=[];
    for(const checkbox of selected){
        const row=checkbox.closest('.lp-npc-candidate');
        const get=key=>row?.querySelector('[data-npc-field="'+key+'"]')?.value?.trim()||'';
        const name=cleanNpcName(get('name'));
        const relation=get('relation').slice(0,180);
        const description=get('description').slice(0,3500);
        if(!name||!description)return setStatus('候选人物必须有合法姓名与人物设定','error');
        if(personaNames(ctx).has(name))return setStatus('不能添加当前人设本人','error');
        if(existing.has(name.toLocaleLowerCase()))continue;
        existing.add(name.toLocaleLowerCase());
        if(root.contacts.length+additions.length>=60)break;
        const index=Number(checkbox.dataset.npcCandidate);
        const candidate=npcCandidates[index];if(!candidate)continue;
        const id='npc:'+Date.now().toString(36)+Math.random().toString(36).slice(2,9);
        additions.push({id,kind:'npc',name,remark:'',relationship:relation,description,source:candidate.source,createdAt:new Date().toISOString()});
    }
    if(!additions.length)return setStatus('这些人物已存在，或联系人数量已达上限','error');
    if(!window.confirm('将选中的 '+additions.length+' 位 NPC 导入当前存档，并由他们向你发送好友申请？申请需要你逐一同意或拒绝。'))return;
    for(const person of additions){
        root.contacts.push(person);
        root.conversations[person.id]={messages:[],friendship:{state:'incoming'},friendEvents:[{from:'stranger',to:'incoming',at:new Date().toISOString(),notice:'NPC 向你发送了好友申请'}],chatDeleted:false};
    }
    try {
        await writeData(ctx,{...root,__contactId:PRIMARY_CONTACT_ID});
        npcCandidates=[];npcScanSession=null;
        renderNpcCandidates();
        render();setScreen('addNpc');
        setStatus('已导入 '+additions.length+' 位 NPC，好友申请已送达「新的朋友」');
    } catch(e){setStatus(recordError('保存扫描人物',e),'error');}
}
function populateNpcWorldSelect() {
    if(!nodes?.npcWorldSelect)return;
    const ctx=context();
    const names=ctx?.getWorldInfoNames?.()||[];
    const selected=nodes.npcWorldSelect.value;
    nodes.npcWorldSelect.replaceChildren();
    const empty=document.createElement('option');empty.value='';empty.textContent='当前角色与当前人设关联资料';nodes.npcWorldSelect.append(empty);
    for(const name of names){
        const op=document.createElement('option');
        op.value=String(name);op.textContent=String(name);
        nodes.npcWorldSelect.append(op);
    }
    if(names.includes(selected))nodes.npcWorldSelect.value=selected;
}

async function addSharedNpcProfile(key) {
    const ctx=context();
    const profile=readPhoneAccounts(ctx).people?.[key];
    if(busy||!profile?.name)return;
    const data=structuredClone(readRootData(ctx));
    if(data.contacts.length>=60)return setStatus('当前存档最多添加 60 位 NPC','error');
    if(data.contacts.some(person=>npcAccountKey(person)===npcAccountKey(profile)))return;
    const id='npc:'+Date.now().toString(36)+Math.random().toString(36).slice(2,9);
    const {name,description,personality}=profile;
    data.contacts.push({id,kind:'npc',name,description,personality,source:'shared',createdAt:new Date().toISOString()});
    data.conversations[id]={messages:[],friendship:{state:'stranger'}};
    try {await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});switchContact(id,'profile');}
    catch(error){setStatus(recordError('添加共享联系人',error),'error');}
}

async function addNpcContact() {
    if (busy) return;
    const ctx=context();
    if (!selectedCharacter(ctx)) return setStatus('请先打开单人角色聊天存档','error');
    const name=nodes.npcName.value.trim().slice(0,60);
    const relationship=nodes.npcRelation.value.trim().slice(0,180);
    const description=nodes.npcDescription.value.trim().slice(0,3500);
    if (!name) return setStatus('请填写 NPC 名称','error');
    if (personaNames(ctx).has(name)) return setStatus('不能添加当前人设本人','error');
    if (!description) return setStatus('请填写 NPC 设定，避免模型凭空编造人物','error');
    const root=structuredClone(readRootData(ctx));
    if (root.contacts.some(person=>npcAccountKey(person)===npcAccountKey({name})))return setStatus('当前存档已有同名联系人','error');
    if (root.contacts.length>=60) return setStatus('当前存档最多添加 60 位 NPC','error');
    const id='npc:'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
    root.contacts.push({id,kind:'npc',name,remark:'',relationship,description,source:'manual',createdAt:new Date().toISOString()});
    root.conversations[id]={messages:[],friendship:{state:knownOldFriend(relationship+'\n'+description)?'friends':'stranger'},friendEvents:[],chatDeleted:false};
    try {
        await writeData(ctx,{...root,__contactId:PRIMARY_CONTACT_ID});
        nodes.npcName.value='';nodes.npcRelation.value='';nodes.npcDescription.value='';
        switchContact(id,'profile');
    } catch(e) {setStatus(recordError('保存 NPC 联系人',e),'error');}
}
async function saveContactRemark() {
    if(busy)return;
    try {
        editPhoneAccount(context(),activeContactId,{remark:nodes.contactRemark.value.trim().slice(0,60)});
        render();
    }catch(error){setStatus(recordError('保存备注',error),'error');}
}
async function removeNpcContact() {
    if(busy||activeContactId===PRIMARY_CONTACT_ID) return;
    if(!window.confirm('删除此 NPC 联系人及其私聊记录？此操作无法撤销，建议先导出聊天记录。')) return;
    const ctx=context();
    const data=structuredClone(readRootData(ctx));
    const id=activeContactId;
    data.contacts=data.contacts.filter(c=>c.id!==id);
    delete data.conversations[id];
    try {
        await writeData(ctx,{...data,__contactId:PRIMARY_CONTACT_ID});
        activeContactId=PRIMARY_CONTACT_ID;
        render();
        setScreen('contacts');
    } catch(e){setStatus(recordError('删除 NPC 联系人',e),'error');}
}

async function updateAvatar(side, file) {
    if (!file) return;
    const ctx=context();
    if (!selectedCharacter(ctx)||busy) {finishFilePicker();return;}
    const session=captureSession(ctx);
    try {
        const image=await encodeAvatarPhoto(file);
        finishFilePicker();
        if (!sameSession(session)) return;
        editPhoneAccount(ctx,side==='user'?'user':session.contactId,{avatar:image});
        if (sameSession(session)) {render();setStatus(side==='character'?'角色头像已更换':'我的头像已更换');}
    }catch(e) {finishFilePicker();if(sameSession(session))setStatus(recordError('保存头像',e),'error');}
}
async function resetAvatar(side) {
    const ctx=context();
    if (!selectedCharacter(ctx)||busy) return;
    try {editPhoneAccount(ctx,side==='user'?'user':activeContactId,{avatar:''});render();}
    catch(e) {setStatus(recordError('重置头像',e),'error');}
}
function exportChatPayload(ctx,data) {
    return {format:'gujiguji-chat',version:1,character:getCharacterName(selectedCharacter(ctx)),exportedAt:new Date().toISOString(),
        messages:data.messages.map(({id,from,text,storyTime,createdAt,image,images,sharePost,sticker,stickerName,stickerImages,
            replyTo,replyQuote,voice,callSpeech,callState,connectedAt,endedAt,recalledAt,photoCaption,virtualPhoto,attachment,audio,transcript,voiceDuration})=>({
            id,from,text,storyTime,createdAt,image,images,sharePost,sticker,stickerName,stickerImages,
            replyTo,replyQuote,voice,callSpeech,callState,connectedAt,endedAt,recalledAt,photoCaption,virtualPhoto,attachment,audio,transcript,voiceDuration,
        }))};
}
function parseChatImport(raw) {
    const obj=JSON.parse(raw);
    if(!obj||obj.format!=='gujiguji-chat'||obj.version!==1||!Array.isArray(obj.messages)||obj.messages.length>10000)
        throw new Error('不是受支持的咕机聊天记录');
    const imported=obj.messages.map((m,i)=>{
        if(!m||!['user','character','system'].includes(m.from)||typeof m.text!=='string'||m.text.length>50000)
            throw new Error('第'+(i+1)+'条消息格式不合法');
        const stamp=value=>typeof value==='string'?value.slice(0,40):'';
        const row={id:typeof m.id==='string'&&m.id.length<100?m.id:'import-'+i+'-'+Date.now(),from:m.from,
            text:m.text,storyTime:stamp(m.storyTime).slice(0,30),createdAt:stamp(m.createdAt)||new Date().toISOString()};
        if(stamp(m.recalledAt))return {...row,text:'',recalledAt:stamp(m.recalledAt)};
        const dataImage=/^data:image\/(?:jpeg|png|webp|gif);base64,/;
        const image=typeof m.image==='string'&&dataImage.test(m.image)&&m.image.length<950000?m.image:'';
        const images=Array.isArray(m.images)?m.images.filter(src=>typeof src==='string'&&dataImage.test(src)&&src.length<1600000).slice(0,9):[];
        const stickerImages=Array.isArray(m.stickerImages)?m.stickerImages.filter(validStickerImage).slice(0,5):[];
        const sharePost=m.sharePost&&typeof m.sharePost==='object'?makeShareSnapshot(m.sharePost):null;
        const attachment=normalizedChatAttachment(m.attachment);
        const audio=m.voice&&validVoiceAudio(m.audio)?m.audio:'';
        return {...row,...(m.virtualPhoto===true?{virtualPhoto:true}:{}),...(attachment?{attachment}:{}),
            ...(audio?{audio}:{}),...(typeof m.transcript==='string'?{transcript:m.transcript.slice(0,5000)}:{}),
            ...(Number.isFinite(m.voiceDuration)&&m.voiceDuration>0?{voiceDuration:m.voiceDuration}:{}),...(image?{image}:{}),...(images.length?{images}:{}),...(sharePost?.text?{sharePost}:{}),
            ...((image||images.length)&&m.photoCaption===true?{photoCaption:true}:{}),
            ...((image||stickerImages.length)&&m.sticker===true?{sticker:true}:{}),
            ...((m.sticker===true||stickerImages.length)?{stickerName:String(m.stickerName||'').slice(0,180)}:{}),
            ...(stickerImages.length?{stickerImages}:{}),...(m.voice===true?{voice:true}:{}),...(m.callSpeech===true?{callSpeech:true}:{}),
            ...(PHONE_CALL_STATES.has(m.callState)?{callState:m.callState,connectedAt:stamp(m.connectedAt),endedAt:stamp(m.endedAt)}:{}),
            ...(typeof m.replyQuote==='string'?{replyQuote:m.replyQuote.slice(0,180)}:{}),
            ...(typeof m.replyTo==='string'?{replyTo:m.replyTo.slice(0,100)}:{})};
    });
    const recalledIds=new Set(imported.filter(message=>message.recalledAt).map(message=>message.id));
    for(const message of imported)if(recalledIds.has(message.replyTo))delete message.replyQuote;
    return imported;
}
function getChatExport() {
    const ctx=context();
    return JSON.stringify(exportChatPayload(ctx,readData(ctx)),null,2);
}
async function copyChatExport() {
    try {
        await navigator.clipboard.writeText(getChatExport());
        setStatus('已复制聊天记录 JSON');
    } catch(e){setStatus(recordError('复制聊天记录',e),'error');}
}
function downloadChatExport() {
    try {
        const payload=getChatExport();
        const blob=new Blob([payload],{type:'application/json;charset=utf-8'});
        const url=URL.createObjectURL(blob);
        const anchor=document.createElement('a');
        anchor.href=url;anchor.download='gujiguji-chat-'+new Date().toISOString().slice(0,10)+'.json';
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
        setStatus('已请求下载聊天记录');
    } catch(e) {setStatus(recordError('导出聊天记录',e),'error');}
}
async function importChatFile(file) {
    if (!file) return;
    if (busy) return setStatus('生成期间无法导入','error');
    if (file.size>5*1024*1024) return setStatus('聊天记录文件不能超过5MB','error');
    try {
        const messages=parseChatImport(await file.text());
        if (!window.confirm('导入 '+messages.length+' 条记录并替换当前手机聊天消息？其他配置不会被覆盖。')) return;
        const ctx=context();
        const session=captureSession(ctx);
        const data=structuredClone(readData(ctx));
        data.messages=messages;
        data.chatDeleted=false;
        await writeData(ctx,data);
        if (sameSession(session)) {setStatus('已导入 '+messages.length+' 条记录');render();setScreen('chat');}
    } catch(e) {setStatus(recordError('导入聊天记录',e),'error');}
}
async function clearOrDeleteChat(deleteConversation=false) {
    if (busy) return;
    const ctx=context();
    if (!selectedCharacter(ctx)) return;
    const message=deleteConversation?'删除当前会话？消息会被清空，联系人关系和设置保留。':'清空当前聊天的全部消息？此操作不可撤销，建议先导出备份。';
    if (!window.confirm(message)) return;
    const data=structuredClone(readData(ctx));
    data.messages=[];
    data.chatDeleted=deleteConversation;
    try {
        await writeData(ctx,data);
        render();
        setScreen(deleteConversation?'chatList':'chat');
    } catch(e) {setStatus(recordError('删除聊天记录',e),'error');}
}


let chatLibraryOrigin=null;
let chatLibraryBusy=false;

function favoriteSnapshot(message) {
    const {text,virtualPhoto,attachment,voice,audio,transcript,voiceDuration,image,images,
        photoCaption,sticker,stickerName,stickerImages,sharePost}=message;
    return structuredClone({text,virtualPhoto,attachment,voice,audio,transcript,voiceDuration,image,images,
        photoCaption,sticker,stickerName,stickerImages,sharePost});
}

function favoriteMessages(data) {
    return Array.isArray(data.chatFavorites)?data.chatFavorites:[];
}

async function saveChatFavorite(kind,id,message) {
    if(!message||message.recalledAt||message.paymentId||message.paymentReceiptId||message.callState)
        return notifyInteraction('此消息无法收藏','error');
    const ctx=context(),data=structuredClone(readRootData(ctx));
    const key=JSON.stringify([kind,id,message.id]);
    const list=favoriteMessages(data);
    if(list.some(entry=>entry.id===key))return notifyInteraction('已在收藏中','info');
    if(list.length>=100)return notifyInteraction('收藏已满，请先移除旧收藏','error');
    const source=kind==='group'?data.groupChats?.find?.(group=>group.id===id)?.name:contactDisplayName(ctx,id);
    data.chatFavorites=[...list,{id:key,source,message:favoriteSnapshot(message)}];
    try {await writeData(ctx,data);if(context()?.chatMetadata===ctx.chatMetadata)notifyInteraction('已收藏','success');}
    catch(error){if(context()?.chatMetadata===ctx.chatMetadata)notifyInteraction(recordError('收藏消息',error),'error');}
}

function openChatLibrary(mode,groupId='') {
    const ctx=context();
    if(!selectedCharacter(ctx))return;
    chatLibraryOrigin={mode,groupId,contactId:activeContactId,groupReturn:groupsReturnScreen,
        metadata:ctx.chatMetadata,accountScope:phoneAccountScope(ctx)};
    nodes.libraryFileName.value='';
    nodes.libraryFileDescription.value='';
    setScreen('chatLibrary');
}

function renderChatLibrary() {
    const origin=chatLibraryOrigin,ctx=context();
    if(!nodes?.libraryEntries||!origin)return;
    const files=origin.mode==='files',story=readRootData(ctx);
    nodes.title.textContent=files?'文件':'收藏';
    nodes.libraryFiles.hidden=!files;
    nodes.libraryEntries.replaceChildren();
    if(files)return;
    const make=(tag,label)=>{const node=document.createElement(tag);if(label)node.textContent=label;return node;};
    const targets=[
        ...[PRIMARY_CONTACT_ID,...story.contacts.map(person=>person.id)]
            .filter(id=>friendshipState(readData(ctx,id))==='friends')
            .map(id=>['contact:'+id,contactDisplayName(ctx,id)]),
        ...(Array.isArray(story.groupChats)?story.groupChats:[]).map(group=>['group:'+group.id,group.remark||group.name||'群聊'])
    ];
    for(const entry of favoriteMessages(story).slice().reverse()){
        const row=make('article');row.className='lp-favorite-entry';
        row.append(make('small',entry.source||'聊天消息'));
        const message=entry.message,media=renderChatMedia(message);
        if(media)row.append(media);
        else {
            if(visiblePhoneMessageText(message))row.append(make('p',messageQuoteText(message,true)));
            for(const src of [message.image,...(message.images||[]),...(message.stickerImages||[])].filter(value=>ALBUM_IMAGE_RE.test(value||''))){
                const image=make('img');image.src=src;image.alt='收藏的聊天图片';image.loading='lazy';row.append(image);
            }
        }
        const actions=make('div');actions.className='lp-favorite-actions';
        const select=make('select');select.setAttribute('aria-label','选择转发目标');
        for(const [id,label] of [['','选择会话'],...targets]){
            const option=make('option',label);option.value=id;select.append(option);
        }
        const forward=make('button','转发');forward.type='button';forward.disabled=!targets.length;
        forward.addEventListener('click',()=>void forwardChatFavorite(entry.id,select.value));
        const remove=make('button','取消收藏');remove.type='button';
        remove.addEventListener('click',()=>void removeChatFavorite(entry.id));
        actions.append(select,forward,remove);row.append(actions);nodes.libraryEntries.append(row);
    }
    if(!nodes.libraryEntries.children.length)nodes.libraryEntries.append(make('p','暂无收藏。长按聊天消息即可收藏。'));
}

function activeChatLibrary() {
    const ctx=context(),origin=chatLibraryOrigin;
    return activeScreen==='chatLibrary'&&root?.classList.contains('lp-open')&&origin
        &&ctx?.chatMetadata===origin.metadata&&phoneAccountScope(ctx)===origin.accountScope ?origin:null;
}

function closeChatLibrary() {
    const origin=activeChatLibrary();
    if(!origin){setScreen('chatList');return;}
    setScreen(origin.groupId?'groups':'chat',{preserveGroup:true,groupReturn:origin.groupReturn});
}

async function removeChatFavorite(id) {
    if(!activeChatLibrary()||chatLibraryBusy||busy)return;
    const ctx=context(),data=structuredClone(readRootData(ctx));
    data.chatFavorites=favoriteMessages(data).filter(entry=>entry.id!==id);
    chatLibraryBusy=true;
    try {await writeData(ctx,data);if(activeChatLibrary())renderChatLibrary();}
    catch(error){if(activeChatLibrary())notifyInteraction(recordError('取消收藏',error),'error');}
    finally{chatLibraryBusy=false;}
}

async function forwardChatFavorite(id,target) {
    const origin=activeChatLibrary();
    if(!origin||chatLibraryBusy||busy)return;
    if(!target)return notifyInteraction('请选择转发会话','error');
    const ctx=context(),story=readRootData(ctx),entry=favoriteMessages(story).find(entry=>entry.id===id);
    if(!entry)return;
    const [kind,destination]=[target.slice(0,target.indexOf(':')),target.slice(target.indexOf(':')+1)];
    chatLibraryBusy=true;
    try {
        const {text,...fields}=favoriteSnapshot(entry.message);
        if(kind==='group'){
            const controller=await loadGroupsController();
            if(!controller||activeChatLibrary()!==origin)return;
            await controller.sendGroupMessage(destination,text,fields,{preserveDraft:true});
        }else{
            if(!validContactId(story,destination)||friendshipState(readData(ctx,destination))!=='friends')
                throw Error('该联系人当前无法接收消息');
            const data=structuredClone(readData(ctx,destination));
            appendPhoneMessage(data,'user',text,fields);
            data.chatDeleted=false;
            await writeData(ctx,data);
        }
        if(activeChatLibrary())notifyInteraction('已转发收藏','success');
    }catch(error){if(activeChatLibrary())notifyInteraction(recordError('转发收藏',error),'error');}
    finally{chatLibraryBusy=false;}
}

async function sendChatLibraryFile(file=null,asAudio=false) {
    const origin=activeChatLibrary(),ctx=context();
    if(!origin||chatLibraryBusy||busy)return;
    chatLibraryBusy=true;
    try {
        let content;
        if(asAudio)content=await encodeVoiceFile(file);
        else{
            const attachment=file?await encodeChatFile(file):normalizedChatAttachment({
                name:nodes.libraryFileName.value,description:nodes.libraryFileDescription.value
            });
            if(!attachment)throw Error('请填写文件名称');
            content={text:'[文件] '+attachment.name,attachment};
        }
        if(activeChatLibrary()!==origin)return;
        const {text,...fields}=content;
        if(origin.groupId){
            const controller=await loadGroupsController();
            if(!controller||activeChatLibrary()!==origin)return;
            await controller.sendGroupMessage(origin.groupId,text,fields,{preserveDraft:true});
        }else{
            if(!validContactId(readRootData(ctx),origin.contactId)||friendshipState(readData(ctx,origin.contactId))!=='friends')
                throw Error('该联系人当前无法接收文件');
            const data=structuredClone(readData(ctx,origin.contactId));
            appendPhoneMessage(data,'user',text,fields);
            data.chatDeleted=false;
            await writeData(ctx,data);
        }
        if(activeChatLibrary()===origin){closeChatLibrary();notifyInteraction(asAudio?'语音已发送':'文件已发送','success');}
    }catch(error){if(activeChatLibrary()===origin)notifyInteraction(recordError('发送文件',error),'error');}
    finally{chatLibraryBusy=false;}
}

let messageHoldTimer=null;
function openMessageActions(id,anchor=null){
 if(busy||!nodes?.messageActions)return;
 const item=readData(context()).messages.find(message=>message.id===id);
 if(!item||item.recalledAt)return;
 nodes.messageActions.querySelector('[data-message-action=recall]').hidden=!canRecallMessage(item,'user');
 selectedMessageId=id;
 nodes.messageActions.hidden=false;
 const target=anchor||[...nodes.messages.querySelectorAll('[data-message-id]')]
  .find(row=>row.dataset.messageId===String(id))?.querySelector('.lp-bubble');
 if(!target)return closeMessageActions();
 const r=target.getBoundingClientRect(),menu=nodes.messageActions;
 const availableWidth=window.visualViewport?.width||window.innerWidth||document.documentElement.clientWidth;
 const availableHeight=window.visualViewport?.height||window.innerHeight;
 const width=menu.offsetWidth||265,height=menu.offsetHeight||120;
 const left=Math.max(8,Math.min(availableWidth-width-8,r.left+r.width/2-width/2));
 const top=r.top>=height+14?r.top-height-9:Math.min(availableHeight-height-12,r.bottom+9);
 menu.style.left=left+'px';menu.style.top=Math.max(5,top)+'px';
}
function closeMessageActions(){
 selectedMessageId=null;
 if(nodes?.messageActions)nodes.messageActions.hidden=true;
}
function attachMessageHold(bubble,id,activate=()=>openMessageActions(id,bubble)){
 let px=0,py=0;
 const stop=()=>{if(messageHoldTimer)clearTimeout(messageHoldTimer);messageHoldTimer=null;};
 bubble.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch'&&e.pointerType!=='pen')return;
  stop();px=e.clientX;py=e.clientY;
  messageHoldTimer=setTimeout(()=>{messageHoldTimer=null;if(bubble.isConnected!==false)activate();},470);
 },{passive:true});
 bubble.addEventListener('pointermove',e=>{
  if(Math.abs(e.clientX-px)>9||Math.abs(e.clientY-py)>9)stop();
 },{passive:true});
 for(const type of ['pointerup','pointercancel','pointerleave'])bubble.addEventListener(type,stop,{passive:true});
 bubble.addEventListener('contextmenu',event=>{event.preventDefault();stop();activate();});
}

function clearQuote() {
    quotedMessageId=null;
    if(nodes?.quotedPreview)nodes.quotedPreview.hidden=true;
    if(nodes?.quotedText)nodes.quotedText.textContent='';
}
async function handleMessageOperation(action) {
    const ctx=context();
    const current=readData(ctx);
    const msg=current.messages.find(x=>x.id===selectedMessageId);
    if(!msg||msg.recalledAt||busy)return closeMessageActions();
    if(action==='favorite'){
        closeMessageActions();
        return saveChatFavorite('contact',activeContactId,msg);
    } else if(action==='saveSticker'){
        const image=msg.image||msg.stickerImages?.[0];
        if(!image)return setStatus('这条消息没有图片','error');
        const label=window.prompt('表情包名称／关键词',msg.stickerName||'');
        if(label===null)return;
        try{saveSticker(image,label);renderStickerLibrary();setStatus('已收藏表情包');}catch(e){setStatus(e.message,'error');}
    } else if(action==='quote'){
        quotedMessageId=msg.id;
        nodes.quotedText.textContent='引用：'+resolvePhonePlaceholders(messageQuoteText(msg,true).slice(0,100),ctx,contactCharacter(ctx));
        nodes.quotedPreview.hidden=false;
        nodes.input.focus();
    } else if(action==='edit'){
        if(msg.paymentId)return setStatus('转账与红包内容不能直接编辑','error');
        if(msg.from!=='user')return setStatus('只能编辑自己发送的消息','error');
        if(msg.attachment||msg.audio)return setStatus('附件内容不能直接编辑','error');
        const replacement=window.prompt('编辑这条消息',msg.text);
        if(replacement===null)return;
        const data=structuredClone(current);
        const target=data.messages.find(x=>x.id===msg.id);
        if(target){target.text=replacement.slice(0,5000);target.editedAt=new Date().toISOString();}
        try{await writeData(ctx,data);render();}catch(e){setStatus(recordError('编辑消息',e),'error');}
    } else if(action==='forward'){
        const root=readRootData(ctx);
        const targets=[PRIMARY_CONTACT_ID,...root.contacts.map(x=>x.id)].filter(id=>id!==activeContactId&&friendshipState(readData(ctx,id))==='friends');
        if(!targets.length)return setStatus('暂无其他已添加的好友可以转发','error');
        const description=targets.map((id,i)=>(i+1)+'. '+contactDisplayName(ctx,id)).join('\n');
        const choice=window.prompt('转发到哪位好友？输入序号：\n'+description);
        if(choice===null)return;
        const chosen=targets[Number(choice)-1];
        if(!chosen)return setStatus('选择的联系人无效','error');
        const data=structuredClone(readData(ctx,chosen));
        const {text,...fields}=favoriteSnapshot(msg);
        appendPhoneMessage(data,'user',text,{...fields,forwardFrom:contactDisplayName(ctx)});
        try{await writeData(ctx,data);setStatus('已转发到 '+contactDisplayName(ctx,chosen));}
        catch(e){setStatus(recordError('转发消息',e),'error');}
    } else if(action==='recall'){
        closeMessageActions();
        const data=structuredClone(current),session=captureSession(ctx);
        if(!recallPhoneMessage(data.messages,msg.id,'user'))return;
        const job=startBusy('recall');
        try{
            await writeData(ctx,data);
            if(sameSession(session)&&quotedMessageId===msg.id)clearQuote();
        }catch(error){if(sameSession(session))setStatus(recordError('撤回消息',error),'error');}
        finally{finishBusy(job);if(mounted&&sameSession(session))render();}
        return;
    } else if(action==='delete'){
        closeMessageActions();await deleteIndividualMessage(msg.id);return;
    } else if(action==='copy'){
        try{await navigator.clipboard.writeText(msg.text);setStatus('已复制消息');}
        catch(e){setStatus(recordError('复制消息',e),'error');}
    }
    closeMessageActions();
}
async function encodeChatPhoto(file,limit=1400000) {
    if(!['image/jpeg','image/png','image/webp'].includes(file?.type))
        throw new Error('目前支持 PNG、JPG、WebP 图片');
    if(file.size>12*1024*1024)throw new Error('图片超过 12MB，请换一张较小的图片');
    const original=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onerror=()=>reject(new Error('图片读取失败'));
        reader.onload=()=>resolve(reader.result);
        reader.readAsDataURL(file);
    });
    if(typeof original!=='string'||!/^data:image\/(?:jpeg|png|webp);base64,/.test(original))
        throw new Error('图片数据不符合格式要求');
    if(original.length<=limit)return original;
    if(typeof Image!=='function')throw new Error('此浏览器无法压缩大图，请换一张较小的图片');
    const picture=await new Promise((resolve,reject)=>{
        const img=new Image();
        img.onload=()=>resolve(img);
        img.onerror=()=>reject(new Error('图片解码失败'));
        img.src=original;
    });
    if(!picture.width||!picture.height)throw new Error('图片尺寸无效');
    const canvas=document.createElement('canvas'),paint=canvas.getContext('2d');
    if(!paint)throw new Error('浏览器不支持图片压缩');
    for(const edge of [1600,1400,1200,1024,896,720,640]){
        const ratio=Math.min(1,edge/Math.max(picture.width,picture.height));
        canvas.width=Math.max(1,Math.round(picture.width*ratio));
        canvas.height=Math.max(1,Math.round(picture.height*ratio));
        paint.drawImage(picture,0,0,canvas.width,canvas.height);
        for(const quality of [0.86,0.76,0.66,0.54,0.42]){
            const result=canvas.toDataURL('image/jpeg',quality);
            if(result.length<=limit)return result;
        }
    }
    throw new Error('照片压缩后仍太大，请换一张图片');
}

function discardChatPhotoDraft(){
 for(const entry of chatPhotoDrafts)try{URL.revokeObjectURL(entry.url);}catch{}
 chatPhotoDrafts=[];
 if(nodes?.chatPhotoPreview){nodes.chatPhotoPreview.hidden=true;nodes.chatPhotoPreview.replaceChildren();}
}
function renderChatPhotoDraft(){
 if(!nodes?.chatPhotoPreview)return;
 const wrap=nodes.chatPhotoPreview;wrap.replaceChildren();wrap.hidden=!chatPhotoDrafts.length;
 if(!chatPhotoDrafts.length)return;
 const grid=document.createElement('div');grid.className='lp-photo-draft-grid';
 chatPhotoDrafts.forEach((entry,index)=>{
  const cell=document.createElement('div');cell.className='lp-photo-draft-item';
  const img=document.createElement('img');img.src=entry.url;img.alt='待发送的第'+(index+1)+'张图片';
  const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.dataset.photoRemove=String(index);remove.setAttribute('aria-label','移除这张图片');
  cell.append(img,remove);grid.append(cell);
 });
 const caption=document.createElement('textarea');caption.dataset.photoCaption='true';caption.rows=2;caption.maxLength=500;caption.placeholder='给这组照片配一句话（选填）';
 caption.value=wrap.dataset.photoCaption||'';
 caption.addEventListener('input',()=>{wrap.dataset.photoCaption=caption.value;});
 const buttons=document.createElement('div');buttons.className='lp-photo-draft-actions';
 const confirm=document.createElement('button');confirm.type='button';confirm.dataset.photoSend='true';confirm.textContent='发送 '+chatPhotoDrafts.length+' 张图片';
 const cancel=document.createElement('button');cancel.type='button';cancel.dataset.photoCancel='true';cancel.textContent='取消';
 buttons.append(cancel,confirm);wrap.append(grid,caption,buttons);
}
function prepareChatPhotoDraft(files){
 if(!files.length)return;
 if(files.length>9)return setStatus('一次最多选择9张图片','error');
 const valid=files.every(file=>['image/png','image/jpeg','image/webp'].includes(file.type)&&file.size<=12*1024*1024);
 if(!valid)return setStatus('仅支持12MB以内的 PNG、JPG、WebP 图片','error');
 discardChatPhotoDraft();
 chatPhotoDrafts=files.map(file=>({file,url:URL.createObjectURL(file)}));
 nodes.chatPhotoPreview.dataset.photoCaption='';
 renderChatPhotoDraft();
}
async function confirmChatPhotoDraft(){
 if(!chatPhotoDrafts.length||busy)return;
 const files=chatPhotoDrafts.map(x=>x.file),caption=nodes.chatPhotoPreview.dataset.photoCaption||'';
 await sendImageFiles(files,caption);
}
async function sendImageFiles(files,caption='') {
    if(!files?.length||busy)return;
    if(files.length>9)return setStatus('一次最多选择9张图片','error');
    const session=captureSession(context());
    try{
        const encoded=[];
        for(const file of files){
            encoded.push(await encodeChatPhoto(file,Math.min(1400000,Math.max(320000,Math.floor(3000000/files.length)))));
            if(!sameSession(session))return;
        }
        if(sameSession(session)){
            const text=caption.trim().slice(0,500);
            await sendUserMessage(text||'[图片]', '', null, {images:encoded,...(text?{photoCaption:true}:{})});
            discardChatPhotoDraft();
        }
    }catch(error){if(sameSession(session))setStatus(recordError('发送照片',error),'error');}
}

function walletTransferLabel(transfer) {
    return transfer.kind==='redpacket'?'红包':'转账';
}
function walletStatusLabel(status) {
    return ({pending:'待领取',accepted:'已收款',declined:'已拒收',cancelled:'已撤回',expired:'已过期',
        invalidated:'已失效',conflict:'待核对'})[status]||'';
}

function walletRenderCard(transfer,receipt=false) {
 const pending=transfer.status==='pending',accepted=transfer.status==='accepted';
 const redpacket=transfer.kind==='redpacket';
 const kindLabel=walletTransferLabel(transfer);
 const statusLabel=redpacket&&accepted?'已领取':walletStatusLabel(transfer.status);
 const card=document.createElement('div');
 card.className='lp-payment-card '+(redpacket?'lp-payment-redpacket':'lp-payment-transfer')+
   (pending?' lp-payment-pending':accepted?' lp-payment-finished':' lp-payment-expired');
 if(receipt)card.classList.add('lp-payment-receipt');
 const head=document.createElement('div');head.className='lp-payment-main';
 const glyph=document.createElement('span');glyph.className='lp-payment-glyph';glyph.setAttribute('aria-hidden','true');
 if(redpacket){
  glyph.innerHTML='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="m4 7 8 6 8-6"/></svg>';
 }else glyph.textContent=pending?'⇄':accepted?'✓':'—';
 const content=document.createElement('div');content.className='lp-payment-copy';
 const top=document.createElement('strong');
 top.textContent=redpacket&&!receipt?(transfer.note||'恭喜发财'):'¥'+walletMoney(transfer.amountCents);
 const detail=document.createElement('small');
 detail.textContent=(redpacket||receipt?kindLabel:transfer.note||kindLabel)+' · '+statusLabel;
 content.append(top,detail);head.append(glyph,content);card.append(head);
 const foot=document.createElement('div');foot.className='lp-payment-foot';
 const label=document.createElement('span');label.textContent=kindLabel;
 if(receipt)label.textContent=redpacket?'领取回执':'收款回执';
 foot.append(label);
 if(!receipt&&pending&&transfer.from==='contact'){
  card.classList.add('lp-payment-actionable');
  card.dataset.paymentOpen=transfer.id;
  card.setAttribute('role','button');
  card.setAttribute('tabindex','0');
  card.setAttribute('aria-label',redpacket?'打开红包':'查看待收转账');
  const hint=document.createElement('span');hint.textContent=redpacket?'点击拆红包':'点击收款';
  foot.append(hint);
 }else{
  const status=document.createElement('span');
  status.textContent=transfer.origin==='mainline'&&transfer.status==='invalidated'?'原正文记录已不匹配':statusLabel;
  foot.append(status);
 }
 card.append(foot);
 if(!receipt&&redpacket&&accepted&&transfer.id===lastOpenedRedpacketId)card.classList.add('lp-payment-opened');
 return card;
}
function walletLedgerDisplay(ctx,entry,wallet){
 const transfer=wallet.transfers.find(tx=>tx.id===entry.relatedId)||null;
 const name=entry.counterpartyName||transfer?.counterpartyName||
  walletCounterparty(readRootData(ctx),entry.contactId||transfer?.contactId);
 const kind=transfer?.kind||entry.kind;
 const refund=entry.kind==='refund'||entry.kind==='reversal';
 const received=entry.amountCents>0&&!refund&&entry.kind!=='adjustment';
 let label=entry.label||'交易';
 if(kind==='redpacket'||kind==='transfer'){
  const kindName=kind==='redpacket'?'红包':'转账';
  if(refund)label=kindName+'退款'+(name?' · '+name:'');
  else if(name)label=received?'收到'+name+'的'+kindName:(kind==='redpacket'?'发给'+name+'的红包':'转账给'+name);
  else label=received?'收到'+kindName:'发出'+kindName;
 }
 const note=entry.note||transfer?.note||'';
 return {label,note};
}

function renderWallet(ctx=context()) {
    if(!nodes?.walletBalance)return;
    const rootData=readRootData(ctx),wallet=walletState(rootData);
    nodes.walletBalance.textContent=walletMoney(wallet.balanceCents);
    nodes.walletBills.replaceChildren();
    nodes.walletPending.replaceChildren();
    const ledger=wallet.ledger.slice(-70).reverse();
    if(!ledger.length){
        const empty=document.createElement('p');empty.className='lp-wallet-empty';
        empty.textContent='暂无账单';nodes.walletBills.append(empty);
    }
    for(const entry of ledger){
        const row=document.createElement('div');row.className='lp-wallet-bill';
        const textBox=document.createElement('div');
        const detail=walletLedgerDisplay(ctx,entry,wallet);
        const label=document.createElement('strong');label.textContent=detail.label;
        const time=document.createElement('small');
        time.textContent=(detail.note?'备注：'+detail.note+' · ':'')+String(entry.storyTime||'').replace('T',' ');
        textBox.append(label,time);
        const value=document.createElement('span');
        value.textContent=(entry.amountCents>0?'+':'−')+'¥'+walletMoney(Math.abs(entry.amountCents));
        if(entry.amountCents>0)value.className='lp-wallet-positive';
        row.append(textBox,value);nodes.walletBills.append(row);
    }

    const pending=wallet.transfers.filter(tx=>tx.status==='pending'||tx.status==='conflict').slice(-30).reverse();
    if(!pending.length){
        const empty=document.createElement('p');empty.className='lp-wallet-empty';empty.textContent='暂无待处理交易';
        nodes.walletPending.append(empty);
    }
    for(const tx of pending){
        const row=document.createElement('div');row.className='lp-wallet-bill';
        const textBox=document.createElement('div');
        const title=document.createElement('strong');
        title.textContent=(tx.from==='user'?'发给':'来自')+(tx.counterpartyName||walletCounterparty(rootData,tx.contactId)||'联系人')+'的'+walletTransferLabel(tx);
        const time=document.createElement('small');
        time.textContent=walletStatusLabel(tx.status)+' · '+String(tx.storyTime||'').replace('T',' ');
        textBox.append(title,time);
        const amount=document.createElement('span');amount.textContent='¥'+walletMoney(tx.amountCents);
        row.append(textBox,amount);
        if(tx.status==='pending'){
            const button=document.createElement('button');button.type='button';
            if(tx.from==='contact'){
                button.dataset.paymentAction='accept';
                button.dataset.paymentId=tx.id;
                button.textContent=tx.kind==='redpacket'?'拆红包':'收款';
                button.className='lp-wallet-pending-button';row.append(button);
            }
        }
        nodes.walletPending.append(row);
    }

}
async function saveWalletBalance() {
    if(!mounted||busy||!selectedCharacter(context()))return;
    if(bridgeSyncWorking||relationSyncWorking)return setStatus('正在同步故事记录，请稍后重试','error');
    const ctx=context(),session=captureSession(ctx);
    const root=structuredClone(readRootData(ctx));
    try{
        const target=walletCents(nodes.walletAdjustInput.value,true);
        const previous=walletState(root).balanceCents;
        if(previous===target){setStatus('余额没有变化');return;}
        walletAdjustBalance(root,target);
        const job=startBusy('wallet');
        try{
            await writeData(ctx,{...root,__contactId:PRIMARY_CONTACT_ID});
            if(sameSession(session)){
                nodes.walletAdjustInput.value='';
                setStatus('余额已更新：¥'+walletMoney(target));
                renderWallet(ctx);
            }
        }finally{finishBusy(job);if(mounted)render();}
    }catch(error){setStatus(recordError('修改余额',error),'error');}
}
function openPaymentForm(kind='transfer') {
    if(!nodes?.paymentPanel||!selectedCharacter(context()))return;
    if(busy)return setStatus('当前正在处理其他操作','error');
    if(!PHONE_PAYMENT_KINDS.has(kind))return;
    nodes.morePanel.hidden=true;
    nodes.emojiPanel.hidden=true;
    if(nodes.timeJumpPanel)nodes.timeJumpPanel.hidden=true;
    nodes.paymentPanel.hidden=false;
    nodes.paymentKind.value=kind;
    nodes.paymentTitle.textContent=kind==='redpacket'?'发送红包':'发起转账';
    nodes.paymentAmount.value='';
    nodes.paymentNote.value='';
    nodes.paymentBalance.textContent='可用余额 ¥'+walletMoney(walletState(readRootData(context())).balanceCents);
}
async function sendPhonePayment() {
    if(!mounted||busy||!selectedCharacter(context()))return;
    if(bridgeSyncWorking||relationSyncWorking)return setStatus('正在同步故事记录，请稍后重试','error');
    const ctx=context(),session=captureSession(ctx);
    const contactId=activeContactId;
    if(friendshipState(readData(ctx,contactId))!=='friends')
        return setStatus('请先添加对方为好友','error');
    try{
        const amountCents=walletCents(nodes.paymentAmount.value);
        const kind=nodes.paymentKind.value;
        if(kind==='redpacket'&&amountCents>20000)throw new Error('单个红包金额不能超过 ¥200.00');
        if(!PHONE_PAYMENT_KINDS.has(kind))throw new Error('请选择转账或红包');
        const root=structuredClone(readRootData(ctx));
        const payment=walletCreateTransfer(root,{kind,amountCents,contactId,
            note:nodes.paymentNote.value.trim(),from:'user',origin:'phone'});
        const thread=walletThread(root,contactId);
        thread.storyTime=root.storyTime;
        const msg=appendPhoneMessage(thread,'user',kind==='redpacket'?'[红包]':'[转账]');
        msg.paymentId=payment.id;
        root.storyTime=thread.storyTime;
        const job=startBusy('wallet');
        try{
            await writeData(ctx,{...root,__contactId:PRIMARY_CONTACT_ID});
            if(sameSession(session)){
                nodes.paymentPanel.hidden=true;
                setStatus(walletTransferLabel(payment)+'已发出');
                recordActivity('发送交易',walletTransferLabel(payment)+' ¥'+walletMoney(amountCents),'success');
            }
        }finally{finishBusy(job);if(mounted)render();}
    }catch(error){setStatus(recordError('发送转账或红包',error),'error');}
}
async function confirmPaymentReceipt(paymentId) {
    const ctx=context();
    if(busy||!selectedCharacter(ctx))return;
    const session=captureSession(ctx),data=readRootData(ctx);
    const payment=walletState(data).transfers.find(tx=>tx.id===paymentId);
    if(payment?.status!=='pending'||payment.from!=='contact')return;
    const sender=payment.counterpartyName||walletCounterparty(data,payment.contactId)||'联系人';
    const redpacket=payment.kind==='redpacket';
    const title=redpacket?'领取红包':'确认收款';
    const detail=redpacket?sender+' 发来的红包':sender+' 转给你 ¥'+walletMoney(payment.amountCents);
    if(await confirmPhoneAction(title,detail,redpacket?'领取':'收款')&&sameSession(session))
        await handlePaymentAction(paymentId,'accept');
}
async function handlePaymentAction(paymentId,action) {
    if(!mounted||busy||!selectedCharacter(context()))return;
    if(bridgeSyncWorking||relationSyncWorking)return setStatus('正在同步故事记录，请稍后重试','error');
    const ctx=context(),session=captureSession(ctx);
    const root=structuredClone(readRootData(ctx)),payment=walletState(root).transfers.find(tx=>tx.id===paymentId);
    if(!payment||payment.status!=='pending')return setStatus('这笔交易已处理');
    if(payment.from==='contact'&&!['accept','decline'].includes(action))return;
    if(payment.from==='user')return;
    const next=action==='accept'?'accepted':'declined';
    const job=startBusy('wallet');
    try{
        walletSettleTransfer(root,paymentId,next);
        await writeData(ctx,{...root,__contactId:PRIMARY_CONTACT_ID});
        if(sameSession(session)){
            if(payment.kind==='redpacket'&&payment.from==='contact'&&next==='accepted'){
                lastOpenedRedpacketId=payment.id;
                setTimeout(()=>{if(lastOpenedRedpacketId===payment.id)lastOpenedRedpacketId='';},900);
            }
            const done=walletTransferLabel(payment)+' · '+walletStatusLabel(next);
            setStatus(done);recordActivity('交易处理',done,'success');
        }
    }catch(error){if(sameSession(session))setStatus(recordError('处理交易',error),'error');}
    finally{finishBusy(job);if(mounted)render();}
}
function paymentReplyInstructions(data,contactId) {
    const pending=walletState(data).transfers.filter(tx=>tx.status==='pending'&&tx.from==='user'&&tx.contactId===contactId).slice(-4);
    const notes=['【手机交易】你可以自主决定是否发送转账或红包；不必为了剧情强行送礼。只有确实决定发出时，才在角色回复末尾单独写 [[PAYMENT_SEND:transfer:200.00]] 或 [[PAYMENT_SEND:redpacket:20.00]]，数字换成实际金额，且一次最多一笔。标记不展示给 user。'];
    if(pending.length)notes.push('【待你决定的收款】\n'+pending.map(tx=>
        tx.id+'：'+walletTransferLabel(tx)+' ¥'+walletMoney(tx.amountCents)).join('\n')+
        '\n可收下、拒收或暂时不处理。收下时在末尾写 [[PAYMENT_ACCEPT:编号]]；拒收写 [[PAYMENT_DECLINE:编号]]。编号必须与上方一致；不处理就不写。');
    return notes.join('\n');
}
function applyPaymentModelTags(data,reply,contactId) {
    const actions=[];
    const cleaned=String(reply||'').replace(/\[\[PAYMENT_(ACCEPT|DECLINE):([a-z0-9:._-]+)\]\]/gi,
        (_,verb,id)=>{
            const tx=walletState(data).transfers.find(item=>item.id===id);
            if(tx&&tx.from==='user'&&tx.contactId===contactId&&tx.status==='pending')
                actions.push({id,status:verb.toUpperCase()==='ACCEPT'?'accepted':'declined'});
            return '';
        }).trim();
    const used=new Set();
    for(const action of actions){
        if(used.has(action.id))continue;
        used.add(action.id);
        walletSettleTransfer(data,action.id,action.status,{origin:'character'});
    }
    return cleaned;
}

function applyCharacterPaymentSendTag(data,reply,contactId) {
    let created=null;
    const text=String(reply||'').replace(/\[\[PAYMENT_SEND:(transfer|redpacket):(\d+(?:\.\d{1,2})?)\]\]/gi,
        (_,kind,amount)=>{
            if(created)return '';
            try{
                const cents=walletCents(amount);
                if(kind==='redpacket'&&cents>20000)throw new Error('红包最多 ¥200');
                // The character can create an offer, but the user must choose to
                // accept before the recipient balance changes.
                created=walletCreateTransfer(data,{kind:kind.toLowerCase(),from:'contact',
                    contactId,amountCents:cents,origin:'character'});
            }catch(error){recordActivity('角色发送转账',String(error?.message||error),'error');}
            return '';
        }).trim();
    return {text,created};
}
function toggleChatTools(type) {
    if(!nodes)return;
    if(nodes.timeJumpPanel)nodes.timeJumpPanel.hidden=true;
    nodes.emojiPanel.hidden=type!=='emoji' || !nodes.emojiPanel.hidden;
    nodes.morePanel.hidden=type!=='more' || !nodes.morePanel.hidden;
}
function updateTimeJumpUI(data=readData(context())) {
    if(!nodes?.timeJumpCurrent||!data)return;
    const time=String(data.storyTime||localDateTime()).replace('T',' ');
    nodes.timeJumpCurrent.textContent='当前剧情时间：'+time;
    const latest=[...(data.messages||[])].reverse().find(message=>
        /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(message?.storyTime||''));
    const scheduled=Boolean(latest && latest.storyTime!==data.storyTime);
    if(nodes.timeJumpHint){
        nodes.timeJumpHint.hidden=!scheduled;
        nodes.timeJumpHint.textContent=scheduled?'下条消息时间：'+time+'（剧情时间）':'';
    }
}
async function jumpStoryTime(amount,unit='minutes') {
    const ctx=context();
    if(!mounted||activeScreen!=='chat'||!selectedCharacter(ctx))return;
    if(busy)return setStatus('请等待当前操作完成，再跳转时间','error');
    const session=captureSession(ctx);
    const data=structuredClone(readData(ctx));
    let next;
    try{next=shiftStoryClock(data.storyTime||localDateTime(),amount,unit);}
    catch(error){setStatus(error.message,'error');return;}
    const previous=data.storyTime||localDateTime();
    data.storyTime=next;
    data.clock={...(data.clock||{}),lastRealMs:Date.now(),remainderMs:0,openAtLastTick:root?.classList.contains('lp-open')};
    const job=startBusy('time');
    try{
        await writeData(ctx,data);
        if(!sameSession(session))return;
        if(nodes.timeJumpPanel)nodes.timeJumpPanel.hidden=true;
        if(nodes.morePanel)nodes.morePanel.hidden=true;
        recordActivity('剧情时间跳转',previous.replace('T',' ')+' → '+next.replace('T',' ')+
            '；下一条消息使用新时间，旧消息不会修改。','success');
        setStatus('已跳转至 '+next.replace('T',' ')+'；下一条消息会使用此剧情时间。');
    }catch(error){if(sameSession(session))setStatus(recordError('剧情时间跳转',error),'error');}
    finally{finishBusy(job);if(mounted&&sameSession(session))render();}
}
function startChatTool(action) {
    if(action==='photo'){nodes.chatImageInput.click();return;}
    if(action==='favorites'||action==='files'){nodes.morePanel.hidden=true;openChatLibrary(action);return;}
    if(action==='location'){
        const location=window.prompt('输入故事中的地点');
        if(location?.trim()){nodes.input.value='[分享位置] '+location.trim().slice(0,160);nodes.input.dispatchEvent(new Event('input'));nodes.input.focus();}
    } else if(action==='transfer'||action==='redpacket'){
        openPaymentForm(action);
    } else if(action==='call'){
        void updatePhoneCall('dial');
    } else if(action==='time'){
        nodes.morePanel.hidden=true;
        nodes.emojiPanel.hidden=true;
        nodes.timeJumpPanel.hidden=!nodes.timeJumpPanel.hidden;
        if(!nodes.timeJumpPanel.hidden)updateTimeJumpUI(readData(context()));
    } else if(action==='emoji'){
        renderStickerLibrary();
        toggleChatTools('emoji');
    } else if(action==='more')toggleChatTools('more');
}

async function updatePhoneCall(action,id='') {
    if(!mounted||busy||activeScreen!=='chat')return;
    const ctx=context(),session=captureSession(ctx),data=structuredClone(readData(ctx));
    if(friendshipState(data)!=='friends')return;
    const call=activePhoneCall(data.messages);
    if(action==='dial'){
        if(call)return setStatus('已有一通电话','error');
        appendPhoneMessage(data,'user','[语音通话]',{callState:'ringing'});
    }else if(call?.id!==id||!applyPhoneCallAction(call,action,'user'))return;
    const job=startBusy('call');
    try{
        await writeData(ctx,data);
        if(sameSession(session))nodes.morePanel.hidden=true;
    }catch(error){if(sameSession(session))setStatus(recordError('保存语音通话',error),'error');}
    finally{finishBusy(job);if(mounted&&sameSession(session))render();}
}
async function deleteIndividualMessage(id) {
    if (busy) return;
    const ctx=context();
    if (!selectedCharacter(ctx)) return;
    const original=readData(ctx).messages.find(item=>item.id===id);
    if(original?.paymentId)return setStatus('转账与红包记录不能直接删除，请在交易卡片中处理','error');
    if (!window.confirm('删除这条消息？')) return;
    const data=structuredClone(readData(ctx));
    const before=data.messages.length;
    data.messages=data.messages.filter(x=>x.id!==id);
    if (data.messages.length===before) return;
    try { await writeData(ctx,data);render(); }catch(e){setStatus(recordError('删除消息',e),'error');}
}


function chatTimeLabel(stamp,reference){
 const time=String(stamp||''),now=String(reference||'');
 const date=time.slice(0,10),today=now.slice(0,10);
 if(!/^\d{4}-\d\d-\d\d$/.test(date))return time.replace('T',' ').slice(0,16);
 const clock=time.slice(11,16)||'00:00';
 const a=Date.parse(date+'T12:00:00'),b=Date.parse(today+'T12:00:00');
 const day=Number.isFinite(a)&&Number.isFinite(b)?Math.round((b-a)/86400000):null;
 if(day===0)return clock;
 if(day===1)return '昨天 '+clock;
 if(day!==null&&day>=2&&day<7){
  const weekday=['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][new Date(a).getDay()];
  return weekday+' '+clock;
 }
 return date.replaceAll('-','年').replace(/年(\d\d)$/,'月$1日')+' '+clock;
}
function isChatTimeBreak(previous,stamp){
 if(!previous)return true;
 const currentDate=String(stamp||'').slice(0,10),oldDate=String(previous||'').slice(0,10);
 if(currentDate!==oldDate)return true;
 const a=Date.parse(String(previous)),b=Date.parse(String(stamp));
 return !Number.isFinite(a)||!Number.isFinite(b)||b<a||b-a>=600000;
}
function locationCard(text){
 const matched=/^\[分享位置\]\s*(.*)$/s.exec(String(text||''));
 if(!matched)return null;
 const card=document.createElement('div');card.className='lp-location-card';
 const icon=document.createElement('span');icon.className='lp-location-symbol';icon.setAttribute('aria-hidden','true');
 icon.innerHTML='<svg width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></svg>';
 const main=document.createElement('div');main.className='lp-location-copy';
 const title=document.createElement('strong');title.textContent=matched[1].trim()||'分享的位置';
 const subtitle=document.createElement('small');subtitle.textContent='位置分享';
 main.append(title,subtitle);card.append(icon,main);
 return card;
}
function renderMessages(data){
 if(!root?.classList.contains('lp-open')||activeScreen!=='chat')return;
 nodes.messages.replaceChildren();
 closeMessageActions();
 const list=cleanPhoneHistory(data.messages),byId=new Map(list.map(message=>[message.id,message]));
 const catalog=list.some(m=>m.from==='character'&&/表情包|\[\[sticker/i.test(m.text))?stickerLibrary():[];
 if(!list.length){
  const empty=document.createElement('p');empty.className='lp-empty';empty.textContent='暂无消息';
  nodes.messages.append(empty);
 }
 const fragment=document.createDocumentFragment();
 const ctx=context(),character=contactCharacter(ctx),avatars=avatarSources(ctx,data);
 const payments=new Map(walletState(data).transfers.map(transfer=>[transfer.id,transfer]));
 let lastSeparator='';
 const currentStoryDate=String(data.storyTime||localDateTime());
 for(const [index,saved] of list.entries()){
  const message=saved.from==='character'?renderLegacyPhoneSticker(saved,catalog):saved;
  if(typeof message?.text!=='string'||(message.from==='character'&&!message.text.trim()&&!message.image&&!message.images?.length&&!message.recalledAt))continue;
  // Older replies could append this system notice immediately after a receipt.
  if(message.from==='system'&&message.text==='对方已处理交易'&&
   payments.get(list[index-1]?.paymentReceiptId)?.from==='user')continue;
  const stamp=String(message.storyTime||'');
  if(stamp&&isChatTimeBreak(lastSeparator,stamp)){
   const separator=document.createElement('div');separator.className='lp-chat-time-divider';
   separator.textContent=chatTimeLabel(stamp,currentStoryDate);
   fragment.append(separator);lastSeparator=stamp;
  }
  if(message.recalledAt){
   const notice=document.createElement('div');notice.className='lp-recall-notice';
   notice.textContent=(message.from==='user'?'你':contactDisplayName(ctx))+'撤回了一条消息';fragment.append(notice);
   continue;
  }
  const settled=payments.get(message.paymentReceiptId);
  const receipt=Boolean(settled);
  const payment=receipt?settled:payments.get(message.paymentId);
  const from=receipt?(settled.from==='user'?'character':'user'):message.from;
  const row=document.createElement('div');
  row.className='lp-message '+(from==='system'?'lp-system':from==='character'?'lp-theirs':'lp-mine');
  row.dataset.messageId=message.id;
  const body=document.createElement('div');body.className='lp-message-body';
  const bubble=document.createElement('div');bubble.className='lp-bubble'+(payment?' lp-payment-shell':'');
  if(message.sticker&&!message.replyTo&&!message.replyQuote)bubble.classList.add('lp-sticker-only');
  const located=!payment?locationCard(message.text):null;
  const text=resolvePhonePlaceholders(visiblePhoneMessageText(message),ctx,character);
  if(message.callState)bubble.append(renderPhoneCall(message));
  else if(message.voice)bubble.append(renderVoiceMessage({...message,text},message.from==='user'?'user':activeContactId,{auto:index>=list.length-6}));
  else if(message.virtualPhoto||message.attachment){const media=renderChatMedia(message);if(media)bubble.append(media);}
  else if(located){bubble.classList.add('lp-location-shell');bubble.append(located);}
  else bubble.textContent=text;
  if(message.sharePost){
   const p=message.sharePost;bubble.textContent='';
   const view=document.createElement('button');view.type='button';view.className='lp-shared-post';view.dataset.shareMessageId=message.id;
   const author=document.createElement('strong');author.textContent='群星 · '+(p.author||'用户');
   const preview=document.createElement('span');preview.textContent=String(p.text||'').slice(0,360);
   view.append(author,preview);
   if(p.image){const img=document.createElement('img');img.src=p.image;img.alt='群星分享配图';view.append(img);}
   bubble.append(view);
  }
  if(payment){
   bubble.replaceChildren(walletRenderCard(payment,receipt));
  }
  const quoted=phoneQuotePreview(message,byId,true);
  if(quoted){
   const quote=document.createElement('div');quote.className='lp-inline-quote';
   quote.textContent=resolvePhonePlaceholders(quoted.slice(0,180),ctx,character);bubble.prepend(quote);
  }
  for(const src of [...(message.images?.length?message.images:message.image?[message.image]:[]),...(message.stickerImages||[])]){
    const picture=document.createElement('img');picture.className='lp-chat-image';picture.src=src;
    picture.alt=message.sticker||message.stickerImages?.includes(src)?'表情包图片':'聊天图片';bubble.append(picture);
   }
  body.append(bubble);
  if(from!=='system'){
   row.append(makeAvatarElement(from==='character'?avatars.character:avatars.user,from==='character'?'角色头像':'我的头像'),body);
  }else row.append(body);
  attachMessageHold(bubble,message.id);
  fragment.append(row);
 }
 if(busy&&busyKind==='reply'){
  const typing=document.createElement('div');typing.className='lp-message lp-theirs lp-typing-row';
  typing.append(makeAvatarElement(avatars.character,'角色头像'));
  const bubble=document.createElement('div');bubble.className='lp-typing';bubble.textContent='● ● ●';bubble.setAttribute('aria-label','对方正在输入');
  typing.append(bubble);fragment.append(typing);
 }
 nodes.messages.append(fragment);
 nodes.messages.scrollTop=nodes.messages.scrollHeight;
}

function renderFriendship(data) {
    if (!nodes?.friendActions) return;
    nodes.friendActions.replaceChildren();
    const state = data ? friendshipState(data) : null;
    const access=contactAccess(context());
    nodes.friendLabel.textContent = state ? FRIEND_LABELS[state] + (state==='stranger'?' · '+access.source:'') : '暂无联系人';
    nodes.friendLabel.dataset.state = state || '';
    nodes.friendSetup.disabled = !state || busy;
    if (state) nodes.friendSetup.value = state;

    const options = {
        friends: [['remove', '删除好友'], ['block', '拉黑']],
        stranger: [['incoming-manual', '补录对方的好友申请'], ['block', '拉黑']],
        outgoing: [['convert-incoming', '改为对方向我申请'], ['cancel', '撤回旧申请'], ['block', '拉黑']],
        incoming: [['accept', '同意申请'], ['decline', '拒绝'], ['block', '拉黑']],
        blocked: [['unblock', '解除拉黑']],
    };
    for (const [action, label] of options[state] || []) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.friendAction = action;
        button.textContent = label;
        button.disabled = busy;
        nodes.friendActions.append(button);
    }
}

function render() {
    if (!mounted || !nodes) return;
    const ctx = context();
    const primary = selectedCharacter(ctx);
    if (!validContactId(readRootData(ctx),activeContactId)) activeContactId=PRIMARY_CONTACT_ID;
    const char = primary ? contactCharacter(ctx) : null;
    const data = primary ? readData(ctx) : null;

    nodes.profileName.textContent = char ? contactDisplayName(ctx) : '请先选择角色';
    if(nodes.profileBio)nodes.profileBio.textContent=phoneBio(activeContactId,ctx)||'编辑个性签名';
    if(activeScreen==='profile')renderContactMoments(ctx);
    nodes.contactRemark.value = getContactInfo(ctx).remark || '';
    const profileInfo=getContactInfo(ctx);
    const mainInfo=primary?.data||primary||{};
    const roleText=activeContactId===PRIMARY_CONTACT_ID
        ? [mainInfo.description,mainInfo.personality,mainInfo.scenario].filter(x=>typeof x==='string'&&x.trim()).join('\n\n')
        : [profileInfo.relationship ? '人物关系：'+profileInfo.relationship : '',profileInfo.description||''].filter(Boolean).join('\n\n');
    nodes.profileDescription.textContent=resolvePhonePlaceholders(roleText||'暂无更多角色设定。',ctx,char);
    nodes.profileRoleTitle.textContent=(profileInfo.remark||profileInfo.name||'角色')+' · 角色设定';
    nodes.deleteNpc.hidden = activeContactId===PRIMARY_CONTACT_ID;
    const access=contactAccess(ctx);
    nodes.contactEvidence.textContent=resolvePhonePlaceholders(access.evidence||access.source,ctx,char);
    nodes.contactExchange.hidden=!char||access.allowed;
    nodes.profileAvatar.src = avatarSources(ctx,data).character;
    if(['chatList','contacts','requests','addNpc'].includes(activeScreen))renderChatLists(ctx,char,data);
    if(activeScreen==='discover')renderMoments(ctx);
    if(activeScreen==='wallet')renderWallet(ctx);
    nodes.subtitle.textContent = '';
    nodes.homeCharacter.textContent = primary ? resolvePhonePlaceholders('与 {{char}} 相伴 '+storyCompanionDays(data)+' 天',ctx,primary) : '等待进入角色存档';
    nodes.addPrimaryContactCard.hidden=!primary;
    const primaryState=primary?friendshipState(readData(ctx,PRIMARY_CONTACT_ID)):null;
    nodes.viewPrimaryContact.textContent=primary?contactDisplayName(ctx,PRIMARY_CONTACT_ID):'';
    nodes.primaryContactState.textContent=FRIEND_LABELS[primaryState]||'';
    nodes.addPrimaryFriend.hidden=!['stranger','incoming','outgoing'].includes(primaryState);
    nodes.addPrimaryFriend.textContent=primaryState==='stranger'?'添加好友':'查看申请';
    nodes.homeTime.textContent = String(data?.storyTime||localDateTime()).slice(11,16);
    if(activeScreen!=='calendar')nodes.time.value = data?.storyTime || localDateTime();
    if(data)updateTimeJumpUI(data);
    updateApiInfo();
    renderFriendship(data);
    updateLauncherVisibility();
    applyTheme();
    renderDesktop();
    if (data && activeScreen==='chat') renderMessages(data);
    else if(!data && activeScreen==='chat') {
        nodes.messages.replaceChildren();
        const message = document.createElement('div');
        message.className = 'lp-empty';
        message.textContent = '打开一张单人角色卡的聊天存档后再使用小手机。';
        nodes.messages.append(message);
    }
    updateBusy();
    setStatus(statusText, statusKind);
    setScreen(activeScreen);
}

function makeMessage(from, text, storyTime) {
    return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        from,
        text,
        storyTime,
        createdAt: new Date().toISOString(),
    };
}
function appendPhoneMessage(data,from,text,extra={}) {
    const storyTime=nextMessageStoryTime(data);
    const message={...makeMessage(from,text,storyTime),...extra,text};
    data.messages.push(message);
    data.storyTime=storyTime;
    return message;
}

async function saveStoryTime() {
    const ctx = context();
    if (!selectedCharacter(ctx) || busy) return;
    const session = captureSession(ctx);
    const time = nodes.time.value;
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(time)) {
        setStatus('请选择有效的故事日期和时间。');
        return;
    }
    const data = structuredClone(readData(ctx));
    data.storyTime = time;
    data.clock={...(data.clock||{}),lastRealMs:Date.now(),remainderMs:0,openAtLastTick:root?.classList.contains('lp-open')};
    try {
        await writeData(ctx, data);
        if (sameSession(session)) {
            if(activeScreen==='calendar')phoneCalendarState.selected=time.slice(0,10);
            setStatus('故事时间已保存为 '+time.replace('T',' ')+'；历史消息不变，也不会改动正文时间。');
            render();
        }
    } catch (error) {
        setStatus(recordError('保存故事时间', error), 'error');
    }
}

async function runReply(ctx, char, data, session, existingJob = null) {
    const job = existingJob ?? startBusy('reply');
    if (sameSession(session)) renderMessages(data);
    setStatus('');
    recordActivity('开始生成', '已将当前手机对话交给酒馆生成接口，正在等待模型返回。');
    try {
        const catalog=stickerLibrary(ctx);
        const selectedStickers=chooseStickerCandidates(catalog,data);
        const rolePhotos=photosForActor(activeContactId,'chat',ctx);
        const systemPrompt = [await composePhonePrompt(ctx, char, data, {prioritizeLatestUserTurn:true}), messageStylePrompt(data), stickerPrompt(selectedStickers),albumCatalogPrompt(activeContactId),
            paymentReplyInstructions(data,activeContactId),phoneMessageActionPrompt(data)].filter(Boolean).join('\n\n');
        const phoneHistory=buildPrompt(data,ctx,char,{includeIds:true});
        const api=readApiOptions(data,'chat');
        const connection=api.mode==='profile'?'使用酒馆已保存的 API 站点':api.mode==='custom'?'使用独立 API':'使用酒馆当前连接'+(ctx?.mainApi?' · '+ctx.mainApi:'');
        recordActivity('生成配置',connection+'（'+(api.override?'咕叽聊单独配置':'小手机默认配置')+'）；手机历史 '+phoneHistory.length+' 条；当前手机预设 '+(configuredPhonePreset(data)||'未选择')+'；启用世界书 '+selectedWorldBookNames(data).length+' 本。实际注入数请看「注入预览」，包含自动继承的原版启用条目。');
        const count=phoneRequestImageCount(phoneHistory);
        const imageRecords=(data.messages||[]).reduce((sum,msg)=>sum+(!msg?.sticker?(Array.isArray(msg?.images)?msg.images.length:(msg?.image?1:0))+(msg?.sharePost?.image?1:0):0),0);
        recordActivity('图片上下文',`当前手机记录有 ${imageRecords} 张普通照片；本轮 ${phoneHistory.length} 条历史消息内已纳入 ${count} 张；${count?'将使用多模态图片通道':'本轮仅文本，未向模型传图片'}。`);
        const result = await generateWithTimeout(ctx, {
            task:'chat',systemPrompt,
            prompt: phoneHistory,
        }, data);
        if (!sameSession(session)) return;
        const rawReply = typeof result === 'string' ? result.trim() : '';
        const reply=stripModelReasoning(rawReply);
        if(!reply)throw new Error(rawReply?'模型仅返回思考内容，未生成可发送的角色消息，请重试。':'模型返回了空消息或不支持的回复类型。');
        const targets=phoneReplyTargets(data);
        data=structuredClone(readData(ctx,session.contactId));
        const beforeStatuses=walletState(data).transfers.map(tx=>tx.id+':'+tx.status);
        const beforeMessages=data.messages.length;
        const afterReceipt=applyPaymentModelTags(data,reply,activeContactId);
        const receiptChanged=walletState(data).transfers.some((tx,i)=>beforeStatuses[i]!==tx.id+':'+tx.status);
        const paymentResult=applyCharacterPaymentSendTag(data,afterReceipt,activeContactId);
        const phoneMessages=paymentResult.text?parseStickerReply(paymentResult.text,data,catalog,rolePhotos):[];
        const delivery=applyCharacterChatMessages(data,phoneMessages,ctx,char,targets);
        if(!delivery.sent&&!delivery.changed&&!paymentResult.created&&!receiptChanged)
            throw new Error('模型没有返回可发送的角色消息');
        if(receiptChanged&&!delivery.sent&&!paymentResult.created&&data.messages.length===beforeMessages)
            data.messages.push(makeMessage('system','对方已处理交易',data.storyTime));
        if(paymentResult.created){
            const bubble=appendPhoneMessage(data,'character',paymentResult.created.kind==='redpacket'?'[红包]':'[转账]');
            bubble.paymentId=paymentResult.created.id;
        }
        await writeData(ctx, data);
        recordActivity('生成成功', '已保存 ' + delivery.sent + ' 条角色消息', 'success');
        if (sameSession(session)) setStatus('');
    } catch (error) {
        const message = recordError('生成角色回复', error);
        if (sameSession(session)) setStatus(message, 'error');
    } finally {
        finishBusy(job);
        if (mounted) render();
    }
}

function canGenerateChatReply(data) {
    const last=data.messages.findLast(message=>!message.recalledAt);
    const call=activePhoneCall(data.messages);
    return Boolean(call?.callState==='connected'||(call?.callState==='ringing'&&call.from==='user')||
        (last?.from==='user'&&!last.callState));
}
async function generateReply() {
    if (!mounted || busy) return;
    const ctx = context();
    const char = contactCharacter(ctx);
    if (!selectedCharacter(ctx)) return;
    // Wait for queued checkbox/selection saves before capturing generation context.
    await configWriteQueue;
    if(!mounted||busy||context()?.chatMetadata!==ctx.chatMetadata)return;
    const data = structuredClone(readData(ctx));
    if (friendshipState(data) !== 'friends' || !canGenerateChatReply(data)) return;
    if (typeof ctx.generateRaw !== 'function' && !ctx.ChatCompletionService?.sendRequest) {
        setStatus(recordError('重试生成', new Error('当前酒馆未提供生成接口。')), 'error');
        return;
    }
    await runReply(ctx, char, data, captureSession(ctx));
}

async function sendUserMessage(text,image='',sticker=null,extra={}) {
    if (!mounted || busy) return;
    const ctx=context();
    const char=contactCharacter(ctx);
    const content=String(text||'').trim();
    if(!char||!content||friendshipState(readData(ctx))!=='friends')return;
    // Inherited connections use the current SillyTavern multimodal generation pipeline.
    // The model/provider must support images; do not require a separate API.
    const session=captureSession(ctx);
    const data=structuredClone(readData(ctx));
    const quoted=data.messages.find(x=>x.id===quotedMessageId&&!x.recalledAt);
    const payload={...extra,...(image?{image}:{}),...(sticker?{sticker:true,stickerName:sticker.label}:{})};
    const parts=sticker? [{text:content,...payload}]:splitVirtualPhotos(content,payload);
    const call=activePhoneCall(data.messages)?.callState==='connected';
    for(const [index,{text,...fields}] of parts.entries()){
        const speaking=call&&!fields.virtualPhoto&&!fields.attachment&&!fields.image&&!fields.sticker
            &&!fields.stickerImages?.length&&!fields.images?.length;
        appendPhoneMessage(data,'user',text,{...fields,...(speaking?{callSpeech:true}:{}),
            ...(index===0&&quoted?{replyTo:quoted.id,replyQuote:messageQuoteText(quoted).slice(0,180)}:{})});
    }
    data.chatDeleted=false;
    const job=startBusy('send');
    recordActivity('发送消息','仅保存玩家消息，不调用模型；可继续发送或点「生成」。');
    try {
        await writeData(ctx,data);
        if(!sameSession(session))return;
        nodes.input.value='';
        nodes.input.dispatchEvent(new Event('input'));
        clearQuote();
        nodes.morePanel.hidden=true;nodes.emojiPanel.hidden=true;
        setStatus('');
    }catch(e){if(sameSession(session))setStatus(recordError('发送消息',e),'error');}
    finally{finishBusy(job);if(mounted)render();}
}
async function send() {
    if(!nodes.input.value.trim())return generateReply();
    return sendUserMessage(nodes.input.value,'',null,voiceCompose?{voice:true}:{});
}

function rememberFriendship(data, nextState, notice) {
    const from = friendshipState(data);
    data.friendship = { state: nextState, changedAt: new Date().toISOString() };
    const events = Array.isArray(data.friendEvents) ? data.friendEvents.slice(-39) : [];
    events.push({ from, to: nextState, storyTime: data.storyTime, at: new Date().toISOString() });
    data.friendEvents = events;
    phonePublishEvent(data,{type:'contact.'+nextState,detail:notice||FRIEND_LABELS[nextState],
        origin:'phone',contactId:data.__contactId||activeContactId});
    if (notice) data.messages.push(makeMessage('system', notice, data.storyTime));
}

async function changeFriendship(nextState, notice, contactId=activeContactId) {
    if (!mounted || busy || !FRIEND_STATES.has(nextState)) return false;
    const ctx = context();
    if (!selectedCharacter(ctx)) return false;
    const session = captureSession(ctx);
    const data = structuredClone(readData(ctx,contactId));
    if (friendshipState(data) === nextState) return false;
    rememberFriendship(data, nextState, notice);
    const job = startBusy('friend');
    try {
        await writeData(ctx, data);
        if (!sameSession(session)) return false;
        recordActivity('好友关系', `当前状态已更新为：${FRIEND_LABELS[nextState]}。`, 'success');
        setStatus(`好友关系已更新：${FRIEND_LABELS[nextState]}。`);
        return true;
    } catch (error) {
        const message = recordError('保存好友关系', error);
        if (sameSession(session)) setStatus(message, 'error');
        return false;
    } finally {
        finishBusy(job);
        if (mounted) render();
    }
}

async function reviewOutgoingRequest() {
    if (!mounted || busy) return;
    const ctx = context();
    const char = contactCharacter(ctx);
    const data = structuredClone(readData(ctx));
    if (!selectedCharacter(ctx) || friendshipState(data) !== 'outgoing') return;
    if (typeof ctx.generateRaw !== 'function' && !ctx.ChatCompletionService?.sendRequest) {
        setStatus(recordError('处理好友申请', new Error('酒馆未提供生成接口，申请将保持待处理。')), 'error');
        return;
    }
    const session = captureSession(ctx);
    const job = startBusy('friend');
    renderFriendship(data);
    setStatus('好友申请已发出，正在等待角色决定…');
    recordActivity('好友申请', '已请求模型判断角色是否接受好友申请。');
    try {
        const selectedPrompt = await composePhonePrompt(ctx, char, data);
        const result = await generateWithTimeout(ctx, {
            systemPrompt: `${selectedPrompt}\n\n现在只判断角色是否愿意通过玩家的好友申请。请根据设定、已经发生的相处以及角色自己的意愿决定，不保证同意。只能输出一个英文单词：ACCEPT 或 REJECT。`,
            prompt: [
                ...buildPrompt(data,ctx,char).slice(-8),
                { role: 'user', content: resolvePhonePlaceholders('【好友申请事件】{{user}} 请求添加你为手机好友。只输出 ACCEPT 或 REJECT。',ctx) },
            ],
        }, data);
        if (!sameSession(session)) return;
        const response = typeof result === 'string' ? stripModelReasoning(result).replace(/^`+|`+$/g, '').trim() : '';
        const verdict = /^(ACCEPT|REJECT)$/i.test(response) ? response.toUpperCase() : '';
        if (!verdict) throw new Error('模型没有按要求返回 ACCEPT 或 REJECT，好友申请保持待处理。');
        const next = verdict === 'ACCEPT' ? 'friends' : 'stranger';
        rememberFriendship(data, next, verdict === 'ACCEPT' ? '对方同意了你的好友申请。' : '对方拒绝了你的好友申请。');
        await writeData(ctx, data);
        recordActivity('好友申请结果', verdict === 'ACCEPT' ? '角色同意了好友申请。' : '角色拒绝了好友申请。', 'success');
        if (sameSession(session)) setStatus(verdict === 'ACCEPT' ? '对方通过了好友申请。' : '对方暂时没有同意好友申请。');
    } catch (error) {
        const message = recordError('处理好友申请', error);
        if (sameSession(session)) setStatus(message, 'error');
    } finally {
        finishBusy(job);
        if (mounted) render();
    }
}

async function handleFriendAction(action,contactId=activeContactId) {
    if (!mounted || busy) return;
    const ctx = context();
    if (!selectedCharacter(ctx)) return;
    const state = friendshipState(readData(ctx,contactId));
    if (action === 'remove' && state === 'friends') {
        if (window.confirm('确定删除好友吗？历史聊天会保留，之后可以重新添加。')) {
            await changeFriendship('stranger', '你已删除好友，历史消息仍然保留。');
        }
    } else if (action === 'block' && state !== 'blocked') {
        if (window.confirm('确定拉黑吗？拉黑期间无法互发手机消息，历史聊天仍保留。')) {
            await changeFriendship('blocked', '你已将对方拉黑。');
        }
    } else if (action === 'unblock' && state === 'blocked') {
        await changeFriendship('stranger', '你已解除拉黑，可以重新添加好友。');
    } else if (action === 'incoming-manual' && state === 'stranger') {
        const question=activeScreen==='addNpc'?'让 {{char}} 发来好友申请？你可以在「新的朋友」里同意或拒绝。':'补录对方发给 {{user}} 的好友申请？';
        if(!window.confirm(resolvePhonePlaceholders(question,ctx,contactCharacter(ctx,contactId))))return;
        if(await changeFriendship('incoming', '对方向你发送了好友申请，等待你同意或拒绝。',contactId))setScreen('requests');
    } else if (action === 'convert-incoming' && state === 'outgoing') {
        if(!window.confirm('将旧版「我申请对方」记录改为「对方向我申请」？不会直接通过好友申请。'))return;
        if(await changeFriendship('incoming', '对方向你发送了好友申请，等待你同意或拒绝。'))setScreen('requests');
    } else if (action === 'review' && state === 'outgoing') {
        await reviewOutgoingRequest();
    } else if (action === 'cancel' && state === 'outgoing') {
        await changeFriendship('stranger', '你撤回了好友申请。');
    } else if (action === 'accept' && state === 'incoming') {
        await changeFriendship('friends', '你同意了对方的好友申请。');
    } else if (action === 'decline' && state === 'incoming') {
        await changeFriendship('stranger', '你拒绝了对方的好友申请。');
    }
}

async function saveManualFriendship() {
    const next = nodes?.friendSetup?.value;
    if (!FRIEND_STATES.has(next) || busy) return;
    const label = FRIEND_LABELS[next];
    if (!window.confirm(`将当前存档的起始/剧情好友状态手动设为「${label}」？这会影响是否能在手机里发消息。`)) return;
    await changeFriendship(next, `玩家根据剧情将当前好友状态设为「${label}」。`);
}

async function copyDiagnostics() {
    const summary = diagnostics.map(entry => `[${entry.at}] ${entry.stage}${entry.code ? ` (${entry.code})` : ''}\n${entry.detail}`).join('\n\n');
    if (!summary) return setStatus('当前没有可复制的错误记录。');
    try {
        if (!navigator.clipboard?.writeText) throw new Error('当前 WebView 不支持剪贴板写入。');
        await navigator.clipboard.writeText(summary);
        setStatus('已复制诊断记录（不含聊天正文和 API 密钥）。');
    } catch (error) {
        setStatus(recordError('复制诊断', error), 'error');
    }
}

let lastPhoneViewportLayout='';
function syncPhoneViewport() {
    if (!root?.classList.contains('lp-open')) return;
    const panel = root.querySelector('.lp-panel');
    if (!panel) return;
    const viewport=window.visualViewport;
    const height=viewport?.height || window.innerHeight || 700;
    const offset=viewport?.offsetTop || 0;
    const targetHeight=Math.max(230,Math.min(670,height-18));
    const layout=targetHeight+'|'+Math.round(offset+(height-targetHeight)/2);
    if(layout===lastPhoneViewportLayout)return;
    lastPhoneViewportLayout=layout;
    panel.style.height=targetHeight+'px';
    panel.style.maxHeight=targetHeight+'px';
    panel.style.top=Math.max(4,offset+(height-targetHeight)/2)+'px';
    panel.style.left='50%';
    panel.style.transform='translateX(-50%)';
}

function openPhone() {
    if (!extensionEnabled) return;
    try {
        if (!mounted || !root) bindReady();
        if (!mounted || !root || !nodes) throw new Error('手机界面尚未初始化');
        // A native modal occupies the browser's top layer, outside the host's
        // stacking contexts. The previous html-root fixed overlay could end up
        // outside Android WebView's hit-testing viewport.
        if (root.parentElement !== document.body) document.body.append(root);
        const panel = root.querySelector('.lp-panel');
        if (!panel) throw new Error('找不到手机主屏容器');
        root.classList.add('lp-open');
        if (typeof panel.showModal === 'function' && !panel.open) panel.showModal();
        syncPhoneViewport();
        nodes.launcher.setAttribute('aria-label', '隐藏咕机');
        securityUnlocked=!phoneLockSettings().enabled;
        lockSetupStep=0;lockVerifyAttempt++;
        if(nodes?.lockPin){nodes.lockPin.value='';nodes.lockRepeat.value='';}
        activeScreen=securityUnlocked?'home':'lock';
        render();
        void tickStoryClock({onOpen:true});
        void syncStoryRelationships(context());
        void tickAutonomousActivity();
        void maybeAutoFriendRequest(context());
        void loadPhoneMemoryController().then(module=>module?.tick());
        setTimeout(() => {
            if (!root?.classList.contains('lp-open')) return;
            const bounds = panel.getBoundingClientRect();
            const viewportWidth = window.visualViewport?.width || window.innerWidth || document.documentElement.clientWidth;
            const viewportHeight = window.visualViewport?.height || window.innerHeight || document.documentElement.clientHeight;
            const intersectsViewport = bounds.right > 0 && bounds.bottom > 0
                && bounds.left < viewportWidth && bounds.top < viewportHeight;
            // Android WebView can return null from elementFromPoint on a modal
            // layer; showModal + visible bounds are the reliable checks here.
            const modalMissing = typeof panel.showModal === 'function' && !panel.open;
            if (!panel.isConnected || bounds.width < 100 || bounds.height < 100 || !intersectsViewport || modalMissing) {
                const detail = `手机主屏未进入可见区域（面板 ${Math.round(bounds.left)},${Math.round(bounds.top)}，${Math.round(bounds.width)}×${Math.round(bounds.height)}；视口 ${Math.round(viewportWidth)}×${Math.round(viewportHeight)}；弹窗 ${panel.open ? '已打开' : '未打开'}）`;
                recordError('打开手机', new Error(detail));
                window.alert(`咕机启动错误：${detail}`);
            }
        }, 650);
    } catch (error) {
        const detail = recordError('打开手机', error);
        window.alert(`咕机启动错误：${detail}`);
    }
}

function resetChatComposer() {
    lastAccountRead=null;
    resetVoiceRequests();
    if(busy){
        busyJobId++;
        busy=false;busyKind='';
        if(activityTicker)clearInterval(activityTicker);
        activityTicker=null;
    }
    voiceCompose=false;
    if(messageHoldTimer){clearTimeout(messageHoldTimer);messageHoldTimer=null;}
    if(nodes?.input)nodes.input.value='';
    closeMessageActions();
    clearQuote();
}

function closePhone() {
    if (!mounted || !root) return;
    dismissPhoneConfirmation?.();
    phoneInteraction?.pause();
    resetVoiceRequests();
    albumController?.endPhoneSession?.();
    // Only closing the entire virtual phone invalidates generated Qunxing posts.
    weiboController?.endPhoneSession?.();
    root.classList.remove('lp-open');
    lastPhoneViewportLayout='';
    securityUnlocked=false;lockVerifyAttempt++;
    void tickStoryClock({onClose:true});
    const panel = root.querySelector('.lp-panel');
    if (panel?.open && typeof panel.close === 'function') panel.close();
    nodes.launcher.setAttribute('aria-label', '打开咕机');
    scheduleLauncherProbe('关闭小手机后');
}

function installWandEntry() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu) return false;
    const previous = document.getElementById(WAND_ENTRY_ID);
    if (previous?.isConnected && previous === wandEntry && previous.parentElement === menu) return true;
    // A prior module instance can leave a button with a stale click handler.
    previous?.remove();

    const container = document.createElement('div');
    container.id = WAND_ENTRY_ID;
    container.className = 'extension_container';
    // Use the same elements as SillyTavern's built-in magic-wand entries.
    const button = document.createElement('div');
    button.className = 'list-group-item flex-container flexGap5 gujiguji-wand-button';
    button.setAttribute('role', 'button');
    button.setAttribute('tabindex', '0');
    button.setAttribute('aria-label', '打开咕机');
    const icon = document.createElement('div');
    icon.className = 'fa-solid fa-mobile-screen-button extensionsMenuExtensionButton';
    icon.setAttribute('aria-hidden', 'true');
    const title = document.createElement('span');
    title.textContent = '咕机';
    button.append(icon, title);
    button.addEventListener('click', openPhone);
    button.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        // SillyTavern also dispatches a click for menu entries on Enter.
        event.stopPropagation();
        button.click();
    });
    container.append(button);
    menu.append(container);
    wandEntry = container;
    recordActivity('启动入口', '魔法棒菜单已注册「咕机」。', 'success');
    return true;
}


function restoreDefaultThemeFromHost(){
 const ctx=context();
 if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')
  return window.alert('当前酒馆无法保存扩展设置');
 if(!window.confirm('恢复咕机的默认主题？当前选择会变回琉璃繁缕，已保存的其他主题资料及聊天数据不会删除。'))return;
 const settings=ctx.extensionSettings[SETTINGS_KEY]||={};
 settings.theme={...(settings.theme||{}),palette:'swiss',font:'system',desktopEffect:'slide',
  wallpaper:'',bindWallpaper:false,customCss:'',customCssEnabled:false};
 try{window.localStorage.removeItem(WALLPAPER_STORAGE_KEY);}catch{}
 ctx.saveSettingsDebounced();
 applyTheme();if(nodes)renderDesktop();setStatus('已恢复默认主题');
 const info=document.getElementById('gujiguji-host-recovery-status');
 if(info)info.textContent='主题已恢复默认。其他已保存主题未删除。';
}
function resetPhonePasswordFromHost(){
 const ctx=context();
 if(!ctx?.extensionSettings||typeof ctx.saveSettingsDebounced!=='function')
  return window.alert('当前酒馆无法保存扩展设置');
 if(!window.confirm('重置咕机锁屏密码？聊天、订单、角色与其他数据不会删除。下次打开需重新设置新密码。'))return;
 const settings=ctx.extensionSettings[SETTINGS_KEY]||={};
 delete settings.lock;lockSetupStep=0;lockVerifyAttempt++;securityUnlocked=false;
 ctx.saveSettingsDebounced();
 if(root?.classList.contains('lp-open'))setScreen('lock');
 const info=document.getElementById('gujiguji-host-recovery-status');
 if(info)info.textContent='密码已重置。下次打开请创建新密码。';
}
function installExtensionSettingsEntry() {
    const host=document.getElementById?.('extensions_settings')||document.getElementById?.('extensions_settings2');
    if(!host)return false;
    let panel=document.getElementById?.(EXTENSION_PANEL_ID);
    if(panel?.parentElement===host && panel.querySelector('.inline-drawer-header'))return true;
    panel?.remove();
    panel=document.createElement('div');panel.id=EXTENSION_PANEL_ID;panel.className='extension_container';
    const drawer=document.createElement('div');drawer.className='inline-drawer wide100p';
    const header=document.createElement('div');header.className='inline-drawer-toggle inline-drawer-header';
    header.setAttribute('role','button');header.setAttribute('tabindex','0');
    const title=document.createElement('b');title.textContent='咕机 · Guji';
    const chevron=document.createElement('div');chevron.className='fa-solid fa-circle-chevron-down inline-drawer-icon down';
    header.append(title,chevron);
    header.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();header.click();}});
    const controls=document.createElement('div');controls.className='inline-drawer-content gujiguji-host-controls';
    const open=document.createElement('button');open.type='button';open.className='menu_button menu_button_icon';open.textContent='打开咕机';
    open.addEventListener('click',openPhone);
    const label=document.createElement('label');label.className='checkbox_label';
    const checkbox=document.createElement('input');checkbox.id='gujiguji-host-floating';checkbox.type='checkbox';
    checkbox.checked=floatLauncherEnabled();
    checkbox.addEventListener('change',()=>setFloatLauncherEnabled(checkbox.checked));
    label.append(checkbox,document.createTextNode(' 显示页面内悬浮按钮'));
    const note=document.createElement('small');note.id='gujiguji-host-floating-status';
    note.textContent=checkbox.checked?'悬浮按钮已开启：关闭小手机后，可在酒馆页面右下角找到小手机图标。':'悬浮按钮目前关闭；魔法棒入口仍可使用。';
    const recovery=document.createElement('div');recovery.className='gujiguji-host-recovery';
    const heading=document.createElement('strong');heading.textContent='恢复与维护';
    const themeReset=document.createElement('button');themeReset.type='button';
    themeReset.className='menu_button menu_button_icon';themeReset.textContent='恢复默认主题';
    themeReset.addEventListener('click',restoreDefaultThemeFromHost);
    const passwordReset=document.createElement('button');passwordReset.type='button';
    passwordReset.className='menu_button menu_button_icon';passwordReset.textContent='重置小手机密码';
    passwordReset.addEventListener('click',resetPhonePasswordFromHost);
    const help=document.createElement('small');help.id='gujiguji-host-recovery-status';
    help.textContent='两个入口互不影响，不会清空故事存档。默认主题始终保留。';
    recovery.append(heading,themeReset,passwordReset,help);
    controls.append(open,label,note,recovery);drawer.append(header,controls);panel.append(drawer);host.append(panel);
    extensionSettingsPanel=panel;
    return true;
}

function makeUI() {
    const container = document.createElement('div');
    container.id = ROOT_ID;
    container.innerHTML = `
      <dialog class="lp-panel" aria-label="咕机" aria-modal="true">
        <header class="lp-header">
          <button type="button" class="lp-back" data-lp="back" aria-label="返回上一层" hidden><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button>
          <div class="lp-heading"><div class="lp-title" data-lp="title">咕机</div>
               <div class="lp-subtitle" data-lp="subtitle">故事中的小手机</div></div>
          <button type="button" class="lp-header-menu lp-album-header-options" data-lp="albumOptions" aria-label="相册说明与设置" hidden>···</button>
          <button type="button" class="lp-header-menu lp-group-header-options" data-lp="groupOptions" aria-label="群聊设置" hidden>···</button>
          <button type="button" class="lp-header-menu" data-lp="chatMenu" aria-label="聊天设置" hidden>···</button>
          <button type="button" class="lp-close" data-lp="close" aria-label="关闭咕机">×</button>
        </header>
        <button type="button" class="lp-inline-notification lp-message-banner" data-lp="inlineNotification" aria-label="查看新消息" hidden></button>
         <div class="lp-interaction-feedback" data-lp="interactionFeedback" role="status" aria-live="polite" hidden></div>
        <section class="lp-screen lp-lock" data-lp-screen="lock" aria-label="锁屏" hidden>
          <button type="button" data-lp="lockExit" class="lp-phone-exit" aria-label="关闭手机">×</button>
          <div class="lp-lock-stage">
            <div class="lp-lock-time" data-lp="lockTime">19:50</div>
            <div class="lp-lock-date" data-lp="lockDate"></div>
            <div class="lp-lock-unlock">
              <div class="lp-lock-symbol" aria-hidden="true">♧</div>
              <div class="lp-lock-intro" data-lp="lockIntro">输入密码</div>
              <div class="lp-lock-dots" data-lp="lockDots" aria-label="密码位数"><i></i><i></i><i></i><i></i><i></i><i></i></div>
              <input data-lp="lockPin" class="lp-lock-hidden-input" type="password" inputmode="none" maxlength="6" autocomplete="off" tabindex="-1" aria-label="密码" />
              <input data-lp="lockRepeat" class="lp-lock-hidden-input" type="password" inputmode="none" maxlength="6" autocomplete="off" tabindex="-1" aria-label="确认密码" />
              <div data-lp="lockFeedback" class="lp-lock-feedback" role="status"></div>
              <div class="lp-lock-keypad" data-lp="lockKeypad" aria-label="数字密码键盘">
                <button type="button" data-lock-digit="1">1</button><button type="button" data-lock-digit="2">2</button><button type="button" data-lock-digit="3">3</button>
                <button type="button" data-lock-digit="4">4</button><button type="button" data-lock-digit="5">5</button><button type="button" data-lock-digit="6">6</button>
                <button type="button" data-lock-digit="7">7</button><button type="button" data-lock-digit="8">8</button><button type="button" data-lock-digit="9">9</button>
                <span aria-hidden="true"></span><button type="button" data-lock-digit="0">0</button><button type="button" data-lock-digit="del" aria-label="删除一位数字">⌫</button>
              </div>
              <button type="button" data-lp="lockAction" class="lp-lock-submit">解锁</button>
            </div>
            <div class="lp-lock-swipe">数字密码解锁</div>
          </div>
        </section>

        <section class="lp-screen lp-home" data-lp-screen="home" aria-label="手机桌面">
          <div class="lp-phone-status"><span>咕叽手机</span><button type="button" data-lp="homeExit" class="lp-phone-exit" aria-label="关闭手机">×</button></div>
          <div class="lp-home-widget">
            <div class="lp-home-widget-top">
              <div class="lp-home-time" data-lp="homeTime">19:50</div>
              <div class="lp-home-widget-side">
                <span data-lp="homeDate"></span>
                <span data-lp="homeScene" hidden></span>
              </div>
            </div>
            <div data-lp="homeCharacter" class="lp-home-character"></div>
          </div>
          <button type="button" class="lp-home-search" data-lp="homeHotSearch" aria-label="查看群星热搜">#今天有什么新鲜事# <span>⌕</span></button>
          <div class="lp-desktop-wrap" data-lp="homeSwipe">
            <div class="lp-desktop-pages" data-lp="homePages"></div>
          </div>
          <div class="lp-desktop-dots" data-lp="homeDots"></div>

          <span data-lp="homeUnreadCount" hidden></span><span data-lp="homeLogCount" hidden></span>
        </section>
        <section class="lp-screen lp-weibo-screen" data-lp-screen="weibo" aria-label="群星" hidden>
          <div data-lp="weiboFeedback" class="lp-weibo-feedback" role="status"></div>
          <div class="lp-weibo-body">
            <div data-lp="weiboFeed" class="lp-weibo-feed"></div>
            <div data-lp="weiboHot" class="lp-weibo-hot" hidden></div>
            <div data-lp="weiboNearby" class="lp-weibo-nearby" hidden></div>
            <div data-lp="weiboCompose" class="lp-weibo-compose-panel" hidden>
              <h3>发布新动态</h3>
              <textarea data-lp="weiboComposeText" rows="6" maxlength="1000" placeholder="分享你的想法…"></textarea>
              <div class="lp-wb-compose-actions">
                <label class="lp-wb-compose-picker">▧ 添加图片<input type="file" data-wb-field="composePhoto" accept="image/png,image/jpeg,image/webp" hidden /></label>
                <button type="button" data-lp="weiboPublish">发布到群星</button>
              </div>
              <div data-wb-compose-preview class="lp-wb-compose-preview"></div>
            </div>
            <div data-lp="weiboMe" class="lp-weibo-me" hidden></div>
            <div data-lp="weiboDetail" class="lp-weibo-detail" hidden></div>
            <button type="button" data-lp="weiboDetailBack" class="lp-weibo-detail-back" hidden>返回列表</button>
            <div class="lp-weibo-refresh-box" data-lp="weiboRefreshBox"><button type="button" data-lp="weiboGenerate">刷新更多</button></div>
          </div>
          <nav class="lp-weibo-tabs" data-lp="weiboTabs" aria-label="群星导航">
            <button type="button" data-weibo-tab="home" class="selected">⌂<small>首页</small></button>
            <button type="button" data-weibo-tab="discover">⌕<small>发现</small></button>
            <button type="button" data-weibo-tab="nearby">◎<small>周边</small></button>
            <button type="button" data-weibo-tab="compose">＋<small>发布</small></button>
            <button type="button" data-weibo-tab="me">♙<small>我</small></button>
          </nav>
        </section>

        <section class="lp-screen lp-wallet lp-wallet-screen" data-lp-screen="wallet" aria-label="吱付宝" hidden>
          <div class="lp-wallet-main">
            <div class="lp-wallet-head">
              <div class="lp-wallet-heading"><span>💠</span><strong>吱付宝</strong></div>
              <div class="lp-wallet-caption">账户余额</div>
              <div class="lp-wallet-number">¥ <span data-lp="walletBalance">0.00</span></div>
              <button type="button" class="lp-wallet-shortcut" data-lp="walletToChat">转账 / 红包</button>
            </div>
            <details class="lp-wallet-adjust">
              <summary>调整余额</summary>
              <div class="lp-wallet-adjust-controls">
                <label for="lp-wallet-adjust-input">设定余额</label>
                <input id="lp-wallet-adjust-input" data-lp="walletAdjustInput" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0.00" />
                <button type="button" data-lp="walletSaveBalance">保存</button>
              </div>
            </details>
            <section class="lp-wallet-section" aria-label="待处理">
              <h3>待处理</h3><div data-lp="walletPending" class="lp-wallet-bills"></div>
            </section>
            <section class="lp-wallet-section" aria-label="账单">
              <h3>账单记录</h3><div data-lp="walletBills" class="lp-wallet-bills"></div>
            </section>
            <div data-lp="walletStatus" class="lp-wallet-inline-status" role="status"></div>
          </div>
        </section>
        <section class="lp-screen lp-shopping-screen" data-lp-screen="shopping" aria-label="故事购物" hidden>
          <div class="lp-shopping-content" data-lp="shoppingContent" role="region" aria-label="购物内容"></div>
          <nav class="lp-shopping-tabs" data-lp="shoppingTabs" aria-label="购物导航">
            <button type="button" data-shopping-tab="browse" class="active"><span aria-hidden="true">⌂</span><small>浏览</small></button>
            <button type="button" data-shopping-tab="cart"><span aria-hidden="true">▣</span><small>购物车</small></button>
            <button type="button" data-shopping-tab="me"><span aria-hidden="true">♙</span><small>我</small></button>
          </nav>
        </section>
        <section class="lp-screen lp-takeout-screen" data-lp-screen="takeout" aria-label="故事外卖" hidden>
          <div class="lp-takeout-content" data-lp="takeoutContent" role="region" aria-label="外卖内容"></div>
          <nav class="lp-takeout-tabs" data-lp="takeoutTabs" aria-label="外卖导航">
            <button type="button" data-takeout-tab="browse" class="active"><span aria-hidden="true">⌂</span><small>浏览</small></button>
            <button type="button" data-takeout-tab="cart"><span aria-hidden="true">▣</span><small>购物车</small></button>
            <button type="button" data-takeout-tab="me"><span aria-hidden="true">♙</span><small>我</small></button>
          </nav>
        </section>
        <section class="lp-screen lp-album-screen" data-lp-screen="album" aria-label="故事相册" hidden>
          <div data-lp="albumContent" class="lp-album-content"></div>
        </section>
        <section class="lp-screen lp-group-screen" data-lp-screen="groups" aria-label="群聊" hidden>
          <div data-lp="groupsContent" class="lp-group-content"></div>
        </section>
        <section class="lp-screen lp-share-screen" data-lp-screen="sharePicker" aria-label="分享群星动态" hidden>
          <div data-lp="shareTargets" class="lp-share-targets"></div>
        </section>
        <section class="lp-screen lp-share-screen" data-lp-screen="shareViewer" aria-label="分享详情" hidden>
          <div data-lp="sharePreview" class="lp-share-preview"></div>
        </section>
        <section class="lp-screen lp-chatlist" data-lp-screen="chatList" aria-label="消息列表" hidden>
          <div class="lp-list-body">
            <div data-lp="recentChats"></div>
          </div>
          <nav class="lp-tabbar" aria-label="咕叽聊导航">
            <button data-lp-open="chatList" type="button">消息</button>
            <button data-lp-open="contacts" type="button">通讯录</button>
            <button data-lp-open="discover" type="button">朋友圈</button>
            <button data-lp-open="me" type="button">我</button>
          </nav>
        </section>
        <section class="lp-screen lp-chatlist" data-lp-screen="contacts" aria-label="通讯录" hidden>
          <div class="lp-list-body">
            <button type="button" class="lp-list-action" data-lp-open="requests"><span>✉</span><span>新的朋友</span><span data-lp="requestBadge" class="lp-friend-request-badge" hidden></span></button>
            <button type="button" class="lp-list-action" data-lp-open="groups"><span>＋</span><span>创建／查看群聊</span></button>
            <button type="button" class="lp-list-action" data-lp-open="addNpc"><span>＋</span><span>添加联系人</span></button>
            <div class="lp-list-heading">好友</div>
            <div data-lp="contactsList"></div>

          </div>
          <nav class="lp-tabbar" aria-label="咕叽聊导航">
            <button data-lp-open="chatList" type="button">消息</button>
            <button data-lp-open="contacts" type="button">通讯录</button>
            <button data-lp-open="discover" type="button">朋友圈</button>
            <button data-lp-open="me" type="button">我</button>
          </nav>
        </section>
        <section class="lp-screen lp-chatlist" data-lp-screen="roleFriends" aria-label="角色好友列表" hidden>
 <div class="lp-list-body lp-role-friends-page">
  <label class="lp-role-friend-label">选择角色<select data-lp="roleFriendsOwner"></select></label>
  <div data-lp="roleFriendsContent"></div>
  <div data-lp="roleFriendsStatus" role="status" aria-live="polite"></div>
 </div>
</section>
<section class="lp-screen lp-chatlist" data-lp-screen="momentHistory" aria-label="历史朋友圈" hidden>
          <div class="lp-list-body lp-moment-history">
            
            <label data-lp="momentHistoryOwnerLabel">发布人物<select data-lp="momentHistoryOwner"></select></label>
            <label>发布时间（手动补录）<input data-lp="momentHistoryTime" type="datetime-local" /></label>
            <label>朋友圈正文<textarea data-lp="momentHistoryText" rows="3" maxlength="1000" placeholder="写一条已发生的过去动态"></textarea></label>
            <label>配图（可选）<input type="file" data-lp="momentHistoryPhoto" accept="image/png,image/jpeg,image/webp" /></label>
            <div data-lp="momentHistoryPhotoPreview" class="lp-moment-history-photo-preview"></div>
            <button type="button" data-lp="momentHistoryRemovePhoto">移除补录配图</button>
            <button type="button" data-lp="momentHistoryManual">手动补录这条朋友圈</button>
            <label>AI 生成方式<select data-lp="momentHistoryMode"><option value="single">指定人物</option><option value="random">随机已有联系人</option></select></label>
            <label>AI 生成额外要求<textarea data-lp="momentHistoryInstructions" rows="3" placeholder="例如生成三条日常朋友圈，言行符合人物设定，不虚构重大事件"></textarea></label>
            <label>一次生成几条<select data-lp="momentHistoryCount"><option value="1">1 条</option><option value="3" selected>3 条</option><option value="5">5 条</option></select></label>
            <button type="button" data-lp="momentHistoryGenerate">按要求生成过去的朋友圈（一次 API 调用）</button>
            <div data-lp="momentHistoryStatus" role="status" aria-live="polite"></div>
            <div data-lp="momentHistoryList" class="lp-moment-history-list"></div>
          </div>
        </section>
        <section class="lp-screen lp-chatlist lp-social-screen" data-lp-screen="discover" aria-label="发现" hidden>
  <div class="lp-list-body lp-discover">
    <div class="lp-moment-cover-card">
      <button type="button" data-lp="momentCamera" class="lp-moment-camera" aria-label="发布朋友圈" title="发布朋友圈"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="3.2"/></svg></button>
      <label class="lp-moment-cover-background" title="更换朋友圈封面">
        <img data-lp="momentCoverImage" alt="朋友圈封面" />
        <span>✎ 更换封面</span>
        <input data-lp="momentCoverUpload" type="file" accept="image/png,image/jpeg,image/webp" hidden />
      </label>
      <div class="lp-moment-cover-person">
        <strong data-lp="momentCoverName"></strong>
        <img data-lp="momentCoverAvatar" alt="我的朋友圈头像" />
      </div>
    </div>
    <div class="lp-moments-composer" data-lp="momentComposer" hidden>
      <div class="lp-moments-caption">分享这一刻</div>
      <textarea data-lp="momentsText" rows="3" maxlength="1000" placeholder="写点什么，或分享一张照片…"></textarea>
      <div class="lp-moments-preview" data-lp="momentsPreview"></div>
      <div class="lp-moments-compose-actions">
        <label class="lp-moment-addphoto">▣ 添加图片<input data-lp="momentImageUpload" type="file" accept="image/png,image/jpeg,image/webp" hidden /></label>
        <button data-lp="momentRemovePhoto" type="button" class="lp-moment-remove-photo">移除图片</button>
        <button data-lp="momentsPost" type="button">发布动态</button>
      </div>
    </div>
    <div data-lp="momentFeedback" class="lp-inline-status" role="status" aria-live="polite"></div>
    <div class="lp-moments-feed" data-lp="momentsFeed"></div>
  </div>
  <nav class="lp-tabbar" aria-label="咕叽聊导航">
  <button data-lp-open="chatList" type="button">消息</button>
  <button data-lp-open="contacts" type="button">通讯录</button>
  <button data-lp-open="discover" type="button">朋友圈</button>
  <button data-lp-open="me" type="button">我</button>
</nav>
</section>
<section class="lp-screen lp-chatlist lp-social-screen" data-lp-screen="me" aria-label="我" hidden>
  <div class="lp-list-body lp-me-page">
    <div class="lp-me-hero">
      <label class="lp-me-avatar-wrap" title="更换头像">
        <span data-lp="myAvatarFallback" class="lp-me-avatar-fallback" aria-hidden="true">U</span>
        <img data-lp="myAvatar" class="lp-me-avatar" alt="当前用户头像" />
        <span>更换</span>
        <input data-lp="myAvatarUpload" class="lp-me-avatar-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" />
      </label>
      <div class="lp-me-profile"><button type="button" class="lp-me-name-edit" data-lp="myNameEdit" title="修改咕叽聊名字"><strong data-lp="myIdentity"></strong> <span aria-hidden="true">✎</span></button>
        <button type="button" data-lp="myBioEdit" class="lp-me-bio" data-lp-bio="self"><span data-lp="myBio">编辑个性签名</span></button>
      </div>
    </div>
    <div data-lp="myAvatarStatus" class="lp-me-avatar-status" role="status" aria-live="polite"></div>
    <div class="lp-me-links lp-social-nav-list">
      <button type="button" data-lp-open="meProfile">▤ 个人资料 <span aria-hidden="true">›</span></button>
      <button type="button" data-lp-open="momentHistory">◉ 历史朋友圈 <span aria-hidden="true">›</span></button>
      <button type="button" data-lp-open="roleFriends">♧ 角色好友列表 <span aria-hidden="true">›</span></button>
      <button type="button" data-lp-open="meSettings">⚙ 设置 <span aria-hidden="true">›</span></button>
      
      
      
    </div>
  </div>
  <nav class="lp-tabbar" aria-label="咕叽聊导航">
  <button data-lp-open="chatList" type="button">消息</button>
  <button data-lp-open="contacts" type="button">通讯录</button>
  <button data-lp-open="discover" type="button">朋友圈</button>
  <button data-lp-open="me" type="button">我</button>
</nav>
</section>
<section class="lp-screen lp-chatlist" data-lp-screen="meProfile" aria-label="我的资料" hidden>
 <div class="lp-list-body lp-me-page lp-persona-page"><section class="lp-me-section lp-me-persona-full"><h3>个人设定</h3><div data-lp="myPersona" class="lp-persona-description"></div></section>

 </div>
</section>
<section class="lp-screen lp-chatlist" data-lp-screen="meSettings" aria-label="咕叽聊设置" hidden>
 <div class="lp-list-body lp-me-page"><h3>咕叽聊设置</h3>    <div class="lp-me-notification-setting">
      <label><input type="checkbox" data-lp="messageBannerToggle" checked />
       <span><strong>新消息横幅提醒</strong><small>角色私聊和朋友圈动态：手机内或酒馆正文页面顶部提醒</small></span>
      </label>
      <div data-lp="messageBannerStatus" class="lp-me-notification-note" role="status">开启后可点击横幅查看对应内容。</div>
    </div>
    <details class="lp-me-section">
      <summary>语音消息</summary>
      <label class="lp-checkline"><input type="checkbox" data-lp="voiceAutoTranscribe" /> 自动将音频转为文字</label>
      <label class="lp-checkline"><input type="checkbox" data-lp="voiceAutoSynthesize" /> 自动合成虚拟语音</label>
      <button type="button" data-lp="voiceSavePreferences">保存语音偏好</button>
    </details>
    <details class="lp-me-section lp-autonomy" open>
      <summary>角色自主活动 <span>消息与朋友圈频率</span></summary>
      <p>可独立设置角色和 NPC 自主私聊、朋友圈的间隔。默认关闭；仅酒馆页面运行时检查，不会在应用被关闭后后台生成。</p>
      <div class="lp-autonomy-grid">
        <label>主动私聊<select data-lp="autoMessagesMode"><option value="off">关闭</option><option value="fixed">固定周期</option><option value="random">指定天数内随机一次</option></select></label>
        <label>间隔（天）<input data-lp="autoMessagesDays" type="number" min="0.04" max="30" step="0.5" value="3" /></label>
        <label>朋友圈动态<select data-lp="autoMomentsMode"><option value="off">关闭</option><option value="fixed">固定周期</option><option value="random">指定天数内随机一次</option></select></label>
        <label>间隔（天）<input data-lp="autoMomentsDays" type="number" min="0.04" max="30" step="0.5" value="3" /></label>
      </div>
      <p>生成角色朋友圈时，动态正文和评论共用一次模型请求。</p>
      <div class="lp-autonomy-divider"></div>
      <label class="lp-checkline"><input data-lp="relationAutoSync" type="checkbox" checked /> 根据正文同步好友关系和申请</label>
      <label class="lp-checkline"><input data-lp="phoneInPast" type="checkbox" /> 小手机时间早于主线：暂停关系同步及正文记忆读取</label>
      <label class="lp-checkline"><input data-lp="characterRequests" type="checkbox" /> 交换联系方式后，允许角色自主决定是否申请好友（额外消耗一次模型请求）</label>
      <label class="lp-checkline"><input data-lp="momentInteractions" type="checkbox" /> 为新动态自动补互动（默认关闭，每条最多四位。玩家发表评论后，角色回复另用一次模型请求）</label>
      <div class="lp-autonomy-status" data-lp="autonomyStatus"></div>
      <div class="lp-autonomy-buttons">
        <button data-lp="saveAutonomy" type="button">保存活动设置</button>
        <button data-lp="rescanRelations" type="button">重新检查主线关系</button>
        <button data-lp="testAutonomy" type="button">立即测试主动私聊</button>
      </div>
      <div class="lp-autonomy-feedback" data-lp="autonomyFeedback" role="status" aria-live="polite"></div>
    </details>
</div>
</section>
<!-- Legacy sticker controls remain inaccessible for compatibility; the resource UI is in 世界相册／表情包. -->
<div hidden style="display:none" aria-hidden="true">    <details class="lp-me-section">
      <summary>我的表情包 <span>上传与管理</span></summary>
      <label class="lp-sticker-uploader">添加图片 <input data-lp="stickerUpload" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple /></label>
      <label class="lp-sticker-uploader">导入整包 ZIP / JSON，或图片＋CSV 目录 <input data-lp="stickerPackUpload" type="file" accept=".zip,.json,.csv,image/png,image/jpeg,image/webp,image/gif" multiple /></label>
      <p class="lp-settings-hint">支持「表情包目录.csv」的内容、用途、相对路径自动备注。一次批量保存，现有表情包不会被覆盖；为避免手机崩溃，限制100张及图片数据总量。</p>
      <div data-lp="stickerStatus" role="status"></div>
      <div data-lp="stickerLibrary" class="lp-sticker-library"></div>
    </details>
</div>
<section class="lp-screen lp-chatlist" data-lp-screen="requests" aria-label="新的朋友" hidden>
          <div class="lp-list-body">
            <div class="lp-list-heading">好友申请</div>
            <div data-lp="requestsList"></div>
          </div>
        </section>
        <section class="lp-screen lp-chatlist" data-lp-screen="discoverNpc" aria-label="从设定中发现人物" hidden>
          <div class="lp-list-body lp-npc-discovery">
            <h2>从当前设定中发现人物</h2>
            <p>任选本地规则检索（免费）或 AI 智能检索（一次 API 请求）。结果保存到当前角色卡，并同步供咕叽聊、群星及该角色卡其他聊天读取；添加联系人仍须勾选确认。</p>

            <label>额外选择一本世界书（可选）
              <select data-lp="npcWorldSelect"></select>
            </label>
            <button type="button" data-lp="npcScanButton">本地规则检索（不调用 API）</button>
            <button type="button" data-lp="npcAiScanButton">AI 智能检索（调用一次 API）</button>
            <button type="button" class="lp-npc-clear-scan" data-lp="npcClearScanButton">清空角色卡共享检索结果</button>
            <div class="lp-npc-scan-state" data-lp="npcScanState" role="status" aria-live="polite"></div>
            <div class="lp-npc-candidates" data-lp="npcCandidates"></div>
            <button type="button" data-lp="npcSaveCandidates">添加勾选的 NPC</button>
          </div>
        </section>
        <section class="lp-screen lp-chatlist" data-lp-screen="addNpc" aria-label="添加联系人" hidden>
          <div class="lp-list-body lp-npc-editor">
            <div class="lp-add-primary" data-lp="addPrimaryContactCard" hidden>
              <div class="lp-add-primary-info">
                <span>当前角色</span>
                <button type="button" data-lp="viewPrimaryContact" aria-label="查看当前角色资料"></button>
                <span data-lp="primaryContactState"></span>
              </div>
              <button type="button" data-lp="addPrimaryFriend" hidden>添加好友</button>
            </div>
            <div data-lp="storyPeopleList"></div>
            <button type="button" class="lp-npc-discover-button" data-lp-open="discoverNpc">从角色设定／世界书扫描人物</button>
            <h2>手动创建 NPC</h2>
            <label>姓名<input data-lp="npcName" type="text" maxlength="60" placeholder="NPC 姓名" /></label>
            <label>人物关系<input data-lp="npcRelation" type="text" maxlength="180" placeholder="填写人物关系" /></label>
            <label>人物设定<textarea data-lp="npcDescription" maxlength="3500" rows="6" placeholder="填写或粘贴角色卡、世界书里的 NPC 设定"></textarea></label>
            <button type="button" data-lp="addNpcSave">创建联系人</button>
            <div class="lp-inline-status" data-lp="npcStatus" role="status" aria-live="polite"></div>
          </div>
        </section>
        <section class="lp-screen lp-profile" data-lp-screen="profile" aria-label="联系人个人主页" hidden>
           <div class="lp-profile-summary-card">
            <div class="lp-profile-hero">
              <button type="button" class="lp-profile-avatar-button" data-lp="profileAvatarAction" aria-label="编辑此联系人的头像" title="点击更换角色头像">
                <img data-lp="profileAvatar" alt="角色头像" class="lp-profile-avatar" />
                <span class="lp-profile-avatar-mark" aria-hidden="true">✎</span>
              </button>
              <div class="lp-profile-identity">
                <strong data-lp="profileName"></strong>
                
                <button type="button" class="lp-profile-bio-button" data-lp="profileBioEdit"><span data-lp="profileBio">编辑个性签名</span></button>
              </div>
            </div>
            <button type="button" class="lp-profile-role-button" data-lp="profileRoleOpen">
              <span>▤　查看角色设定</span><span aria-hidden="true">›</span>
            </button>
          </div>

 <div class="lp-profile-card"><button type="button" class="lp-profile-chat" data-lp-open="chat">进入聊天</button></div>
 <div class="lp-profile-card"><button type="button" class="lp-profile-chat" data-lp="contactVoice">语音音色</button></div>
 <div class="lp-profile-card"><div class="lp-profile-card-title">朋友圈</div><div data-lp="contactMomentList" class="lp-contact-moments"></div></div>
</section>
<section class="lp-screen lp-profile" data-lp-screen="contactManage" aria-label="管理联系人资料" hidden>
 <h3>管理联系人资料</h3><div class="lp-profile-card"><span data-lp="friendLabel" class="lp-profile-state"></span></div>
           <div class="lp-profile-card lp-profile-action-card">
            <button type="button" class="lp-profile-chat" data-lp-open="chat">进入聊天</button>
            <div class="lp-profile-actions" data-lp="friendActions"></div>
          </div>
          <div class="lp-profile-card">
            <div class="lp-profile-card-title">你与对方的联系方式</div>
            <div class="lp-contact-evidence" data-lp="contactEvidence"></div>
            <button type="button" class="lp-contact-exchange" data-lp="contactExchange">确认剧情中已交换联系方式</button>
          </div>
          <div class="lp-profile-card">
            <details class="lp-profile-setup lp-contact-links">
              <summary>角色之间的联系方式</summary>
              <div data-lp="contactLinks"></div>
              <button type="button" data-lp="manageRoleFriends">打开角色好友列表</button>
            </details>
          </div>
          <div class="lp-profile-card">
            <div class="lp-profile-card-title">联系人管理</div>
            <details class="lp-profile-remark lp-profile-setup">
              <summary>设置联系人备注</summary>
              <label>联系人备注<input type="text" maxlength="60" data-lp="contactRemark" placeholder="备注名（可选）" /></label>
              <button type="button" data-lp="saveContactRemark">保存备注</button>
            </details>
            <details class="lp-profile-setup">
              <summary>按已有剧情设置好友关系</summary>
              <select data-lp="friendSetup" aria-label="设定当前好友状态">
                <option value="friends">已是好友</option>
                <option value="stranger">未加好友</option>
                <option value="outgoing">我已发送申请</option>
                <option value="incoming">对方向我申请</option>
                <option value="blocked">已拉黑</option>
              </select>
              <button type="button" data-lp="friendSave">保存关系设定</button>
            </details>
          </div>
          <button type="button" class="lp-delete-npc" data-lp="deleteNpc" hidden>删除此 NPC 联系人</button>
          <div class="lp-inline-status" data-lp="profileStatus" role="status" aria-live="polite"></div>

</section>
<section class="lp-screen lp-chat" data-lp-screen="chat" aria-label="聊天" hidden>
          <div class="lp-chat-error" data-lp="chatError" hidden></div>
          <div class="lp-messages" data-lp="messages" role="log" aria-label="手机聊天记录"></div>
          <div class="lp-message-actions" data-lp="messageActions" hidden>
            <button type="button" data-message-action="favorite">收藏</button>
            <button type="button" data-message-action="quote">引用</button>
            <button type="button" data-message-action="forward">转发</button>
            <button type="button" data-message-action="edit">编辑</button>
            <button type="button" data-message-action="copy">复制</button>
            <button type="button" data-message-action="saveSticker">收藏为表情包</button>
            <button type="button" data-message-action="recall">撤回</button>
            <button type="button" data-message-action="delete">删除</button>
            <button type="button" data-message-action="cancel">关闭</button>
          </div>
          <div class="lp-quoted-preview" data-lp="quotedPreview" hidden>
            <span data-lp="quotedText"></span>
            <button type="button" data-lp="cancelQuote" aria-label="取消引用">✕</button>
          </div>
          <input type="file" accept="image/png,image/jpeg,image/webp" data-lp="chatImageInput" multiple hidden />
          <div class="lp-photo-draft" data-lp="chatPhotoPreview" hidden></div>
          <div class="lp-payment-panel" data-lp="paymentPanel" hidden>
            <div class="lp-payment-panel-head"><strong data-lp="paymentTitle">转账</strong><button type="button" data-lp="paymentClose" aria-label="关闭">×</button></div>
            <label>类型 <select data-lp="paymentKind">
              <option value="transfer">转账</option>
              <option value="redpacket">红包</option>
            </select></label>
            <label>金额 <input type="number" data-lp="paymentAmount" step="0.01" min="0.01" inputmode="decimal" placeholder="0.00" /></label>
            <label>备注 <input type="text" data-lp="paymentNote" maxlength="120" placeholder="添加备注（选填）" /></label>
            <div class="lp-payment-panel-foot"><small data-lp="paymentBalance">可用余额</small><button type="button" data-lp="paymentSend">确认发送</button></div>
          </div>
          <div class="lp-time-jump-hint" data-lp="timeJumpHint" role="status" hidden></div>
          <div class="lp-time-jump-panel" data-lp="timeJumpPanel" aria-label="跳转剧情时间" hidden>
            <div class="lp-time-jump-head">
              <strong>跳转剧情时间</strong>
              <button type="button" data-lp="timeJumpClose" aria-label="关闭时间跳转">×</button>
            </div>
            <div class="lp-time-jump-current" data-lp="timeJumpCurrent"></div>
            <div class="lp-time-jump-shortcuts">
              <button type="button" data-jump-amount="5" data-jump-unit="minutes">＋5 分钟</button>
              <button type="button" data-jump-amount="15" data-jump-unit="minutes">＋15 分钟</button>
              <button type="button" data-jump-amount="30" data-jump-unit="minutes">＋30 分钟</button>
              <button type="button" data-jump-amount="1" data-jump-unit="hours">＋1 小时</button>
              <button type="button" data-jump-amount="3" data-jump-unit="hours">＋3 小时</button>
              <button type="button" data-jump-amount="1" data-jump-unit="days">＋1 天</button>
              <button type="button" data-jump-amount="3" data-jump-unit="days">＋3 天</button>
            </div>
            <div class="lp-time-jump-custom">
              <label for="lp-time-jump-amount">自定义</label>
              <input type="number" min="1" max="525600" step="1" value="10" inputmode="numeric" id="lp-time-jump-amount" data-lp="timeJumpAmount" aria-label="跳转时间数量" />
              <select data-lp="timeJumpUnit" aria-label="跳转时间单位">
                <option value="minutes">分钟</option>
                <option value="hours">小时</option>
                <option value="days">天</option>
              </select>
              <button type="button" data-lp="timeJumpApply">确定</button>
            </div>
            <p>立即调整故事时间，不会定时发送，也不会修改以前的消息；下一条消息使用新时间。</p>
          </div>
          <div class="lp-composer lp-composer-row">
            <button type="button" class="lp-tool-btn lp-voice-toggle" data-lp="voiceToggle" aria-label="语音输入" aria-pressed="false" title="切换至语音输入">${composerIconMarkup('wave')}</button>
            <textarea data-lp="input" rows="1" placeholder="发送消息" aria-label="手机消息内容"></textarea>
            <button type="button" class="lp-tool-btn" data-chat-tool="emoji" aria-label="表情包" title="表情包">${composerIconMarkup('emoji')}</button>
            <button type="button" class="lp-tool-btn" data-chat-tool="more" aria-label="更多功能" title="更多功能">${composerIconMarkup('more')}</button>
            <button type="button" class="lp-composer-action" data-lp="send" data-compose-action="generate" aria-label="生成角色回复" title="生成角色回复" disabled>${composerIconMarkup('generate')}${composerIconMarkup('send')}</button>
          </div>
          <div class="lp-emoji-panel" data-lp="emojiPanel" hidden></div>
          <div class="lp-more-panel" data-lp="morePanel" hidden>
            <button type="button" data-chat-tool="photo">相册</button>
            <button type="button" data-chat-tool="call">电话</button>
            <button type="button" data-chat-tool="transfer">转账</button>
            <button type="button" data-chat-tool="redpacket">红包</button>
            <button type="button" data-chat-tool="location">定位</button>
            <button type="button" data-chat-tool="time">跳转时间</button>
            <button type="button" data-chat-tool="favorites">收藏</button>
            <button type="button" data-chat-tool="files">文件</button>
          </div>
        </section>
        <section class="lp-screen lp-chatlist" data-lp-screen="chatLibrary" aria-label="聊天收藏与文件" hidden>
          <div class="lp-list-body lp-chat-library">
            <div class="lp-library-files" data-lp="libraryFiles" hidden>
              <section class="lp-media-form-card" aria-labelledby="guji-device-files-title">
                <h3 id="guji-device-files-title">从设备发送</h3>
                <label class="lp-library-picker">
                  <span class="lp-library-picker-icon" aria-hidden="true">▤</span>
                  <span><strong>选择真实文件</strong><small>最大 1 MB · 作为附件发送</small></span>
                  <span class="lp-library-picker-arrow" aria-hidden="true">›</span>
                  <input type="file" data-lp="libraryFileInput" />
                </label>
                <label class="lp-library-picker">
                  <span class="lp-library-picker-icon lp-library-picker-audio" aria-hidden="true">♪</span>
                  <span><strong>发送音频为语音</strong><small>最大 2 MB · 作为语音消息发送</small></span>
                  <span class="lp-library-picker-arrow" aria-hidden="true">›</span>
                  <input type="file" accept="audio/*" data-lp="libraryAudioInput" />
                </label>
              </section>
              <section class="lp-media-form-card" aria-labelledby="guji-virtual-file-title">
                <h3 id="guji-virtual-file-title">虚拟文件</h3>
                <label class="lp-media-field">文件名称<input type="text" data-lp="libraryFileName" maxlength="160" placeholder="例如 行程表.pdf" /></label>
                <label class="lp-media-field">文件描述<textarea data-lp="libraryFileDescription" maxlength="1000" rows="3" placeholder="写下文件内容或用途"></textarea></label>
                <button type="button" class="lp-media-form-action" data-lp="libraryFileSend">发送虚拟文件</button>
              </section>
            </div>
            <div data-lp="libraryEntries"></div>
          </div>
        </section>
        <section class="lp-screen lp-chatlist" data-lp-screen="chatOptions" aria-label="聊天设置" hidden>
 <div class="lp-list-body lp-options-body lp-social-nav-list">
  <h3>聊天设置</h3>
  <button type="button" data-lp-open="chatRecords">▤ 管理聊天记录 <span>导入、导出、复制、清空、删除　›</span></button>
  <button type="button" data-lp-open="profile">♙ 查看联系人资料 <span>个人主页、签名与朋友圈　›</span></button>
  <button type="button" data-lp-open="contactManage">⚙ 管理联系人资料 <span>备注、联系方式、好友关系　›</span></button>
 </div>
</section>
<section class="lp-screen lp-chatlist" data-lp-screen="chatRecords" aria-label="管理聊天记录" hidden>
 <div class="lp-list-body lp-options-body"><h3>管理聊天记录</h3>            <button type="button" data-lp="exportChat">导出聊天记录 JSON</button>
            <button type="button" data-lp="copyChat">复制聊天记录 JSON</button>
            <label class="lp-option-file">导入聊天记录 JSON<input type="file" accept="application/json,.json" data-lp="importChat" /></label>
            <button type="button" data-lp="clearChat">清空聊天记录</button>
            <button type="button" data-lp="deleteChat" class="lp-danger-action">删除会话</button>
            <div class="lp-settings-status" data-lp="status" role="status" aria-live="polite"></div>
</div>
</section>
<section class="lp-screen lp-settings" data-lp-screen="settings" aria-label="设置" hidden>
          <div class="lp-settings-menu" data-lp="settingsMenu">
            <p class="lp-settings-menu-intro">管理当前故事存档与小手机的各项功能</p>
            <div class="lp-settings-menu-list">
              <button type="button" class="lp-settings-nav" data-settings-nav="system"><span>系统设置<small>锁屏密码、故事时钟、打开方式</small></span><b>›</b></button>
              <button type="button" class="lp-settings-nav" data-settings-nav="api"><span>API 连接<small>全局默认、各应用独立配置、已存连接</small></span><b>›</b></button>
              <button type="button" class="lp-settings-nav" data-settings-nav="presets"><span>预设与世界书<small>预设选择、世界书条目与触发</small></span><b>›</b></button>
              <button type="button" class="lp-settings-nav" data-settings-nav="chat"><span>聊天方式<small>消息显示与分条行为</small></span><b>›</b></button>
              <button type="button" class="lp-settings-nav" data-settings-nav="voice"><span>语音服务<small>音频合成与转写服务商</small></span><b>›</b></button>
              <button type="button" class="lp-settings-nav lp-settings-nav-disabled" disabled aria-disabled="true" title="世界观切换"><span>世界观<small>世界观切换</small></span><b>›</b></button>
              <button type="button" class="lp-settings-nav" data-settings-nav="tutorial"><span>使用教程<small>从添加联系人开始，了解各应用怎么用</small></span><b>›</b></button>
            </div>
          </div>
          <div class="lp-settings-category" data-settings-category="system" hidden>
          <h2>系统设置</h2>
          <label class="lp-entry-option"><input type="checkbox" data-lp="lockEnabled" checked /> 开启锁屏与密码</label>
          <button type="button" class="lp-settings-link" data-lp="lockSaveEnabled">保存锁屏设置</button>
          <details class="lp-password-change">
            <summary>修改解锁密码</summary>
            <label>旧密码 <input data-lp="lockOldPin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" /></label>
            <label>新密码（4～6位） <input data-lp="lockNewPin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" /></label>
            <label>确认新密码 <input data-lp="lockConfirmPin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" /></label>
            <button type="button" class="lp-settings-link" data-lp="lockChangePin">保存新密码</button>
            <p data-lp="lockChangeFeedback" role="status"></p>
          </details>

          <h3>故事时钟</h3>
          <label class="lp-field">时间流动<select data-lp="clockMode">
            <option value="always">与现实同步，关闭手机继续流动</option>
            <option value="open">仅在打开小手机时流动</option>
            <option value="custom">自定义流速</option>
          </select></label>
          <div data-lp="clockCustomFields" class="lp-clock-custom" hidden>
            <label>1 现实分钟 = <input type="number" data-lp="clockRate" min="0.1" max="120" step="0.1" value="5" /> 剧情分钟</label>
            <label class="lp-entry-option"><input type="checkbox" data-lp="clockContinueClosed" /> 关闭小手机后继续流动</label>
          </div>
          <button type="button" data-lp="clockSave" class="lp-settings-link">保存时间设置</button>
          <p class="lp-settings-hint">剧情时间仍可通过日历或聊天快捷跳转单独调整，跨午夜会自动更新日期。</p>
          <h3>打开方式</h3>
          <label class="lp-entry-option"><input type="checkbox" data-lp="floatingLauncher" /> 显示悬浮按钮</label>
          </div>
          <div class="lp-settings-category lp-voice-services" data-settings-category="voice" data-lp="voiceProviders" hidden>
            <p class="lp-settings-hint">安装并注册服务商后，可发送文字或音频进行合成与转写。虚拟语音自带文字。</p>
            <section class="lp-media-form-card" aria-labelledby="guji-tts-title">
              <h3 id="guji-tts-title">文本转语音 <small>TTS</small></h3>
              <label class="lp-media-field lp-media-select">服务商<select data-voice-provider="synthesize"></select></label>
              <label class="lp-media-field">模型<input type="text" data-voice-model="synthesize" placeholder="使用服务商默认模型" /></label>
              <label class="lp-media-field">服务端点<input type="url" data-voice-endpoint="synthesize" placeholder="选填 · https://…" spellcheck="false" /></label>
            </section>
            <section class="lp-media-form-card" aria-labelledby="guji-stt-title">
              <h3 id="guji-stt-title">语音转文字 <small>STT</small></h3>
              <label class="lp-media-field lp-media-select">服务商<select data-voice-provider="transcribe"></select></label>
              <label class="lp-media-field">模型<input type="text" data-voice-model="transcribe" placeholder="使用服务商默认模型" /></label>
              <label class="lp-media-field">服务端点<input type="url" data-voice-endpoint="transcribe" placeholder="选填 · https://…" spellcheck="false" /></label>
            </section>
            <button type="button" class="lp-media-form-action" data-lp="voiceSaveServices">保存语音服务</button>
          </div>
          <div class="lp-settings-category" data-settings-category="api" hidden>
          <h2>API 连接</h2>
          <p class="lp-settings-hint">可为每个应用或记忆任务单独选择连接；未覆盖的应用继承全局默认。独立请求不会切换酒馆正文当前模型。</p>
          <label class="lp-field">配置对象
            <select data-lp="apiTask">
              <option value="default">全部应用 · 默认连接</option>
              <option value="chat">咕叽聊</option>
              <option value="weibo">群星</option>
              <option value="takeout">外卖</option>
              <option value="autonomy">角色自主活动</option>
              <option value="memory">往昔 · 记忆总结</option>
            </select>
          </label>
          <p class="lp-settings-hint">仅显示需要调用模型的应用；其他本地功能不需要单独 API。</p>
          <div class="lp-settings-card" data-lp="apiInfo">当前酒馆连接</div>
          <label class="lp-field">连接方式<select data-lp="apiMode">
            <option value="follow">跟随小手机全局默认连接</option>
            <option value="inherit">直接使用酒馆当前连接</option>
            <option value="profile">使用酒馆已保存的 API 站点（URL / Key）</option>
            <option value="custom">独立 OpenAI 兼容 API</option>
          </select></label>
          <div class="lp-api-custom" data-lp="apiProfileFields" hidden>
            <label class="lp-field">选择酒馆已保存的站点（按 URL / Key 归类）<select data-lp="apiProfile"></select></label>
            <label class="lp-field">该站点可选模型<select data-lp="apiProfileModel"></select></label>
            <label class="lp-field">模型 ID（无法拉取时可选填）<input data-lp="apiProfileModelManual" type="text" autocomplete="off" placeholder="不填写则使用上方选中的模型"/></label>
            <button type="button" class="lp-settings-link" data-lp="apiReloadModels">重新读取酒馆站点及模型</button>
            <p class="lp-settings-hint" data-lp="apiProfileHint">正在读取可用连接…</p>
          </div>
          <div class="lp-api-custom" data-lp="customApiFields" hidden>
            <label class="lp-field">API 地址（以 /v1 结尾）<input data-lp="apiUrl" type="url" placeholder="https://example.com/v1" autocomplete="off"/></label>
            <label class="lp-field">模型名称<input data-lp="apiModel" type="text" placeholder="模型 ID" autocomplete="off"/></label>
            <label class="lp-field">API 密钥（仅本次页面）<input data-lp="apiKey" type="password" placeholder="输入新密钥" autocomplete="new-password"/></label>
            <div class="lp-api-key-state" data-lp="apiKeyState"></div>
          </div>
          <button type="button" class="lp-settings-link" data-lp="saveApi">保存 API 配置</button>
          <button type="button" class="lp-settings-link" data-lp="apiTest">测试当前选定的连接</button>
          </div>
          <div class="lp-settings-category" data-settings-category="chat" hidden>
          <h2>聊天方式</h2>
          <select data-lp="messageStyle" aria-label="消息显示方式"><option value="natural">自然即时聊天 · 可连续分条</option><option value="unrestricted">自由文本 · 不自动拆分</option></select>
          <button type="button" class="lp-settings-link" data-lp="saveMessageStyle">保存聊天方式</button>
          </div>
          <div class="lp-settings-category" data-settings-category="presets" hidden>
          <h2>预设条目</h2>
          <select data-lp="presetSource" aria-label="选择预设"></select>
          <p class="lp-settings-hint" data-lp="presetInfo"></p>
          <button type="button" class="lp-settings-link" data-lp="openPresetPicker">打开条目列表 · 搜索与勾选</button>
          <h2>选择世界书（可多选）</h2>
          <div class="lp-worldbook-list" data-lp="worldBookList" aria-label="可用世界书多选列表"></div>
          <button type="button" class="lp-settings-link" data-lp="openWorldPicker">管理已选世界书的条目（0 本）</button>
          <p class="lp-settings-hint">勾选一本世界书后，默认启用书中原本允许的条目，并在聊天时按关键词触发；可进条目列表单独关闭。暂停某本书不删除已保存的勾选。单次世界书注入限约 12,000 字符。</p>
          <button type="button" class="lp-settings-link" data-lp="saveSelections">保存预设与世界书配置</button><button type="button" class="lp-settings-link" data-lp="restoreAutoSelections">恢复自动同步</button>
          <div class="lp-settings-status" data-lp="selectionSaveStatus" role="status" aria-live="polite"></div>
          </div>
          <div class="lp-settings-category lp-tutorial" data-settings-category="tutorial" hidden>
            <details class="lp-tutorial-card" open>
              <summary>第一次使用</summary>
              <ol>
                <li>在酒馆打开单人角色聊天存档，从魔法棒菜单进入「咕机」。</li>
                <li>打开「咕叽聊 → 通讯录 → 添加联系人」，点当前角色旁的「添加好友」，然后在「新的朋友」同意申请。也可以从角色设定和世界书检索 NPC，或手动创建。</li>
                <li>打开会话后，可以连续发送几条消息，再点「生成」请角色回复。生成默认沿用酒馆连接，也可以在「设置 → API 连接」为各应用单独配置。</li>
              </ol>
            </details>
            <details class="lp-tutorial-card">
              <summary>咕叽聊与朋友圈</summary>
              <p>长按消息可引用、撤回或管理，点击语音气泡查看文字。私聊里的「＋ → 电话」可模拟拨号，通讯录里可以创建群聊。朋友圈在咕叽聊底栏，点右上角相机发布图文。角色自主私聊和发动态可在「我 → 设置」配置。</p>
            </details>
            <details class="lp-tutorial-card">
              <summary>往昔与正文互通</summary>
              <p>从手机桌面打开「往昔」，点「总结未整理的聊天」生成会话记忆，或点「写记忆」手动记录。记忆可按会话筛选、搜索、编辑和置顶。在「记忆设置」调整自动总结、读取正文及记忆注入。</p>
            </details>
            <details class="lp-tutorial-card">
              <summary>手机上的其他应用</summary>
              <ul>
                <li><strong>群星</strong>可浏览、关注角色和生成帖子。<strong>相册</strong>可管理照片和聊天表情包。</li>
                <li><strong>吱付宝</strong>可查看余额和账单。<strong>购物</strong>与<strong>外卖</strong>可在故事内创建订单。</li>
                <li><strong>日历</strong>可查看和调整剧情时间，<strong>主题</strong>可换壁纸、配色和桌面布局。</li>
              </ul>
            </details>
            <details class="lp-tutorial-card">
              <summary>存档与排查</summary>
              <p>群星账号与人物相册按角色卡共享，世界相册跨角色卡共享，聊天、群聊及互动记录按故事存档保存。聊天记录可以在会话的「聊天设置 → 管理聊天记录」导入或导出。遇到生成失败，可打开手机桌面的「运行日志」。</p>
            </details>
          </div>
          <div class="lp-settings-status" data-lp="settingsStatus" role="status" aria-live="polite"></div>
          <p class="lp-settings-hint">咕机 · v0.39.6</p>
        </section>
        <section class="lp-screen lp-settings lp-memory-screen" data-lp-screen="memory" aria-label="往昔" hidden>
          <div class="lp-memory-toolbar">
            <button type="button" class="lp-settings-link lp-memory-primary" data-lp="phoneMemoryAdd">写记忆</button>
            <button type="button" class="lp-settings-link" data-lp="phoneMemoryRun">总结未整理的聊天</button>
          </div>
          <div class="lp-memory-progress" role="status" aria-live="polite" data-lp="phoneMemoryStatus"></div>
          <button type="button" class="lp-settings-link" data-lp="phoneMemoryStop" hidden>完成这批后停止</button>
          <details class="lp-memory-preferences" data-lp="phoneMemoryPrefs">
            <summary><span aria-hidden="true">${phoneIconMarkup('settings')}</span>记忆设置</summary>
            <div class="lp-memory-preference-fields">
              <section class="lp-memory-preference-group" aria-label="总结">
              <h3>总结</h3>
              <label class="lp-entry-option"><input data-lp="phoneMemoryEnabled" type="checkbox" /> 自动总结</label>
              <label class="lp-field">总结间隔
                <select data-lp="phoneMemoryInterval">
                  <option value="1">每 1 个剧情日</option>
                  <option value="3">每 3 个剧情日</option>
                  <option value="7">每 7 个剧情日</option>
                </select>
              </label>
              <p class="lp-settings-hint" data-lp="phoneMemorySchedule"></p>
              <label class="lp-entry-option"><input data-lp="phoneMemoryInjectMainline" type="checkbox" /> 将往昔记忆注入正文</label>
              <button type="button" class="lp-settings-link" data-lp="phoneMemorySave">保存总结设置</button>
              <button type="button" class="lp-settings-link" data-lp="phoneMemoryRebuild">从头补总结</button>
              </section>
              <section class="lp-memory-preference-group" aria-label="正文互通">
              <h3>正文互通与手机上下文</h3>
              <label class="lp-field">手机历史消息条数（0 = 全部）<input type="number" min="0" step="1" data-lp="phoneHistoryLimit" value="0" /></label>
              <label class="lp-entry-option"><input type="checkbox" data-lp="readMainlineMemory" checked /> 读取正文记忆</label>
              <label class="lp-field">记忆来源<select data-lp="memorySource">
                <option value="auto">自动识别（嘎嘎小狗 → 柏宝书 → 留痕记忆）</option>
                <option value="gaga">嘎嘎小狗</option>
                <option value="baibai">柏宝书</option>
                <option value="trace">留痕记忆</option>
                <option value="off">不读取</option>
              </select></label>
              <label class="lp-entry-option"><input type="checkbox" data-lp="phoneToMainline" /> 将近期手机聊天记录注入正文</label>
              <label class="lp-entry-option"><input type="checkbox" data-lp="eventBridge" checked /> 同步已确认的交易、好友状态等事件</label>
              <button type="button" class="lp-settings-link" data-lp="saveContextSettings">保存上下文设置</button>
              </section>
            </div>
          </details>
          <section class="lp-memory-entry" data-lp="phoneMemoryEditor" aria-label="编辑记忆" hidden>
            <label class="lp-field">会话<select data-lp="phoneMemoryOwner"></select></label>
            <textarea data-lp="phoneMemoryText" maxlength="2800" placeholder="写下要记住的事" aria-label="记忆内容"></textarea>
            <div class="lp-memory-actions">
              <button type="button" data-lp="phoneMemoryEditSave">保存记忆</button>
              <button type="button" data-lp="phoneMemoryEditClose">取消</button>
            </div>
          </section>
          <div class="lp-memory-filters">
            <label class="lp-memory-search">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 4 4"/></svg>
              <input type="search" data-lp="phoneMemorySearch" placeholder="搜索记忆" aria-label="搜索记忆" />
            </label>
            <select data-lp="phoneMemoryFilter" aria-label="按会话筛选"><option value="">全部会话</option></select>
          </div>
          <div class="lp-memory-count" data-lp="phoneMemoryCount" role="status" aria-live="polite" hidden></div>
          <div data-lp="phoneMemoryList" class="lp-memory-list"></div>
          <button type="button" class="lp-settings-link" data-lp="phoneMemoryMore" hidden>查看更多</button>
        </section>
        <section class="lp-screen lp-picker" data-lp-screen="presetPicker" hidden>
          <div class="lp-picker-head" data-lp="presetPickerTitle">预设</div>
          <input class="lp-picker-search" type="search" data-lp="presetSearch" placeholder="搜索条目名称或内容" aria-label="搜索预设条目" />
          <div class="lp-picker-rows" data-lp="presetEntries"></div>
          <button type="button" class="lp-settings-link" data-lp="savePresetPicker">保存选择并返回设置</button>
        </section>
        <section class="lp-screen lp-picker" data-lp-screen="worldPicker" hidden>
          <div class="lp-picker-head" data-lp="worldPickerTitle">世界书</div>
          <div class="lp-worldbook-summary" data-lp="worldSelectionSummary"></div>
          <input class="lp-picker-search" type="search" data-lp="worldSearch" placeholder="搜索条目名称或内容" aria-label="搜索世界书条目" />
          <div class="lp-picker-rows" data-lp="worldEntries"></div>
          <button type="button" class="lp-settings-link" data-lp="saveWorldPicker">保存选择并返回设置</button>
        </section>
        <section class="lp-screen lp-calendar-screen" data-lp-screen="calendar" aria-label="故事日历" hidden>
          <div class="lp-calendar-top">
            <button type="button" data-lp="calendarPrev" aria-label="上一个时间范围">‹</button>
            <strong data-lp="calendarHeading">故事日历</strong>
            <button type="button" data-lp="calendarNext" aria-label="下一个时间范围">›</button>
          </div>
          <div class="lp-calendar-views" data-lp="calendarViews" role="group" aria-label="日历视图">
            <button type="button" data-calendar-view="year">年</button>
            <button type="button" data-calendar-view="month">月</button>
            <button type="button" data-calendar-view="week">周</button>
            <button type="button" data-calendar-view="day">日</button>
            <button type="button" data-calendar-view="agenda">日程</button>
          </div>
          <div class="lp-calendar-grid" data-lp="calendarGrid" aria-live="polite"></div>
          <div class="lp-calendar-selected-detail">
            <strong data-lp="calendarSelected">选中日期</strong>
            <span data-lp="calendarSummary">查看日期与手机聊天时间线</span>
            <div class="lp-calendar-shortcuts">
              <button type="button" data-lp="calendarStoryToday">回到剧情日</button>
              <button type="button" data-lp="calendarRealToday">现实今天</button>
            </div>
          </div>
          <div class="lp-calendar-time-editor">
            <strong>设定故事时间</strong>
            <p>浏览和选中日期不会改变剧情；只有点击保存才会更新手机故事时间。</p>
            <div class="lp-calendar-time-actions">
              <label for="lp-calendar-time">所选日期的时间</label>
              <input type="time" id="lp-calendar-time" data-lp="calendarSelectedTime" aria-label="所选日期的故事时间" />
              <button type="button" data-lp="calendarSaveTime">设为故事时间</button>
            </div>
            <details>
              <summary>精确输入日期与时间</summary>
              <input id="lp-story-time" type="datetime-local" data-lp="time" aria-label="小手机故事时间" />
              <button type="button" data-lp="calendarExactSave">保存精确时间</button>
            </details>
          </div>
        </section>
        <section class="lp-screen lp-settings" data-lp-screen="theme" aria-label="主题" hidden>
          <h2>可选主题</h2>
          <select data-lp="themePreset" aria-label="选择主题">
            <option value="swiss">琉璃繁缕（内置）</option>
            <option value="custom">自定义主题</option>
          </select>
          <div class="lp-theme-library-tools">
            <label>新主题名称／重命名 <input type="text" data-lp="themeName" maxlength="36" placeholder="例如：月下花影" /></label>
            <div class="lp-theme-button-grid">
              <button type="button" data-lp="themeSaveNamed">另存为新主题</button>
              <button type="button" data-lp="themeRename">重命名</button>
              <button type="button" data-lp="themeDelete">删除选中主题</button>
              <button type="button" data-lp="themeExport">导出 JSON</button>
            </div>
            <label>导入主题文件 <input type="file" data-lp="themeImport" accept="application/json,.json" /></label>
            <p class="lp-settings-hint" data-lp="themeFeedback" role="status">四套内置主题可直接切换，自定义主题可另存、重命名和删除。</p>
          </div>
          <div class="lp-theme-custom-colors" data-lp="themeCustomColors" hidden>
            <p>自定义六色</p>
            <div class="lp-theme-color-grid">
              <label>白色 <input type="color" data-theme-color="white" value="#ffffff"/></label>
              <label>浅蓝灰 <input type="color" data-theme-color="ice" value="#e0e8f2"/></label>
              <label>浅粉 <input type="color" data-theme-color="blush" value="#f1d6d6"/></label>
              <label>玫瑰 <input type="color" data-theme-color="rose" value="#e39f9f"/></label>
              <label>灰蓝 <input type="color" data-theme-color="slate" value="#8b9bc1"/></label>
              <label>深蓝 <input type="color" data-theme-color="navy" value="#35568a"/></label>
            </div>
            <button type="button" data-lp="themeSaveColors" class="lp-settings-link">应用自定义配色</button>
          </div>
          <h2>手机壁纸</h2>
          <label class="lp-theme-binding"><input type="checkbox" data-lp="themeBindWallpaper" />
            将壁纸绑定到当前主题（切换主题时自动切换壁纸）</label>
          <p class="lp-settings-hint">上传后同时应用在主页和锁屏；不改变其他应用的背景。</p>
          <input type="file" accept="image/png,image/jpeg,image/webp" data-lp="themeWallpaper" aria-label="选择壁纸图片" />
          <p class="lp-settings-hint" data-lp="themeWallpaperPreview"></p>
          <button type="button" class="lp-settings-link" data-lp="themeResetWallpaper">恢复默认壁纸</button>
          <h2>字体</h2>
          <select data-lp="themeFont" aria-label="选择手机字体">
            <option value="system">系统字体</option><option value="serif">衬线字体</option><option value="rounded">圆润字体</option><option value="uploaded">我上传的字体</option>
          </select>
          <label class="lp-theme-field">导入字体文件（TTF / OTF / WOFF / WOFF2，≤400 KB）
            <input type="file" data-lp="themeFontFile" accept=".ttf,.otf,.woff,.woff2" />
          </label>
          <h2>桌面和聊天布局</h2>
          <label class="lp-theme-field">桌面图标大小（22–52px）
            <input data-lp="themeDesktopIconSize" type="range" min="22" max="52" value="34" />
          </label>
          <label class="lp-theme-field">桌面行距（8–45px）
            <input data-lp="themeDesktopGap" type="range" min="8" max="45" value="25" />
          </label>
          <label class="lp-theme-field">聊天气泡圆角（6–30px）
            <input data-lp="themeBubbleRadius" type="range" min="6" max="30" value="15" />
          </label>
          <h2>自定义应用图标</h2>
          <select data-lp="themeIconTarget" aria-label="选择要修改的应用">
            <option value="chat">咕叽聊</option><option value="wallet">吱付宝</option>
            <option value="weibo">群星</option><option value="calendar">日历</option><option value="memory">往昔</option>
            <option value="settings">设置</option><option value="diagnostics">运行日志</option>
            <option value="shopping">购物</option><option value="takeout">外卖</option><option value="theme">主题</option>
          </select>
          <input type="file" data-lp="themeIconFile" accept="image/png,image/jpeg,image/webp" />
          <button type="button" data-lp="themeIconReset" class="lp-settings-link">恢复选中应用默认图标</button>
          <h2>页面外悬浮按钮图标</h2>
          <input type="file" data-lp="themeFloatingIconFile" accept="image/png,image/jpeg,image/webp" />
          <button type="button" data-lp="themeFloatingIconReset" class="lp-settings-link">恢复默认悬浮按钮</button>
          <h2>高级 CSS 美化</h2>
          <p class="lp-settings-hint">只允许针对 #st-little-phone-root 的本地 CSS，阻止扩展到酒馆页面。美化异常时可从酒馆扩展设置恢复默认主题。</p>
          <input type="file" data-lp="themeCssFile" accept=".css,text/css" />
          <p class="lp-settings-hint" data-lp="themeCssStatus">当前无自定义 CSS</p>
          <button type="button" data-lp="themeCssReset" class="lp-settings-link">停用当前 CSS 美化</button>
          <details class="lp-theme-guide"><summary>美化开发指南 · 查看类名</summary>
            <p>公开稳定类名（样式请加根选择器）：</p>
            <code>#st-little-phone-root</code>
            <code>.lp-desktop-grid · 桌面网格</code>
            <code>.lp-desktop-app-icon · 应用图标</code>
            <code>.lp-home-widget · 时间卡</code>
            <code>.lp-bubble · 聊天气泡</code>
            <code>.lp-mine .lp-bubble · 发出的消息</code>
            <code>.lp-theirs .lp-bubble · 收到的消息</code>
            <code>.lp-payment-card · 转账红包</code>
            <code>.lp-weibo-screen · 群星</code>
            <code>.lp-takeout-screen · 外卖</code>
            <button type="button" data-lp="themeCopySelectors">复制常用 CSS 选择器</button>
          </details>
          <h2>交互动画</h2>
           <label class="lp-theme-field">按钮与页面交互动画强度
             <select data-lp="interactionMotion" aria-label="交互动画强度">
               <option value="off">关闭</option>
               <option value="gentle">柔和</option>
               <option value="standard">标准</option>
             </select>
           </label>
           <p class="lp-settings-hint">所有 App 共用。若设备启用减少动态效果，将自动停用动画；文字操作反馈仍显示。</p>
           <h2>桌面翻页效果</h2>
          <select data-lp="themeDesktopEffect" aria-label="选择桌面翻页动画">
            <option value="slide">平滑滑动</option><option value="fade">淡入淡出</option>
          </select>
          <h2>桌面应用排序</h2>
          <div class="lp-desktop-sort" data-lp="desktopSortList"></div>
          <p class="lp-settings-hint">应用图标统一主题单色，桌面不使用固定应用栏。</p>
        </section>

        <section class="lp-screen lp-diagnostics" data-lp-screen="diagnostics" aria-label="运行日志与报错" hidden>
          <div class="lp-diagnostic-state" data-lp="diagnosticState" role="status" aria-live="polite">空闲</div>
          <div class="lp-diagnostic-head"><strong>本次打开页面后的记录</strong><button type="button" data-lp="copyDiagnostics">复制日志</button></div>
          <div class="lp-diagnostic-list" data-lp="diagnostics"></div>
          <button type="button" class="lp-clear-logs" data-lp="clearDiagnostics">清空本次运行日志</button>
        </section>
        <section class="lp-screen lp-relation-screen" data-lp-screen="profileRole" data-lp="profileRoleDialog" aria-label="查看角色设定" hidden>
          <div class="lp-profile-overlay-panel lp-relationship-panel">
            <div class="lp-profile-overlay-heading"><strong data-lp="profileRoleTitle">角色设定</strong><button type="button" data-lp="profileRoleClose" aria-label="关闭角色设定">×</button></div>
            <div class="lp-relation-tabs">
              <button type="button" data-lp="profileTabDetails">角色详细设定</button>
              <button type="button" data-lp="profileTabRelation">角色与你的关系</button>
            </div>
            <div data-lp="profileDetailsPane" class="lp-profile-role-content" hidden><div data-lp="profileDescription"></div></div>
            <div data-lp="profileRelationPane" class="lp-relation-form">
              <div data-lp="profileRelationNames" class="lp-relation-names"></div>
              <label class="lp-relation-radio"><input type="radio" name="lp-relation-mode" data-lp="relationAuto" value="auto" checked />自动识别</label>
              <label class="lp-relation-radio"><input type="radio" name="lp-relation-mode" data-lp="relationManual" value="manual" />手动指定</label>
              <div data-lp="relationManualFields" hidden>
                <label>当前关系<select data-lp="relationChoice">
                  <option value="unfamiliar">不熟</option><option value="acquaintance">熟人</option>
                  <option value="friend">朋友</option><option value="classmate">同学</option><option value="roommate">室友</option><option value="alumni">校友</option><option value="coworker">同事</option><option value="boss">老板</option><option value="patron">金主</option><option value="ambiguous">暧昧</option>
                  <option value="lover">恋人</option><option value="family">家人</option>
                  <option value="hostile">敌对</option><option value="enemy">仇人</option>
                  <option value="ex">前任</option><option value="crush">暗恋对象</option>
                  <option value="custom">自定义</option>
                </select></label>
                <div data-lp="relationChoiceGrid" class="lp-relation-choice-grid"></div>
                <div data-lp="relationDirectionFields" class="lp-relation-direction-fields" hidden>
                  <label><input type="radio" name="lp-role-direction" data-lp="relationDirectionChar" checked/><span data-lp="relationDirectionCharText"></span></label>
                  <label><input type="radio" name="lp-role-direction" data-lp="relationDirectionUser"/><span data-lp="relationDirectionUserText"></span></label>
                </div>
                <label data-lp="relationCustomLabel" hidden>自定义关系<input data-lp="relationCustom" maxlength="80" placeholder="填写关系名称" /></label>
              </div>
              <label>关系背景与当前阶段（选填）<textarea data-lp="relationDetails" rows="3" maxlength="800" placeholder="例如：青梅竹马；目前处于熟人阶段"></textarea></label>
              <div data-lp="relationCurrent" class="lp-relation-current"></div>
              <div data-lp="relationStatus" class="lp-relation-status" role="status"></div>
              <button type="button" data-lp="relationSave">保存所选设置</button>
              <button type="button" data-lp="relationDetect">重新自动识别</button>
            </div>
          </div>
        </section>
        <div class="lp-profile-overlay lp-profile-avatar-overlay" data-lp="profileAvatarSheet" role="dialog" aria-modal="true" aria-label="更换角色头像" hidden>
          <div class="lp-profile-avatar-options">
            <strong>管理角色头像</strong>
            <p>仅修改当前故事里这位联系人的头像，不影响酒馆原始角色卡。</p>
            <button type="button" data-lp="profileChooseAvatar">从相册选择新头像</button>
            <button type="button" data-lp="resetCharAvatar">恢复角色原头像</button>
            <button type="button" data-lp="profileAvatarCancel">取消</button>
            <input type="file" accept="image/png,image/jpeg,image/webp" data-lp="avatarCharFile" hidden />
          </div>
        </div>
      </dialog>
      <button type="button" class="lp-notification lp-message-banner" data-lp="notification" aria-label="查看新消息" hidden></button>
      `;
    return container;
}

function mount() {
    if (mounted || !document.body) return;
    lifecycleToken += 1;
    root = makeUI();
    document.body.append(root);
    const floating = document.createElement('button');
    floating.type = 'button';
    floating.id = 'gujiguji-floating-launcher';
    floating.className = 'lp-launcher';
    floating.setAttribute('popover','manual');
    const floatingIcon=document.createElement('span');
    floatingIcon.className='lp-launcher-art';
    floatingIcon.setAttribute('aria-hidden','true');
    floatingIcon.innerHTML=`<svg viewBox="0 0 48 54" xmlns="http://www.w3.org/2000/svg" focusable="false">
      <g fill="none" stroke="#61466f" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 31.5C16.5 40 13.5 44.5 9.5 46.5"/>
        <path d="M20.5 32.5C22.5 40.5 21 46 18.5 49"/>
        <path d="M27.5 32.5C27 40.5 31 46 31 49"/>
        <path d="M34.5 31.5C33 39.5 39 44 43 40.5"/>
      </g>
      <g fill="none" stroke="#dce5ff" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 31.5C16.5 40 13.5 44.5 9.5 46.5"/>
        <path d="M20.5 32.5C22.5 40.5 21 46 18.5 49"/>
        <path d="M27.5 32.5C27 40.5 31 46 31 49"/>
        <path d="M34.5 31.5C33 39.5 39 44 43 40.5"/>
      </g>
      <path d="M8.2 14.2 7.8 4.6Q7.8 2.2 10.1 3.8L17 9Q24 6.8 31 9L37.9 3.8Q40.2 2.2 40.2 4.6L39.8 14.2Q45 20.2 44.2 28.9Q43.9 33 39.3 32.5Q35.5 35.7 31.3 33Q27.4 35.7 24 33.2Q20.6 35.7 16.7 33Q12.5 35.7 8.7 32.5Q4.1 33 3.8 28.9Q3 20.2 8.2 14.2Z" fill="#dce5ff" stroke="#61466f" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M10.2 6.9 15.4 10.6 10.5 13Z" fill="#f5c6d9"/>
      <path d="M37.8 6.9 32.6 10.6 37.5 13Z" fill="#f5c6d9"/>
      <circle cx="17.7" cy="23.5" r="1.7" fill="#61466f"/>
      <circle cx="30.3" cy="23.5" r="1.7" fill="#61466f"/>
      <path d="M21 25.3Q21.2 29.2 24 26Q26.8 29.2 27 25.3" fill="none" stroke="#61466f" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>`;
    floating.append(floatingIcon);
    floating.setAttribute('aria-label','打开咕机，按住可拖动');
    floating.setAttribute('title','轻点打开 · 拖动移动');
    floating.hidden = !floatLauncherEnabled();
    document.body.append(floating);
    nodes = Object.fromEntries(['title', 'subtitle', 'back', 'close', 'time',
        'homeTime','homeDate','homeScene','homePages','homeDots','homeSwipe','homeHotSearch','homeCharacter','homeLogCount','homeUnreadCount',
        'lockTime','lockDate','lockPin','lockRepeat','lockDots','lockKeypad','lockIntro','lockFeedback','lockAction','lockExit','homeExit','lockOldPin','lockNewPin','lockConfirmPin','lockChangePin','lockChangeFeedback',
        'albumContent','albumOptions','groupOptions','groupsContent','shareTargets','sharePreview',
        'weiboGenerate','weiboFeedback','weiboFeed','weiboHot','weiboNearby','weiboCompose','weiboMe','weiboDetail','weiboTabs','weiboComposeText','weiboPublish','weiboDetailBack','weiboRefreshBox',
        'desktopSortList','clockMode','clockRate','clockContinueClosed','clockCustomFields','clockSave','lockEnabled','lockSaveEnabled','notification','inlineNotification','calendarPrev','calendarNext','calendarHeading','calendarViews','calendarGrid','calendarSelected','calendarSummary','calendarSelectedTime','calendarStoryToday','calendarRealToday','calendarSaveTime','calendarExactSave',
        'momentsPost', 'momentsText', 'momentsFeed', 'momentFeedback','momentsPreview','momentImageUpload','momentRemovePhoto','momentCamera','momentComposer','momentCoverImage','momentCoverUpload','momentCoverName','momentCoverAvatar','roleFriendsOwner','roleFriendsContent','roleFriendsStatus','momentHistoryOpen','momentHistoryMode','momentHistoryOwnerLabel','momentHistoryOwner','momentHistoryTime','momentHistoryText','momentHistoryPhoto','momentHistoryPhotoPreview','momentHistoryRemovePhoto','momentHistoryManual','momentHistoryInstructions','momentHistoryCount','momentHistoryGenerate','momentHistoryStatus','momentHistoryList','myBio','myBioEdit','profileBio','profileBioEdit','contactMomentList','myAvatarUpload','myAvatarFallback','myAvatarStatus','myIdentity', 'myNameEdit', 'myAvatar', 'myPersona', 'messageBannerToggle','messageBannerStatus','autoMessagesMode','autoMessagesDays','autoMomentsMode','autoMomentsDays','relationAutoSync','phoneInPast','characterRequests','momentInteractions','autonomyStatus','autonomyFeedback','saveAutonomy','rescanRelations','testAutonomy', 'stickerUpload','stickerPackUpload', 'stickerStatus', 'stickerLibrary',
        'friendLabel', 'friendActions','profileAvatar','profileAvatarAction','profileAvatarSheet','profileChooseAvatar','profileAvatarCancel','profileRoleDialog','profileRoleOpen','profileRoleClose','profileRoleTitle','profileTabDetails','profileTabRelation','profileDetailsPane','profileRelationPane','profileRelationNames','relationAuto','relationManual','relationManualFields','relationChoice','relationChoiceGrid','relationDirectionFields','relationDirectionChar','relationDirectionUser','relationDirectionCharText','relationDirectionUserText','relationCustomLabel','relationCustom','relationDetails','relationCurrent','relationStatus','relationSave','relationDetect','profileName','profileDescription','contactEvidence','contactExchange','contactLinks','contactRemark','saveContactRemark','deleteNpc','npcName','npcRelation','npcDescription','addNpcSave','npcStatus','profileStatus','npcWorldSelect','npcScanButton','npcAiScanButton','npcClearScanButton','npcScanState','npcCandidates','npcSaveCandidates','storyPeopleList','viewPrimaryContact','addPrimaryContactCard','primaryContactState','addPrimaryFriend','recentChats','contactsList','requestsList','requestBadge','chatError','chatMenu',
        'goProfile','exportChat','copyChat','importChat','clearChat','deleteChat','avatarCharFile','resetCharAvatar',
        'friendSetup', 'friendSave', 'floatingLauncher', 'status', 'settingsStatus',
        'settingsMenu','apiTask','apiProfile','apiProfileModel','apiProfileModelManual','apiReloadModels','apiProfileFields','apiProfileHint','apiTest',
        'phoneMemoryEnabled','phoneMemoryInterval','phoneMemoryInjectMainline','phoneMemorySchedule','phoneMemoryStatus','phoneMemorySave','phoneMemoryRun','phoneMemoryList','phoneMemoryCount','phoneMemoryAdd','phoneMemoryStop','phoneMemoryRebuild','phoneMemoryPrefs','phoneMemoryFilter','phoneMemorySearch','phoneMemoryEditor','phoneMemoryOwner','phoneMemoryText','phoneMemoryEditSave','phoneMemoryEditClose','phoneMemoryMore',
        'shoppingContent','shoppingTabs','takeoutContent','takeoutTabs','walletBalance','walletPending','walletBills','walletAdjustInput','walletSaveBalance','walletToChat','walletStatus',
        'presetSource','presetInfo','presetEntries','worldBookList','worldSelectionSummary','worldEntries','presetSearch','worldSearch','presetPickerTitle','worldPickerTitle','openPresetPicker','openWorldPicker','saveSelections','restoreAutoSelections','savePresetPicker','saveWorldPicker','selectionSaveStatus','phoneHistoryLimit','readMainlineMemory','memorySource','phoneToMainline','eventBridge','saveContextSettings','apiInfo','apiMode','apiUrl','apiModel','apiKey','apiKeyState','customApiFields','saveApi','messageStyle','saveMessageStyle','themeFont','themeWallpaper','themeResetWallpaper','themePreset','themeCustomColors','themeSaveColors','themeWallpaperPreview','themeDesktopEffect','interactionMotion','interactionFeedback','themeBindWallpaper','themeName','themeSaveNamed','themeRename','themeDelete','themeExport','themeImport','themeFeedback','themeCssFile','themeCssReset','themeCssStatus','themeFontFile','themeDesktopIconSize','themeDesktopGap','themeBubbleRadius','themeIconTarget','themeIconFile','themeIconReset','themeFloatingIconFile','themeFloatingIconReset','themeCopySelectors',
        'diagnostics', 'diagnosticState', 'copyDiagnostics', 'clearDiagnostics',
        'messages','messageActions','chatPhotoPreview','quotedPreview','quotedText','cancelQuote','emojiPanel','morePanel','chatImageInput','timeJumpPanel','timeJumpHint','timeJumpCurrent','timeJumpAmount','timeJumpUnit','timeJumpApply','timeJumpClose','paymentPanel','paymentTitle','paymentKind','paymentAmount','paymentNote','paymentBalance','paymentClose','paymentSend','input','voiceToggle','voiceProviders','voiceAutoTranscribe','voiceAutoSynthesize','voiceSavePreferences','voiceSaveServices','contactVoice','libraryFiles','libraryAudioInput','libraryFileInput','libraryFileName','libraryFileDescription','libraryFileSend','libraryEntries','send','launcher']
        .map(key => [key, key === 'launcher' ? floating : root.querySelector(`[data-lp="${key}"]`)]));

    // The camera opens a full compose screen; it does not overlay the feed.
    const momentsScreen=root.querySelector('[data-lp-screen="discover"]');
    const composeScreen=document.createElement('section');
    composeScreen.className='lp-screen lp-chatlist lp-social-screen lp-moment-compose-screen';
    composeScreen.dataset.lpScreen='momentCompose';composeScreen.setAttribute('aria-label','发布朋友圈');composeScreen.hidden=true;
    momentsScreen.after(composeScreen);
    nodes.momentComposer.hidden=false;nodes.momentComposer.classList.add('lp-moment-compose-page');
    composeScreen.append(nodes.momentComposer);
    const draggedClick=enableLauncherDragging(nodes.launcher);
    phoneInteraction=createInteractionController({
     getRoot:()=>root,getNodes:()=>nodes,
     getMode:()=>context()?.extensionSettings?.[SETTINGS_KEY]?.interactionMotion,
     onError:(label,error)=>recordActivity('交互动画自动降级',label+'：'+String(error?.message||error),'info')
    });
    phoneInteraction.bind(root);
    nodes.lockAction.addEventListener('click',()=>void phoneUnlock());
    nodes.lockExit.addEventListener('click',closePhone);
    nodes.homeExit.addEventListener('click',closePhone);
    nodes.lockKeypad.addEventListener('click',e=>{const b=e.target.closest('[data-lock-digit]');if(b)lockDigit(b.dataset.lockDigit);});
    nodes.lockChangePin.addEventListener('click',()=>void changePhonePin());
    nodes.homeSwipe.addEventListener('touchstart',e=>{desktopTouchX=e.touches?.[0]?.clientX??null;desktopTouchY=e.touches?.[0]?.clientY??null;},{passive:true});
    nodes.homeSwipe.addEventListener('touchend',e=>{
        if(desktopTouchX===null)return;
        const delta=(e.changedTouches?.[0]?.clientX??desktopTouchX)-desktopTouchX;
        const dy=(e.changedTouches?.[0]?.clientY??desktopTouchY)-desktopTouchY;
        desktopTouchX=null;desktopTouchY=null;
        if(Math.abs(delta)>44&&Math.abs(delta)>Math.abs(dy)*1.2){desktopSwipedAt=Date.now();switchDesktopPage(desktopPage+(delta<0?1:-1));}
    },{passive:true});
    nodes.homeDots.addEventListener('click',e=>{
        const b=e.target.closest('[data-desktop-page]');if(b)switchDesktopPage(Number(b.dataset.desktopPage));
    });
    nodes.homeHotSearch.addEventListener('click',()=>{
      void loadWeiboController().then(async w=>{
        if(!w||!(await w.confirmHotSearch()))return;
        if(!root?.classList.contains('lp-open'))return;
        setScreen('weibo',{tab:'discover',confirmed:true});
      });
    });
    nodes.desktopSortList.addEventListener('click',e=>{
        const b=e.target.closest('[data-desktop-move]');if(b)moveDesktopApp(b.dataset.desktopKey,Number(b.dataset.desktopMove));
    });
    nodes.clockMode.addEventListener('change',()=>{nodes.clockCustomFields.hidden=nodes.clockMode.value!=='custom';});
    nodes.clockSave.addEventListener('click',()=>void savePhoneClockPrefs());
    nodes.lockSaveEnabled.addEventListener('click',()=>void savePhoneLockEnabled());
    nodes.weiboGenerate.addEventListener('click',()=>void loadWeiboController().then(w=>{
      if(!w)return;
      if(w.state.tab==='discover')return w.generateHot();
      return w.generate(w.state.tab==='nearby'?'nearby':'home');
    }));
    nodes.messages.addEventListener('click',event=>{const button=event.target.closest('[data-share-message-id]');if(!button)return;const message=readData(context()).messages.find(m=>m.id===button.dataset.shareMessageId);if(message?.sharePost)openSharedPost(message.sharePost,'chat');});
    nodes.albumContent.addEventListener('click',event=>{void albumController?.handleClick(event);});
    nodes.albumContent.addEventListener('change',event=>{albumController?.handleChange(event);});
    nodes.groupsContent.addEventListener('click',event=>{void groupsController?.handleClick(event);});
    nodes.groupsContent.addEventListener('change',event=>{if(event.target.closest('input[data-group-avatar],input[data-group-photo]'))void groupsController?.handleFile(event);});
    nodes.shareTargets.addEventListener('click',event=>{const b=event.target.closest('[data-share-target]');if(b)void completeQunxingShare(b.dataset.shareType,b.dataset.shareTarget);});
    nodes.weiboPublish.addEventListener('click',()=>void loadWeiboController().then(w=>w?.publish()));
    nodes.weiboDetailBack.addEventListener('click',()=>weiboController?.back());
    nodes.shoppingTabs.addEventListener('click',event=>{
      const b=event.target.closest('[data-shopping-tab]');
      if(b)shoppingController?.selectTab(b.dataset.shoppingTab);
    });
    nodes.shoppingContent.addEventListener('click',event=>{
      if(event.target.closest('[data-shopping-action]'))shoppingController?.handleClick(event);
    });
    nodes.takeoutTabs.addEventListener('click',event=>{
      const b=event.target.closest('[data-takeout-tab]');
      if(b)takeoutController?.selectTab(b.dataset.takeoutTab);
    });
    nodes.takeoutContent.addEventListener('click',event=>{
      if(event.target.closest('[data-takeout-action]'))void takeoutController?.handleClick(event);
    });
    nodes.weiboTabs.addEventListener('click',e=>{
        const b=e.target.closest('[data-weibo-tab]');if(b)weiboController?.selectTab(b.dataset.weiboTab);
    });
    root.addEventListener('click',e=>{if(e.target.closest('[data-wb-action],[data-wb-topic]'))weiboController?.handleClick(e);});
    root.addEventListener('input',e=>{if(e.target.matches?.('[data-wb-account-search],[data-wb-settings-search]'))weiboController?.handleInput(e);});
    root.addEventListener('keydown',e=>{if(e.target.matches?.('[data-wb-comment-for]'))weiboController?.handleKeydown(e);});
    root.addEventListener('change',e=>{if(e.target.closest('[data-wb-field="accountAvatar"],[data-wb-field="ownerAvatar"],[data-wb-field="composePhoto"]'))weiboController?.handleFile(e);});
    nodes.launcher.addEventListener('click', event => {
        if(draggedClick(event)){event.preventDefault?.();return;}
        const opening = !root.classList.contains('lp-open');
        if (opening) openPhone();
        else closePhone();
    });
    nodes.close.addEventListener('click', closePhone);
    const openIncoming=event=>{
        const {contactId,alertScreen}=event.currentTarget.dataset;
        dismissMessageBanner();openPhone();
        if(alertScreen==='discover')setScreen('discover');
        else void openContactChat(contactId||PRIMARY_CONTACT_ID);
    };
    nodes.notification.addEventListener('click',openIncoming);
    nodes.inlineNotification.addEventListener('click',openIncoming);
    root.querySelector('.lp-panel')?.addEventListener('cancel', event => {
        event.preventDefault();
        if(filePickerReturning()){finishFilePicker();return;}
        closePhone();
    });
    // Handle inputs created dynamically after mount (群星 avatars).
    root.addEventListener('click',event=>{
      if(event.target?.matches?.('input[type="file"]'))beginFilePicker();
    },true);
    root.addEventListener('cancel',event=>{
      if(event.target?.matches?.('input[type="file"]')){event.stopPropagation();finishFilePicker();}
    },true);
    root.addEventListener('change',event=>{
      if(event.target?.matches?.('input[type="file"]'))finishFilePicker();
    },true);
    for(const input of root.querySelectorAll('input[type="file"]')) {
        input.addEventListener('click',beginFilePicker);
        input.addEventListener('cancel',event=>{event.stopPropagation();finishFilePicker();});
        input.addEventListener('change',finishFilePicker);
    }
    pickerFocusListener=()=>{
        if(!pickerState)return;
        if(pickerReturnTimer)clearTimeout(pickerReturnTimer);
        pickerReturnTimer=setTimeout(()=>{pickerReturnTimer=null;finishFilePicker();},300);
    };
    window.addEventListener('focus',pickerFocusListener);
    nodes.chatMenu.addEventListener('click',()=>setScreen('chatOptions'));
    nodes.albumOptions.addEventListener('click',()=>void loadAlbumController().then(m=>m?.openOptions?.()));
    nodes.groupOptions.addEventListener('click',()=>void loadGroupsController().then(m=>m?.openMenu?.()));
    nodes.momentsPost.addEventListener('click',()=>void postMoment());
    nodes.momentCoverUpload.addEventListener('change',event=>{
      const file=event.target.files?.[0];event.target.value='';
      if(file)void uploadMomentCover(file);
    });
    nodes.momentCamera.addEventListener('click',()=>{setScreen('momentCompose');nodes.momentsText.focus();});
    nodes.momentHistoryOpen?.addEventListener('click',()=>setScreen('momentHistory'));
    nodes.momentHistoryManual.addEventListener('click',()=>void manualHistoricMoment());
    nodes.momentHistoryPhoto.addEventListener('change',event=>{
      const file=event.target.files?.[0];event.target.value='';
      if(file)void importHistoricMomentPhoto(file);
    });
    nodes.momentHistoryRemovePhoto.addEventListener('click',()=>{
      momentHistoryPhotoDraft='';nodes.momentHistoryPhotoPreview.replaceChildren();
    });
    nodes.roleFriendsOwner?.addEventListener('change',()=>renderRoleFriends());
    nodes.roleFriendsContent?.addEventListener('click',handleRoleFriendsAction);
    nodes.momentHistoryGenerate.addEventListener('click',()=>void generateHistoricMoments());
    nodes.momentHistoryMode.addEventListener('change',()=>{nodes.momentHistoryOwnerLabel.hidden=false;});
    nodes.momentHistoryList.addEventListener('click',event=>{
      const b=event.target.closest('[data-moment-history-action]');
      if(b)void changeHistoricMoment(b.dataset.momentHistoryAction,b.dataset.momentHistoryId);
    });
    nodes.myBioEdit.addEventListener('click',()=>editPhoneBio('user'));
    nodes.myNameEdit.addEventListener('click',editPhoneUserName);
    nodes.profileBioEdit.addEventListener('click',()=>editPhoneBio(activeContactId));
    nodes.momentImageUpload.addEventListener('change',event=>{void importMomentPhoto(event.target.files?.[0]);event.target.value='';});
    nodes.momentRemovePhoto.addEventListener('click',()=>{momentImageDraft='';nodes.momentsPreview.replaceChildren();});
    nodes.myAvatarUpload.addEventListener('click',()=>beginFilePicker());
    nodes.myAvatarUpload.addEventListener('change',event=>{
        const file=event.target.files?.[0];event.target.value='';
        void uploadMyAvatar(file);
    });
    nodes.messageBannerToggle.addEventListener('change',event=>setMessageBannersEnabled(event.target.checked));
    nodes.saveAutonomy.addEventListener('click',()=>void saveAutonomySettings());
    nodes.rescanRelations.addEventListener('click',()=>void rescanStoryRelationships());
    nodes.testAutonomy.addEventListener('click',()=>void testAutonomousMessage());

    nodes.back.addEventListener('click', () => {
        if(goSettingsBack())return;
        // The phone's fixed header is the universal "one level back" control.
        // App-specific detail pages must not turn a tap into an app exit.
        if(activeScreen==='weibo'&&weiboController?.back())return;
        if(activeScreen==='album'&&albumController?.back?.())return;
        if(activeScreen==='shopping'&&shoppingController?.back())return;
        if(activeScreen==='takeout'&&takeoutController?.back())return;
        if(activeScreen==='groups'&&groupsController?.back())return;
        if(activeScreen==='chatLibrary'){closeChatLibrary();return;}
        if(activeScreen==='shareViewer'){setScreen(sharedPostOrigin||'chat');return;}
        setScreen({
          wallet:'home',shopping:'home',takeout:'home',weibo:'home',album:'home',memory:'home',groups:groupsReturnScreen,sharePicker:'weibo',chat:'chatList',
          contacts:'chatList',discover:'chatList',me:'chatList',
          profile:profileReturnScreen,profileRole:'profile',contactManage:'chatOptions',chatRecords:'chatOptions',meProfile:'me',meSettings:'me',roleFriends:roleFriendsReturnScreen,momentHistory:'me',momentCompose:'discover',
          requests:'contacts',addNpc:'contacts',
          discoverNpc:'addNpc',chatOptions:'chat',
          presetPicker:'settings',worldPicker:'settings'
        }[activeScreen]||'home');
    });
    root.addEventListener('click', event => {
        const button = event.target.closest('button[data-lp-open]');
        if(button&&root.contains(button)&&Date.now()-desktopSwipedAt>350)setScreen(button.dataset.lpOpen,{sourceTile:activeScreen==='home'?button:null});
    });
    nodes.calendarPrev.addEventListener('click',()=>phoneCalendarNavigate(-1));
    nodes.calendarNext.addEventListener('click',()=>phoneCalendarNavigate(1));
    nodes.calendarViews.addEventListener('click',event=>{
        const button=event.target.closest('button[data-calendar-view]');
        if(button&&PHONE_CALENDAR_VIEWS.has(button.dataset.calendarView)){
            phoneCalendarState.view=button.dataset.calendarView;
            renderPhoneCalendar();
        }
    });
    nodes.calendarGrid.addEventListener('click',event=>{
        const month=event.target.closest('button[data-calendar-month]');
        if(month){
            const selected=phoneCalendarDate(phoneCalendarState.selected);
            const target=new Date(selected.getFullYear(),Number(month.dataset.calendarMonth)-1,
                Math.min(selected.getDate(),new Date(selected.getFullYear(),Number(month.dataset.calendarMonth),0).getDate()),12);
            phoneCalendarSelect(phoneCalendarISO(target),'month');return;
        }
        const day=event.target.closest('button[data-calendar-date]');
        if(day)phoneCalendarSelect(day.dataset.calendarDate);
    });
    nodes.calendarStoryToday.addEventListener('click',()=>phoneCalendarSelect(String(readData(context()).storyTime||localDateTime()).slice(0,10)));
    nodes.calendarRealToday.addEventListener('click',()=>phoneCalendarSelect(localDateTime().slice(0,10)));
    nodes.calendarSaveTime.addEventListener('click',()=>void saveCalendarSelectedTime());
    nodes.calendarExactSave.addEventListener('click',()=>void saveStoryTime());
    nodes.presetSource.addEventListener('change', onPresetSourceChange);
    nodes.worldBookList.addEventListener('change',event=>{if(event.target?.dataset?.worldBook)onWorldBookChange(event.target);});
    nodes.presetSearch.addEventListener('input',()=>filterPicker('preset'));
    nodes.worldSearch.addEventListener('input',()=>filterPicker('world'));
    nodes.openPresetPicker.addEventListener('click',()=>setScreen('presetPicker'));
    nodes.openWorldPicker.addEventListener('click',()=>setScreen('worldPicker'));
    nodes.saveSelections.addEventListener('click',()=>void saveSelectionSettings());
    nodes.restoreAutoSelections.addEventListener('click',restoreAutomaticPhoneSelections);
    nodes.savePresetPicker.addEventListener('click',()=>void saveSelectionSettings(true));
    nodes.saveWorldPicker.addEventListener('click',()=>void saveSelectionSettings(true));

    nodes.apiTask.addEventListener('change',loadPhoneApiUI);
    nodes.apiMode.addEventListener('change',()=>{showApiFields();if(nodes.apiMode.value==='profile')void loadSavedSiteModels(readApiOptions(readRootData(context()),currentApiTarget()).model);});
    nodes.apiProfile.addEventListener('change',()=>void loadSavedSiteModels());
    nodes.apiReloadModels.addEventListener('click',()=>{savedSiteSecrets=null;void loadSavedSiteModels(nodes.apiProfileModelManual.value.trim()||nodes.apiProfileModel.value);});
    nodes.saveApi.addEventListener('click',()=>void savePhoneApi());
    nodes.apiTest.addEventListener('click',()=>void testPhoneApi());
    nodes.saveMessageStyle.addEventListener('click', () => void savePhoneMessageStyle());
    nodes.saveContextSettings.addEventListener('click',()=>void saveContextSettings());
    nodes.settingsMenu.addEventListener('click',e=>{
     const target=e.target.closest('[data-settings-nav]');
     if(target)showSettingsCategory(target.dataset.settingsNav);
    });
    nodes.phoneMemorySave.addEventListener('click',()=>void loadPhoneMemoryController().then(m=>m?.saveSettings()));
    nodes.phoneMemoryRun.addEventListener('click',()=>void loadPhoneMemoryController().then(m=>m?.summarize(true)));
    nodes.phoneMemoryList.addEventListener('click',e=>void memoryController?.handleClick(e));
    nodes.phoneMemorySearch.addEventListener('input',()=>memoryController?.search());
    nodes.phoneMemoryFilter.addEventListener('change',()=>memoryController?.search());
    nodes.phoneMemoryMore.addEventListener('click',()=>memoryController?.showMore());
    nodes.phoneMemoryAdd.addEventListener('click',()=>memoryController?.edit());
    nodes.phoneMemoryEditSave.addEventListener('click',()=>void memoryController?.saveEditor());
    nodes.phoneMemoryEditClose.addEventListener('click',()=>memoryController?.closeEditor());
    nodes.phoneMemoryRebuild.addEventListener('click',()=>void memoryController?.rebuild());
    nodes.phoneMemoryStop.addEventListener('click',()=>memoryController?.stop());
    nodes.presetEntries.addEventListener('change', event => { if (event.target?.dataset?.configKind) onConfigChange(event.target); });
    nodes.worldEntries.addEventListener('change', event => { if (event.target?.dataset?.configKind) onConfigChange(event.target); });
    nodes.themeFont.addEventListener('change',()=>editableThemePatch({font:nodes.themeFont.value}));
    nodes.themeWallpaper.addEventListener('change', e => loadWallpaper(e.target.files?.[0]));
    nodes.themeResetWallpaper.addEventListener('click',resetWallpaper);
    nodes.themePreset.addEventListener('change',()=>{changeTheme({palette:nodes.themePreset.value});desktopLayoutSignature='';renderDesktop();});
    nodes.themeSaveColors.addEventListener('click',saveThemeColors);
    nodes.themeBindWallpaper.addEventListener('change',()=>toggleThemeWallpaperBinding(nodes.themeBindWallpaper.checked));
    nodes.themeDesktopEffect.addEventListener('change',()=>{editableThemePatch({desktopEffect:nodes.themeDesktopEffect.value});desktopVisual(desktopPage);});
    nodes.interactionMotion.addEventListener('change',saveInteractionMotion);
    nodes.themeSaveNamed.addEventListener('click',saveNamedTheme);
    nodes.themeRename.addEventListener('click',renameNamedTheme);
    nodes.themeDelete.addEventListener('click',deleteSelectedTheme);
    nodes.themeExport.addEventListener('click',exportNamedTheme);
    nodes.themeImport.addEventListener('change',event=>{void importNamedTheme(event.target.files?.[0]);event.target.value='';});
    nodes.themeCssFile.addEventListener('change',event=>{void importThemeCssFile(event.target.files?.[0]);event.target.value='';});
    nodes.themeCssReset.addEventListener('click',()=>{editableThemePatch({customCss:''});notifyTheme('已停用自定义 CSS');});
    nodes.themeFontFile.addEventListener('change',event=>{importThemeFont(event.target.files?.[0]);event.target.value='';});
    nodes.themeIconFile.addEventListener('change',event=>{importThemeIcon(event.target.files?.[0]);event.target.value='';});
    nodes.themeIconReset.addEventListener('click',()=>resetThemeIcon(false));
    nodes.themeFloatingIconFile.addEventListener('change',event=>{importThemeIcon(event.target.files?.[0],true);event.target.value='';});
    nodes.themeFloatingIconReset.addEventListener('click',()=>resetThemeIcon(true));
    nodes.themeDesktopIconSize.addEventListener('change',()=>editableThemePatch({desktopIconSize:Number(nodes.themeDesktopIconSize.value)}));
    nodes.themeDesktopGap.addEventListener('change',()=>editableThemePatch({desktopGap:Number(nodes.themeDesktopGap.value)}));
    nodes.themeBubbleRadius.addEventListener('change',()=>editableThemePatch({chatBubbleRadius:Number(nodes.themeBubbleRadius.value)}));
    nodes.themeCopySelectors.addEventListener('click',()=>void copyThemeSelectors());
    // All default icons use the same single-color line style.
    nodes.floatingLauncher.addEventListener('change', event => setFloatLauncherEnabled(event.target.checked));
    nodes.send.addEventListener('click',()=>void send());
    nodes.voiceToggle.addEventListener('click',()=>{voiceCompose=!voiceCompose;updateBusy();nodes.input.focus();});
    nodes.voiceSaveServices.addEventListener('click',()=>saveVoiceSettings(true));
    nodes.voiceSavePreferences.addEventListener('click',()=>saveVoiceSettings());
    nodes.contactVoice.addEventListener('click',editContactVoice);
    for(const picker of [nodes.libraryFileInput,nodes.libraryAudioInput]){
        picker.addEventListener('click',beginFilePicker);
        picker.addEventListener('change',event=>{
            const file=event.target.files?.[0];event.target.value='';finishFilePicker();
            if(file)void sendChatLibraryFile(file,picker===nodes.libraryAudioInput);
        });
    }
    nodes.libraryFileSend.addEventListener('click',()=>void sendChatLibraryFile());
    nodes.walletSaveBalance.addEventListener('click',()=>void saveWalletBalance());
    nodes.walletToChat.addEventListener('click',()=>{
        switchContact(PRIMARY_CONTACT_ID,'chat');
        if(friendshipState(readData(context(),PRIMARY_CONTACT_ID))==='friends')openPaymentForm('transfer');
        else setStatus('请先添加对方为好友','error');
    });
    nodes.paymentSend.addEventListener('click',()=>void sendPhonePayment());
    nodes.paymentClose.addEventListener('click',()=>{nodes.paymentPanel.hidden=true;});
    nodes.paymentKind.addEventListener('change',()=>{
        nodes.paymentTitle.textContent=nodes.paymentKind.value==='redpacket'?'发送红包':'发起转账';
    });
    nodes.timeJumpPanel.addEventListener('click',event=>{
        const shortcut=event.target.closest('button[data-jump-amount][data-jump-unit]');
        if(shortcut&&nodes.timeJumpPanel.contains(shortcut))
            void jumpStoryTime(shortcut.dataset.jumpAmount,shortcut.dataset.jumpUnit);
    });
    nodes.timeJumpApply.addEventListener('click',()=>void jumpStoryTime(nodes.timeJumpAmount.value,nodes.timeJumpUnit.value));
    nodes.timeJumpClose.addEventListener('click',()=>{nodes.timeJumpPanel.hidden=true;});
    nodes.stickerUpload.addEventListener('change',event=>{const files=[...event.target.files];event.target.value='';void uploadStickers(files);});
    nodes.stickerPackUpload.addEventListener('change',event=>{const files=[...event.target.files];event.target.value='';void uploadStickerPack(files);});
    nodes.chatImageInput.addEventListener('change',event=>{const files=[...(event.target.files||[])];event.target.value='';prepareChatPhotoDraft(files);});
    nodes.chatPhotoPreview.addEventListener('click',event=>{
     const remove=event.target.closest('[data-photo-remove]'),send=event.target.closest('[data-photo-send]'),cancel=event.target.closest('[data-photo-cancel]');
     if(remove){const idx=Number(remove.dataset.photoRemove);const [item]=chatPhotoDrafts.splice(idx,1);if(item)URL.revokeObjectURL(item.url);renderChatPhotoDraft();}
     else if(send)void confirmChatPhotoDraft();
     else if(cancel)discardChatPhotoDraft();
    });
    nodes.messages.addEventListener('scroll',()=>{if(selectedMessageId)closeMessageActions();},{passive:true});
    root.addEventListener('click',event=>{
        if(activePhoneThreadMenu&&!event.target.closest('.lp-thread-context-menu'))closePhoneThreadMenu();
        if(selectedMessageId&&!event.target.closest('.lp-message-actions,.lp-bubble'))closeMessageActions();
        const moreSticker=event.target.closest('button[data-sticker-more]');
        if(moreSticker&&root.contains(moreSticker)){
            stickerPages[moreSticker.dataset.stickerMore]+=1;renderStickerLibrary();return;
        }
        const tool=event.target.closest('button[data-chat-tool]');
        if(tool&&root.contains(tool)){startChatTool(tool.dataset.chatTool);return;}
        const sticker=event.target.closest('button[data-sticker-id]');
        if(sticker&&root.contains(sticker)){void useSticker(sticker.dataset.stickerId,sticker.dataset.stickerAction);return;}
        const callControl=event.target.closest('button[data-call-action]');
        if(callControl&&root.contains(callControl)){void updatePhoneCall(callControl.dataset.callAction,callControl.dataset.callMessage);return;}
        const paymentCard=event.target.closest('[data-payment-open]');
        if(paymentCard&&root.contains(paymentCard)){
            void confirmPaymentReceipt(paymentCard.dataset.paymentOpen);
            return;
        }
        const paymentButton=event.target.closest('button[data-payment-action][data-payment-id]');
        if(paymentButton&&root.contains(paymentButton)){
            const {paymentId,paymentAction}=paymentButton.dataset;
            if(paymentAction==='accept')void confirmPaymentReceipt(paymentId);
            else void handlePaymentAction(paymentId,paymentAction);
            return;
        }
        const action=event.target.closest('button[data-message-action]');
        if(action&&root.contains(action)){if(action.dataset.messageAction==='cancel')closeMessageActions();else void handleMessageOperation(action.dataset.messageAction);}
    });
    root.addEventListener('keydown',event=>{
        if((event.key==='Enter'||event.key===' ')&&event.target?.matches?.('[data-payment-open]')){
            event.preventDefault();event.target.click();
        }
    });
    nodes.cancelQuote.addEventListener('click',clearQuote);
    nodes.friendSave.addEventListener('click', saveManualFriendship);
    nodes.addNpcSave.addEventListener('click',()=>void addNpcContact());
    nodes.viewPrimaryContact.addEventListener('click',()=>switchContact(PRIMARY_CONTACT_ID,'profile'));
    nodes.addPrimaryFriend.addEventListener('click',()=>{
        const state=friendshipState(readData(context(),PRIMARY_CONTACT_ID));
        if(state==='stranger')void handleFriendAction('incoming-manual',PRIMARY_CONTACT_ID);
        else if(state==='incoming'||state==='outgoing')setScreen('requests');
    });
    nodes.npcScanButton.addEventListener('click',()=>void scanNpcUI('rules'));
    nodes.npcAiScanButton.addEventListener('click',()=>void scanNpcUI('ai'));
    nodes.npcClearScanButton.addEventListener('click',confirmClearNpcScan);
    nodes.npcSaveCandidates.addEventListener('click',()=>void saveSelectedNpcCandidates());
    nodes.saveContactRemark.addEventListener('click',()=>void saveContactRemark());
    nodes.deleteNpc.addEventListener('click',()=>void removeNpcContact());
    nodes.contactExchange.addEventListener('click',()=>void markContactExchanged());
    root.querySelector('[data-lp="manageRoleFriends"]').addEventListener('click',()=>setScreen('roleFriends',{roleFriendOwner:activeContactId}));
    nodes.contactLinks.addEventListener('change',event=>{
        const otherId=event.target?.dataset?.linkOther;
        if(otherId)void changeContactLink(otherId,event.target.checked);
    });
    nodes.friendActions.addEventListener('click', event => {
        const button = event.target.closest('button[data-friend-action]');
        if (button) handleFriendAction(button.dataset.friendAction);
    });
    nodes.copyDiagnostics.addEventListener('click', copyDiagnostics);
    nodes.exportChat.addEventListener('click',downloadChatExport);
    nodes.copyChat.addEventListener('click',()=>void copyChatExport());
    nodes.importChat.addEventListener('change',event=>{void importChatFile(event.target.files?.[0]);event.target.value='';});
    nodes.clearChat.addEventListener('click',()=>void clearOrDeleteChat(false));
    nodes.deleteChat.addEventListener('click',()=>void clearOrDeleteChat(true));
    const hideProfileOverlays=()=>{
      nodes.profileRoleDialog.hidden=true;
      nodes.profileAvatarSheet.hidden=true;
      root.querySelector('.lp-relation-confirm-overlay')?.remove();
    };
    nodes.profileRoleOpen.addEventListener('click',()=>{
      nodes.profileAvatarSheet.hidden=true;
      setScreen('profileRole');
      showPhoneRelationTab('relation');
    });
    nodes.profileRoleClose.addEventListener('click',()=>setScreen('profile'));
    nodes.profileTabDetails.addEventListener('click',()=>showPhoneRelationTab('details'));
    nodes.profileTabRelation.addEventListener('click',()=>showPhoneRelationTab('relation'));
    const relationMode=()=>{nodes.relationManualFields.hidden=!nodes.relationManual.checked;};
    nodes.relationAuto.addEventListener('change',relationMode);
    nodes.relationManual.addEventListener('change',relationMode);
    nodes.relationChoice.addEventListener('change',()=>{nodes.relationCustomLabel.hidden=nodes.relationChoice.value!=='custom';renderPhoneRelationshipChoices();});
    nodes.relationChoiceGrid.addEventListener('click',event=>{
      const item=event.target.closest('button[data-relation-option]');if(!item)return;
      nodes.relationChoice.value=item.dataset.relationOption;
      nodes.relationCustomLabel.hidden=nodes.relationChoice.value!=='custom';
      renderPhoneRelationshipChoices();
    });
    nodes.relationDetect.addEventListener('click',()=>void detectPhoneRelationship());
    nodes.relationSave.addEventListener('click',()=>{
      const mode=nodes.relationManual.checked?'manual':'auto';
      const relation=mode==='manual'?nodes.relationChoice.value:phoneRelationshipFor(context()).relation;
      const custom=nodes.relationCustom.value.trim(),details=nodes.relationDetails.value.trim();
      if(mode==='manual'&&relation==='custom'&&!custom){notifyInteraction('请填写自定义关系','error');return;}
      if(mode==='manual'){
       confirmPhoneManualRelationship(relation,custom,details,nodes.relationDirectionUser.checked?'user':'char');
      }else{
       void savePhoneRelationship('auto',relation,custom,details,'自动识别设置',nodes.relationDirectionUser.checked?'user':'char')
        .then(()=>void detectPhoneRelationship());
      }
    });
    nodes.profileAvatarAction.addEventListener('click',()=>{
      nodes.profileRoleDialog.hidden=true;
      nodes.profileAvatarSheet.hidden=false;
    });
    nodes.profileAvatarCancel.addEventListener('click',hideProfileOverlays);
    for(const overlay of [nodes.profileRoleDialog,nodes.profileAvatarSheet])
      overlay.addEventListener('click',event=>{if(event.target===overlay)hideProfileOverlays();});
    root.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&(!nodes.profileRoleDialog.hidden||!nodes.profileAvatarSheet.hidden)){
        event.preventDefault();event.stopPropagation();hideProfileOverlays();
      }
    });
    nodes.profileChooseAvatar.addEventListener('click',()=>{
      beginFilePicker();nodes.avatarCharFile.click();
    });
    nodes.avatarCharFile.addEventListener('change',event=>{
      const file=event.target.files?.[0];event.target.value='';
      nodes.profileAvatarSheet.hidden=true;
      if(file)void updateAvatar('character',file);
      else finishFilePicker();
    });
    nodes.avatarCharFile.addEventListener('cancel',finishFilePicker);
    nodes.resetCharAvatar.addEventListener('click',()=>{
      hideProfileOverlays();void resetAvatar('character');
    });
    nodes.clearDiagnostics.addEventListener('click', () => {
        diagnostics.length = 0;
        renderDiagnostics();
        setStatus('已清空本次运行日志。');
    });
    const resizeChatInput=()=>{
        const input=nodes.input;
        if(!input)return;
        const style=getComputedStyle(input);
        const line=parseFloat(style.lineHeight)||22;
        const padding=(parseFloat(style.paddingTop)||0)+(parseFloat(style.paddingBottom)||0);
        const border=(parseFloat(style.borderTopWidth)||0)+(parseFloat(style.borderBottomWidth)||0);
        const max=Math.ceil(line*5+padding+border);
        input.style.height='auto';
        input.style.height=Math.max(44,Math.min(input.scrollHeight+border,max))+'px';
        input.style.overflowY=input.scrollHeight>max?'auto':'hidden';
    };
    nodes.input.addEventListener('input',()=>{resizeChatInput();updateBusy();});
    resizeChatInput();
    nodes.input.addEventListener('focus', () => setTimeout(syncPhoneViewport, 120));
    nodes.input.addEventListener('blur', () => setTimeout(syncPhoneViewport, 120));
    viewportListener = () => {syncPhoneViewport();positionLauncher();};
    window.visualViewport?.addEventListener('resize', viewportListener);
    window.visualViewport?.addEventListener('scroll', viewportListener);
    window.addEventListener('resize', viewportListener);
    nodes.input.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
            event.preventDefault();
            if(nodes.input.value.trim())void send();
        }
    });
    root.addEventListener('keydown', event => {
        if (event.key === 'Escape') {
            event.preventDefault();
            if(filePickerReturning()){event.stopPropagation();finishFilePicker();return;}
            if(activeScreen!=='home'&&activeScreen!=='lock')nodes.back.click();
            else {closePhone();nodes.launcher.focus();}
        }
    });

    mounted = true;
    if(clockTicker)clearInterval(clockTicker);
    clockTicker=setInterval(()=>{void tickStoryClock();},10000);
    if (autonomousTicker)clearInterval(autonomousTicker);
    autonomousTicker=setInterval(()=>{
        void (async()=>{await syncMainlinePayments(context());await syncStoryRelationships(context());})();
        void tickAutonomousActivity();void tickMomentInteractions();void maybeAutoFriendRequest(context());
        void weiboController?.tick();
        void memoryController?.tick();
    },60000);
    renderDiagnostics();
    const ctx = context();
    if (ctx?.eventSource && ctx?.event_types?.CHAT_CHANGED) {
        listeningSource = ctx.eventSource;
        listeningEvent = ctx.event_types.CHAT_CHANGED;
        chatChangedHandler = () => {
            dismissPhoneConfirmation?.();
            activeContactId=PRIMARY_CONTACT_ID;
            resetChatComposer();
            if(activeScreen==='chatLibrary')setScreen('chatList');
            if(activeScreen==='groups')groupsController?.open();
            discardChatPhotoDraft();
            if(nodes?.timeJumpPanel)nodes.timeJumpPanel.hidden=true;
            clearQuote();
            npcCandidates=[];npcScanSession=null;
            momentImageDraft='';nodes?.momentsPreview?.replaceChildren();
            statusText = '';
            statusKind = 'info';
            if(activeScreen==='memory'){
                loadContextSettings();
                void loadPhoneMemoryController().then(m=>{if(activeScreen==='memory')m?.open();});
            }
            syncMainlinePrompt(context());
            render();
            void (async()=>{await syncMainlinePayments(context());await syncStoryRelationships(context());})();
            void tickAutonomousActivity();
            void tickMomentInteractions();
            void loadPhoneMemoryController().then(module=>module?.tick());
        };
        listeningSource.on(listeningEvent, chatChangedHandler);
    }
    if(ctx?.eventSource?.on&&ctx.eventTypes?.PERSONA_CHANGED){
        const event=ctx.eventTypes.PERSONA_CHANGED;
        const handler=()=>{
            resetChatComposer();
            if(activeScreen==='chatLibrary')setScreen('chatList');
            if(activeScreen==='groups')groupsController?.open();
            if(activeScreen==='weibo')weiboController?.open();
            render();
        };
        ctx.eventSource.on(event,handler);
        bridgeListeners.push({source:ctx.eventSource,event,handler});
    }
    // These events are emitted after edits, swipes, deletions and completed replies.
    // Reconcile against the currently active message branch instead of trusting
    // one generation or silently duplicating an incoming transfer.
    if(ctx?.eventSource?.on && ctx.event_types){
        const names=['MESSAGE_RECEIVED','MESSAGE_SENT','MESSAGE_EDITED','MESSAGE_UPDATED',
            'MESSAGE_DELETED','MESSAGE_SWIPED','GENERATION_ENDED'];
        for(const name of names){
            const event=ctx.event_types[name];if(!event)continue;
            const handler=()=>{void (async()=>{
                await syncMainlinePayments(context());
                await syncStoryRelationships(context());
            })();};
            ctx.eventSource.on(event,handler);
            bridgeListeners.push({source:ctx.eventSource,event,handler});
        }
    }
    syncMainlinePrompt(ctx);
    void (async()=>{await syncMainlinePayments(ctx);await syncStoryRelationships(ctx);})();
    render();
    scheduleLauncherProbe('初始化后');
}

function unmount() {
    if(clockTicker){clearInterval(clockTicker);clockTicker=null;}
    if(launcherProbeTimer)clearTimeout(launcherProbeTimer);
    launcherProbeTimer=null;
    lastLauncherProbe='';
    if(momentReplyTimer)clearTimeout(momentReplyTimer);
    momentReplyTimer=null;
    if(notificationTimer)clearTimeout(notificationTimer);
    notificationTimer=null;
    clearMainlinePrompt(context());
    if(pickerFocusListener)window.removeEventListener('focus',pickerFocusListener);
    pickerFocusListener=null;
    if(pickerReturnTimer)clearTimeout(pickerReturnTimer);
    pickerReturnTimer=null;pickerState=null;pickerGuardUntil=0;
    closePhone();
    if (viewportListener) {
        window.visualViewport?.removeEventListener('resize', viewportListener);
        window.visualViewport?.removeEventListener('scroll', viewportListener);
        window.removeEventListener('resize', viewportListener);
        viewportListener = null;
    }
    mounted = false;
    lifecycleToken += 1;
    busyJobId += 1;
    busy = false;
    busyKind = '';
    if (activityTicker) clearInterval(activityTicker);
    activityTicker = null;
    if (autonomousTicker)clearInterval(autonomousTicker);
    autonomousTicker=null;
    for(const listener of bridgeListeners.splice(0)){
        try{
            if(typeof listener.source.removeListener==='function')
                listener.source.removeListener(listener.event,listener.handler);
            else listener.source.off?.(listener.event,listener.handler);
        }catch(error){recordError('解除正文事件监听',error);}
    }
    bridgeNeedsSync=false;
    bridgeSyncWorking=false;
    if (listeningSource && chatChangedHandler) {
        if (typeof listeningSource.removeListener === 'function') {
            listeningSource.removeListener(listeningEvent, chatChangedHandler);
        } else if (typeof listeningSource.off === 'function') {
            listeningSource.off(listeningEvent, chatChangedHandler);
        }
    }
    listeningSource = null;
    listeningEvent = null;
    chatChangedHandler = null;
    document.getElementById(WAND_ENTRY_ID)?.remove();
    wandEntry = null;
    document.getElementById(EXTENSION_PANEL_ID)?.remove();
    extensionSettingsPanel=null;
    nodes?.launcher?.remove();
    root?.remove();
    phoneInteraction?.shutdown();
    root = null;
    nodes = null;
    phoneInteraction=null;
    activeContactId = PRIMARY_CONTACT_ID;
    npcCandidates=[];npcScanSession=null;momentImageDraft='';
    statusText = '';
    statusKind = 'info';
    activeScreen = 'home';
}

function bindReady() {
    if (!extensionEnabled) return;
    if (!document.body) {
        // The phone shell does not require a SillyTavern context to appear.
        // Wait only for the document body, never for host event API shape.
        if (!bootstrapTimer) {
            bootstrapTimer = setTimeout(() => {
                bootstrapTimer = null;
                bindReady();
            }, 500);
        }
        return;
    }
    if (bootstrapTimer) clearTimeout(bootstrapTimer);
    bootstrapTimer = null;
    // Both 1.18 and 1.19 insert #extensionsMenu asynchronously. Observe
    // insertion/replacement without a 15-second deadline or polling forever.
    if (!wandObserver && typeof MutationObserver === 'function') {
        wandObserver = new MutationObserver(() => {
            if (extensionEnabled) {
                installWandEntry();installExtensionSettingsEntry();
                if(mounted&&floatLauncherEnabled()&&!nodes?.launcher?.isConnected)
                    scheduleLauncherProbe('页面移除了悬浮按钮');
            }
        });
        wandObserver.observe(document.body, { childList: true, subtree: true });
    }
    installWandEntry();
    installExtensionSettingsEntry();
    if (!mounted) {
        try {
            mount();
        } catch (error) {
            // Remove partial UI/listeners so a later activation can retry.
            unmount();
            installWandEntry();
            throw error;
        }
    }
}

// activate runs on every successful page-load activation; enable runs when the
// user changes the extension's enabled state. They are not interchangeable.
export function onActivate() { extensionEnabled = true; bindReady(); }
export function onEnable() { extensionEnabled = true; bindReady(); }
export function onDisable() {
    extensionEnabled = false;
    if (bootstrapTimer) clearTimeout(bootstrapTimer);
    bootstrapTimer = null;
    wandObserver?.disconnect();
    wandObserver = null;
    unmount();
}

// bootstrap owns activation, including imports that finish after disable.

