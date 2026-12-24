'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { visibleRefresh } from '@/lib/visible-refresh';
import { createPortal } from 'react-dom';
import { chatBookingId, chatSessionBubbles, chatStableTabs, mergeChatMessages, chatWasRead, presenceLabel, chatThreadTag, type ChatRead, type ChatArea, type ChatMessage, type ChatThread } from '@/lib/chat-dock';
import {CHAT_FILE_TYPES,MAX_CHAT_FILE} from '@/lib/chat-files';
import { initials } from '@/lib/people';
import { Icon } from './icon';
import {ChatMessageExtras} from './chat-message-extras';
import styles from './floating-chat.module.css';
import {appendBubbleTrail,pointBehindBubbleTrail,seedBubbleTrail,type BubblePoint} from '@/lib/chat-bubble-motion';

const CHAT_EMOJIS = [
  '😀','😄','😁','😂','🤣','😊','🥰','😍','😘','😎',
  '😉','😢','😭','🥹','🤔','😮','😴','🥳','🤩','😡',
  '👍','👏','🙌','🙏','🤝','👋','❤️','💚','💙','🔥',
  '🎉','✨','🌊','🏄','🪁','☀️','💪','✅','🚀','💯',
] as const;

type BubbleGlowStyle = CSSProperties & {
  '--bubble-ring-alpha': string;
  '--bubble-glow-alpha': string;
  '--bubble-shadow-alpha': string;
};

type TrailAvatar = {
  id:string;
  node:HTMLButtonElement;
  origin:BubblePoint;
  position:BubblePoint;
};
type TrailDrag = {
  id:number;x:number;y:number;left:number;top:number;moved:boolean;
  leader:BubblePoint;
  pointer:BubblePoint;
  path:BubblePoint[];
  nodes:TrailAvatar[];
};
const clampBubble=(v:number,min:number,max:number)=>Math.min(Math.max(v,min),Math.max(min,max));

function Photo({thread}: {thread:ChatThread}) {
  const [failed,setFailed] = useState<string|null>(null);
  return <span className={styles.photo}>
    <span aria-hidden="true">{initials(thread.name)}</span>
    {thread.photoUrl && failed!==thread.photoUrl ? <img src={thread.photoUrl} alt={`Foto de ${thread.name}`}
      onError={()=>setFailed(thread.photoUrl ?? null)} /> : null}
  </span>;
}

// A request owns only its booking. The ref also guards two taps before React renders.
function useThreadTask(id:string|null) {
  type Kind = 'send'|'upload'|'locate'|'history';
  const active = useRef(new Map<string,Kind>());
  const [tasks,setTasks] = useState(new Map<string,Kind>());
  function begin(kind:Kind) {
    if(!id || active.current.has(id))return false;
    active.current.set(id,kind);
    setTasks(new Map(active.current));
    return true;
  }
  function finish() {
    if(id && active.current.delete(id))setTasks(new Map(active.current));
  }
  return {kind:id ? tasks.get(id) : undefined,begin,finish};
}

