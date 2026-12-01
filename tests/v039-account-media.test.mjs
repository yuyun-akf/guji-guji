import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8').replace(/^export /gm,'');
const db='st_little_phone_v1';
const avatar='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

function setup(){
    const ctx={
        name1:'访客',characterId:0,chatId:'a',characters:[{name:'角色甲',avatar:'a.png'},{name:'角色甲',avatar:'b.png'}],
        powerUserSettings:{persona:'mask-a'},chatMetadata:{},extensionSettings:{gujiguji:{}},
        saveMetadata:async()=>{},saveSettingsDebounced(){}
    };
    const errors=[];
    const box=vm.createContext({window:{SillyTavern:{getContext:()=>ctx}},structuredClone,
        AbortController,Event,setTimeout,clearTimeout,console:{warn:message=>errors.push(message),error:message=>errors.push(message)}});
    vm.runInContext(source('index.js')+source('weibo.js')+source('groups.js')+source('memory.js')+`
      mounted=true;activeScreen='chat';
      nodes={input:{value:'',dispatchEvent(){}},emojiPanel:{},morePanel:{},quotedPreview:{},quotedText:{}};
      updateBusy=()=>{};render=()=>{};setStatus=()=>{};recordActivity=()=>{};notifyInteraction=()=>{};
      startBusy=()=>1;finishBusy=()=>{};
      globalThis.api={readRootData,readData,writeData,newData,phoneAccountScope,readPhoneAccounts,
        sharedQunxingAccounts,commitSharedQunxingProfiles,editPhoneAccount,phoneUserDisplayName,phoneBio,
        captureSession,sendUserMessage,buildPrompt,parseStickerReply,exportChatPayload,parseChatImport,
        splitVirtualPhotos,messageQuoteText,recallPhoneMessage,normalizedChatAttachment,saveChatFavorite,
        createGroupsModule,createPhoneMemoryModule,phoneMemoryText,registerGujiVoiceProvider,requestVoice,
        createGujiAudioMessage,selectQuote:id=>{quotedMessageId=id;}};
    `,box);
    return {ctx,api:box.api,errors};
}
const clone=value=>JSON.parse(JSON.stringify(value));
function open(ctx,api,chat,extra={}){
    ctx.chatId=chat;
    ctx.chatMetadata={[db]:{...api.newData(),friendship:{state:'friends'},...extra}};
    return ctx.chatMetadata;
}

