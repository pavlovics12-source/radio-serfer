'use strict';
// Sends the station to a TV or speaker with Google Cast. Uses Google's free ready-made receiver, so nothing is registered or paid for.
// The TV plays the stream itself; the phone stays the remote control and does the surfing. The button shows only when a device is found.
const tv = (() => {
  const TYPES = { MP3: 'audio/mpeg', AAC: 'audio/aac', 'AAC+': 'audio/aac', OGG: 'audio/ogg', FLAC: 'audio/flac' };
  const me = { on: false, name: '', play, stop: silenceTv, volume }, b = $('tv');
  let context = null;
  const session = () => context?.getCurrentSession();

  function play(s, my) {
    const c = chrome.cast.media, hls = s.hls || /\.m3u8(\?|$)/i.test(s.url);
    const info = new c.MediaInfo(s.url, hls ? 'application/x-mpegURL' : TYPES[(s.codec || '').toUpperCase()] || 'audio/mpeg');
    info.streamType = c.StreamType.LIVE;
    info.metadata = new c.GenericMediaMetadata(); info.metadata.title = s.name; info.metadata.subtitle = describe(s);
    info.metadata.images = [new chrome.cast.Image(new URL('icon-512.png', location.href).href)];
    const request = new c.LoadRequest(info); request.autoplay = true;
    session().loadMedia(request).then(() => my === token && follow(session()?.getMediaSession(), my), () => my === token && fail());
  }
  // Commands given on the TV itself and streams it could not play come back this way.
  function follow(media, my) {
    if (!media) return fail();
    const look = () => {
      if (my !== token || !me.on) return;
      const { playerState: is, idleReason: why } = media, S = chrome.cast.media.PlayerState;
      if (is === S.PLAYING) onAir();
      else if (is === S.PAUSED && heard) pause();
      else if (is === S.IDLE && (why === 'ERROR' || why === 'FINISHED')) fail();
      else if (is === S.IDLE && why === 'CANCELLED' && heard) pause();
    };
    media.addUpdateListener(look); look();
  }
  function silenceTv() { session()?.getMediaSession()?.stop(new chrome.cast.media.StopRequest(), () => {}, () => {}); }
  function volume(v) { session()?.setVolume(v)?.catch?.(() => {}); }

  function changed({ sessionState }) {
    const S = cast.framework.SessionState;
    if (sessionState === S.SESSION_STARTED || sessionState === S.SESSION_RESUMED) {
      me.on = true; me.name = session()?.getCastDevice()?.friendlyName || ''; note(T('передаю на: ') + me.name);
      const media = session()?.getMediaSession();
      if (sessionState === S.SESSION_STARTED) { if (current) { dir = 0; retries = 0; start(); } else toggle(); }
      else if (wanted) start();                 // the line to the TV was lost for a moment
      else if (current && media?.playerState === 'PLAYING') { wanted = true; heard = true; icon(); say(onAirText()); follow(media, token); }
    } else if (sessionState === S.SESSION_ENDED) {
      const was = me.on && wanted; me.on = false; note(T('передача закончена'));
      if (was) { stopSurf(); stop(); }
    }
    b.setAttribute('aria-pressed', me.on);
  }

  b.onclick = () => context?.requestSession().catch(why => { if (why !== 'cancel') { note('cast: ' + why); say(T('Не удалось подключиться к телевизору')); } });
  if (secure && window.chrome && !/Web0S|SmartTV|SMART-TV|Tizen/i.test(navigator.userAgent)) {
    window.__onGCastApiAvailable = ok => {
      if (!ok) return;
      const f = cast.framework, E = f.CastContextEventType; context = f.CastContext.getInstance();
      context.setOptions({ receiverApplicationId: chrome.cast.media.DEFAULT_MEDIA_RECEIVER_APP_ID, autoJoinPolicy: chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
      const seen = () => { b.hidden = context.getCastState() === f.CastState.NO_DEVICES_AVAILABLE; };
      context.addEventListener(E.CAST_STATE_CHANGED, seen); context.addEventListener(E.SESSION_STATE_CHANGED, changed); seen();
    };
    const s = document.createElement('script'); s.async = true; s.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1'; document.head.append(s);
  }
  return me;
})();