export function FloatingChat({area,viewerId}: {area:ChatArea;viewerId:string}) {
  const [mounted,setMounted] = useState(false);
  const [threads,setThreads] = useState<ChatThread[]>([]);
  // Dismissing an avatar hides only the current unread batch. A newer
  // incoming message brings the bubble back without deleting messages.
  const [hiddenUnread,setHiddenUnread] = useState<Record<string,string>>({});
  const [bubblePosition,setBubblePosition] = useState<{x:number;y:number}|null>(null);
  const [draggingBubble,setDraggingBubble] = useState(false);
  const [trashHot,setTrashHot] = useState(false);
  const bubbleDrag = useRef<TrailDrag|null>(null);
  const bubbleNodes=useRef(new Map<string,HTMLButtonElement>());
  const bubbleGroup=useRef<HTMLDivElement|null>(null);
  const bubbleTrailFrame=useRef<number|null>(null);
  const bubbleSnapFrame=useRef<number|null>(null);
  const bubbleSnapTimer=useRef<number|null>(null);
  const pendingSnap=useRef<Map<string,BubblePoint>|null>(null);
  const suppressBubbleClick = useRef(false);
  const bubbleSide = useRef<'left'|'right'>('right');
  const [open,setOpen] = useState(false);
  const [attachmentsOpen,setAttachmentsOpen] = useState(false);
  const [emojiOpen,setEmojiOpen] = useState(false);
  const [visibleViewport,setVisibleViewport] = useState<{top:number;height:number;keyboard:boolean}|null>(null);
  const [selectedId,setSelectedId] = useState<string|null>(null);
  const [closingChat,setClosingChat] = useState<{dx:number;dy:number}|null>(null);
  const [borderTrace,setBorderTrace] = useState<{width:number;height:number;path:string}|null>(null);
  const chatCloseTimer=useRef<number|null>(null);
  const pendingClosedTab=useRef<string|null>(null);
  const openDock=useRef<HTMLElement|null>(null);
  const openPanel=useRef<HTMLElement|null>(null);
  const photoStrip=useRef<HTMLElement|null>(null);
  const outlineTrack=useRef<SVGSVGElement|null>(null);
  // Never show the full booking history as a row of repeated contact photos.
  // Only sessions the user opened, or new unread conversations, get a tab.
  const [openedIds,setOpenedIds] = useState<string[]>([]);
  const [tabSequence,setTabSequence] = useState<string[]>([]);
  // Drag one top-edge portrait to X to close just that conversation.
  const [draggedTopTab,setDraggedTopTab] = useState<{id:string;x:number;y:number}|null>(null);
  const topTabDrag=useRef<{id:string;pointerId:number;x:number;y:number;moved:boolean}|null>(null);
  const suppressTopTabClick=useRef<string|null>(null);
  const [detail,setDetail] = useState<ChatThread|null>(null);
  const [messages,setMessages] = useState<ChatMessage[]>([]);
  const [hasOlder,setHasOlder] = useState(false);
  const historyTask=useThreadTask(selectedId);
  const loadingOlder=historyTask.kind==='history';
  const [drafts,setDrafts] = useState<Record<string,string>>({});
  const delivery=useThreadTask(selectedId);
  const sending=delivery.kind==='send';
  const uploading=delivery.kind==='upload';
  const [errors,setErrors]=useState<Record<string,string>>({});
  const error=selectedId ? errors[selectedId] : '';
  function setError(message:string){
    if(selectedId)setErrors(previous=>({...previous,[selectedId]:message}));
  }
  const [inboxError,setInboxError] = useState('');
  const [connectionError,setConnectionError] = useState('');
  const [featuresReady,setFeaturesReady] = useState(false);
  const [showOnline,setShowOnline] = useState(true);
  const [peerLastSeen,setPeerLastSeen] = useState<string|null>(null);
  const [peerRead,setPeerRead] = useState<ChatRead|null>(null);
  const locationTask=useThreadTask(selectedId);
  const locating=locationTask.kind==='locate';
  const [locationDraft,setLocationDraft] = useState<{latitude:number;longitude:number;accuracy:number}|null>(null);
  const pickerOwner=useRef<string|null>(null);
  const photoInput=useRef<HTMLInputElement>(null);
  const fileInput=useRef<HTMLInputElement>(null);
  const [deliveries] = useState(() => new EventTarget());
  const lastRead=useRef('');
  const visibilityBusy=useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const viewportRaf = useRef<number|null>(null);
  const follow = useRef(true);
  const historyLoaded = useRef(false);
  const restoreScroll = useRef<{height:number;top:number}|null>(null);
  const marking = useRef(false);
  const selectedRef = useRef<string|null>(null);
  const endpoint = `/${area}/chat-live`;
  const bubbleList=chatSessionBubbles(threads,openedIds,hiddenUnread);
  const switcherThreads=chatStableTabs(threads,selectedId,openedIds,hiddenUnread,tabSequence);
  const stableTabKeys=switcherThreads.map(t=>t.id).join('|');
  // Latest unread conversation (index zero) is always the topmost avatar.
  // Each older conversation remains half-visible behind it, extending
  // inward from the chosen screen edge (right -> left, left -> right).
  const bubbleStep=29;
  const stackWidth=58+Math.max(0,bubbleList.length-1)*bubbleStep;
  const stackHeight=58;
  const extraUnreadThreads=Math.max(0,threads.filter(t=>
    openedIds.includes(t.id) || (t.unread>0 && hiddenUnread[t.id]!==t.lastAt)
  ).length-bubbleList.length);
  const last = messages.at(-1);
  const first = messages[0];
  const thread = detail?.id === selectedId ? detail : threads.find(t=>t.id===selectedId);

  const refreshInbox = useCallback(async (signal?:AbortSignal) => {
    const response = await fetch(endpoint,{cache:'no-store',signal});
    if (signal?.aborted) return;
    const clear = () => {setThreads([]);setMessages([]);setDrafts({});setErrors({});setDetail(null);setOpen(false);setSelectedId(null);setOpenedIds([]);setTabSequence([]);setHiddenUnread({});setLocationDraft(null);selectedRef.current=null;};
    if (response.status===401 || response.status===403 || response.redirected) {
      clear();throw new Error('Entre novamente para abrir as conversas.');
    }
    if (!response.ok) throw new Error('As conversas estão temporariamente indisponíveis.');
    const data = await response.json();
    if (signal?.aborted) return;
    if(data.viewerId!==viewerId){clear();throw new Error('Sua conta mudou. Atualize a página.');}
    setFeaturesReady(data.featuresReady);if(!visibilityBusy.current)setShowOnline(data.showOnline);
    setThreads(data.threads);setInboxError('');
  },[endpoint,viewerId]);

  // Append freshly received conversations at the RIGHT edge once; changing
  // which portrait is selected must never reorder existing tabs.
  useEffect(()=>{
    const active=chatSessionBubbles(threads,openedIds,hiddenUnread).map(t=>t.id);
    if(selectedId && threads.some(t=>t.id===selectedId) && !active.includes(selectedId))
      active.push(selectedId);
    setTabSequence(previous=>{
      const eligible=new Set(active);
      const next=previous.filter(id=>eligible.has(id));
      for(const id of active)if(!next.includes(id))next.push(id);
      return next.length===previous.length && next.every((id,i)=>id===previous[i])
        ? previous : next;
    });
  },[threads,openedIds,hiddenUnread,selectedId]);

  useEffect(()=>{
    setMounted(true);
    return visibleRefresh(async signal => {
      try { await refreshInbox(signal); }
      catch { if (!signal.aborted) setInboxError('Não foi possível atualizar as conversas. Vamos tentar novamente.'); }
    }, 3000, true, deliveries);
  },[refreshInbox,deliveries]);

  const show = useCallback((id:string) => {
    // Selection changes only the conversation and its highlight, NEVER
    // the horizontal position of any already opened photograph.
    if(chatCloseTimer.current!==null){window.clearTimeout(chatCloseTimer.current);chatCloseTimer.current=null;}
    pendingClosedTab.current=null;
    setClosingChat(null);
    setTabSequence(previous=>previous.includes(id)?previous:[...previous,id]);
    setOpenedIds(previous=>previous.includes(id)?previous:[...previous,id]);
    selectedRef.current=id;
    if (selectedId!==id) {
      setMessages([]);setDetail(null);setHasOlder(false);historyLoaded.current=false;follow.current=true;
      setPeerLastSeen(null);setPeerRead(null);setLocationDraft(null);lastRead.current='';
    }
    setConnectionError('');setAttachmentsOpen(false);setEmojiOpen(false);setSelectedId(id);setOpen(true);
  },[selectedId]);

  // Existing "Conversar" links open the dock; modified clicks keep full-page navigation.
  useEffect(()=>{
    const click = (event:MouseEvent) => {
      if (event.defaultPrevented || event.button!==0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest('a') : null;
      if (!anchor || anchor.target==='_blank' || anchor.hasAttribute('download') || anchor.dataset.chatNavigation==='page') return;
      const url = new URL(anchor.href,window.location.href);
      if (url.origin!==window.location.origin || url.search || url.hash) return;
      const id=chatBookingId(url.pathname,area);
      if (id) {event.preventDefault();show(id);return;}
      // Menu > Conversas opens the same floating inbox without creating a
      // permanent launcher. Modified clicks can still open the full page.
      if (url.pathname.replace(/\/$/, '') === `/${area}/atendimento`) {
        event.preventDefault();
        selectedRef.current=null;
        setSelectedId(null);
        setOpen(true);
      }
    };
    // Capture before Next Link handles the click at the React root.
    document.addEventListener('click',click,true);
    return ()=>document.removeEventListener('click',click,true);
  },[area,show]);

  useEffect(()=>{
    if (!open || !selectedId) return;
    const stop = visibleRefresh(async signal => {
      try {
        const response=await fetch(`${endpoint}?bookingId=${selectedId}`,{cache:'no-store',signal});
        const data=await response.json();
        if (signal.aborted || selectedRef.current!==selectedId) return;
        if (!response.ok || data.viewerId!==viewerId) {
          if ([401,403,404].includes(response.status) || (response.ok && data.viewerId!==viewerId)) {
            setMessages([]);setDetail(null);setOpen(false);setSelectedId(null);selectedRef.current=null;
          }
          throw new Error(data.error || 'Conversa indisponível.');
        }
        setConnectionError('');setDetail(data.thread);setMessages(previous=>mergeChatMessages(previous,data.messages));
        setFeaturesReady(data.featuresReady);setPeerLastSeen(data.peerLastSeen);setPeerRead(data.peerRead);
        if (!historyLoaded.current) setHasOlder(data.hasOlder);
      } catch (cause) {if (!signal.aborted) setConnectionError(cause instanceof Error?cause.message:'Não foi possível abrir a conversa.');}
    }, 3000, true, deliveries);
    // On iPhone, focusing on open summons the keyboard and scrolls the
    // fixed window under the status bar before it can measure VisualViewport.
    // The user decides when to focus the composer.
    if (window.innerWidth >= 768) input.current?.focus();
    return stop;
  },[endpoint,open,selectedId,viewerId,deliveries]);

  // iOS WebKit keeps fixed portals relative to the layout viewport while
  // the keyboard shrinks/pans its *visual* viewport. Follow both resize and
  // scroll; this keeps the header visible and the composer above the keyboard.
  useEffect(()=>{
    if(!open)return;
    const vv=window.visualViewport;
    if(!vv)return;
    const sync=()=>{
      if(window.innerWidth>=768)return;
      const top=Math.max(0,vv.offsetTop);
      const height=Math.max(230,vv.height);
      const keyboard=window.innerHeight-(vv.height+vv.offsetTop)>110;
      setVisibleViewport(previous=>
        previous && Math.abs(previous.top-top)<1 && Math.abs(previous.height-height)<1 &&
        previous.keyboard===keyboard ? previous : {top,height,keyboard});
    };
    const schedule=()=>{
      if(viewportRaf.current!==null)window.cancelAnimationFrame(viewportRaf.current);
      viewportRaf.current=window.requestAnimationFrame(()=>{
        viewportRaf.current=null;
        sync();
      });
    };
    sync();
    vv.addEventListener('resize',schedule);
    vv.addEventListener('scroll',schedule);
    window.addEventListener('resize',schedule);
    window.addEventListener('orientationchange',schedule);
    return ()=>{
      vv.removeEventListener('resize',schedule);
      vv.removeEventListener('scroll',schedule);
      window.removeEventListener('resize',schedule);
      window.removeEventListener('orientationchange',schedule);
      if(viewportRaf.current!==null)window.cancelAnimationFrame(viewportRaf.current);
      viewportRaf.current=null;
    };
  },[open]);

  useEffect(()=>{
    const el=box.current;
    if (!el) return;
    if (restoreScroll.current) {
      el.scrollTop=el.scrollHeight-restoreScroll.current.height+restoreScroll.current.top;
      restoreScroll.current=null;
    } else if (follow.current) el.scrollTop=el.scrollHeight;
  },[first?.id,last?.id,open,selectedId]);

  useEffect(()=>{
    const notifications=threads.find(t=>t.id===selectedId)?.notificationIds.slice(0,100) ?? [];
    const readKey=`${selectedId}:${last?.id}:${featuresReady}`;
    if (!open || !selectedId || !last || (!notifications.length && lastRead.current===readKey) || marking.current
      || !follow.current || document.visibilityState!=='visible' || !document.hasFocus()) return;
    const el=box.current;
    if(!el || el.scrollHeight-el.scrollTop-el.clientHeight>=70)return;
    marking.current=true;
    void fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','x-vento-chat':'1'},
      body:JSON.stringify({type:'read',bookingId:selectedId,ids:notifications,through:last.created_at,lastMessageId:last.id})})
      .then(async response=>{if(response.ok){const data=await response.json();const read=new Set<string>(data.ids);
        lastRead.current=readKey;
        if(read.size)setThreads(previous=>previous.map(t=>t.id!==selectedId?t:{...t,
          notificationIds:t.notificationIds.filter(id=>!read.has(id)),unread:Math.max(0,t.unread-read.size)}));}})
      .catch(()=>{}).finally(()=>{marking.current=false;});
  },[endpoint,last,open,selectedId,threads,featuresReady]);

  function insertEmoji(emoji:string){
    if(!selectedId)return;
    const textarea=input.current;
    const current=drafts[selectedId]??'';
    const start=textarea?.selectionStart??current.length;
    const end=textarea?.selectionEnd??start;
    const next=current.slice(0,start)+emoji+current.slice(end);
    if(next.length>2000)return;
    const caret=start+emoji.length;
    setDrafts(previous=>({...previous,[selectedId]:next}));
    setEmojiOpen(false);
    window.requestAnimationFrame(()=>{
      textarea?.focus({preventScroll:true});
      textarea?.setSelectionRange(caret,caret);
    });
  }

  async function send(event:React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();if (!selectedId || selectedRef.current!==selectedId) return;
    const id=selectedId;const original=drafts[id] ?? '';const body=original.trim();
    if (!body || !delivery.begin('send')) return;
    setError('');
    try {
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','x-vento-chat':'1'},
        body:JSON.stringify({type:'send',bookingId:id,body})});
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      setDrafts(previous=>({...previous,[id]:previous[id]===original?'':(previous[id] ?? '')}));
      if(selectedRef.current===id)follow.current=true;
      // The send is complete. Reuse cancellable reads without blocking the composer.
      deliveries.dispatchEvent(new Event('change'));
    } catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível enviar. Sua mensagem foi preservada.');}
    finally{delivery.finish();if(selectedRef.current===id && window.innerWidth>=768)input.current?.focus();}
  }
  async function older() {
    if (!first || !selectedId || !historyTask.begin('history')) return;
    const id=selectedId;
    try {
      const response=await fetch(`${endpoint}?bookingId=${id}&before=${encodeURIComponent(first.created_at)}&messageId=${first.id}`,{cache:'no-store'});
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      if(selectedRef.current!==id || data.viewerId!==viewerId)return;
      if(box.current)restoreScroll.current={height:box.current.scrollHeight,top:box.current.scrollTop};
      historyLoaded.current=true;follow.current=false;
      setMessages(previous=>mergeChatMessages(data.messages,previous));setHasOlder(data.hasOlder);
    }catch{if(selectedRef.current===id)setError('Não foi possível carregar as mensagens anteriores.');}
    finally{historyTask.finish();}
  }
  function requestClose(dismissId:string|null=null){
    if(chatCloseTimer.current!==null)return;
    // Preserve the exterior tab coordinates before the panel is removed.
    // Remaining portraits will travel back to the original floating stack
    // one by one using the existing FLIP/snap animation.
    const from=new Map<string,BubblePoint>();
    photoStrip.current?.querySelectorAll<HTMLButtonElement>('button[data-chat-id]').forEach(button=>{
      const id=button.dataset.chatId;
      if(!id)return;
      const rect=button.getBoundingClientRect();
      from.set(id,{x:rect.left+rect.width/2,y:rect.top+rect.height/2});
    });
    pendingSnap.current=from;
    pendingClosedTab.current=dismissId;
    const panel=openPanel.current?.getBoundingClientRect();
    const selected=photoStrip.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]')?.getBoundingClientRect();
    const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(panel){
      // The open dialog visually contracts into the active portrait.
      const targetX=selected?selected.left+selected.width/2:panel.left+panel.width/2;
      const targetY=selected?selected.top+selected.height/2:panel.top;
      setClosingChat({
        dx:targetX-(panel.left+panel.width/2),
        dy:targetY-(panel.top+panel.height/2)
      });
    }
    chatCloseTimer.current=window.setTimeout(()=>{
      chatCloseTimer.current=null;
      const closingId=pendingClosedTab.current;
      pendingClosedTab.current=null;
      if(closingId){
        const target=threads.find(t=>t.id===closingId);
        if(target)setHiddenUnread(previous=>({...previous,[closingId]:target.lastAt}));
        setOpenedIds(previous=>previous.filter(id=>id!==closingId));
      }
      selectedRef.current=null;
      setSelectedId(null);
      setAttachmentsOpen(false);
      setEmojiOpen(false);
      setOpen(false);
      setClosingChat(null);
    },reduceMotion?0:470);
  }
  function closeOutside(){
    // Backdrop closes visually but keeps all opened bubbles and their
    // original left/right edge and height, ready for sequential re-entry.
    requestClose();
  }
  function minimize(){
    // The X removes only this active conversation; the others return.
    requestClose(selectedId);
  }
  function dismissTopConversation(id:string){
    // Only remove this local session and unread alert; never delete messages.
    const thread=threads.find(t=>t.id===id);
    if(thread) setHiddenUnread(previous=>({...previous,[id]:thread.lastAt}));
    setOpenedIds(previous=>previous.filter(threadId=>threadId!==id));
    if(selectedId===id)requestClose(id);
  }
  const onTopTabDown=(event:ReactPointerEvent<HTMLButtonElement>,id:string)=>{
    if(event.button!==0 || topTabDrag.current)return;
    topTabDrag.current={id,pointerId:event.pointerId,x:event.clientX,y:event.clientY,moved:false};
  };
  const onTopTabMove=(event:ReactPointerEvent<HTMLButtonElement>)=>{
    const drag=topTabDrag.current;
    if(!drag || drag.pointerId!==event.pointerId)return;
    if(!drag.moved && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<9)return;
    if(!drag.moved){
      drag.moved=true;
      event.currentTarget.setPointerCapture(event.pointerId);
      suppressTopTabClick.current=drag.id;
    }
    if(event.cancelable)event.preventDefault();
    setDraggedTopTab({id:drag.id,x:event.clientX,y:event.clientY});
    const targetY=window.innerHeight-(area==='aluno'?128:110);
    setTrashHot(Math.abs(event.clientX-window.innerWidth/2)<73 &&
      Math.abs(event.clientY-targetY)<73);
  };
  const onTopTabUp=(event:ReactPointerEvent<HTMLButtonElement>)=>{
    const drag=topTabDrag.current;
    if(!drag || drag.pointerId!==event.pointerId)return;
    topTabDrag.current=null;
    if(event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    setDraggedTopTab(null);
    setTrashHot(false);
    if(!drag.moved)return;
    suppressTopTabClick.current=drag.id;
    window.setTimeout(()=>{
      if(suppressTopTabClick.current===drag.id)suppressTopTabClick.current=null;
    },180);
    const targetY=window.innerHeight-(area==='aluno'?128:110);
    if(Math.abs(event.clientX-window.innerWidth/2)<73 &&
       Math.abs(event.clientY-targetY)<73) dismissTopConversation(drag.id);
    // Otherwise, the photo returns to its previous top-edge position.
  };
  const onTopTabCancel=()=>{
    topTabDrag.current=null;
    setDraggedTopTab(null);
    setTrashHot(false);
  };

  async function visibility(visible:boolean){
    if(visibilityBusy.current)return;visibilityBusy.current=true;setShowOnline(visible);
    try{const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','x-vento-chat':'1'},body:JSON.stringify({type:'visibility',visible})});
      if(!response.ok)throw new Error();
    }catch{setShowOnline(!visible);setInboxError('Não foi possível alterar seu status.');}
    finally{visibilityBusy.current=false;}
  }
  async function upload(file:File|undefined){
    if(!file || !selectedId || pickerOwner.current!==selectedId || selectedRef.current!==selectedId)return;
    if(!file.size || file.size>MAX_CHAT_FILE){setError('Escolha um arquivo de até 10 MB.');return;}
    if(!delivery.begin('upload'))return;
    const id=selectedId;setError('');
    try{
      const form=new FormData();form.set('bookingId',id);form.set('file',file);
      const response=await fetch(endpoint,{method:'POST',headers:{'x-vento-chat':'1'},body:form});
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      if(selectedRef.current===id)follow.current=true;
      deliveries.dispatchEvent(new Event('change'));
    }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível enviar o arquivo.');}
    finally{delivery.finish();}
  }
  function locate(){
    if(!selectedId || selectedRef.current!==selectedId || locating)return;
    if(!navigator.geolocation){setError('Localização indisponível neste navegador.');return;}
    if(!locationTask.begin('locate'))return;
    const id=selectedId;setError('');
    const failed=()=>{
      locationTask.finish();
      if(selectedRef.current===id)setError('Não foi possível obter a localização. Verifique a permissão do aparelho.');
    };
    try{navigator.geolocation.getCurrentPosition(position=>{
      if(selectedRef.current===id)setLocationDraft({latitude:position.coords.latitude,longitude:position.coords.longitude,accuracy:position.coords.accuracy});
      locationTask.finish();
    },failed,{enableHighAccuracy:true,timeout:10000,maximumAge:0});}
    catch{failed();}
  }
  async function shareLocation(){
    if(!selectedId || selectedRef.current!==selectedId || !locationDraft || !delivery.begin('send'))return;
    const id=selectedId;setError('');
    try{const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','x-vento-chat':'1'},
      body:JSON.stringify({type:'location',bookingId:id,latitude:locationDraft.latitude,longitude:locationDraft.longitude})});
      const data=await response.json();if(!response.ok)throw new Error(data.error);
      if(selectedRef.current===id){setLocationDraft(null);follow.current=true;}
      deliveries.dispatchEvent(new Event('change'));
    }catch(cause){setError(cause instanceof Error?cause.message:'Não foi possível compartilhar a localização.');}
    finally{delivery.finish();}
  }
  const dismissAllBubbles=useCallback(()=>{
    setHiddenUnread(previous=>{
      const next={...previous};
      for(const t of threads) if(t.unread>0) next[t.id]=t.lastAt;
      return next;
    });
    // Dragging onto the trash X dismisses both unread notifications and
    // the locally opened chat-session bubbles; the message history is safe.
    setOpenedIds([]);
    setDraggingBubble(false);setTrashHot(false);setBubblePosition(null);
  },[threads]);

  // Bubble movement follows the exact sampled finger route (including S
  // curves and circles), with each subsequent avatar travelling 29px farther
  // behind the leader plus a softer easing delay. Use DOM transforms in RAF
  // rather than rerendering React for every pointer event on iOS.
  const cancelTrailFrame=()=>{
    if(bubbleTrailFrame.current!==null){
      window.cancelAnimationFrame(bubbleTrailFrame.current);
      bubbleTrailFrame.current=null;
    }
  };
  const animateBubbleTrail=()=>{
    const drag=bubbleDrag.current;
    if(!drag || !drag.moved){bubbleTrailFrame.current=null;return;}
    const target={
      x:clampBubble(drag.leader.x+drag.pointer.x-drag.x,29,window.innerWidth-29),
      y:clampBubble(drag.leader.y+drag.pointer.y-drag.y,85,window.innerHeight-115)
    };
    appendBubbleTrail(drag.path,target);
    for(let i=0;i<drag.nodes.length;i++){
      const avatar=drag.nodes[i];
      if(!avatar)continue;
      const desired=pointBehindBubbleTrail(drag.path,i*bubbleStep);
      const strength=i===0?1:Math.max(.16,.43-i*.055);
      avatar.position={
        x:avatar.position.x+(desired.x-avatar.position.x)*strength,
        y:avatar.position.y+(desired.y-avatar.position.y)*strength
      };
      const dx=avatar.position.x-avatar.origin.x;
      const dy=avatar.position.y-avatar.origin.y;
      avatar.node.style.transform=`translate3d(${dx}px,${dy}px,0)`;
    }
    bubbleTrailFrame.current=window.requestAnimationFrame(animateBubbleTrail);
  };
  const cancelSnap=()=>{
    if(bubbleSnapFrame.current!==null){window.cancelAnimationFrame(bubbleSnapFrame.current);bubbleSnapFrame.current=null;}
    if(bubbleSnapTimer.current!==null){window.clearTimeout(bubbleSnapTimer.current);bubbleSnapTimer.current=null;}
    bubbleGroup.current?.style.removeProperty('transition');
    for(const node of bubbleNodes.current.values()){
      node.style.removeProperty('transform');
      node.style.removeProperty('transition');
      node.style.removeProperty('will-change');
    }
    pendingSnap.current=null;
  };
  const onBubbleDown=(event:ReactPointerEvent<HTMLDivElement>)=>{
    if(event.button!==0 || bubbleDrag.current || !bubbleList.length)return;
    cancelSnap();
    const box=event.currentTarget.getBoundingClientRect();
    const nodes:TrailAvatar[]=[];
    for(const thread of bubbleList){
      const node=bubbleNodes.current.get(thread.id);
      if(!node)return;
      const rect=node.getBoundingClientRect();
      const center={x:rect.left+rect.width/2,y:rect.top+rect.height/2};
      nodes.push({id:thread.id,node,origin:center,position:center});
    }
    const front=nodes[0];
    if(!front)return;
    const leader=front.origin;
    bubbleDrag.current={
      id:event.pointerId,x:event.clientX,y:event.clientY,
      left:box.left,top:box.top,moved:false,leader,
      pointer:{x:event.clientX,y:event.clientY},
      path:seedBubbleTrail(leader,Math.max(0,nodes.length-1),bubbleSide.current,bubbleStep),
      nodes
    };
  };
  const onBubbleMove=(event:ReactPointerEvent<HTMLDivElement>)=>{
    const drag=bubbleDrag.current;
    if(!drag || drag.id!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if(!drag.moved && Math.hypot(dx,dy)<7)return;
    if(!drag.moved){
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.nodes.forEach(avatar=>{
        avatar.node.style.transition='none';
        avatar.node.style.willChange='transform';
      });
      drag.moved=true;
      suppressBubbleClick.current=true;
      setDraggingBubble(true);
      bubbleTrailFrame.current=window.requestAnimationFrame(animateBubbleTrail);
    }
    drag.pointer={x:event.clientX,y:event.clientY};
    const width=window.innerWidth,height=window.innerHeight;
    const targetY=height-(area==='aluno'?128:110);
    setTrashHot(previous=>{
      const hot=Math.abs(event.clientX-width/2)<73 && Math.abs(event.clientY-targetY)<73;
      return previous===hot?previous:hot;
    });
  };
  const onBubbleUp=(event:ReactPointerEvent<HTMLDivElement>)=>{
    const drag=bubbleDrag.current;
    if(!drag || drag.id!==event.pointerId)return;
    bubbleDrag.current=null;
    cancelTrailFrame();
    if(event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
    setDraggingBubble(false);
    setTrashHot(false);
    if(!drag.moved)return;
    suppressBubbleClick.current=true;
    window.setTimeout(()=>{suppressBubbleClick.current=false;},160);
    const width=window.innerWidth,height=window.innerHeight;
    const targetY=height-(area==='aluno'?128:110);
    if(Math.abs(event.clientX-width/2)<73 && Math.abs(event.clientY-targetY)<73){
      cancelSnap();
      dismissAllBubbles();return;
    }

    // FLIP: preserve each avatar's last curved-trail screen location, change
    // the stack's side/position, and animate avatars into their new 50%-overlap
    // positions one after another instead of teleporting as a rigid group.
    pendingSnap.current=new Map(drag.nodes.map(avatar=>{
      const rect=avatar.node.getBoundingClientRect();
      return [avatar.id,{x:rect.left+rect.width/2,y:rect.top+rect.height/2}];
    }));
    bubbleGroup.current?.style.setProperty('transition','none');
    drag.nodes.forEach(avatar=>avatar.node.style.transition='none');
    const leaderX=clampBubble(drag.leader.x+event.clientX-drag.x,29,width-29);
    const leaderY=clampBubble(drag.leader.y+event.clientY-drag.y,85,height-115);
    const side=leaderX<width/2?'left':'right';
    bubbleSide.current=side;
    setBubblePosition({
      x:side==='left'?12:Math.max(12,width-stackWidth-12),
      y:clampBubble(leaderY-29,65,height-stackHeight-95)
    });
  };
  const onBubbleCancel=()=>{
    bubbleDrag.current=null;
    cancelTrailFrame();
    cancelSnap();
    setDraggingBubble(false);
    setTrashHot(false);
  };

  useLayoutEffect(()=>{
    const previousLocations=pendingSnap.current;
    if(!previousLocations || draggingBubble)return;
    pendingSnap.current=null;
    const arrivals:{node:HTMLButtonElement;depth:number}[]=[];
    for(const [id,point] of previousLocations){
      const node=bubbleNodes.current.get(id);
      if(!node)continue;
      node.style.transition='none';
      node.style.transform='none';
      const rect=node.getBoundingClientRect();
      node.style.transform=`translate3d(${point.x-rect.left-rect.width/2}px,${point.y-rect.top-rect.height/2}px,0)`;
      const depth=Number(node.dataset.depth??0);
      arrivals.push({node,depth});
    }
    // Wait one frame so WebKit paints the old position before moving home.
    bubbleSnapFrame.current=window.requestAnimationFrame(()=>{
      bubbleSnapFrame.current=null;
      const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      for(const avatar of arrivals){
        avatar.node.style.transition=reduced?'none':
          `transform 490ms cubic-bezier(.16,.84,.18,1) ${avatar.depth*95}ms`;
        avatar.node.style.transform='translate3d(0,0,0)';
      }
      bubbleSnapTimer.current=window.setTimeout(()=>{
        for(const avatar of arrivals){
          avatar.node.style.removeProperty('transform');
          avatar.node.style.removeProperty('transition');
          avatar.node.style.removeProperty('will-change');
        }
        bubbleGroup.current?.style.removeProperty('transition');
        bubbleSnapTimer.current=null;
      },reduced?0:1150);
    });
  },[bubblePosition,draggingBubble,open]);

  useEffect(()=>()=>{cancelTrailFrame();cancelSnap();},[]);

  useEffect(()=>{
    const reposition=()=>{
      // When a new message changes the stack width, keep its leading avatar
      // snapped to the SAME edge and vertical position without drifting.
      if(bubbleDrag.current)return;
      setBubblePosition(previous=>{
        if(!previous)return null;
        const x=bubbleSide.current==='left'?12:Math.max(12,window.innerWidth-stackWidth-12);
        const y=Math.max(65,Math.min(window.innerHeight-stackHeight-95,previous.y));
        return previous.x===x&&previous.y===y?previous:{x,y};
      });
    };
    reposition();
    window.addEventListener('resize',reposition);
    return ()=>window.removeEventListener('resize',reposition);
  },[stackWidth,stackHeight]);

  // Trace begins at the TOP of the selected portrait, loops around its
  // ring, connects to the chat border and draws its entire perimeter.
  // Recalculate if the iPhone keyboard changes the visible viewport.
  useLayoutEffect(()=>{
    if(!open || !selectedId || closingChat){
      setBorderTrace(previous=>previous?null:previous);
      return;
    }
    const panel=openPanel.current;
    const nav=photoStrip.current;
    const track=outlineTrack.current;
    if(!panel || !nav || !track)return;
    let frame:number|null=null;
    const recalc=()=>{
      const tab=nav.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
      if(!tab)return;
      const view=track.getBoundingClientRect();
      const avatar=tab.getBoundingClientRect();
      const rect=panel.getBoundingClientRect();
      if(!view.width || !view.height || !rect.width || !rect.height)return;
      const cx=avatar.left+avatar.width/2-view.left;
      const cy=avatar.top+avatar.height/2-view.top;
      const r=avatar.width/2+3;
      const left=rect.left-view.left+1,top=rect.top-view.top+1;
      const right=rect.right-view.left-1,bottom=rect.bottom-view.top-1;
      const corner=Math.min(21,rect.width/6,rect.height/6);
      const path=[
        `M ${cx} ${cy-r}`,
        `A ${r} ${r} 0 0 1 ${cx+r} ${cy}`,
        `A ${r} ${r} 0 0 1 ${cx} ${cy+r}`,
        `A ${r} ${r} 0 0 1 ${cx-r} ${cy}`,
        `A ${r} ${r} 0 0 1 ${cx} ${cy-r}`,
        `L ${left+corner} ${top}`,
        `H ${right-corner}`,
        `Q ${right} ${top} ${right} ${top+corner}`,
        `V ${bottom-corner}`,
        `Q ${right} ${bottom} ${right-corner} ${bottom}`,
        `H ${left+corner}`,
        `Q ${left} ${bottom} ${left} ${bottom-corner}`,
        `V ${top+corner}`,
        `Q ${left} ${top} ${left+corner} ${top}`
      ].join(' ');
      setBorderTrace(previous=>previous && previous.path===path &&
        previous.width===view.width && previous.height===view.height
        ? previous : {width:view.width,height:view.height,path});
    };
    const schedule=()=>{
      if(frame!==null)window.cancelAnimationFrame(frame);
      frame=window.requestAnimationFrame(()=>{frame=null;recalc();});
    };
    recalc();
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(schedule);
    observer?.observe(panel);
    observer?.observe(nav);
    window.addEventListener('resize',schedule);
    return ()=>{
      if(frame!==null)window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize',schedule);
    };
  },[open,selectedId,closingChat,stableTabKeys,visibleViewport?.top,visibleViewport?.height]);

  // The closing transition does not clear opened sessions. Their photo
  // positions are sampled before the window contracts and are animated back
  // to the original edge/height after the dock unmounts.
  useEffect(()=>()=>{if(chatCloseTimer.current!==null)window.clearTimeout(chatCloseTimer.current);},[]);

  if (!mounted) return null;
  const draggedTopThread=draggedTopTab?threads.find(t=>t.id===draggedTopTab.id):null;
  const unread=threads.reduce((sum,t)=>sum+t.unread,0);
  return createPortal(<>
    {open ? <button type="button" className={styles.scrim} onClick={closeOutside} aria-label="Recolher bate-papo e restaurar bolinhas" /> : null}
    <aside ref={openDock}
      className={`${styles.dock} ${area === 'aluno' ? styles.studentDock : ''} ${open?styles.dockOpen:''} ${open&&visibleViewport?.keyboard?styles.dockKeyboard:''}`}
      style={open&&visibleViewport ? ({
        '--chat-vv-top':`${visibleViewport.top}px`,
        '--chat-vv-height':`${visibleViewport.height}px`
      } as CSSProperties) : undefined}
      aria-label="Chat flutuante Vento">
    <span className={styles.sr} aria-live="polite">{unread?`${unread} mensagens não lidas no chat.`:''}</span>
    {open && switcherThreads.length ? (
      <nav ref={photoStrip} className={styles.floatingThreadTabs} aria-label="Conversas novas ou abertas">
        {switcherThreads.map(t => {
          const selected = selectedId === t.id;
          return <button type="button" key={t.id} data-chat-id={t.id}
            className={`${styles.floatingThreadTab} ${draggedTopTab?.id===t.id?styles.floatingThreadTabDragging:''}`}
            aria-label={`Abrir conversa com ${t.name}, reserva ${t.code}. Arraste até o X para fechar somente esta conversa.`}
            aria-pressed={selected}
            title={chatThreadTag(t)}
            onPointerDown={event=>onTopTabDown(event,t.id)}
            onPointerMove={onTopTabMove}
            onPointerUp={onTopTabUp}
            onPointerCancel={onTopTabCancel}
            onClick={()=>{if(suppressTopTabClick.current===t.id)return;show(t.id);}}>
            <Photo thread={t}/>
            {selected ? <span className={styles.activeTabMarker} aria-hidden="true"/> : null}
            {!selected && t.unread>0 && hiddenUnread[t.id]!==t.lastAt
              ? <b className={styles.badge}>{t.unread>99?'99+':t.unread}</b>
              : null}
          </button>;
        })}
      </nav>
    ) : null}
    {open && selectedId && !closingChat ? (
      <svg ref={outlineTrack} className={styles.borderTraceOverlay}
        viewBox={borderTrace?`0 0 ${borderTrace.width} ${borderTrace.height}`:'0 0 1 1'}
        preserveAspectRatio="none" aria-hidden="true">
        {borderTrace ? (
          <path key={selectedId} className={styles.borderTracePath}
            pathLength={1000} d={borderTrace.path}/>
        ) : null}
      </svg>
    ) : null}
    {open ? <section ref={openPanel}
      className={`${styles.panel} ${selectedId?styles.panelSelected:''} ${closingChat?styles.panelSucking:''}`}
      style={closingChat ? ({
        '--chat-suck-x':`${closingChat.dx}px`,
        '--chat-suck-y':`${closingChat.dy}px`
      } as CSSProperties) : undefined}
      role="dialog" aria-modal="false"
      aria-label={thread?`Conversa com ${thread.name}`:'Minhas conversas'}
      onKeyDown={event=>{if(event.key==='Escape')closeOutside();}}>
      <header className={styles.head}>
        {selectedId ? <button type="button" onClick={()=>{selectedRef.current=null;setSelectedId(null);}} aria-label="Todas as conversas"><Icon name="back" /></button> : <Icon name="chat" />}
        {thread ? <Photo thread={thread}/> : null}
        <div><strong>{selectedId?(thread?.name ?? 'Carregando conversa…'):'Minhas conversas'}</strong>
          <small>{selectedId?thread?chatThreadTag(thread):'Reserva':'Mensagens das suas aulas'}</small></div>
        <button type="button" aria-label="Fechar conversa" title="Fechar conversa" onClick={minimize}><Icon name="close" /></button>
      </header>

      {!selectedId ? <div className={styles.list}>
        <label className={styles.visibility}><input type="checkbox" checked={showOnline} disabled={!featuresReady} onChange={event=>visibility(event.target.checked)}/> Mostrar quando estou online</label>
        {!featuresReady?<p>Os novos recursos de presença, arquivos e localização aguardam ativação.</p>:null}
        {inboxError ? <p role="status">{inboxError}</p> : null}
        {!threads.length && !inboxError ? <p>Suas conversas aparecem aqui depois da confirmação de uma aula.</p> : null}
        {threads.map(t=><button type="button" key={t.id} onClick={()=>show(t.id)} className={styles.thread}>
          <Photo thread={t}/><span><strong>{t.name}</strong><small>{chatThreadTag(t)}</small><span>{t.preview}</span></span>
          {t.unread?<b className={styles.count}>{t.unread>99?'99+':t.unread}</b>:null}
        </button>)}
      </div> : <>
        {featuresReady?<p className={`${styles.presence} ${presenceLabel(peerLastSeen)==='Online'?styles.online:''}`}>{presenceLabel(peerLastSeen)}</p>:null}
        <div className={styles.log} ref={box} onScroll={()=>{const el=box.current;if(el)follow.current=el.scrollHeight-el.scrollTop-el.clientHeight<70;}}>
          {hasOlder ? <button type="button" className={styles.older} onClick={older} disabled={loadingOlder}>{loadingOlder?'Carregando…':'Mensagens anteriores'}</button>:null}
          {!messages.length ? <p className={styles.empty}>{detail?'Envie sua primeira mensagem.':'Carregando mensagens…'}</p>:null}
          <ol aria-label="Mensagens da reserva">{messages.map(message=><li key={message.id} className={message.sender_id===viewerId?styles.mine:styles.theirs}>
            <span>{message.body}<ChatMessageExtras message={message}/><time dateTime={message.created_at}>{new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Fortaleza',hour:'2-digit',minute:'2-digit'}).format(new Date(message.created_at))}
              {message.sender_id===viewerId?` · ${chatWasRead(message,peerRead)?'Visualizada':'Enviada'}`:''}</time></span>
          </li>)}</ol>
        </div>
        <p className={styles.context}>{thread?chatThreadTag(thread):'Conversa da reserva selecionada'}. <a href={`/${area}/atendimento/${selectedId}`} target="_blank" rel="noopener noreferrer">Abrir histórico completo</a></p>
        {connectionError?<p className={styles.error} role="status">{connectionError}</p>:null}
        {error?<p className={styles.error} role="alert">{error}</p>:null}
        <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif" hidden onChange={event=>{void upload(event.target.files?.[0]);event.target.value='';setAttachmentsOpen(false);}}/>
        <input ref={fileInput} type="file" accept={CHAT_FILE_TYPES.join(',')} hidden onChange={event=>{void upload(event.target.files?.[0]);event.target.value='';setAttachmentsOpen(false);}}/>
        {locationDraft?<div className={styles.locationConfirm}>
          <p>Compartilhar sua localização atual com {thread?.name}? Precisão aproximada: {Math.round(locationDraft.accuracy)} m.</p>
          <button type="button" disabled={sending || uploading} onClick={shareLocation}>Enviar localização</button>
          <button type="button" onClick={()=>setLocationDraft(null)}>Cancelar</button>
        </div>:null}
        <form className={styles.compose} onSubmit={send}>
          {emojiOpen ? (
            <div id="vento-chat-emojis" className={styles.emojiPopover} role="group" aria-label="Escolha um emoji">
              {CHAT_EMOJIS.map(emoji=>(
                <button type="button" key={emoji} className={styles.emojiChoice}
                  aria-label={`Inserir emoji ${emoji}`}
                  onClick={()=>insertEmoji(emoji)}>{emoji}</button>
              ))}
            </div>
          ) : null}
          <button type="button" className={styles.emojiToggle}
            aria-label={emojiOpen?'Fechar opções de emoji':'Escolher emoji'}
            aria-expanded={emojiOpen} aria-controls="vento-chat-emojis"
            onClick={()=>{setAttachmentsOpen(false);setEmojiOpen(value=>!value);}}>
            <span aria-hidden="true">😊</span>
          </button>
          <textarea ref={input} rows={2} maxLength={2000} value={drafts[selectedId] ?? ''}
            aria-label="Sua mensagem no chat flutuante" placeholder="Escreva sua mensagem…"
            onChange={event=>setDrafts(previous=>({...previous,[selectedId]:event.target.value}))}/>
          <div className={styles.attachWrap}>
            <button type="button" className={styles.attachToggle} aria-label="Anexar foto, arquivo ou localização"
              aria-expanded={attachmentsOpen} aria-controls="vento-chat-anexos" disabled={!featuresReady || uploading || sending}
              onClick={()=>{setEmojiOpen(false);setAttachmentsOpen(v=>!v);}}>
              <Icon name={attachmentsOpen?'minus':'plus'}/>
            </button>
            {attachmentsOpen ? <div id="vento-chat-anexos" className={styles.attachPopover} role="group" aria-label="Opções de anexo">
              <button type="button" disabled={!featuresReady || uploading || sending} onClick={()=>{pickerOwner.current=selectedId;photoInput.current?.click();}}><Icon name="image" />Foto</button>
              <button type="button" disabled={!featuresReady || uploading || sending} onClick={()=>{pickerOwner.current=selectedId;fileInput.current?.click();}}><Icon name="file" />Arquivo</button>
              <button type="button" disabled={!featuresReady || uploading || sending || locating} onClick={()=>{setAttachmentsOpen(false);locate();}}><Icon name="pin" />{locating?'Localizando…':'Localização'}</button>
            </div>:null}
          </div>
          <button type="submit" aria-label="Enviar mensagem" disabled={sending || uploading || !detail || !(drafts[selectedId] ?? '').trim()}><Icon name={sending?'clock':'arrow'}/></button>
        </form>
      </>}
    </section>:null}
    {!open && bubbleList.length ? (
      <div ref={bubbleGroup} className={`${styles.bubbles} ${bubbleSide.current==='left'?styles.bubblesLeft:''} ${draggingBubble?styles.bubblesDragging:''}`} role="group"
        aria-label="Conversas com mensagens não lidas. Arraste para uma lateral ou até o X para ocultar."
        style={{width:stackWidth,height:stackHeight,...(bubblePosition?{left:bubblePosition.x,top:bubblePosition.y,right:'auto',bottom:'auto'}:{})}}
        onPointerDown={onBubbleDown} onPointerMove={onBubbleMove} onPointerUp={onBubbleUp}
        onPointerCancel={onBubbleCancel}>
        {[...bubbleList].reverse().map((t, reversedIndex) => {
          const index = bubbleList.length - 1 - reversedIndex;
          return (
            <button type="button" key={t.id} className={styles.bubble}
              ref={node=>{if(node)bubbleNodes.current.set(t.id,node);else bubbleNodes.current.delete(t.id);}}
              data-depth={index}
              style={{
                ...(bubbleSide.current==='left'
                  ? {left:`${index*bubbleStep}px`}
                  : {right:`${index*bubbleStep}px`}),
                bottom:0,
                zIndex:10-index,
                '--bubble-ring-alpha':Math.max(.02,.10-index*.02).toFixed(2),
                '--bubble-glow-alpha':Math.max(.05,.25-index*.05).toFixed(2),
                '--bubble-shadow-alpha':Math.max(.28,.65-index*.09).toFixed(2)
              } as BubbleGlowStyle}
              onClick={()=>{if(suppressBubbleClick.current)return;show(t.id);}}
              title={`${t.name} · ${t.unread} mensagens não lidas · ${chatThreadTag(t)}`}
              aria-label={`Abrir conversa com ${t.name}, ${t.unread} mensagens não lidas`}>
              <Photo thread={t}/>
              {t.unread>0 && hiddenUnread[t.id]!==t.lastAt
                ? <b className={styles.badge}>{t.unread>99?'99+':t.unread}</b>
                : null}
            </button>
          );
        })}
        {extraUnreadThreads > 0 ? (
          <button type="button" className={styles.moreUnread}
            onClick={()=>{if(suppressBubbleClick.current)return;selectedRef.current=null;setSelectedId(null);setOpen(true);}}
            aria-label={`Abrir mais ${extraUnreadThreads} conversas disponíveis`}>+${extraUnreadThreads}</button>
        ) : null}
      </div>
    ) : null}
  </aside>
  {draggedTopTab ? (
    <div className={styles.floatingTabDragGhost}
      style={{left:draggedTopTab.x,top:draggedTopTab.y}}
      aria-hidden="true">
      {draggedTopThread ? <Photo thread={draggedTopThread}/> : null}
    </div>
  ) : null}
  {draggingBubble || draggedTopTab ? (
    <div className={`${styles.trashTarget} ${trashHot?styles.trashTargetHot:''} ${area==='aluno'?styles.trashStudent:''}`}
      role="status"
      aria-label={draggedTopTab?'Solte para fechar somente esta conversa':'Solte aqui para fechar todas as bolinhas de conversa'}>
      <Icon name="close" />
      <span>{draggedTopTab?'Solte para fechar esta conversa':'Solte para fechar todas'}</span>
    </div>
  ) : null}
  </>,document.body);
}