test('old and edited account fields follow card and persona only, with story data isolated',async()=>{
    const {ctx,api}=setup();
    const oldContact={id:'npc:old',name:'同事乙',description:'爱画画',remark:'同事',relationship:'本存档认识'};
    const legacy=open(ctx,api,'a',{
        primaryRemark:'老师',avatars:{user:avatar,character:avatar},contacts:[oldContact],
        conversations:{'npc:old':{avatars:{character:avatar},friendship:{state:'friends'},messages:[{id:'a-npc',text:'私聊'}]}},
        messages:[{id:'a-msg',text:'正文外的消息'}],
        qunxing:{profile:{nickname:'群星访客',avatar},accounts:[{id:'star',source:'manual',name:'角色甲',avatar}],
            following:['star'],posts:[{id:'post'}]}
    });
    const legacyBefore=clone(legacy);
    assert.equal(api.readData(ctx,'npc:old').avatars.character,avatar);
    api.editPhoneAccount(ctx,'user',{name:'咕叽聊访客',bio:'喜欢旅行'});
    api.editPhoneAccount(ctx,'npc:old',{remark:'画友',voiceBindings:{tts:'sample-voice'}});
    assert.deepEqual(clone(legacy),legacyBefore);
    open(ctx,api,'b',{
        friendship:{state:'stranger'},contacts:[{id:'npc:new',name:'同事乙',description:'旧资料',relationship:'在车站遇见'}],
        conversations:{'npc:new':{friendship:{state:'blocked'},messages:[]}}
    });
    const data=api.readRootData(ctx);
    assert.equal(data.primaryRemark,'老师');
    assert.equal(data.avatars.user,avatar);
    assert.equal(api.phoneUserDisplayName(ctx),'咕叽聊访客');
    assert.equal(api.phoneBio('user',ctx),'喜欢旅行');
    assert.equal(data.contacts[0].description,'爱画画');
    assert.equal(data.contacts[0].relationship,'在车站遇见');
    assert.equal(data.contacts[0].remark,'画友');
    assert.equal(api.readData(ctx,'npc:new').avatars.character,avatar);
    assert.equal(api.readData(ctx,'npc:new').friendship.state,'blocked');
    assert.equal(data.messages.length,0);
    assert.equal(data.qunxing,undefined);
    assert.equal(api.readPhoneAccounts(ctx).profile.nickname,'群星访客');
    assert.equal(api.sharedQunxingAccounts(ctx)[0].avatar,avatar);

    ctx.chatMetadata=legacy;ctx.chatId='a';ctx.powerUserSettings.persona='mask-b';
    assert.equal(api.readRootData(ctx).avatars.user,'');
    assert.equal(api.readData(ctx,'npc:old').avatars.character,'');
    assert.equal(api.phoneUserDisplayName(ctx),'访客');
    assert.equal(api.readPhoneAccounts(ctx).profile,undefined);
    assert.equal(api.sharedQunxingAccounts(ctx),null);
    assert.equal(api.readData(ctx,'npc:old').messages[0].id,'a-npc');
    ctx.powerUserSettings.persona='mask-a';ctx.characterId=1;
    open(ctx,api,'other');
    assert.equal(api.readRootData(ctx).avatars.user,'');
    assert.equal(api.sharedQunxingAccounts(ctx),null);
});

test('shared Qunxing updates roll back on a story write failure and deleted legacy accounts stay deleted',async()=>{
    const {ctx,api}=setup();
    const old={id:'manual',source:'manual',name:'角色甲'};
    open(ctx,api,'a',{qunxing:{accounts:[old],profile:{nickname:'初始'}}});
    assert.equal(api.sharedQunxingAccounts(ctx)[0].id,old.id);
    await assert.rejects(api.commitSharedQunxingProfiles(ctx,{accounts:[],profile:{nickname:'临时'}},async()=>{
        throw Error('模拟存档失败');
    }),/模拟存档失败/);
    assert.equal(api.sharedQunxingAccounts(ctx).length,1);
    assert.equal(api.readPhoneAccounts(ctx).profile.nickname,'初始');
    await api.commitSharedQunxingProfiles(ctx,{accounts:[],profile:{nickname:'继承'}},async()=>{});
    open(ctx,api,'b',{qunxing:{accounts:[old],profile:{nickname:'旧档'}}});
    assert.deepEqual(clone(api.sharedQunxingAccounts(ctx)),[]);
    assert.equal(api.readPhoneAccounts(ctx).profile.nickname,'继承');
});

test('mixed photo messages retain order, quotes, recall, favorites, prompt and old backup shape',async()=>{
    const {ctx,api}=setup();
    open(ctx,api,'a',{messages:[{id:'old',from:'character',text:'早上好'}]});
    api.selectQuote('old');
    await api.sendUserMessage('到了［桥下的小船］再看［山顶的旗子］。');
    let story=api.readRootData(ctx);
    assert.deepEqual(clone(story.messages.slice(1).map(m=>[m.text,m.virtualPhoto===true])),[
        ['到了',false],['桥下的小船',true],['再看',false],['山顶的旗子',true],['。',false]
    ]);
    assert.equal(story.messages[1].replyTo,'old');
    assert.match(JSON.stringify(api.buildPrompt(story)),/\[照片\] 桥下的小船/);
    const photo=story.messages[2];
    await api.saveChatFavorite('contact','primary',photo);
    story=api.readRootData(ctx);
    const snapshot=clone(api.exportChatPayload(ctx,story));
    assert.equal(snapshot.format,'gujiguji-chat');
    assert.equal(snapshot.version,1);
    assert.equal(api.parseChatImport(JSON.stringify(snapshot))[2].virtualPhoto,true);
    const copy=structuredClone(story);
    assert.equal(api.recallPhoneMessage(copy.messages,photo.id,'user'),true);
    await api.writeData(ctx,copy);
    story=api.readRootData(ctx);
    assert.doesNotMatch(JSON.stringify(api.buildPrompt(story)),/桥下的小船/);
    assert.equal(story.chatFavorites[0].message.text,'桥下的小船');
    assert.equal(api.parseStickerReply('[[reply:old]]［照片里的 [PHONE_NEXT] 字样］好',{},[])[0].text,'照片里的 [PHONE_NEXT] 字样');
});

test('group photo and file memory retains scope and ignores recalled content',async()=>{
    const {ctx,api}=setup();
    open(ctx,api,'a',{storyTime:'2026-10-02T12:00',groupChats:[{id:'g',name:'读书群',members:['primary','npc:b'],messages:[]}]});
    const group=api.createGroupsModule({context:()=>ctx,readRootData:api.readRootData,
        writeData:api.writeData,splitVirtualPhotos:api.splitVirtualPhotos});
    await group.sendGroupMessage('g','看［桌上的书］［两杯咖啡］');
    await group.sendGroupMessage('g','[文件]',{attachment:{name:'书目.pdf',description:'最新书目'}});
    const data=api.readRootData(ctx),messages=data.groupChats[0].messages;
    assert.equal(messages.length,4);
    assert.equal(api.recallPhoneMessage(messages,messages[1].id,'user'),true);
    let prompt;
    const memory=api.createPhoneMemoryModule({
        context:()=>ctx,getNodes:()=>null,readRootData:api.readRootData,writeData:api.writeData,messageQuoteText:api.messageQuoteText,
        phoneGenerate:async(_ctx,options)=>{
            prompt=options.prompt[0].content;
            return JSON.stringify({threads:[{id:'group:g',summary:'桌上有两杯咖啡'}]});
        }
    });
    assert.equal(await memory.summarize(true),true);
    assert.match(prompt,/\[照片\] 两杯咖啡/);
    assert.match(prompt,/书目\.pdf/);
    assert.doesNotMatch(prompt,/桌上的书/);
    assert.match(api.phoneMemoryText(api.readRootData(ctx),'group:g'),/两杯咖啡/);
    assert.equal(api.phoneMemoryText(api.readRootData(ctx),'primary'),'');
});

test('registered TTS and STT use separate settings and pass the contact voice only for TTS',async()=>{
    const {ctx,api}=setup();
    open(ctx,api,'a');
    const seen=[];
    const audio='data:audio/wav;base64,AAAA';
    const unregister=api.registerGujiVoiceProvider('sample',{
        synthesize:async options=>{seen.push(options);return {audio};},
        transcribe:async options=>{seen.push(options);return {text:'书店见'};}
    });
    ctx.extensionSettings.gujiguji.phoneVoiceServices={
        synthesize:{provider:'sample',model:'tts-model'},transcribe:{provider:'sample',model:'stt-model'}
    };
    api.editPhoneAccount(ctx,'primary',{voiceBindings:{sample:'selected'}});
    const message=api.createGujiAudioMessage({audio,duration:2});
    assert.equal(message.voiceDuration,2);
    assert.equal(await api.requestVoice({id:'tts',text:'你好'},'primary','synthesize',ctx),audio);
    assert.equal(await api.requestVoice(message,'user','transcribe',ctx),'书店见');
    assert.equal(seen[0].model,'tts-model');
    assert.equal(seen[0].voice,'selected');
    assert.equal(seen[1].model,'stt-model');
    assert.equal(seen[1].audio,audio);
    assert.equal(api.normalizedChatAttachment({name:'a/b.pdf',size:3,data:'AAAA'}).name,'a_b.pdf');
    assert.equal(api.normalizedChatAttachment({name:'test.pdf',size:2,data:'AAAA'}),null);
    unregister();
    await assert.rejects(api.requestVoice(message,'user','transcribe',ctx),/尚未配置/);
});
